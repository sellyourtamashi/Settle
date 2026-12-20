import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { env, pipeline } from '@huggingface/transformers';
import { streamChat, type ChatTurn } from '../src/lib/ai';
import { citedNumbers, formatPassages, toCitations, type Citation } from '../src/lib/answer';
import { EMBEDDING_DTYPE, EMBEDDING_MODEL } from '../src/lib/embedding';
import { readKnowledge, type KnowledgeIndex } from '../src/lib/knowledge';
import { DEFAULT_MODEL, streamLocal } from '../src/lib/ollama';
import { groundedPrompt } from '../src/lib/prompts';
import { APP_SEARCH_MODE, createSearcher, type Chunk, type SearchMode } from '../src/lib/search';

type Lang = 'en' | 'fr' | 'ar' | 'zh';

interface Question {
  id: string;
  fact: string;
  topic: string;
  lang: Lang;
  question: string;
  relevant: { source: string; contains: string[] }[];
  expect?: string;
}

const root = resolve(import.meta.dirname, '..');
const outDir = join(root, 'eval', 'results');
const LANGS: Lang[] = ['en', 'fr', 'ar', 'zh'];
const MODES: SearchMode[] = ['keyword', 'semantic', 'hybrid'];
const DEPTH = 6;

const args = process.argv.slice(2);
const runAnswers = args.includes('--answers');
const engineName = args.includes('--zhipu') ? 'zhipu' : 'local';

function isRelevant(question: Question, source: string, text: string): boolean {
  const lower = text.toLowerCase();
  return question.relevant.some(
    (rule) => rule.source === source && rule.contains.every((part) => lower.includes(part.toLowerCase())),
  );
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0;
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] : 0;
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

function languageOf(text: string): Lang {
  const clean = text.replace(/\[\d+\]/g, '');
  const count = (pattern: RegExp) => (clean.match(pattern) ?? []).length;
  const arabic = count(/[\u0600-\u06ff]/g);
  const chinese = count(/[\u4e00-\u9fff]/g);
  const latin = count(/[a-zà-ÿ]/gi);
  if (arabic > latin && arabic >= chinese) return 'ar';
  if (chinese * 3 > latin && chinese > arabic) return 'zh';
  const french = count(/\b(le|la|les|des|vous|votre|est|une|pour|dans|avec)\b/gi);
  const english = count(/\b(the|you|your|is|for|and|with|must|within)\b/gi);
  return french > english ? 'fr' : 'en';
}

function table(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n');
}

async function retrievalEval(questions: Question[], search: ReturnType<typeof createSearcher>) {
  const answerable = questions.filter((question) => question.relevant.length);
  const results: Record<
    string,
    Record<string, { hit1: number; hit3: number; hit6: number; mrr: number; n: number }>
  > = {};
  const misses: Record<string, string[]> = {};

  for (const mode of MODES) {
    results[mode] = {};
    misses[mode] = [];
    for (const group of ['all', ...LANGS]) results[mode][group] = { hit1: 0, hit3: 0, hit6: 0, mrr: 0, n: 0 };
    for (const question of answerable) {
      const found = await search([question.question], mode, DEPTH);
      const rank = found.findIndex((chunk) => isRelevant(question, chunk.source, chunk.text));
      for (const group of ['all', question.lang]) {
        const row = results[mode][group];
        row.n += 1;
        if (rank === 0) row.hit1 += 1;
        if (rank >= 0 && rank < 3) row.hit3 += 1;
        if (rank >= 0) {
          row.hit6 += 1;
          row.mrr += 1 / (rank + 1);
        }
      }
      if (rank < 0) misses[mode].push(question.id);
    }
    for (const row of Object.values(results[mode])) {
      row.hit1 /= row.n;
      row.hit3 /= row.n;
      row.hit6 /= row.n;
      row.mrr /= row.n;
    }
  }
  return { results, misses, count: answerable.length };
}

