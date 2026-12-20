import { AiError, type ChatTurn } from './ai';
import { request } from './http';

export const OLLAMA_URL = 'http://127.0.0.1:11434';
export const DEFAULT_MODEL = 'qwen3.5:9b';
export const OLLAMA_DOWNLOAD = 'https://ollama.com/download';

const NO_ORIGIN = { Origin: '' };

export type LocalStatus = 'offline' | 'missing' | 'ready';

export interface PullProgress {
  status: string;
  completed?: number;
  total?: number;
}

function sameModel(installed: string, wanted: string): boolean {
  const tag = (name: string) => (name.includes(':') ? name : `${name}:latest`);
  return tag(installed) === tag(wanted);
}

export async function localStatus(model: string): Promise<LocalStatus> {
  try {
    const response = await request(`${OLLAMA_URL}/api/tags`, { method: 'GET', headers: NO_ORIGIN });
    if (!response.ok) return 'offline';
    const data = (await response.json()) as { models?: { name: string }[] };
    return data.models?.some((item) => sameModel(item.name, model)) ? 'ready' : 'missing';
  } catch {
    return 'offline';
  }
}

export function parseLine<T>(line: string): T | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

async function* lines<T>(response: Response): AsyncGenerator<T> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      const parsed = parseLine<T>(part);
      if (parsed) yield parsed;
    }
  }
  const last = parseLine<T>(buffer);
  if (last) yield last;
}

async function post(path: string, body: object, signal?: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await request(`${OLLAMA_URL}${path}`, {
      method: 'POST',
      headers: { ...NO_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AiError('network', 'Ollama is not running. Open Ollama and try again.');
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const message = parseLine<{ error?: string }>(detail)?.error ?? `status ${response.status}`;
    throw new AiError('server', `Ollama returned an error: ${message}`);
  }
  return response;
}

export async function* streamLocal(model: string, messages: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string> {
  const response = await post(
    '/api/chat',
    { model, messages, stream: true, think: false, keep_alive: '30m', options: { num_ctx: 4096, temperature: 0.2 } },
    signal,
  );
  for await (const event of lines<{ message?: { content?: string }; error?: string }>(response)) {
    if (event.error) throw new AiError('server', `Ollama returned an error: ${event.error}`);
    if (event.message?.content) yield event.message.content;
  }
}

export async function* pullModel(model: string, signal?: AbortSignal): AsyncGenerator<PullProgress> {
  const response = await post('/api/pull', { model, stream: true }, signal);
  for await (const event of lines<PullProgress & { error?: string }>(response)) {
    if (event.error) throw new AiError('server', event.error);
    yield event;
  }
}

export async function preload(model: string): Promise<void> {
  await post('/api/generate', { model, keep_alive: '30m' }).catch(() => undefined);
}
