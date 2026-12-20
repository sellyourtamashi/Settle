import { describe, expect, it } from 'vitest';
import { chunkText, decodeVector, encodeVector, tokenize } from './text';

describe('tokenize', () => {
  it('drops stopwords and folds plurals', () => {
    expect(tokenize('What are the documents for permits?')).toEqual(['document', 'permit']);
  });

  it('splits Chinese into overlapping pairs', () => {
    expect(tokenize('居留许可')).toEqual(['居留', '留许', '许可']);
  });

  it('handles mixed text', () => {
    expect(tokenize('CSC 奖学金 stipend')).toEqual(['csc', '奖学', '学金', 'stipend']);
  });
});

describe('chunkText', () => {
  it('keeps short documents whole', () => {
    const text = 'Students must apply for a residence permit within 30 days of arrival.';
    expect(chunkText(text)).toEqual([text]);
  });

  it('splits long documents near the size limit', () => {
    const paragraph = 'Bring your passport, photo and admission notice to the office. '.repeat(10);
    const chunks = chunkText(Array(6).fill(paragraph).join('\n\n'), 900);
    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(1300);
  });

  it('drops scraps', () => {
    expect(chunkText('Home\n\nMenu')).toEqual([]);
  });
});

describe('vectors', () => {
  it('survive encoding', () => {
    const vector = new Float32Array([0.6, -0.8, 0]);
    const decoded = decodeVector(encodeVector(vector));
    expect(decoded[0]).toBeCloseTo(0.6, 2);
    expect(decoded[1]).toBeCloseTo(-0.8, 2);
  });
});

describe('normalizeText', () => {
  it('removes photo credits and zero-width spaces', async () => {
    const { normalizeText } = await import('./text');
    expect(normalizeText('\u200b[Photo/IC]\nApply within 30 days. [Photo/National Immigration Administration]')).toBe(
      'Apply within 30 days.',
    );
  });
});
