import type { Chunk, KnowledgeSource } from './search';
import { decodeVector } from './text';

export type KnowledgeIndex = {
  model: string;
  builtAt: string;
  sources: KnowledgeSource[];
  chunks: { id: string; source: string; text: string; vector: string }[];
};

export type Knowledge = {
  builtAt: string;
  sources: Map<string, KnowledgeSource>;
  chunks: Chunk[];
};

export function readKnowledge(index: KnowledgeIndex): Knowledge {
  return {
    builtAt: index.builtAt,
    sources: new Map(index.sources.map((source) => [source.id, source])),
    chunks: index.chunks.map((chunk) => ({ ...chunk, vector: decodeVector(chunk.vector) })),
  };
}

let cached: Promise<Knowledge> | null = null;

export function loadKnowledge(): Promise<Knowledge> {
  cached ??= fetch('/knowledge/index.json')
    .then((response) => {
      if (!response.ok) throw new Error('The knowledge base is missing. Run npm run knowledge.');
      return response.json() as Promise<KnowledgeIndex>;
    })
    .then(readKnowledge)
    .catch((error) => {
      cached = null;
      throw error;
    });
  return cached;
}
