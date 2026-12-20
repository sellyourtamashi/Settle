import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { citedSources, linkCitations, type Citation } from '../lib/answer';
import { Message } from '../lib/chats';
import { openExternal } from '../lib/links';

interface Props {
  message: Message;
  pending: boolean;
  openCitation: Citation | null;
  onCite: (citation: Citation) => void;
}

export default function MessageView({ message, pending, openCitation, onCite }: Props) {
  if (message.role === 'user') {
    return (
      <div className="message message-user">
        <div className="bubble" dir="auto">
          {message.content}
        </div>
      </div>
    );
  }

  const citations = message.citations ?? [];
  const byNumber = new Map(citations.map((citation) => [citation.n, citation]));
  const sources = pending ? [] : citedSources(message.content, citations);
  const isOpen = (citation: Citation) => openCitation === citation;

  const components: Components = {
    a: ({ href, children }) => {
      const citation = href?.startsWith('#cite-') ? byNumber.get(Number(href.slice(6))) : undefined;
      if (citation) {
        return (
          <button
            type="button"
            className={`cite${isOpen(citation) ? ' is-open' : ''}`}
            onClick={() => onCite(citation)}
            aria-label={`Source ${citation.n}: ${citation.title}`}
          >
            {citation.n}
          </button>
        );
      }
      return (
        <a
          href={href}
          onClick={(event) => {
            event.preventDefault();
            if (href) openExternal(href);
          }}
        >
          {children}
        </a>
      );
    },
  };

  return (
    <div className="message message-assistant">
      {message.status === 'searching' && (
        <p className="status">
          <span className="thinking" />
          Searching official documents
        </p>
      )}
      {message.content && (
        <div className="prose" dir="auto">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
            {linkCitations(
              message.content,
              citations.map((citation) => citation.n),
            )}
          </ReactMarkdown>
        </div>
      )}
      {pending && !message.status && !message.content && <span className="thinking" aria-label="Writing answer" />}
      {message.error && <p className="message-error">{message.error}</p>}
      {sources.length > 0 && (
        <div className="sources">
          {sources.map((citation) => (
            <button
              key={citation.source}
              type="button"
              className={`source-chip${isOpen(citation) ? ' is-open' : ''}`}
              onClick={() => onCite(citation)}
            >
              <span className="cite" aria-hidden="true">
                {citation.n}
              </span>
              <span className="source-chip-title">{citation.title}</span>
              <span className="source-chip-publisher">{citation.publisher}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
