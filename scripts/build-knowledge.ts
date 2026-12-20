import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { Readability } from '@mozilla/readability';
import { env, pipeline } from '@huggingface/transformers';
import { parseHTML } from 'linkedom';
import { extractText, getDocumentProxy } from 'unpdf';
import { EMBEDDING_DTYPE, EMBEDDING_MODEL, MODEL_FILES } from '../src/lib/embedding';
import { chunkText, encodeVector, normalizeText } from '../src/lib/text';

type SourceEntry = {
  id: string;
  title: string;
  publisher: string;
  url?: string;
  file?: string;
  scope?: string;
  topics: string[];
};

const root = resolve(import.meta.dirname, '..');
const knowledgeDir = join(root, 'knowledge');
const cacheDir = join(knowledgeDir, 'cache');
const modelsDir = join(root, 'public', 'models');
const outputFile = join(root, 'public', 'knowledge', 'index.json');
const mirror = (process.env.HF_ENDPOINT ?? 'https://hf-mirror.com').replace(/\/$/, '');
const offline = process.argv.includes('--offline');
const modelOnly = process.argv.includes('--model-only');

async function downloadModel() {
  for (const file of MODEL_FILES) {
    const target = join(modelsDir, EMBEDDING_MODEL, file);
    if (existsSync(target)) continue;
    const url = `${mirror}/${EMBEDDING_MODEL}/resolve/main/${file}`;
    process.stdout.write(`Downloading ${file} `);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} returned ${response.status}`);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, Buffer.from(await response.arrayBuffer()));
    console.log('done');
  }
}

function decode(buffer: ArrayBuffer, contentType: string): string {
  const head = new TextDecoder('latin1').decode(buffer.slice(0, 2048));
  const charset =
    /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset.toLowerCase()).decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}

function htmlToText(html: string): string {
  const { document } = parseHTML(html);
  const article = new Readability(document as unknown as Document).parse();
  const content = article?.content ?? document.body?.innerHTML ?? html;
  const marked = content
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(p|div|li|h[1-6]|tr|br|section|article|table|ul|ol|dt|dd)\b[^>]*>/gi, '\n');
  const { document: plain } = parseHTML(`<html><body>${marked}</body></html>`);
  return normalizeText(plain.body?.textContent ?? '');
}

async function pdfToText(buffer: ArrayBuffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: false });
  return normalizeText((text as string[]).join('\n\n'));
}

async function toText(buffer: ArrayBuffer, name: string, contentType = ''): Promise<string> {
  const extension = extname(name.split('?')[0]).toLowerCase();
  if (contentType.includes('pdf') || extension === '.pdf') return pdfToText(buffer);
  if (contentType.includes('html') || extension === '.html' || extension === '.htm') {
    return htmlToText(decode(buffer, contentType));
  }
  return normalizeText(decode(buffer, contentType));
}

function plainUrl(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '')
    .toLowerCase();
}

async function savedPages(): Promise<Map<string, string>> {
  const pages = new Map<string, string>();
  const folder = join(knowledgeDir, 'local');
  if (!existsSync(folder)) return pages;
  for (const name of await readdir(folder)) {
    if (!/\.html?$/i.test(name)) continue;
    const head = (await readFile(join(folder, name), 'utf8')).slice(0, 4096);
    const url = /saved from url=\(\d+\)(\S+?)\s*-->/i.exec(head)?.[1];
    if (url) pages.set(plainUrl(url), `local/${name}`);
  }
  return pages;
}

async function readSource(source: SourceEntry, pages: Map<string, string>): Promise<string> {
  const cached = join(cacheDir, `${source.id}.txt`);
  const saved =
    (source.url ? pages.get(plainUrl(source.url)) : undefined) ??
    ['.html', '.htm', '.pdf', '.txt', '.md']
      .map((extension) => `local/${source.id}${extension}`)
      .find((file) => existsSync(join(knowledgeDir, file)));
  const file = source.file ?? saved;
  if (file) {
    if (saved && !source.file) console.log(`  using ${file}`);
    const buffer = await readFile(join(knowledgeDir, file));
    return toText(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), file);
  }
  if (!offline && source.url) {
    try {
      const response = await fetch(source.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Settle/0.1' },
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const text = await toText(await response.arrayBuffer(), source.url, response.headers.get('content-type') ?? '');
      if (text.length < 200) throw new Error('page has almost no text');
      await mkdir(cacheDir, { recursive: true });
      await writeFile(cached, text);
      return text;
    } catch (error) {
      console.log(`  could not fetch: ${error instanceof Error ? error.message : error}`);
    }
  }
  if (existsSync(cached)) {
    console.log('  using the saved copy');
    return readFile(cached, 'utf8');
  }
  return '';
}

async function localSources(listed: SourceEntry[], pages: Map<string, string>): Promise<SourceEntry[]> {
  const folder = join(knowledgeDir, 'local');
  if (!existsSync(folder)) return [];
  const listedUrls = new Set(listed.flatMap((source) => (source.url ? [plainUrl(source.url)] : [])));
  const known = new Set([
    ...listed.map((source) => source.file),
    ...[...pages].filter(([url]) => listedUrls.has(url)).map(([, file]) => file),
  ]);
  const ids = new Set(listed.map((source) => source.id));
  const files = (await readdir(folder)).filter((name) => /\.(pdf|html?|txt|md)$/i.test(name));
  return files
    .filter((name) => !known.has(`local/${name}`) && !ids.has(name.replace(/\.[^.]+$/, '')))
    .map((name) => ({
      id: `local-${name
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')}`,
      title: name.replace(/\.[^.]+$/, ''),
      publisher: 'Local document',
      scope: 'Nanning',
      file: `local/${name}`,
      topics: ['nanning normal university'],
    }));
}

