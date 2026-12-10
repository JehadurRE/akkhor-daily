import { Hono } from 'hono';
import { dayNumber } from '../../shared/game';
import { createPost } from '../core/post';

export const scheduler = new Hono();

/**
 * Fired by the `daily-post` cron in devvit.json (00:05 UTC). Creates
 * today's Akkhor Daily post; the menu item and the install trigger reuse
 * the same createPost() helper.
 */
scheduler.post('/daily-post', async (c) => {
  try {
    const day = dayNumber();
    const post = await createPost(day);
    return c.json({ status: 'ok', postId: post.id, day }, 200);
  } catch (error) {
    console.error('Scheduler daily-post failed:', error);
    return c.json({ status: 'error', message: 'Failed to create daily post' }, 500);
  }
});
