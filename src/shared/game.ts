// Akkhor Daily — shared daily-puzzle logic (client + server).
// NOTE: this module must stay free of the word bank. The client imports
// helpers from here, so anything in this file ships in the client bundle —
// the bank (and therefore the answer order) lives in puzzle.ts, which only
// the server imports. Never import './words' or './puzzle' from here.

import type { Category } from './words.ts';

export const EPOCH_UTC = Date.UTC(2026, 11, 8); // launch day: 8 Dec 2026 UTC
export const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_ATTEMPTS = 3;
export const MAX_HINTS = 2;
export const HINT_PENALTY = 150;
export const WRONG_ATTEMPT_PENALTY = 200;
export const BASE_SCORE = 1000;

export type PublicWord = {
  category: Category;
  clueEn: string;
  meaningEn: string;
  meaningBn: string;
  transliteration: string;
  difficulty: number;
  graphemeCount: number;
};

export const dayNumber = (now = Date.now()): number =>
  Math.floor((now - EPOCH_UTC) / DAY_MS);

export const dayDateLabel = (day: number): string => {
  const d = new Date(EPOCH_UTC + day * DAY_MS);
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

/** mulberry32 — tiny deterministic PRNG, seeded by the day number. */
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Index access that throws instead of returning undefined (the project
 *  uses noUncheckedIndexedAccess, so plain arr[i] is T | undefined). */
const at = <T>(items: readonly T[], i: number): T => {
  const value = items[i];
  if (value === undefined) throw new Error(`index out of range: ${i}`);
  return value;
};

/** Fisher–Yates shuffle driven by a seeded RNG (pure — does not mutate input). */
export const seededShuffle = <T>(items: readonly T[], seed: number): T[] => {
  const out = [...items];
  const rand = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = at(out, i);
    out[i] = at(out, j);
    out[j] = tmp;
  }
  return out;
};

/** Score for a solve: base minus wrong attempts, hints and a small time cost. */
export const scoreForSolve = (opts: {
  attemptsUsed: number;
  hintsUsed: number;
  elapsedSeconds: number;
}): number => {
  const wrong = Math.max(0, Math.min(MAX_ATTEMPTS - 1, opts.attemptsUsed - 1));
  const hints = Math.max(0, Math.min(MAX_HINTS, opts.hintsUsed));
  const elapsed = Math.max(0, Math.min(600, Math.floor(opts.elapsedSeconds)));
  const timePenalty = Math.min(200, Math.floor(elapsed / 15) * 10);
  const score =
    BASE_SCORE - wrong * WRONG_ATTEMPT_PENALTY - hints * HINT_PENALTY - timePenalty;
  return Math.max(100, score);
};

/** ms until the next daily puzzle (midnight UTC). */
export const msUntilNextDay = (now = Date.now()): number => {
  const next = EPOCH_UTC + (dayNumber(now) + 1) * DAY_MS;
  return Math.max(0, next - now);
};

export const formatCountdown = (ms: number): string => {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};
