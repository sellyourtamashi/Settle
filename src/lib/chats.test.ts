import { describe, expect, it } from 'vitest';
import { periodOf, titleFrom } from './chats';

describe('titleFrom', () => {
  it('keeps short questions as they are', () => {
    expect(titleFrom('  How do I get a SIM card?  ')).toBe('How do I get a SIM card?');
  });

  it('shortens long questions', () => {
    const title = titleFrom('a'.repeat(80));
    expect(title.length).toBe(48);
    expect(title.endsWith('…')).toBe(true);
  });
});

describe('periodOf', () => {
  const now = new Date(2026, 11, 20, 15, 0).getTime();
  const hour = 3_600_000;

  it('groups chats by how recent they are', () => {
    expect(periodOf(now - hour, now)).toBe('Today');
    expect(periodOf(now - 20 * hour, now)).toBe('Yesterday');
    expect(periodOf(now - 4 * 24 * hour, now)).toBe('Previous 7 days');
    expect(periodOf(now - 30 * 24 * hour, now)).toBe('Older');
  });
});
