import type { Chunk, KnowledgeSource } from './search';

export interface Citation {
  n: number;
  source: string;
  title: string;
  publisher: string;
  scope: string;
  url: string | null;
  checked: string;
  text: string;
}

const LOCAL = new Set(['All of China', 'Nanning']);

export function toCitations(chunks: Chunk[], sources: Map<string, KnowledgeSource>): Citation[] {
  const scopeOf = (chunk: Chunk) => sources.get(chunk.source)?.scope ?? 'All of China';
  const ordered = [
    ...chunks.filter((chunk) => LOCAL.has(scopeOf(chunk))),
    ...chunks.filter((chunk) => !LOCAL.has(scopeOf(chunk))),
  ];
  return ordered.map((chunk, index) => {
    const source = sources.get(chunk.source);
    return {
      n: index + 1,
      source: chunk.source,
      title: source?.title ?? chunk.source,
      publisher: source?.publisher ?? '',
      scope: source?.scope ?? 'All of China',
      url: source?.url ?? null,
      checked: source?.checked ?? '',
      text: chunk.text,
    };
  });
}

export function formatPassages(citations: Citation[]): string {
  return citations
    .map((citation) => {
      const place = citation.scope === 'All of China' ? 'national rule' : `${citation.scope} only`;
      return `[${citation.n}] (${place}) ${citation.title}, ${citation.publisher}\n${citation.text}`;
    })
    .join('\n\n');
}

const MARKER = /\[(\d{1,2}(?:\s*[,，]\s*\d{1,2})*)\](?!\()/g;

export function citedNumbers(text: string): number[] {
  const found = new Set<number>();
  for (const match of text.matchAll(MARKER)) {
    for (const part of match[1].split(/[,，]/)) found.add(Number(part.trim()));
  }
  return [...found];
}

export function linkCitations(text: string, available: number[]): string {
  const known = new Set(available);
  return text.replace(MARKER, (whole, group: string) => {
    const numbers = group.split(/[,，]/).map((part) => Number(part.trim()));
    if (!numbers.every((n) => known.has(n))) return whole;
    return numbers.map((n) => `[${n}](#cite-${n})`).join('');
  });
}

export function citedSources(text: string, citations: Citation[]): Citation[] {
  const cited = new Set(citedNumbers(text));
  const seen = new Set<string>();
  return citations.filter((citation) => {
    if (!cited.has(citation.n) || seen.has(citation.source)) return false;
    seen.add(citation.source);
    return true;
  });
}