async function answerEval(
  questions: Question[],
  search: ReturnType<typeof createSearcher>,
  knowledge: ReturnType<typeof readKnowledge>,
) {
  const apiKey = process.env.ZHIPU_API_KEY ?? '';
  if (engineName === 'zhipu' && !apiKey) throw new Error('Set ZHIPU_API_KEY to evaluate Zhipu');
  const stream = (messages: ChatTurn[]) =>
    engineName === 'zhipu' ? streamChat(apiKey, messages) : streamLocal(DEFAULT_MODEL, messages);

  const rows = [];
  for (const [index, question] of questions.entries()) {
    const chunks: Chunk[] = await search([question.question], APP_SEARCH_MODE, DEPTH);
    const citations: Citation[] = toCitations(chunks, knowledge.sources);
    const messages: ChatTurn[] = [
      { role: 'system', content: groundedPrompt(formatPassages(citations)) },
      { role: 'user', content: question.question },
    ];
    const started = performance.now();
    let first = 0;
    let answer = '';
    for await (const piece of stream(messages)) {
      if (!first) first = performance.now() - started;
      answer += piece;
    }
    const total = performance.now() - started;
    const available = new Set(citations.map((citation) => citation.n));
    const cited = citedNumbers(answer).filter((n) => available.has(n));
    const answerable = question.relevant.length > 0;
    rows.push({
      id: question.id,
      lang: question.lang,
      answerable,
      question: question.question,
      answer,
      cited,
      grounded: answerable
        ? cited.some((n) => {
            const citation = citations.find((item) => item.n === n)!;
            return isRelevant(question, citation.source, citation.text);
          })
        : null,
      fact: answerable && question.expect ? new RegExp(question.expect, 'i').test(answer) : null,
      refused: answerable ? null : cited.length === 0,
      language: languageOf(answer) === question.lang,
      firstTokenMs: Math.round(first),
      totalMs: Math.round(total),
    });
    process.stdout.write(`\r  ${index + 1}/${questions.length}`);
  }
  process.stdout.write('\n');

  const answerable = rows.filter((row) => row.answerable);
  const withFact = answerable.filter((row) => row.fact !== null);
  const outOfScope = rows.filter((row) => !row.answerable);
  const rate = <T>(items: T[], test: (item: T) => boolean) =>
    items.length ? items.filter(test).length / items.length : 0;

  const summary = {
    engine: engineName === 'zhipu' ? 'Zhipu GLM (online)' : `${DEFAULT_MODEL} (local)`,
    questions: rows.length,
    grounded: rate(answerable, (row) => row.grounded === true),
    fact: rate(withFact, (row) => row.fact === true),
    refused: rate(outOfScope, (row) => row.refused === true),
    language: rate(rows, (row) => row.language),
    firstToken: median(rows.map((row) => row.firstTokenMs)),
    total: median(rows.map((row) => row.totalMs)),
    totalP90: percentile(
      rows.map((row) => row.totalMs),
      0.9,
    ),
    counts: { answerable: answerable.length, withFact: withFact.length, outOfScope: outOfScope.length },
  };
  return { summary, rows };
}

async function main() {
  const questions: Question[] = JSON.parse(await readFile(join(root, 'eval', 'questions.json'), 'utf8'));
  const index: KnowledgeIndex = JSON.parse(await readFile(join(root, 'public', 'knowledge', 'index.json'), 'utf8'));
  const knowledge = readKnowledge(index);

  env.allowRemoteModels = false;
  env.localModelPath = join(root, 'public', 'models');
  const extractor = await pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: EMBEDDING_DTYPE });
  const cache = new Map<string, Float32Array>();
  const embed = async (text: string) => {
    let vector = cache.get(text);
    if (!vector) {
      const output = await extractor(`query: ${text}`, { pooling: 'mean', normalize: true });
      vector = new Float32Array(output.data as Float32Array);
      cache.set(text, vector);
    }
    return vector;
  };
  const search = createSearcher(knowledge.chunks, embed);

  console.log(`Retrieval: ${questions.filter((question) => question.relevant.length).length} questions, top ${DEPTH}`);
  const retrieval = await retrievalEval(questions, search);

  const names: Record<string, string> = {
    keyword: 'Keyword (BM25)',
    semantic: 'Meaning (e5-small)',
    hybrid: 'Hybrid (RRF)',
  };
  let markdown = `# Settle evaluation\n\n${index.sources.length} documents, ${index.chunks.length} passages, knowledge built ${index.builtAt}.\n\n`;
  markdown += `## Retrieval\n\n${retrieval.count} questions in English, French, Arabic and Chinese. A hit means a passage that contains the answer is in the top results.\n\n`;
  markdown += table(
    ['Search', 'Hit@1', 'Hit@3', 'Hit@6', 'MRR'],
    MODES.map((mode) => {
      const row = retrieval.results[mode].all;
      return [names[mode], percent(row.hit1), percent(row.hit3), percent(row.hit6), row.mrr.toFixed(3)];
    }),
  );
  markdown += `\n\nHit@6 by question language\n\n`;
  markdown += table(
    ['Search', 'English', 'French', 'Arabic', 'Chinese'],
    MODES.map((mode) => [names[mode], ...LANGS.map((lang) => percent(retrieval.results[mode][lang].hit6))]),
  );
  markdown += '\n';

  const report: Record<string, unknown> = { retrieval };

  if (runAnswers) {
    console.log(`Answers: ${questions.length} questions with ${engineName}`);
    const answers = await answerEval(questions, search, knowledge);
    const s = answers.summary;
    markdown += `\n## Answers\n\n${s.engine}, ${names[APP_SEARCH_MODE].toLowerCase()} search, ${s.questions} questions.\n\n`;
    markdown += table(
      ['Measure', 'Result'],
      [
        ['Cites a passage that holds the answer', `${percent(s.grounded)} of ${s.counts.answerable}`],
        ['States the expected fact', `${percent(s.fact)} of ${s.counts.withFact}`],
        ['Declines out-of-scope questions', `${percent(s.refused)} of ${s.counts.outOfScope}`],
        ['Replies in the question language', percent(s.language)],
        ['Median time to first word', seconds(s.firstToken)],
        ['Median full answer', seconds(s.total)],
        ['90th percentile full answer', seconds(s.totalP90)],
      ],
    );
    markdown += '\n';
    report.answers = answers.summary;
    await mkdir(outDir, { recursive: true });
    await writeFile(join(outDir, `answers-${engineName}.json`), JSON.stringify(answers.rows, null, 2));
  }

  await mkdir(outDir, { recursive: true });
  await writeFile(
    join(outDir, runAnswers ? `results-${engineName}.json` : 'results.json'),
    JSON.stringify(report, null, 2),
  );
  await writeFile(join(root, 'eval', runAnswers ? `RESULTS-${engineName}.md` : 'RESULTS.md'), markdown);
  console.log(`\n${markdown}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
