import { useEffect, useRef } from 'react';
import type { Citation } from '../lib/answer';
import { Chat } from '../lib/chats';
import Composer from './Composer';
import EmptyState from './EmptyState';
import MessageView from './MessageView';

interface Props {
  chat: Chat | null;
  streaming: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  openCitation: Citation | null;
  onCite: (citation: Citation) => void;
}

export default function ChatView({ chat, streaming, onSend, onStop, openCitation, onCite }: Props) {
  const end = useRef<HTMLDivElement>(null);
  const lastContent = chat?.messages.at(-1)?.content;

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [chat?.id, chat?.messages.length, lastContent]);

  return (
    <main className="main">
      <div className="thread">
        {chat ? (
          <div className="thread-inner">
            {chat.messages.map((message, index) => (
              <MessageView
                key={message.id}
                message={message}
                pending={streaming && index === chat.messages.length - 1}
                openCitation={openCitation}
                onCite={onCite}
              />
            ))}
            <div ref={end} />
          </div>
        ) : (
          <EmptyState onPick={onSend}>
            <Composer streaming={streaming} onSend={onSend} onStop={onStop} />
          </EmptyState>
        )}
      </div>
      {chat && (
        <div className="composer-area">
          <Composer streaming={streaming} onSend={onSend} onStop={onStop} />
        </div>
      )}
      <p className="composer-note">Answers can be wrong. Check important details with your international office.</p>
    </main>
  );
}
