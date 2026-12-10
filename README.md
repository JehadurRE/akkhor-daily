<div align="center">

![Akkhor Daily — অক্ষর](docs/readme-assets/hero.webp)

# Akkhor Daily — অক্ষর

**One Bangla word a day, shuffled into pieces. Put its letters back in order.**

[![Devvit Web](https://img.shields.io/badge/Devvit-Web-FF4500?logo=reddit&logoColor=white)](https://developers.reddit.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Hono](https://img.shields.io/badge/Hono-4-E36002?logo=hono&logoColor=white)](https://hono.dev/)
[![Redis](https://img.shields.io/badge/Redis-Cloud-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[Devpost submission](https://devpost.com/software/akkhor-daily-one-bangla-word-a-day-shuffled) · Built for [Reddit's Game of the Day Hackathon](https://redditgameofday2026.devpost.com/)

</div>

---

## The game, for real

These are real screenshots of the actual game running — the production build
(`dist/`) served locally against a server that implements the same `/api/*`
endpoints with the same shared code. No mockups. The crowd stats show a demo
player, because no Reddit playtest has run yet (see
[Project status](#project-status)).

<table>
  <tr>
    <td align="center"><img src="docs/readme-assets/splash.png" width="260" alt="Akkhor Daily splash screen in the Reddit feed"></td>
    <td align="center"><img src="docs/readme-assets/game-playing.png" width="260" alt="Akkhor Daily puzzle in progress with shuffled tiles"></td>
    <td align="center"><img src="docs/readme-assets/game-solved.png" width="260" alt="Akkhor Daily solved end card showing 990 points"></td>
  </tr>
  <tr>
    <td align="center"><b>Feed preview.</b> What you see in the Reddit feed: today's number, category, letter count, and a Play button.</td>
    <td align="center"><b>Playing.</b> The clue card, empty answer slots, and the shuffled tiles for Akkhor #1.</td>
    <td align="center"><b>Solved.</b> The end card after a first-try solve: the word, its meaning, 990 points, and a 1-day streak.</td>
  </tr>
</table>

## How to play

1. Every day brings **one Bangla word** (3–5 graphemes) from Bengal life —
   rivers, festivals, food, everyday life, culture.
2. You get its letters as **shuffled tiles** plus a clue in English: what the
   word means, what it sounds like (`transliteration`), and a hint about it.
3. **Tap tiles** to place them in the answer slots in the right order. Tap a
   slot to take a letter back, or **Clear** to start the order over.
4. You have **3 tries**. A **Hint** (max 2 a day) locks one letter into its
   correct slot — it costs 150 points.
5. **Score:** `1000 − 200 per wrong try − 150 per hint − 10 per 15 seconds`
   (time penalty capped at 200). Minimum 100 for a solve.
6. **One play per day**, enforced server-side. Solve on consecutive days to
   grow your 🔥 streak. The end card shows your score, the word's
   pronunciation and meaning, a cultural note, today's crowd stats (players,
   % solved, average score, top 5) and a countdown to tomorrow's word — plus
   a copyable result to share in the comments.

**No Bangla needed to play.** The clue, meaning and transliteration are all in
English; the tiles are shapes to put in order. But the letters are real Bangla
**grapheme clusters** — conjuncts like ক্ষ or ত্র and vowel signs stay together,
exactly as the language works. That is the whole point of the game.

## A real worked example — Akkhor #1

The very first puzzle, **Tue, 8 Dec 2026** (day 0, the launch day):

| | |
|---|---|
| **Word** | সুন্দরবন — *sundarban* — "The Sundarbans mangrove forest" |
| **Category** | River & Nature · 5 letters · 5/5 hard |
| **Clue** | "The world’s largest mangrove forest, home of the Royal Bengal tiger." |
| **Shuffled tiles** | `ব` `ন` `সু` `ন্দ` `র` |
| **Correct order** | `সু` `ন্দ` `র` `ব` `ন` |

Scoring, straight from `scoreForSolve` in `src/shared/game.ts`:

| Solve | Math | Score |
|---|---|---|
| 1st try, 0 hints, 20 seconds | `1000 − 0 − 0 − ⌊20/15⌋×10` | **990** |
| 3rd try, 2 hints, 120 seconds | `1000 − 2×200 − 2×150 − ⌊120/15⌋×10` | **220** |

The 990-point solve in the screenshot above is the real result of playing
this exact puzzle through the real `/api/play` endpoint — first try,
20 seconds, no hints.

## Why graphemes, not letters

Bangla is not split by codepoint. A word like `সুন্দরবন` is five graphemes
(`সু` `ন্দ` `র` `ব` `ন`), not eight codepoints — and `ৎ` (khanda-ta) is its
own letter, so `শরৎকাল` is five graphemes (`শ` `র` `ৎ` `কা` `ল`), not six
codepoints. Every word in `src/shared/words.ts` carries its graphemes
explicitly, and the test suite (`src/shared/game.test.ts`) verifies that they
rejoin to the word and agree with `Intl.Segmenter` grapheme segmentation.

## Daily content

- **69 words** in 5 categories — Bengal Culture (22), River & Nature (12),
  Food (12), Everyday Life (12), Festival (11). Each has the Bangla word,
  graphemes, transliteration, English + Bangla meaning, an English clue and a
  cultural note. Difficulty is 3 graphemes (30 words), 4 (32), or 5 (7).
- **Deterministic by date:** epoch = 8 Dec 2026 UTC; `dayNumber` seeds a PRNG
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

## Project status

Honest status, as of December 2026:

- ✅ **Built and verified locally** — `npm install`, build, type-check, lint
  and unit tests (6/6) all pass; the game plays end-to-end against the real
  API (see screenshots above).
- ✅ **Devpost submitted 8 Dec 2026** — submission ID `1340524`,
  [public project page](https://devpost.com/software/akkhor-daily-one-bangla-word-a-day-shuffled).
  The app listing field reads `n/a` and there is no demo post, because the
  app could not be uploaded (below).
- ⚠️ **Reddit account u/JehadurRE is suspended** — Devvit login is blocked
  with a 403 ("banned or suspended"), so the app was never uploaded and no
  demo post exists. A suspension appeal was submitted on 8 Dec 2026 and is
  pending review. No new account was created to work around it.
- ⏸️ **App not published** — per the hackathon rules, the app is uploaded and
  playtested only, never submitted for publishing. That step is still waiting
  on the appeal.

## App

- Planned app name: **`akkhor-daily`** (set with `npx devvit init --force`
  after login; do not hand-edit the `<% name %>` placeholder first)
- App listing (after upload): `https://developers.reddit.com/apps/akkhor-daily`
- Developer Reddit account: **u/JehadurRE**
- Submission deadline: Wed 9 Dec 2026, 08:00 Asia/Dhaka (8 Dec 18:00 PT)

## Credits

Built by **JehadurRE** ([Md. Jehadur Rahman Emran](https://jehadurre.me)) for
Reddit's Game of the Day Hackathon. MIT licensed — see [LICENSE](LICENSE).
