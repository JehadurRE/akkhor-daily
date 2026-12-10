// Akkhor Daily — API types shared by the React client and the Hono server.
// Init never carries the answer order; the reveal only arrives after the
// day is finished (solved, or 3 attempts used up).

import type { PublicWord } from './game';

export type CrowdStats = {
  players: number;
  solved: number;
  avgScore: number;
  top: Array<{ name: string; score: number }>;
};

export type PlayerResult = {
  solved: boolean;
  score: number;
  attemptsUsed: number;
  hintsUsed: number;
  elapsedSeconds: number;
  streak: number;
  answer: string[];
};

export type Reveal = {
  word: string;
  graphemes: string[];
  transliteration: string;
  meaningEn: string;
  meaningBn: string;
  culturalNote: string;
  category: string;
};

export type InitResponse = {
  type: 'init';
  postId: string;
  day: number;
  dateLabel: string;
  word: PublicWord;
  shuffled: string[];
  username: string;
  streak: number;
  alreadyPlayed: boolean;
  result: PlayerResult | null;
  reveal: Reveal | null;
  crowd: CrowdStats;
  msUntilNextDay: number;
};

export type PlayResponse = {
  type: 'play';
  correct: boolean;
  finished: boolean;
  attemptsLeft: number;
  attemptsUsed: number;
  score: number;
  streak: number;
  result: PlayerResult | null;
  reveal: Reveal | null;
  crowd: CrowdStats;
};

export type HintResponse = {
  type: 'hint';
  index: number;
  grapheme: string;
  hintsUsed: number;
  hintsLeft: number;
};

export type PlayRequest = {
  day: number;
  answer: string[];
  elapsedSeconds: number;
};

export type HintRequest = {
  day: number;
};