async function main() {
  const listed: SourceEntry[] = JSON.parse(await readFile(join(knowledgeDir, 'sources.json'), 'utf8'));
  const pages = await savedPages();
  const sources = [...listed, ...(await localSources(listed, pages))];
  const today = new Date().toISOString().slice(0, 10);

  await downloadModel();
  if (modelOnly) return;
  env.allowRemoteModels = false;
  env.localModelPath = modelsDir;
  const embed = await pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: EMBEDDING_DTYPE });

  const chunks: { id: string; source: string; text: string; vector: string }[] = [];
  const used = [];
  const missing: string[] = [];

  for (const source of sources) {
    console.log(source.title);
    const text = await readSource(source, pages);
    const pieces = chunkText(text);
    if (!pieces.length) {
      missing.push(source.title);
      continue;
    }
    for (let i = 0; i < pieces.length; i += 16) {
      const batch = pieces.slice(i, i + 16);
      const output = await embed(
        batch.map((piece) => `passage: ${source.title}\n${piece}`),
        { pooling: 'mean', normalize: true },
      );
      const [, size] = output.dims as number[];
      const data = output.data as Float32Array;
      batch.forEach((piece, j) => {
        chunks.push({
          id: `${source.id}#${i + j}`,
          source: source.id,
          text: piece,
          vector: encodeVector(data.subarray(j * size, (j + 1) * size)),
        });
      });
    }
    used.push({
      id: source.id,
      title: source.title,
      publisher: source.publisher,
      scope: source.scope ?? 'All of China',
      url: source.url ?? null,
      topics: source.topics,
      checked: today,
      passages: pieces.length,
    });
    console.log(`  ${pieces.length} passages`);
  }

  await mkdir(dirname(outputFile), { recursive: true });
  await writeFile(outputFile, JSON.stringify({ model: EMBEDDING_MODEL, builtAt: today, sources: used, chunks }));
  console.log(`\n${used.length} sources, ${chunks.length} passages written to public/knowledge/index.json`);
  if (missing.length) console.log(`No text from: ${missing.join(', ')}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
