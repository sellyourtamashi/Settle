import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { embedQuery } from '../lib/embedder';
import { loadKnowledge, type Knowledge } from '../lib/knowledge';
import { openExternal } from '../lib/links';
import type { KnowledgeSource } from '../lib/search';

const SCOPE_ORDER = ['All of China', 'Nanning'];

type ModelState = { state: 'loading' } | { state: 'ready' } | { state: 'failed'; message: string };

function groupByScope(sources: KnowledgeSource[]) {
  const groups = new Map<string, KnowledgeSource[]>();
  for (const source of sources) {
    const scope = source.scope ?? 'All of China';
    groups.set(scope, [...(groups.get(scope) ?? []), source]);
  }
  const rank = (scope: string) => {
    const index = SCOPE_ORDER.indexOf(scope);
    return index === -1 ? SCOPE_ORDER.length : index;
  };
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
}

export default function SourcesView() {
  const [knowledge, setKnowledge] = useState<Knowledge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<ModelState>({ state: 'loading' });

  useEffect(() => {
    loadKnowledge()
      .then(setKnowledge)
      .catch((reason: Error) => setError(reason.message));
    embedQuery('status')
      .then(() => setModel({ state: 'ready' }))
      .catch((reason: Error) => setModel({ state: 'failed', message: reason.message }));
  }, []);

  const sources = knowledge ? [...knowledge.sources.values()] : [];

  return (
    <main className="main">
      <div className="thread">
        <div className="page">
          <h1 className="page-title">Sources</h1>
          <p className="page-sub">
            Settle answers only from these documents.
            {knowledge && (
              <>
                {' '}
                {sources.length} documents, {knowledge.chunks.length} passages, updated{' '}
                <span className="mono">{knowledge.builtAt}</span>
              </>
            )}
          </p>
          <p className="page-status">
            {model.state === 'loading' && 'Loading the search model'}
            {model.state === 'ready' && 'Search by meaning is on'}
            {model.state === 'failed' && (
              <span title={model.message}>
                Keyword search only. The search model could not load, run npm run knowledge to download it
              </span>
            )}
          </p>

          {error && <p className="message-error">{error}</p>}

          {groupByScope(sources).map(([scope, items]) => (
            <section key={scope} className="source-group">
              <h2 className="group-label">{scope}</h2>
              {items.map((source) => (
                <div key={source.id} className="source-row">
                  <div className="source-row-text">
                    <span className="source-row-title" dir="auto">
                      {source.title}
                    </span>
                    <span className="source-row-meta">
                      {source.publisher}
                      {source.passages !== undefined && <span className="mono"> · {source.passages} passages</span>}
                      <span className="mono"> · checked {source.checked}</span>
                    </span>
                  </div>
                  {source.url && (
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => openExternal(source.url!)}
                      aria-label={`Open ${source.title}`}
                      title="Open original"
                    >
                      <ExternalLink size={16} strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
