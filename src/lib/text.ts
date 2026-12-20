const WORD = /[a-z0-9\u00c0-\u024f]+|[\u0600-\u06ff]+|[\u3400-\u9fff\uf900-\ufaff]+/g;
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;
const STOPWORDS = new Set(
  'a an and are as at be by can do does for from has have how i if in is it my of on or should that the their there this to was what when where which who will with you your'.split(
    ' ',
  ),
);

function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  for (const match of text.toLowerCase().matchAll(WORD)) {
    const word = match[0];
    if (CJK.test(word[0])) {
      if (word.length === 1) tokens.push(word);
      for (let i = 0; i < word.length - 1; i += 1) tokens.push(word.slice(i, i + 2));
    } else if (word.length > 1 && !STOPWORDS.has(word)) {
      tokens.push(stem(word));
    }
  }
  return tokens;
}

export function normalizeText(raw: string): string {
  return raw
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\[(photo|image|图)[^\]]*\]/gi, '')
    .replace(/\r/g, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sentences(paragraph: string): string[] {
  return paragraph.match(/[^.!?。！？]+[.!?。！？]*\s*/g) ?? [paragraph];
}

export function chunkText(text: string, size = 900, overlap = 200): string[] {
  const pieces: string[] = [];
  for (const paragraph of normalizeText(text).split(/\n+/)) {
    if (!paragraph) continue;
    if (paragraph.length <= size) pieces.push(paragraph);
    else {
      let current = '';
      for (const sentence of sentences(paragraph)) {
        if (current && current.length + sentence.length > size) {
          pieces.push(current.trim());
          current = '';
        }
        current += sentence;
      }
      if (current.trim()) pieces.push(current.trim());
    }
  }

  const chunks: string[] = [];
  let current: string[] = [];
  let length = 0;
  for (const piece of pieces) {
    if (length > 0 && length + piece.length > size) {
      chunks.push(current.join('\n'));
      const last = current[current.length - 1];
      current = last.length <= overlap ? [last] : [];
      length = current.reduce((sum, item) => sum + item.length + 1, 0);
    }
    current.push(piece);
    length += piece.length + 1;
  }
  if (current.length) chunks.push(current.join('\n'));
  return chunks.filter((chunk) => chunk.length >= 40);
}

export function encodeVector(vector: ArrayLike<number>): string {
  const bytes = new Int8Array(vector.length);
  for (let i = 0; i < vector.length; i += 1) bytes[i] = Math.max(-127, Math.min(127, Math.round(vector[i] * 127)));
  let binary = '';
  const view = new Uint8Array(bytes.buffer);
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary);
}

export function decodeVector(encoded: string): Float32Array {
  const binary = atob(encoded);
  const bytes = new Int8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = (binary.charCodeAt(i) << 24) >> 24;
  const vector = new Float32Array(bytes.length);
  let norm = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    vector[i] = bytes[i] / 127;
    norm += vector[i] * vector[i];
  }
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < vector.length; i += 1) vector[i] /= norm;
  return vector;
}
