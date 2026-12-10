// Akkhor Daily — SERVER-ONLY puzzle resolution.
// This module imports the word bank, so it must never be imported by client
// code: anything it touches ships in the client bundle and would leak the
// answers. Only src/server/* imports from here. The client receives just
// the public puzzle (clue + shuffled tiles) via /api/init.

import { WORDS } from './words.ts';
import type { WordEntry } from './words.ts';
import {
  dayDateLabel,
  seededShuffle,
} from './game.ts';
import type { PublicWord } from './game.ts';

/** Index access that throws instead of returning undefined. */
const at = <T>(items: readonly T[], i: number): T => {
  const value = items[i];
  if (value === undefined) throw new Error(`index out of range: ${i}`);
  return value;
};

export const getWordForDay = (day: number): WordEntry =>
  at(WORDS, ((day % WORDS.length) + WORDS.length) % WORDS.length);

export type Puzzle = {
  day: number;
  dateLabel: string;
  word: PublicWord;
  shuffled: string[];
};

/** Public puzzle for a day: everything the client may see before playing. */
export const getPuzzleForDay = (day: number): Puzzle => {
  const entry = getWordForDay(day);
  // Seed mixes the day with the word index so the shuffle differs even if
  // the bank ever repeats sooner than expected.
  const shuffled = seededShuffle(entry.graphemes, day * 7919 + 13);
  return {
    day,
    dateLabel: dayDateLabel(day),
    word: {
      category: entry.category,
      clueEn: entry.clueEn,
      meaningEn: entry.meaningEn,
      meaningBn: entry.meaningBn,
      transliteration: entry.transliteration,
      difficulty: entry.difficulty,
      graphemeCount: entry.graphemes.length,
    },
    shuffled,
  };
};

/** Reveal data — only sent after a day is finished (solved or failed). */
export const getRevealForDay = (day: number): WordEntry => getWordForDay(day);
