import { describe, expect, it } from 'vitest';
import { parseEvent } from './ai';

describe('parseEvent', () => {
  it('reads the text of a streamed chunk', () => {
    expect(parseEvent('data: {"choices":[{"delta":{"content":"Hello"}}]}')).toBe('Hello');
  });

  it('ignores the end marker, empty lines and other fields', () => {
    expect(parseEvent('data: [DONE]')).toBeNull();
    expect(parseEvent('')).toBeNull();
    expect(parseEvent(': keep-alive')).toBeNull();
    expect(parseEvent('data: {"choices":[{"delta":{"reasoning_content":"..."}}]}')).toBeNull();
  });

  it('survives malformed JSON', () => {
    expect(parseEvent('data: {"choices":')).toBeNull();
  });
});
