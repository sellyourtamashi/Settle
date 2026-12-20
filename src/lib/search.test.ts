import { describe, expect, it } from 'vitest';
import { createSearcher, fuse, KeywordIndex, semanticSearch, type Chunk } from './search';

function chunk(id: string, text: string, vector: number[]): Chunk {
  const length = Math.hypot(...vector) || 1;
  return { id, source: id.split('#')[0], text, vector: new Float32Array(vector.map((value) => value / length)) };
}

const chunks = [
  chunk(
    'permit#0',
    'Apply for a residence permit at the Exit-Entry Administration within 30 days of arrival.',
    [1, 0, 0],
  ),
  chunk('bank#0', 'Foreign students can open a bank account with a passport and a phone number.', [0, 1, 0]),
  chunk('csc#0', 'The CSC scholarship pays a monthly stipend of CNY 3,000 for master students.', [0, 0, 1]),
  chunk('zh#0', '外国留学生应在入境后30日内申请居留许可。', [0.9, 0, 0.1]),
];

const vectors: Record<string, number[]> = {
  'how long do I have to get my residence permit': [1, 0, 0],
  'money each month from my scholarship': [0, 0.1, 1],
  居留许可: [0.95, 0, 0.05],
};

const embed = async (text: string) => {
  const vector = vectors[text] ?? [0.3, 0.3, 0.3];
  const length = Math.hypot(...vector);
  return new Float32Array(vector.map((value) => value / length));
};

describe('KeywordIndex', () => {
  it('ranks the passage that shares rare words first', () => {
    expect(new KeywordIndex(chunks).search('bank account passport', 3)[0].id).toBe('bank#0');
  });

  it('matches Chinese without spaces', () => {
    expect(new KeywordIndex(chunks).search('居留许可', 3)[0].id).toBe('zh#0');
  });

  it('returns nothing for unrelated words', () => {
    expect(new KeywordIndex(chunks).search('volcano', 3)).toEqual([]);
  });
});

describe('semanticSearch', () => {
  it('orders by meaning', async () => {
    const results = semanticSearch(chunks, await embed('money each month from my scholarship'), 2);
    expect(results[0].id).toBe('csc#0');
  });
});

describe('fuse', () => {
  it('favours passages found by both lists', () => {
    const [a, b, c] = chunks;
    expect(
      fuse(
        [
          [a, b],
          [c, b],
        ],
        3,
      )[0].id,
    ).toBe('bank#0');
  });
});

describe('createSearcher', () => {
  it('finds the answer when the words differ', async () => {
    const search = createSearcher(chunks, embed);
    const results = await search(['money each month from my scholarship'], 'hybrid', 2);
    expect(results[0].id).toBe('csc#0');
  });

  it('merges English and Chinese rewrites', async () => {
    const search = createSearcher(chunks, embed);
    const results = await search(['how long do I have to get my residence permit', '居留许可'], 'hybrid', 2);
    expect(results.map((result) => result.id).sort()).toEqual(['permit#0', 'zh#0']);
  });

  it('keyword mode never calls the model', async () => {
    let calls = 0;
    const search = createSearcher(chunks, async (text) => {
      calls += 1;
      return embed(text);
    });
    await search(['bank account'], 'keyword');
    expect(calls).toBe(0);
  });
});
