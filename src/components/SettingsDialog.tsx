import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { EngineKind } from '../lib/engine';
import { ThemePreference } from '../hooks/useTheme';
import LocalSetup from './LocalSetup';
import ZhipuKeyForm from './ZhipuKeyForm';

interface Props {
  engine: EngineKind;
  onEngine: (kind: EngineKind) => void;
  apiKey: string | null;
  theme: ThemePreference;
  onTheme: (theme: ThemePreference) => void;
  onKeyChange: (key: string) => void;
  onClearChats: () => void;
  onClose: () => void;
}

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const ENGINES: { value: EngineKind; label: string }[] = [
  { value: 'local', label: 'This computer' },
  { value: 'zhipu', label: 'Zhipu' },
];

export default function SettingsDialog({
  engine,
  onEngine,
  apiKey,
  theme,
  onTheme,
  onKeyChange,
  onClearChats,
  onClose,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [localReady, setLocalReady] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="dialog-header">
          <h2 id="settings-title">Settings</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={18} strokeWidth={1.5} />
          </button>
        </header>

        <section className="setting">
          <div className="setting-text">
            <h3>Answers are written</h3>
            <p>{engine === 'local' ? 'Offline, on your graphics card' : 'Online by Zhipu GLM'}</p>
          </div>
          <div className="segmented" role="radiogroup" aria-label="Answers are written">
            {ENGINES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={engine === option.value}
                className={engine === option.value ? 'is-selected' : ''}
                onClick={() => onEngine(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>
        {engine === 'local' && (
          <div className="setting-detail">
            <LocalSetup onReady={setLocalReady} />
            {!localReady && <p className="setting-hint">Until the model is ready, questions will not get answers</p>}
          </div>
        )}
        {engine === 'zhipu' && (
          <>
            {apiKey && !editing ? (
              <section className="setting">
                <div className="setting-text">
                  <h3>Zhipu API key</h3>
                  <p className="mono">{`••••••••${apiKey.slice(-4)}`}</p>
                </div>
                <button type="button" className="button-secondary" onClick={() => setEditing(true)}>
                  Replace
                </button>
              </section>
            ) : (
              <ZhipuKeyForm
                onSaved={(key) => {
                  onKeyChange(key);
                  setEditing(false);
                }}
                onCancel={apiKey ? () => setEditing(false) : undefined}
              />
            )}
          </>
        )}

        <section className="setting">
          <div className="setting-text">
            <h3>Appearance</h3>
          </div>
          <div className="segmented" role="radiogroup" aria-label="Appearance">
            {THEMES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={theme === option.value}
                className={theme === option.value ? 'is-selected' : ''}
                onClick={() => onTheme(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section className="setting">
          <div className="setting-text">
            <h3>Chat history</h3>
            <p>Stored only on this computer</p>
          </div>
          {confirmClear ? (
            <div className="setting-actions">
              <button type="button" className="button-secondary" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="button-danger"
                onClick={() => {
                  onClearChats();
                  setConfirmClear(false);
                }}
              >
                Delete all
              </button>
            </div>
          ) : (
            <button type="button" className="button-secondary" onClick={() => setConfirmClear(true)}>
              Delete all chats
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
