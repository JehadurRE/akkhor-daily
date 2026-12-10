import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import {
  MAX_ATTEMPTS,
  MAX_HINTS,
  dayNumber,
  msUntilNextDay,
  scoreForSolve,
} from '../../shared/game';
import {
  getPuzzleForDay,
  getRevealForDay,
  getWordForDay,
} from '../../shared/puzzle';
import type {
  CrowdStats,
  HintRequest,
  HintResponse,
  InitResponse,
  PlayRequest,
  PlayResponse,
  PlayerResult,
  Reveal,
} from '../../shared/api';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

const toInt = (value: string | null | undefined, fallback = 0): number => {
  if (value === null || value === undefined) return fallback;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
};

/** The day a post belongs to (stored at creation), else today. */
const resolveDay = async (): Promise<number> => {
  const { postId } = context;
  if (postId) {
    const stored = await redis.get(`post:${postId}:day`);
    const day = toInt(stored, -1);
    if (day >= 0) return day;
  }
  return dayNumber();
};

const buildReveal = (day: number): Reveal => {
  const entry = getRevealForDay(day);
  return {
    word: entry.word,
    graphemes: entry.graphemes,
    transliteration: entry.transliteration,
    meaningEn: entry.meaningEn,
    meaningBn: entry.meaningBn,
    culturalNote: entry.culturalNote,
    category: entry.category,
  };
};

const parseResult = (raw: string | null | undefined): PlayerResult | null => {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const r = parsed as Record<string, unknown>;
    if (
      typeof r.solved !== 'boolean' ||
      typeof r.score !== 'number' ||
      typeof r.attemptsUsed !== 'number' ||
      typeof r.hintsUsed !== 'number' ||
      typeof r.elapsedSeconds !== 'number' ||
      typeof r.streak !== 'number' ||
      !Array.isArray(r.answer)
    ) {
      return null;
    }
    return {
      solved: r.solved,
      score: r.score,
      attemptsUsed: r.attemptsUsed,
      hintsUsed: r.hintsUsed,
      elapsedSeconds: r.elapsedSeconds,
      streak: r.streak,
      answer: r.answer.filter((a): a is string => typeof a === 'string'),
    };
  } catch {
    return null;
  }
};

/** Top-5 leaderboard for a day. Best effort: any failure returns []. */
const readTop = async (day: number): Promise<Array<{ name: string; score: number }>> => {
  try {
    // zRange with by:'rank' + reverse:true returns highest scores first.
    const entries = await redis.zRange(`day:${day}:scores`, 0, 4, {
      by: 'rank',
      reverse: true,
    });
    return entries.map((e) => ({ name: e.member, score: e.score }));
  } catch (error) {
    console.error(`Leaderboard read failed for day ${day}:`, error);
    return [];
  }
};

const getCrowd = async (day: number): Promise<CrowdStats> => {
  const [playersRaw, solvedRaw, totalScoreRaw, solvedCountRaw, top] =
    await Promise.all([
      redis.get(`day:${day}:count`),
      redis.get(`day:${day}:solved`),
      redis.hGet(`day:${day}:sums`, 'totalScore'),
      redis.hGet(`day:${day}:sums`, 'solved'),
      readTop(day),
    ]);
  const solvedCount = toInt(solvedCountRaw, 0);
  const totalScore = toInt(totalScoreRaw, 0);
  return {
    players: toInt(playersRaw, 0),
    solved: toInt(solvedRaw, 0),
    avgScore: solvedCount > 0 ? Math.round(totalScore / solvedCount) : 0,
    top,
  };
};

/** Effective streak to show: only counts if yesterday was solved. */
const getStreak = async (userId: string, day: number): Promise<number> => {
  const [streakRaw, lastSolvedRaw] = await Promise.all([
    redis.get(`user:${userId}:streak`),
    redis.get(`user:${userId}:lastSolvedDay`),
  ]);
  const lastSolved = toInt(lastSolvedRaw, -1);
  if (lastSolved === day - 1) return toInt(streakRaw, 0);
  if (lastSolved === day) return toInt(streakRaw, 0);
  return 0;
};

api.get('/init', async (c) => {
  const { postId, userId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'postId is required but missing from context' },
      400,
    );
  }
  try {
    const day = await resolveDay();
    const puzzle = getPuzzleForDay(day);
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const [resultRaw, streak, crowd] = await Promise.all([
      userId ? redis.get(`day:${day}:result:${userId}`) : Promise.resolve(null),
      userId ? getStreak(userId, day) : Promise.resolve(0),
      getCrowd(day),
    ]);
    const result = parseResult(resultRaw);
    const alreadyPlayed = result !== null;
    return c.json<InitResponse>({
      type: 'init',
      postId,
      day,
      dateLabel: puzzle.dateLabel,
      word: puzzle.word,
      shuffled: puzzle.shuffled,
      username,
      streak,
      alreadyPlayed,
      result,
      reveal: alreadyPlayed ? buildReveal(day) : null,
      crowd,
      msUntilNextDay: msUntilNextDay(),
    });
  } catch (error) {
    console.error(`API Init Error for post ${postId}:`, error);
    const message =
      error instanceof Error ? `Initialization failed: ${error.message}` : 'Unknown error';
    return c.json<ErrorResponse>({ status: 'error', message }, 400);
  }
});

