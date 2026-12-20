import { describe, expect, it } from 'vitest';
import { citedNumbers, citedSources, linkCitations, type Citation } from './answer';

describe('citations', () => {
  const citations: Citation[] = [1, 2, 3].map((n) => ({
    n,
    source: 'a',
    title: 'Guide',
    publisher: 'NIA',
    scope: 'All of China',
    url: null,
    checked: '2026-12-20',
    text: 'text',
  }));

  it('finds single and grouped markers', () => {
    expect(citedNumbers('Apply within 30 days [1]. Bring a photo [2, 3].')).toEqual([1, 2, 3]);
  });

  it('turns markers into links and leaves real links alone', () => {
    expect(linkCitations('Fee [1][2]. See [the guide](https://x.cn).', [1, 2])).toBe(
      'Fee [1](#cite-1)[2](#cite-2). See [the guide](https://x.cn).',
    );
  });

  it('ignores numbers that are not passages', () => {
    expect(linkCitations('Article [9] says', [1, 2])).toBe('Article [9] says');
  });

  it('lists each cited document once', () => {
    expect(citedSources('A [1]. B [3].', citations)).toHaveLength(1);
  });
});

describe('toCitations', () => {
  it('puts national and Nanning passages first', async () => {
    const { toCitations, formatPassages } = await import('./answer');
    const source = (id: string, scope: string) => ({
      id,
      title: id,
      publisher: 'p',
      scope,
      url: null,
      topics: [],
      checked: '',
    });
    const sources = new Map([
      ['sh', source('sh', 'Shanghai')],
      ['nia', source('nia', 'All of China')],
    ]);
    const chunk = (id: string) => ({ id: `${id}#0`, source: id, text: 't', vector: new Float32Array() });
    const citations = toCitations([chunk('sh'), chunk('nia')], sources);
    expect(citations.map((citation) => citation.source)).toEqual(['nia', 'sh']);
    expect(formatPassages(citations)).toContain('[2] (Shanghai only)');
  });
});
