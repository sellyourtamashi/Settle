import { ExternalLink, X } from 'lucide-react';
import { useEffect } from 'react';
import type { Citation } from '../lib/answer';
import { openExternal } from '../lib/links';

interface Props {
  citation: Citation;
  onClose: () => void;
}

export default function SourcePanel({ citation, onClose }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside className="source-panel" aria-label="Source">
      <header className="source-panel-top">
        <span className="cite is-static">{citation.n}</span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close source">
          <X size={18} strokeWidth={1.5} />
        </button>
      </header>
      <div className="source-panel-body">
        <h2 className="source-title" dir="auto">
          {citation.title}
        </h2>
        <p className="source-meta">
          {citation.publisher}
          {citation.scope && citation.scope !== 'All of China' && ` · applies to ${citation.scope}`}
        </p>
        {citation.checked && <p className="source-meta mono">Checked {citation.checked}</p>}
        <blockquote className="source-passage" dir="auto">
          {citation.text}
        </blockquote>
        {citation.url && (
          <button type="button" className="button-secondary source-open" onClick={() => openExternal(citation.url!)}>
            Open original
            <ExternalLink size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>
    </aside>
  );
}
