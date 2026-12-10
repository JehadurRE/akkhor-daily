// Akkhor Daily — automated checks (run with `npm run test:unit`).
// 1. Every word's explicit graphemes rejoin to the word, match its
//    difficulty, and agree with Intl.Segmenter grapheme segmentation.
// 2. The same day always yields the same word + the same tile shuffle.
// 3. Scoring: first-try solve = 1000; penalties apply; score floors at 100.

import test from 'node:test';
import assert from 'node:assert/strict';
import { WORDS } from './words.ts';
import {
  DAY_MS,
  EPOCH_UTC,
  dayNumber,
  scoreForSolve,
} from './game.ts';
import { getPuzzleForDay, getWordForDay } from './puzzle.ts';

const segmenter = new Intl.Segmenter('bn', { granularity: 'grapheme' });
const segment = (word: string): string[] =>
  [...segmenter.segment(word)].map((s) => s.segment);

test('word bank has at least 60 unique words', () => {
  assert.ok(WORDS.length >= 60, `bank has ${WORDS.length} words`);
  const seen = new Set(WORDS.map((w) => w.word));
  assert.equal(seen.size, WORDS.length, 'duplicate words in bank');
});

test('every word rejoins from its graphemes and matches Intl.Segmenter', () => {
  for (const entry of WORDS) {
    assert.equal(
      entry.graphemes.join(''),
      entry.word,
      `graphemes do not rejoin for ${entry.word}`,
    );
    assert.equal(
      entry.graphemes.length,
      entry.difficulty,
      `difficulty mismatch for ${entry.word}`,
    );
    assert.ok(
      entry.difficulty >= 3 && entry.difficulty <= 5,
      `difficulty out of range for ${entry.word}`,
    );
    assert.deepEqual(
      segment(entry.word),
      entry.graphemes,
      `Intl.Segmenter disagrees with stored graphemes for ${entry.word}`,
    );
    assert.ok(entry.clueEn.length > 10, `clue too short for ${entry.word}`);
    assert.ok(entry.transliteration.length > 0, `no transliteration for ${entry.word}`);
    assert.ok(entry.meaningEn.length > 0, `no meaning for ${entry.word}`);
  }
});

test('dayNumber: epoch is day 0, next UTC day is day 1', () => {
  assert.equal(dayNumber(EPOCH_UTC), 0);
  assert.equal(dayNumber(EPOCH_UTC + DAY_MS), 1);
  assert.equal(dayNumber(EPOCH_UTC + DAY_MS - 1), 0);
});

test('daily puzzle is deterministic: same day, same word and shuffle', () => {
  const a = getPuzzleForDay(5);
  const b = getPuzzleForDay(5);
  assert.equal(a.word.transliteration, b.word.transliteration);
  assert.deepEqual(a.shuffled, b.shuffled);
  assert.deepEqual([...a.shuffled].sort(), [...getWordForDay(5).graphemes].sort());
  // The shuffle actually shuffles (for a 3+ tile word it must differ from
  // the answer order on at least some day in the first 30 days).
  let differs = 0;
  for (let d = 0; d < 30; d++) {
    const p = getPuzzleForDay(d);
    if (p.shuffled.join('') !== getWordForDay(d).word) differs++;
  }
  assert.ok(differs > 20, `shuffle rarely differs from answer order (${differs}/30)`);
});

test('scoring: 1000 first try, penalties apply, floor at 100', () => {
  assert.equal(scoreForSolve({ attemptsUsed: 1, hintsUsed: 0, elapsedSeconds: 5 }), 1000);
  // 2nd attempt, no hints, fast: 1000 - 200 = 800
  assert.equal(scoreForSolve({ attemptsUsed: 2, hintsUsed: 0, elapsedSeconds: 5 }), 800);
  // 3rd attempt + 2 hints + slow (300s = 200 time penalty): 1000-400-300-200 = 100 (floor)
  assert.equal(scoreForSolve({ attemptsUsed: 3, hintsUsed: 2, elapsedSeconds: 300 }), 100);
  // 1 hint only: 1000 - 150 = 850
  assert.equal(scoreForSolve({ attemptsUsed: 1, hintsUsed: 1, elapsedSeconds: 5 }), 850);
});

test('a correct answer joins to the word; a wrong order does not', () => {
  const day = 0;
  const entry = getWordForDay(day);
  const puzzle = getPuzzleForDay(day);
  assert.equal(entry.graphemes.join(''), entry.word);
  assert.notEqual(puzzle.shuffled.join(''), entry.word);
});
