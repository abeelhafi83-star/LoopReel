import type { CaptionWord } from '../src/types/renderManifest.ts';

export interface CaptionPhrase {
  words: CaptionWord[];
  startSec: number;
  endSec: number;
}

/**
 * Groups timed words into readable whole-phrase chunks of 3–5 words,
 * breaking naturally on punctuation and merging trailing 1–2 word orphans.
 */
export function groupWordsIntoPhrases(words: CaptionWord[]): CaptionPhrase[] {
  if (!Array.isArray(words) || words.length === 0) return [];

  const chunks: CaptionWord[][] = [];
  let current: CaptionWord[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    current.push(w);

    const endsSentenceOrClause = /[.!?;:—–,]$/.test((w.word || '').trim());
    const remaining = words.length - 1 - i;

    if (
      current.length >= 5 ||
      (current.length >= 3 && endsSentenceOrClause) ||
      (current.length === 4 && remaining >= 3)
    ) {
      chunks.push(current);
      current = [];
    }
  }

  if (current.length > 0) {
    // Merge isolated 1-2 word trailing fragments into the previous phrase (keeping readable 3-5 word chunks)
    if (current.length <= 2 && chunks.length > 0) {
      const prev = chunks[chunks.length - 1];
      if (prev.length + current.length <= 5) {
        prev.push(...current);
      } else {
        // Rebalance so both trailing chunks have >= 3 words instead of leaving a 1-2 word orphan
        const combined = [...prev, ...current];
        const splitAt = Math.ceil(combined.length / 2);
        chunks[chunks.length - 1] = combined.slice(0, splitAt);
        chunks.push(combined.slice(splitAt));
      }
    } else {
      chunks.push(current);
    }
  }

  return chunks.map((chunk) => ({
    words: chunk,
    startSec: chunk[0].startSec,
    endSec: chunk[chunk.length - 1].endSec,
  }));
}
