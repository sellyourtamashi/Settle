import { streamChat, type ChatTurn } from './ai';
import { DEFAULT_MODEL, preload, streamLocal } from './ollama';

export type EngineKind = 'local' | 'zhipu';

export interface Engine {
  kind: EngineKind;
  label: string;
  stream: (messages: ChatTurn[], signal: AbortSignal) => AsyncGenerator<string>;
  warm: () => void;
}

const KIND_KEY = 'settle.engine';
const MODEL_KEY = 'settle.localModel';

export function loadEngineKind(): EngineKind | null {
  const value = localStorage.getItem(KIND_KEY);
  return value === 'local' || value === 'zhipu' ? value : null;
}

export function saveEngineKind(kind: EngineKind): void {
  localStorage.setItem(KIND_KEY, kind);
}

export function localModel(): string {
  return localStorage.getItem(MODEL_KEY) || DEFAULT_MODEL;
}

export function createEngine(kind: EngineKind, apiKey: string | null): Engine | null {
  if (kind === 'local') {
    const model = localModel();
    return {
      kind,
      label: model,
      stream: (messages, signal) => streamLocal(model, messages, signal),
      warm: () => void preload(model),
    };
  }
  if (!apiKey) return null;
  return {
    kind,
    label: 'Zhipu GLM',
    stream: (messages, signal) => streamChat(apiKey, messages, signal),
    warm: () => undefined,
  };
}