api.post('/play', async (c) => {
  const { postId, userId } = context;
  if (!postId || !userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'You must be logged in to play' },
      401,
    );
  }
  try {
    const body = await c.req.json<PlayRequest>();
    const day = await resolveDay();
    if (body.day !== day) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'That puzzle is no longer today’s puzzle' },
        400,
      );
    }
    const entry = getWordForDay(day);
    const puzzle = getPuzzleForDay(day);
    const answer = body.answer;
    if (
      !Array.isArray(answer) ||
      answer.length !== entry.graphemes.length ||
      answer.some((a) => typeof a !== 'string')
    ) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Answer must use every tile exactly once' },
        400,
      );
    }
    // The answer must be a rearrangement of the shuffled tiles — nothing else.
    const sortedAnswer = [...answer].sort();
    const sortedTiles = [...puzzle.shuffled].sort();
    if (sortedAnswer.some((tile, i) => tile !== sortedTiles[i])) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Answer must use the given tiles' },
        400,
      );
    }

    const resultKey = `day:${day}:result:${userId}`;
    const existing = parseResult(await redis.get(resultKey));
    if (existing) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'You already played today — come back tomorrow!' },
        409,
      );
    }

    const attemptsKey = `day:${day}:attempts:${userId}`;
    const attemptsUsed = await redis.incrBy(attemptsKey, 1);
    if (attemptsUsed > MAX_ATTEMPTS) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'No attempts left today' },
        409,
      );
    }
    // Count each player once, on their first attempt of the day.
    if (attemptsUsed === 1) {
      await redis.incrBy(`day:${day}:count`, 1);
    }

    const hintsUsed = toInt(await redis.get(`day:${day}:hints:${userId}`), 0);
    const elapsedSeconds = Math.max(0, Math.min(600, Math.floor(body.elapsedSeconds || 0)));
    const correct = answer.join('') === entry.word;

    if (!correct && attemptsUsed < MAX_ATTEMPTS) {
      const crowd = await getCrowd(day);
      return c.json<PlayResponse>({
        type: 'play',
        correct: false,
        finished: false,
        attemptsLeft: MAX_ATTEMPTS - attemptsUsed,
        attemptsUsed,
        score: 0,
        streak: await getStreak(userId, day),
        result: null,
        reveal: null,
        crowd,
      });
    }

    // Final: solved, or out of attempts.
    const score = correct
      ? scoreForSolve({ attemptsUsed, hintsUsed, elapsedSeconds })
      : 0;
    let streak = 0;
    if (correct) {
      const lastSolved = toInt(await redis.get(`user:${userId}:lastSolvedDay`), -1);
      const prevStreak = toInt(await redis.get(`user:${userId}:streak`), 0);
      streak = lastSolved === day - 1 ? prevStreak + 1 : 1;
      await redis.set(`user:${userId}:streak`, String(streak));
      await redis.set(`user:${userId}:lastSolvedDay`, String(day));
      await redis.incrBy(`day:${day}:solved`, 1);
      await redis.hIncrBy(`day:${day}:sums`, 'totalScore', score);
      await redis.hIncrBy(`day:${day}:sums`, 'solved', 1);
      const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
      await redis.zAdd(`day:${day}:scores`, { member: username, score });
      const best = toInt(await redis.get(`user:${userId}:best`), 0);
      if (score > best) await redis.set(`user:${userId}:best`, String(score));
    } else {
      await redis.set(`user:${userId}:streak`, '0');
    }
    const result: PlayerResult = {
      solved: correct,
      score,
      attemptsUsed,
      hintsUsed,
      elapsedSeconds,
      streak,
      answer: [...answer],
    };
    await redis.set(resultKey, JSON.stringify(result));
    // PREP §4 one-play marker: set once the day is finished.
    await redis.set(`day:${day}:played:${userId}`, '1');
    const crowd = await getCrowd(day);
    return c.json<PlayResponse>({
      type: 'play',
      correct,
      finished: true,
      attemptsLeft: 0,
      attemptsUsed,
      score,
      streak,
      result,
      reveal: buildReveal(day),
      crowd,
    });
  } catch (error) {
    console.error(`API Play Error for post ${postId}:`, error);
    const message =
      error instanceof Error ? `Play failed: ${error.message}` : 'Unknown error';
    return c.json<ErrorResponse>({ status: 'error', message }, 400);
  }
});

api.post('/hint', async (c) => {
  const { postId, userId } = context;
  if (!postId || !userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'You must be logged in to use a hint' },
      401,
    );
  }
  try {
    const body = await c.req.json<HintRequest>();
    const day = await resolveDay();
    if (body.day !== day) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'That puzzle is no longer today’s puzzle' },
        400,
      );
    }
    const existing = parseResult(await redis.get(`day:${day}:result:${userId}`));
    if (existing) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'You already finished today’s puzzle' },
        409,
      );
    }
    const hintsKey = `day:${day}:hints:${userId}`;
    const used = toInt(await redis.get(hintsKey), 0);
    if (used >= MAX_HINTS) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'No hints left today' },
        409,
      );
    }
    const hintsUsed = await redis.incrBy(hintsKey, 1);
    const entry = getWordForDay(day);
    // Hint 1 reveals the first tile; hint 2 reveals the last tile.
    const index = hintsUsed === 1 ? 0 : entry.graphemes.length - 1;
    const grapheme = entry.graphemes[index];
    if (grapheme === undefined) {
      return c.json<ErrorResponse>(
        { status: 'error', message: 'Hint unavailable for this word' },
        500,
      );
    }
    return c.json<HintResponse>({
      type: 'hint',
      index,
      grapheme,
      hintsUsed,
      hintsLeft: MAX_HINTS - hintsUsed,
    });
  } catch (error) {
    console.error(`API Hint Error for post ${postId}:`, error);
    const message =
      error instanceof Error ? `Hint failed: ${error.message}` : 'Unknown error';
    return c.json<ErrorResponse>({ status: 'error', message }, 400);
  }
});
