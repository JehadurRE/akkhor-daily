# Akkhor Daily — অক্ষর

**One Bangla word a day, shuffled into pieces. Put its letters back in order.**

A daily game for Reddit's Game of the Day Hackathon (Devpost: `redditgameofday2026`),
built with Devvit Web (React 19 + Hono + Redis). The app is **not published** —
it is uploaded and playtested only, per the hackathon rules.

## How to play

1. Every day brings **one Bangla word** (3–5 letters) from Bengal life — rivers,
   festivals, food, everyday life, culture.
2. You get its letters as **shuffled tiles** plus a clue in English: what the word
   means, what it sounds like (`transliteration`), and a hint about it.
3. **Tap tiles** to place them in the answer slots in the right order. You can
   tap a slot to take a letter back, or **Clear** to start the order over.
4. You have **3 tries**. A **Hint** (max 2 a day) locks one letter into its
   correct slot — it costs 150 points.
5. **Score:** 1000 base − 200 per wrong try − 150 per hint − a small time
   penalty (10 pts per 15 seconds, capped at 200). Minimum 100 for a solve.
6. **One play per day**, enforced server-side. Solve on consecutive days to
   grow your 🔥 streak. The end card shows your score, the word's pronunciation
   and meaning, a cultural note, today's crowd stats (players, % solved,
   average score, top 5) and a countdown to tomorrow's word — plus a copyable
   result to share in the comments.

**No Bangla needed to play.** The clue, meaning and transliteration are all in
English; the tiles are shapes to put in order. But the letters are real Bangla
**grapheme clusters** — conjuncts like ক্ষ or ত্র and vowel signs stay together,
exactly as the language works. That is the whole point of the game.

## Why graphemes, not letters

Bangla is not split by codepoint. A word like `সুন্দরবন` is five graphemes
(`সু` `ন্দ` `র` `ব` `ন`), not eight codepoints — and `ৎ` (khanda-ta) is its own
letter, so `শরৎকাল` is five graphemes, not four. Every word in
`src/shared/words.ts` carries its graphemes explicitly, and the test suite
(`src/shared/game.test.ts`) verifies that they rejoin to the word and agree
with `Intl.Segmenter` grapheme segmentation.

## Daily content

- 70 words in 5 categories: River & Nature, Festival, Food, Everyday Life,
  Bengal Culture. Each has the Bangla word, graphemes, transliteration,
  English + Bangla meaning, an English clue and a cultural note.
- Deterministic by date: epoch = 8 Dec 2026 UTC; `dayNumber` seeds a PRNG
  (mulberry32) that picks the word and shuffles its tiles, so everyone gets
  the same puzzle on the same day. A new post is created every day at
  00:05 UTC by the `daily-post` scheduler (and manually from the subreddit
  menu: “Create today's Akkhor post”).

## How it works (Devvit Web)

- **Client** — `src/client/splash.tsx` is the feed preview (today's category,
  letter count, streak teaser, “Play today's Akkhor” → expanded mode).
  `src/client/game.tsx` is the full game: clue card, answer slots, tile tray,
  tries, hints, timer, end card, crowd stats.
- **Server** — `src/server/routes/api.ts` (Hono): `GET /api/init` returns only
  the *public* puzzle (clue, shuffled tiles, streak, crowd stats) — never the
  answer order. `POST /api/play` validates the answer server-side, enforces
  one play per day with an atomic Redis counter, and scores. `POST /api/hint`
  reveals one correct slot (first, then last).
- **Redis keys** (per installation): `day:{day}:played:{userId}`,
  `day:{day}:result:{userId}`, `day:{day}:attempts:{userId}`,
  `day:{day}:hints:{userId}`, `day:{day}:count`, `day:{day}:solved`,
  `day:{day}:sums` (totalScore + solved), `day:{day}:scores` (sorted set),
  `user:{userId}:streak`, `user:{userId}:lastSolvedDay`,
  `user:{userId}:best`, `post:{postId}:day`.
- **Scheduler** — `devvit.json` declares `daily-post` (`5 0 * * *`) →
  `POST /internal/scheduler/daily-post` → shared `createPost(day)`.

## Commands

- `npm install` — install dependencies
- `npm run build` — build client + server (`dist/`)
- `npm run test:types` — `tsc --build`
- `npm run lint` — eslint
- `npm run test:unit` — unit tests (word bank, determinism, scoring)
- `npm run dev` — playtest on Reddit (needs `devvit login` first)
- `npm run deploy` — type-check + lint + `devvit upload` (private, **not** publish)

## App

- Planned app name: **`akkhor-daily`** (set with `npx devvit init --force`
  after login; do not hand-edit the `<% name %>` placeholder first)
- App listing (after upload): `https://developers.reddit.com/apps/akkhor-daily`
- Developer Reddit account: **u/JehadurRE**
- Submission deadline: Wed 9 Dec 2026, 08:00 Asia/Dhaka (8 Dec 18:00 PT)
