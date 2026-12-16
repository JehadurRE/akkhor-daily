import { context, redis, reddit } from '@devvit/web/server';
import { dayNumber } from '../../shared/game';
import { getPuzzleForDay } from '../../shared/puzzle';

/**
 * Create the daily post for a given day number and remember which day the
 * post belongs to, so old posts stay playable with their own day's puzzle.
 *
 * De-duplicated per day: if today's post was already created (by the
 * scheduler, the install trigger, or a moderator using the menu item),
 * return the existing post instead of creating a second one. The
 * `day:{day}:postId` Redis key is the record; it is written on creation
 * alongside the reverse `post:{postId}:day` lookup.
 */
export const createPost = async (
  day: number = dayNumber()
): Promise<{ id: string }> => {
  const existingId = await redis.get(`day:${day}:postId`);
  if (existingId) {
    return { id: existingId };
  }
  const puzzle = getPuzzleForDay(day);
  const post = await reddit.submitCustomPost({
    title: `Akkhor Daily #${day + 1} · ${puzzle.word.category} — arrange today's Bangla word!`,
  });
  await redis.set(`post:${post.id}:day`, String(day));
  await redis.set(`day:${day}:postId`, post.id);
  return post;
};

export const getPostDay = async (): Promise<number> => {
  const { postId } = context;
  if (!postId) return dayNumber();
  const stored = await redis.get(`post:${postId}:day`);
  const day = stored ? parseInt(stored, 10) : NaN;
  return Number.isNaN(day) ? dayNumber() : day;
};
