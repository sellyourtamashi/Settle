import { beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.fn();
vi.mock('./http', () => ({ request: (...args: unknown[]) => request(...args) }));

const { AiError, completeChat } = await import('./ai');

const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const busy = () => new Response(JSON.stringify({ error: { code: '1305', message: 'busy' } }), { status: 429 });
const modelOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string).model;

describe('completeChat retries', () => {
  beforeEach(() => {
    request.mockReset();
    vi.useFakeTimers();
  });

  it('retries a busy model and then succeeds', async () => {
    request.mockResolvedValueOnce(busy()).mockResolvedValueOnce(ok('hello'));
    const answer = completeChat('key', [{ role: 'user', content: 'hi' }]);
    await vi.runAllTimersAsync();
    expect(await answer).toBe('hello');
    expect(request.mock.calls.map(modelOf)).toEqual(['glm-4.7-flash', 'glm-4.7-flash']);
  });

  it('falls back to the second free model', async () => {
    request
      .mockResolvedValueOnce(busy())
      .mockResolvedValueOnce(busy())
      .mockResolvedValueOnce(busy())
      .mockResolvedValueOnce(ok('from fallback'));
    const answer = completeChat('key', [{ role: 'user', content: 'hi' }]);
    await vi.runAllTimersAsync();
    expect(await answer).toBe('from fallback');
    expect(modelOf(request.mock.calls[3])).toBe('glm-4.5-flash');
  });

  it('reports the key problem without retrying', async () => {
    request.mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'bad key' } }), { status: 401 }));
    await expect(completeChat('key', [{ role: 'user', content: 'hi' }])).rejects.toMatchObject({ kind: 'key' });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('includes what Zhipu said when every model is busy', async () => {
    request.mockImplementation(async () => busy());
    const answer = completeChat('key', [{ role: 'user', content: 'hi' }]).catch((error) => error);
    await vi.runAllTimersAsync();
    const error = await answer;
    expect(error).toBeInstanceOf(AiError);
    expect(error.message).toContain('busy (code 1305)');
    expect(request).toHaveBeenCalledTimes(6);
  });
});
