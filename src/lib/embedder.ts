import type { Embed } from './search';

type Reply = { id: number; vector?: Float32Array; error?: string };

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (vector: Float32Array) => void; reject: (error: Error) => void }>();

function start(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/embed.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<Reply>) => {
    const { id, vector, error } = event.data;
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (vector) request.resolve(vector);
    else request.reject(new Error(error ?? 'Embedding failed'));
  };
  return worker;
}

export const embedQuery: Embed = (text) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    start().postMessage({ id, text: `query: ${text}` });
  });

export function warmUp() {
  embedQuery('warm up').catch(() => undefined);
}
