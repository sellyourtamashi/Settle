import { BookOpen, Settings, SquarePen, Trash2 } from 'lucide-react';
import { Chat, Period, periodOf } from '../lib/chats';

const PERIODS: Period[] = ['Today', 'Yesterday', 'Previous 7 days', 'Older'];

interface Props {
  chats: Chat[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenSettings: () => void;
  onOpenSources: () => void;
  sourcesOpen: boolean;
}

export default function Sidebar({
  chats,
  activeId,
  onSelect,
  onNew,
  onDelete,
  onOpenSettings,
  onOpenSources,
  sourcesOpen,
}: Props) {
  const groups = PERIODS.map((period) => ({
    period,
    chats: chats.filter((chat) => periodOf(chat.updatedAt) === period),
  })).filter((group) => group.chats.length > 0);

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <span className="wordmark">Settle</span>
        <button className="icon-button" type="button" aria-label="New chat" title="New chat" onClick={onNew}>
          <SquarePen size={18} strokeWidth={1.5} />
        </button>
      </div>

      <nav className="chat-list" aria-label="Chats">
        {groups.map((group) => (
          <section key={group.period} className="chat-group">
            <h2 className="group-label">{group.period}</h2>
            {group.chats.map((chat) => (
              <div key={chat.id} className={`chat-row${chat.id === activeId && !sourcesOpen ? ' is-active' : ''}`}>
                <button
                  type="button"
                  className="chat-row-title"
                  dir="auto"
                  onClick={() => onSelect(chat.id)}
                  title={chat.title}
                >
                  {chat.title}
                </button>
                <button
                  type="button"
                  className="chat-row-delete"
                  aria-label={`Delete ${chat.title}`}
                  onClick={() => onDelete(chat.id)}
                >
                  <Trash2 size={16} strokeWidth={1.5} />
                </button>
              </div>
            ))}
          </section>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button type="button" className={`nav-row${sourcesOpen ? ' is-active' : ''}`} onClick={onOpenSources}>
          <BookOpen size={18} strokeWidth={1.5} />
          Sources
        </button>
        <button type="button" className="nav-row" onClick={onOpenSettings}>
          <Settings size={18} strokeWidth={1.5} />
          Settings
        </button>
      </div>
    </aside>
  );
}
