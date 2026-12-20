import { beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.fn();
vi.mock('./http', () => ({ request: (...args: unknown[]) => request(...args) }));

const { localStatus, parseLine, streamLocal } = await import('./ollama');

function body(lines: string[]) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(line));
      controller.close();
    },
  });
}

beforeEach(() => {
  request.mockReset();
});

describe('parseLine', () => {
  it('ignores blank and broken lines', () => {
    expect(parseLine('')).toBeNull();
    expect(parseLine('{"a":')).toBeNull();
    expect(parseLine('{"a":1}')).toEqual({ a: 1 });
  });
});

describe('localStatus', () => {
  it('is ready when the model is installed', async () => {
    request.mockResolvedValue(new Response(JSON.stringify({ models: [{ name: 'qwen3.5:9b' }] })));
    expect(await localStatus('qwen3.5:9b')).toBe('ready');
  });

  it('is missing when Ollama runs without the model', async () => {
    request.mockResolvedValue(new Response(JSON.stringify({ models: [{ name: 'llama3.2:latest' }] })));
    expect(await localStatus('qwen3.5:9b')).toBe('missing');
  });

  it('is offline when Ollama does not answer', async () => {
    request.mockImplementation(async () => {
      throw new TypeError('connection refused');
    });
    expect(await localStatus('qwen3.5:9b')).toBe('offline');
  });
});

describe('streamLocal', () => {
  it('yields content split across chunks', async () => {
    request.mockResolvedValue(
      new Response(
        body([
          '{"message":{"content":"Within "},"done":false}\n{"message":{"con',
          'tent":"30 days"},"done":false}\n',
          '{"message":{"content":""},"done":true}',
        ]),
      ),
    );
    const pieces: string[] = [];
    for await (const piece of streamLocal('m', [{ role: 'user', content: 'q' }])) pieces.push(piece);
    expect(pieces.join('')).toBe('Within 30 days');
    const init = request.mock.calls[0][1];
    expect(JSON.parse(init.body).think).toBe(false);
    expect(init.headers.Origin).toBe('');
  });

  it('explains when Ollama is closed', async () => {
    request.mockImplementation(async () => {
      throw new TypeError('connection refused');
    });
    const run = async () => {
      for await (const piece of streamLocal('m', [])) void piece;
    };
    await expect(run()).rejects.toThrow('Ollama is not running');
  });
});
