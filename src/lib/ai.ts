import { request } from './http';

export const PROVIDER = {
  name: 'Zhipu',
  baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
  chatModels: ['glm-4.7-flash', 'glm-4.5-flash'],
  signupUrl: 'https://open.bigmodel.cn',
};

export type Role = 'system' | 'user' | 'assistant';

export interface ChatTurn {
  role: Role;
  content: string;
}

export class AiError extends Error {
  constructor(
    public kind: 'key' | 'network' | 'limit' | 'server',
    message: string,
  ) {
    super(message);
  }
}

const RETRY_DELAYS = [1500, 4000];

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

async function describe(response: Response): Promise<string> {
  try {
    const data = await response.json();
    const error = data.error ?? data;
    const code = error.code ? ` (code ${error.code})` : '';
    return error.message ? `${error.message}${code}` : '';
  } catch {
    return '';
  }
}

async function errorFor(response: Response): Promise<AiError> {
  const detail = await describe(response);
  const suffix = detail ? ` Zhipu said: ${detail}` : '';
  if (response.status === 401 || response.status === 403) {
    return new AiError('key', `The API key was rejected. Check it in Settings.${suffix}`);
  }
  if (response.status === 429) {
    return new AiError('limit', `Zhipu's free models are busy right now. Try again in a minute.${suffix}`);
  }
  return new AiError('server', `Zhipu returned an error (${response.status}).${suffix}`);
}

async function send(apiKey: string, body: object, signal?: AbortSignal): Promise<Response> {
  try {
    return await request(`${PROVIDER.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AiError('network', 'Could not reach Zhipu. Check your internet connection.');
  }
}

async function post(apiKey: string, body: object, signal?: AbortSignal): Promise<Response> {
  let last: Response | null = null;
  for (const model of PROVIDER.chatModels) {
    for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt += 1) {
      const response = await send(apiKey, { ...body, model }, signal);
      if (response.ok) return response;
      if (response.status !== 429) throw await errorFor(response);
      last = response;
      if (attempt < RETRY_DELAYS.length) await wait(RETRY_DELAYS[attempt], signal);
    }
  }
  throw await errorFor(last as Response);
}

export async function* streamChat(apiKey: string, messages: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string> {
  const response = await post(apiKey, { messages, stream: true, thinking: { type: 'disabled' } }, signal);
  if (!response.body) throw new AiError('server', 'Zhipu sent an empty response.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const text = parseEvent(line);
      if (text) yield text;
    }
  }
  const last = parseEvent(buffer);
  if (last) yield last;
}

export function parseEvent(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === '[DONE]') return null;
  try {
    const parsed = JSON.parse(payload);
    return parsed.choices?.[0]?.delta?.content || null;
  } catch {
    return null;
  }
}

export async function completeChat(apiKey: string, messages: ChatTurn[], signal?: AbortSignal): Promise<string> {
  const response = await post(apiKey, { messages, thinking: { type: 'disabled' } }, signal);
  const data = await response.json();
  return data.choices?.[0]?.message?.content ?? '';
}

export async function verifyKey(apiKey: string): Promise<void> {
  await completeChat(apiKey, [{ role: 'user', content: 'ping' }]);
}
