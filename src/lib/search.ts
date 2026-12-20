import { tokenize } from './text';

export type KnowledgeSource = {
  id: string;
  title: string;
  publisher: string;
  scope?: string;
  url: string | null;
  topics: string[];
  checked: string;
  passages?: number;
};

export type Chunk = {
  id: string;
  source: string;
  text: string;
  vector: Float32Array;
};

export type SearchMode = 'keyword' | 'semantic' | 'hybrid';

export const APP_SEARCH_MODE: SearchMode = 'semantic';

export type Embed = (text: string) => Promise<Float32Array>;

export class KeywordIndex {
  private readonly postings = new Map<string, Map<number, number>>();
  private readonly lengths: number[] = [];
  private readonly averageLength: number;

  constructor(
    private readonly chunks: Chunk[],
    private readonly k1 = 1.2,
    private readonly b = 0.75,
  ) {
    chunks.forEach((chunk, index) => {
      const tokens = tokenize(chunk.text);
      this.lengths.push(tokens.length);
      for (const token of tokens) {
        let posting = this.postings.get(token);
        if (!posting) {
          posting = new Map();
          this.postings.set(token, posting);
        }
        posting.set(index, (posting.get(index) ?? 0) + 1);
      }
    });
    this.averageLength = this.lengths.reduce((sum, length) => sum + length, 0) / Math.max(1, chunks.length);
  }

  search(query: string, limit: number): Chunk[] {
    const scores = new Map<number, number>();
    const total = this.chunks.length;
    for (const token of new Set(tokenize(query))) {
      const posting = this.postings.get(token);
      if (!posting) continue;
      const idf = Math.log(1 + (total - posting.size + 0.5) / (posting.size + 0.5));
      for (const [index, frequency] of posting) {
        const norm = 1 - this.b + (this.b * this.lengths[index]) / (this.averageLength || 1);
        const score = (idf * frequency * (this.k1 + 1)) / (frequency + this.k1 * norm);
        scores.set(index, (scores.get(index) ?? 0) + score);
      }
    }
    return [...scores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([index]) => this.chunks[index]);
  }
}

export function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

export function semanticSearch(chunks: Chunk[], query: Float32Array, limit: number): Chunk[] {
  return chunks
    .map((chunk) => ({ chunk, score: dot(chunk.vector, query) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ chunk }) => chunk);
}

export function fuse(lists: Chunk[][], limit: number, k = 60): Chunk[] {
  const scores = new Map<string, { chunk: Chunk; score: number }>();
  for (const list of lists) {
    list.forEach((chunk, rank) => {
      const entry = scores.get(chunk.id) ?? { chunk, score: 0 };
      entry.score += 1 / (k + rank + 1);
      scores.set(chunk.id, entry);
    });
  }
  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ chunk }) => chunk);
}

export function createSearcher(chunks: Chunk[], embed: Embed) {
  const keyword = new KeywordIndex(chunks);
  const depth = 30;

  return async function search(queries: string[], mode: SearchMode = 'hybrid', limit = 6): Promise<Chunk[]> {
    const clean = [...new Set(queries.map((query) => query.trim()).filter(Boolean))];
    const lists: Chunk[][] = [];
    for (const query of clean) {
      if (mode !== 'semantic') lists.push(keyword.search(query, depth));
      if (mode !== 'keyword') lists.push(semanticSearch(chunks, await embed(query), depth));
    }
    return fuse(lists, limit);
  };
}
