import { context, redis, reddit } from '@devvit/web/server';
import { dayNumber } from '../../shared/game';
import { getPuzzleForDay } from '../../shared/puzzle';

/**
 * Create the daily post for a given day number and remember which day the
 * post belongs to, so old posts stay playable with their own day's puzzle.
 */
export const createPost = async (day: number = dayNumber()) => {
  const puzzle = getPuzzleForDay(day);
  const post = await reddit.submitCustomPost({
    title: `Akkhor Daily #${day + 1} · ${puzzle.word.category} — arrange today's Bangla word!`,
  });
  await redis.set(`post:${post.id}:day`, String(day));
  return post;
};

export const getPostDay = async (): Promise<number> => {
  const { postId } = context;
  if (!postId) return dayNumber();
  const stored = await redis.get(`post:${postId}:day`);
  const day = stored ? parseInt(stored, 10) : NaN;
  return Number.isNaN(day) ? dayNumber() : day;
};
