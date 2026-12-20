import { embedQuery } from './embedder';
import { loadKnowledge } from './knowledge';
import { APP_SEARCH_MODE, createSearcher, type Chunk } from './search';
import { toCitations, type Citation } from './answer';

let searcher: ReturnType<typeof createSearcher> | null = null;

export async function retrieve(queries: string[], limit = 6): Promise<Citation[]> {
  if (!queries.length) return [];
  const knowledge = await loadKnowledge();
  searcher ??= createSearcher(knowledge.chunks, embedQuery);
  let chunks: Chunk[];
  try {
    chunks = await searcher(queries, APP_SEARCH_MODE, limit);
  } catch {
    chunks = await searcher(queries, 'keyword', limit);
  }
  return toCitations(chunks, knowledge.sources);
}
