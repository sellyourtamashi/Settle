import { useEffect, useMemo, useState } from 'react';
import ChatView from './components/ChatView';
import SettingsDialog from './components/SettingsDialog';
import SetupScreen from './components/SetupScreen';
import SourcePanel from './components/SourcePanel';
import SourcesView from './components/SourcesView';
import Sidebar from './components/Sidebar';
import { useChats } from './hooks/useChats';
import { useTheme } from './hooks/useTheme';
import type { Citation } from './lib/answer';
import { warmUp } from './lib/embedder';
import { createEngine, loadEngineKind, saveEngineKind, type EngineKind } from './lib/engine';
import { loadApiKey } from './lib/secrets';

export default function App() {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [citation, setCitation] = useState<Citation | null>(null);
  const [view, setView] = useState<'chat' | 'sources'>('chat');
  const { preference, setPreference } = useTheme();
  const [engineKind, setEngineKind] = useState<EngineKind | null>(loadEngineKind);
  const engine = useMemo(() => (engineKind ? createEngine(engineKind, apiKey) : null), [engineKind, apiKey]);
  const chats = useChats(engine);

  useEffect(() => {
    loadApiKey()
      .then(setApiKey)
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!engine) return;
    warmUp();
    engine.warm();
  }, [engine]);

  const chooseEngine = (kind: EngineKind) => {
    saveEngineKind(kind);
    setEngineKind(kind);
  };

  useEffect(() => {
    setCitation(null);
  }, [chats.activeId, view]);

  if (!loaded) return null;
  if (!engineKind) {
    return (
      <SetupScreen
        onDone={(kind, key) => {
          if (key) setApiKey(key);
          chooseEngine(kind);
        }}
      />
    );
  }

  return (
    <div className={`app${citation ? ' has-panel' : ''}`}>
      <Sidebar
        chats={chats.chats}
        activeId={chats.activeId}
        onSelect={(id) => {
          chats.setActiveId(id);
          setView('chat');
        }}
        onNew={() => {
          chats.setActiveId(null);
          setView('chat');
        }}
        onDelete={chats.deleteChat}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSources={() => setView('sources')}
        sourcesOpen={view === 'sources'}
      />
      {view === 'sources' ? (
        <SourcesView />
      ) : (
        <ChatView
          chat={chats.active}
          streaming={chats.streaming}
          onSend={chats.send}
          onStop={chats.stop}
          openCitation={citation}
          onCite={(next) => setCitation((current) => (current === next ? null : next))}
        />
      )}
      {citation && <SourcePanel citation={citation} onClose={() => setCitation(null)} />}
      {settingsOpen && (
        <SettingsDialog
          engine={engineKind}
          onEngine={chooseEngine}
          apiKey={apiKey}
          theme={preference}
          onTheme={setPreference}
          onKeyChange={setApiKey}
          onClearChats={chats.clearAll}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
