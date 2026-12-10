import './index.css';

import { showToast } from '@devvit/web/client';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  HintResponse,
  InitResponse,
  PlayResponse,
  PlayerResult,
  Reveal,
} from '../shared/api';
import { formatCountdown } from '../shared/game';

type Tile = { id: string; grapheme: string };

const tileId = (grapheme: string, i: number): string => `${i}:${grapheme}`;

const errorMessage = (data: unknown): string => {
  if (typeof data === 'object' && data !== null) {
    const rec = data as Record<string, unknown>;
    if (typeof rec.message === 'string') return rec.message;
  }
  return 'Something went wrong — try again.';
};

export const App = () => {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tray, setTray] = useState<Tile[]>([]);
  const [slots, setSlots] = useState<Array<Tile | null>>([]);
  const [locked, setLocked] = useState<boolean[]>([]);
  const [attemptsLeft, setAttemptsLeft] = useState(3);
  const [hintsLeft, setHintsLeft] = useState(2);
  const [message, setMessage] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PlayerResult | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [countdownMs, setCountdownMs] = useState(0);
  const startedAtRef = useRef(0);
  const finished = result !== null;

  useEffect(() => {
    let cancelled = false;
    fetch('/api/init')
      .then((res) => res.json())
      .then((data: InitResponse) => {
        if (cancelled) return;
        setInit(data);
        setCountdownMs(data.msUntilNextDay);
        setAttemptsLeft(3);
        setHintsLeft(2);
        startedAtRef.current = Date.now();
        const tiles = data.shuffled.map((g, i) => ({ id: tileId(g, i), grapheme: g }));
        if (data.alreadyPlayed && data.result) {
          setResult(data.result);
          setReveal(data.reveal);
          setTray([]);
          setSlots(data.result.answer.map((g, i) => ({ id: tileId(g, i), grapheme: g })));
          setLocked(data.result.answer.map(() => true));
        } else {
          setTray(tiles);
          setSlots(Array(data.word.graphemeCount).fill(null));
          setLocked(Array(data.word.graphemeCount).fill(false));
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('Could not load today’s puzzle. Pull to refresh and try again.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Clock: puzzle timer while playing, countdown to tomorrow when finished.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!finished && startedAtRef.current > 0) {
        setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }
      setCountdownMs((ms) => Math.max(0, ms - 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [finished]);

  const filled = useMemo(() => slots.filter((s) => s !== null).length, [slots]);
  const canSubmit = !finished && !busy && filled === slots.length && slots.length > 0;

  const placeTile = (tile: Tile) => {
    if (finished || busy) return;
    const idx = slots.findIndex((s, i) => s === null && !locked[i]);
    if (idx === -1) return;
    const nextSlots = [...slots];
    nextSlots[idx] = tile;
    setSlots(nextSlots);
    setTray(tray.filter((t) => t.id !== tile.id));
    setMessage(null);
  };

  const removeSlot = (idx: number) => {
    if (finished || busy || locked[idx]) return;
    const tile = slots[idx];
    if (!tile) return;
    const nextSlots = [...slots];
    nextSlots[idx] = null;
    setSlots(nextSlots);
    setTray([...tray, tile]);
    setMessage(null);
  };

  const clearSlots = () => {
    if (finished || busy) return;
    const freed = slots.filter((s, i) => s !== null && !locked[i]) as Tile[];
    setSlots(slots.map((s, i) => (locked[i] ? s : null)));
    setTray([...tray, ...freed]);
    setMessage(null);
  };

  const submit = async () => {
    if (!init || !canSubmit) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day: init.day,
          answer: slots.map((s) => s?.grapheme ?? ''),
          elapsedSeconds: elapsed,
        }),
      });
      const data: PlayResponse | { status: string; message: string } = await res.json();
      if (!res.ok || !('type' in data)) {
        setMessage(errorMessage(data));
        setBusy(false);
        return;
      }
      const play = data as PlayResponse;
      setAttemptsLeft(play.attemptsLeft);
      if (play.finished && play.result) {
        setResult(play.result);
        setReveal(play.reveal);
        setInit({ ...init, crowd: play.crowd, streak: play.streak });
      } else if (!play.correct) {
        setMessage(
          play.attemptsLeft === 2
            ? 'Not quite — that order is wrong. Two tries left.'
            : 'Not quite — one last try. Read the clue again.',
        );
        setShakeKey((k) => k + 1);
        clearSlots();
      }
    } catch {
      setMessage('Could not reach the server — check your connection and try again.');
    }
    setBusy(false);
  };

  const useHint = async () => {
    if (!init || finished || busy || hintsLeft <= 0) return;
    setBusy(true);
    try {
      const res = await fetch('/api/hint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day: init.day }),
      });
      const data: HintResponse | { status: string; message: string } = await res.json();
      if (!res.ok || !('type' in data)) {
        setMessage(errorMessage(data));
        setBusy(false);
        return;
      }
      const hint = data as HintResponse;
      setHintsLeft(hint.hintsLeft);
      // If the revealed slot is already filled with a wrong tile, free it first.
      const existing = slots[hint.index];
      let nextTray = tray;
      if (existing && !locked[hint.index]) {
        nextTray = [...tray, existing];
      }
      const tileInTray = nextTray.find((t) => t.grapheme === hint.grapheme);
      if (!tileInTray) {
        setMessage('Hint tile is already placed — nice.');
        setBusy(false);
        return;
      }
      const nextSlots = [...slots];
      nextSlots[hint.index] = tileInTray;
      setSlots(nextSlots);
      setLocked(locked.map((l, i) => (i === hint.index ? true : l)));
      setTray(nextTray.filter((t) => t.id !== tileInTray.id));
      setMessage(`Hint: the letter at position ${hint.index + 1} is ${hint.grapheme}. (−150 pts)`);
    } catch {
      setMessage('Could not reach the server — try again.');
    }
    setBusy(false);
  };

  const shareResult = async () => {
    if (!init || !result) return;
    const squares = result.solved
      ? '🟩'.repeat(result.attemptsUsed) + '⬜'.repeat(3 - result.attemptsUsed)
      : '🟥🟥🟥';
    const text =
      `Akkhor Daily #${init.day + 1} ${squares}\n` +
      (result.solved
        ? `Solved in ${result.attemptsUsed}/3 · ${result.score} pts · 🔥 ${result.streak}-day streak\n`
        : `Today's word was ${reveal?.word ?? ''} (${reveal?.transliteration ?? ''})\n`) +
      `One Bangla word a day — play tomorrow's Akkhor!`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Result copied — paste it in the comments!');
    } catch {
      showToast('Copy not available — screenshot your result instead!');
    }
  };

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: '#fbf6ec' }}>
        <p className="text-lg font-bold" style={{ color: '#0f4c4c' }}>Akkhor Daily</p>
        <p className="text-sm text-gray-600">{loadError}</p>
      </div>
    );
  }

  if (!init) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: '#fbf6ec' }}>
        <p className="text-3xl font-black" lang="bn" style={{ color: '#0f4c4c' }}>অক্ষর</p>
        <p className="text-sm text-gray-600">Loading today’s puzzle…</p>
      </div>
    );
  }

  const crowd = init.crowd;
  const solvedPct = crowd.players > 0 ? Math.round((crowd.solved / crowd.players) * 100) : 0;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col gap-4 px-4 py-5" style={{ background: '#fbf6ec', color: '#1e2a24' }}>
      {/* Header */}
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl leading-none font-black" style={{ color: '#0f4c4c' }}>
            <span lang="bn">অক্ষর</span> <span className="text-base">DAILY</span>
          </h1>
          <p className="text-xs font-semibold text-gray-500">
            Akkhor #{init.day + 1} · {init.dateLabel}
          </p>
        </div>
        <div className="flex gap-2 text-center">
          <div className="rounded-xl bg-white px-3 py-1.5 shadow-sm">
            <p className="text-sm leading-none font-black" style={{ color: '#c4552d' }}>🔥 {init.streak}</p>
            <p className="text-[10px] text-gray-500">streak</p>
          </div>
          <div className="rounded-xl bg-white px-3 py-1.5 shadow-sm">
            <p className="text-sm leading-none font-black" style={{ color: '#0f4c4c' }}>
              {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
            </p>
            <p className="text-[10px] text-gray-500">time</p>
          </div>
        </div>
      </header>

      {/* Clue card */}
      <section className="rounded-2xl p-4 text-white shadow-md" style={{ background: '#0f4c4c' }}>
        <div className="flex items-center justify-between">
          <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ background: '#e9a426', color: '#1e2a24' }}>
            {init.word.category}
          </span>
          <span className="text-[11px] font-semibold opacity-80">
            {init.word.graphemeCount} letters · {init.word.difficulty}/5 hard
          </span>
        </div>
        <p className="mt-3 text-base leading-snug font-semibold">{init.word.clueEn}</p>
        <p className="mt-1 text-sm opacity-85">
          Means: {init.word.meaningEn} · <span lang="bn">{init.word.meaningBn}</span>
        </p>
        <p className="mt-1 text-xs opacity-70">Sounds like: “{init.word.transliteration}” — no Bangla needed to play.</p>
      </section>

      {/* Answer slots */}
      <section key={shakeKey} className={shakeKey > 0 && !finished ? 'akkhor-shake' : ''}>
        <p className="mb-2 text-xs font-bold tracking-wide text-gray-500 uppercase">
          Your answer — tap tiles below to fill the slots
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {slots.map((tile, i) => (
            <button
              key={i}
              onClick={() => removeSlot(i)}
              disabled={finished || locked[i]}
              className="flex h-14 w-12 items-center justify-center rounded-xl border-2 text-2xl font-bold shadow-sm transition-colors"
              style={{
                background: tile ? '#fff' : 'rgba(15,76,76,0.06)',
                borderColor: locked[i] ? '#e9a426' : tile ? '#0f4c4c' : '#d8d2c2',
                color: '#0f4c4c',
                cursor: tile && !locked[i] && !finished ? 'pointer' : 'default',
              }}
              aria-label={tile ? `Slot ${i + 1}: ${tile.grapheme}, tap to remove` : `Empty slot ${i + 1}`}
            >
              {tile ? tile.grapheme : ''}
            </button>
          ))}
        </div>
      </section>

      {/* Tile tray */}
      {!finished && (
        <section>
          <p className="mb-2 text-xs font-bold tracking-wide text-gray-500 uppercase">Shuffled letters</p>
          <div className="flex flex-wrap justify-center gap-2">
            {tray.map((tile) => (
              <button
                key={tile.id}
                onClick={() => placeTile(tile)}
                disabled={busy}
                className="akkhor-pop flex h-14 w-12 cursor-pointer items-center justify-center rounded-xl text-2xl font-bold text-white shadow-md transition-transform hover:scale-105 active:scale-95"
                style={{ background: '#c4552d' }}
              >
                {tile.grapheme}
              </button>
            ))}
            {tray.length === 0 && (
              <p className="text-sm text-gray-500">All letters placed — check the order, then submit.</p>
            )}
          </div>
        </section>
      )}

      {/* Attempts */}
      <div className="flex items-center justify-center gap-2 text-sm font-semibold">
        <span className="text-gray-500">Tries left:</span>
        {[0, 1, 2].map((i) => (
          <span key={i} className="text-base" aria-hidden="true">
            {i < attemptsLeft ? '🟢' : '⚪'}
          </span>
        ))}
        <span className="text-gray-500">· Hints left: {hintsLeft}</span>
      </div>

      {message && (
        <p className="akkhor-fade-up rounded-xl bg-amber-50 px-3 py-2 text-center text-sm font-semibold text-amber-900">{message}</p>
      )}

      {/* Actions */}
      {!finished && (
        <div className="flex gap-2">
          <button
            onClick={useHint}
            disabled={busy || hintsLeft <= 0}
            className="cursor-pointer rounded-full border-2 px-4 py-3 text-sm font-bold disabled:opacity-40"
            style={{ borderColor: '#e9a426', color: '#8a6d00', background: '#fff' }}
          >
            💡 Hint (−150)
          </button>
          <button
            onClick={clearSlots}
            disabled={busy}
            className="cursor-pointer rounded-full border-2 border-gray-300 bg-white px-4 py-3 text-sm font-bold text-gray-600 disabled:opacity-40"
          >
            Clear
          </button>
          <button
            onClick={submit}
            disabled={!canSubmit}
            className="flex-1 cursor-pointer rounded-full py-3 text-base font-black text-white shadow-md transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-40"
            style={{ background: '#0f4c4c' }}
          >
            {busy ? 'Checking…' : 'Submit answer'}
          </button>
        </div>
      )}

      {/* End card */}
      {finished && result && reveal && (
        <section className="akkhor-fade-up rounded-2xl bg-white p-4 shadow-md">
          <h2 className="text-center text-xl font-black" style={{ color: result.solved ? '#0f4c4c' : '#c4552d' }}>
            {result.solved ? '🎉 You solved it!' : 'Out of tries — here it is'}
          </h2>
          <p className="mt-2 text-center text-4xl font-black" lang="bn" style={{ color: '#0f4c4c' }}>
            {reveal.word}
          </p>
          <p className="text-center text-sm font-semibold text-gray-600">
            “{reveal.transliteration}” — {reveal.meaningEn}
          </p>
          <p className="mt-2 text-center text-sm leading-snug text-gray-600">{reveal.culturalNote}</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#fbf6ec] p-2">
              <p className="text-lg leading-none font-black">{result.score}</p>
              <p className="text-[10px] text-gray-500">points</p>
            </div>
            <div className="rounded-xl bg-[#fbf6ec] p-2">
              <p className="text-lg leading-none font-black">
                {result.attemptsUsed}/3
              </p>
              <p className="text-[10px] text-gray-500">tries used</p>
            </div>
            <div className="rounded-xl bg-[#fbf6ec] p-2">
              <p className="text-lg leading-none font-black">🔥 {result.streak}</p>
              <p className="text-[10px] text-gray-500">day streak</p>
            </div>
          </div>
          <p className="mt-2 text-center text-xs text-gray-500">
            Score: 1000 base − {result.attemptsUsed - 1} wrong × 200 − {result.hintsUsed} hints × 150 − time
          </p>
          <button
            onClick={shareResult}
            className="mt-3 w-full cursor-pointer rounded-full py-3 text-sm font-black text-white"
            style={{ background: '#c4552d' }}
          >
            📋 Copy my result & share it
          </button>
          <p className="mt-2 text-center text-xs text-gray-500">
            Next puzzle in <span className="font-bold text-gray-700">{formatCountdown(countdownMs)}</span> · Tell us in the
            comments: did the clue give it away, or did the letters?
          </p>
        </section>
      )}

      {/* Crowd stats */}
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h3 className="text-sm font-black" style={{ color: '#0f4c4c' }}>Today on Akkhor Daily</h3>
        <p className="mt-1 text-sm text-gray-600">
          {crowd.players} {crowd.players === 1 ? 'player' : 'players'} today · {solvedPct}% solved it
          {crowd.avgScore > 0 ? ` · average score ${crowd.avgScore}` : ''}
        </p>
        {crowd.top.length > 0 && (
          <ol className="mt-2 space-y-1 text-sm">
            {crowd.top.map((entry, i) => (
              <li key={entry.name} className="flex justify-between">
                <span className="font-semibold">
                  {i + 1}. u/{entry.name}
                </span>
                <span className="font-bold">{entry.score} pts</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <footer className="pb-2 text-center text-[11px] leading-relaxed text-gray-400">
        Akkhor Daily — one Bangla word, every day. Letters are real Bangla graphemes: conjuncts stay
        together, so what you see is what the word is made of.
      </footer>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
