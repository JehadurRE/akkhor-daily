import './index.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { InitResponse } from '../shared/api';

export const Splash = () => {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/init')
      .then((res) => res.json())
      .then((data: InitResponse) => {
        if (!cancelled) setInit(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const day = init?.day ?? 0;
  const count = init?.word.graphemeCount ?? 4;
  const category = init?.word.category ?? 'Bengal Culture';
  const players = init?.crowd.players ?? 0;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 py-6 text-center" style={{ background: '#0f4c4c', color: '#fbf6ec' }}>
      <div className="akkhor-fade-up flex flex-col items-center gap-3">
        <p className="text-[11px] font-bold tracking-[0.25em] uppercase" style={{ color: '#e9a426' }}>
          Daily Bangla puzzle
        </p>
        <h1 className="text-4xl leading-none font-black">
          <span lang="bn">অক্ষর</span>
          <span className="mt-1 block text-lg font-bold tracking-wide">AKKHOR DAILY</span>
        </h1>
        <p className="max-w-[280px] text-sm leading-snug opacity-90">
          One Bangla word a day, shuffled into pieces. Put its letters back in order.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <span className="rounded-full px-3 py-1 text-xs font-bold" style={{ background: '#e9a426', color: '#1e2a24' }}>
          Akkhor #{day + 1}
        </span>
        <span className="rounded-full border border-white/40 px-3 py-1 text-xs font-semibold">{category}</span>
        <span className="rounded-full border border-white/40 px-3 py-1 text-xs font-semibold">{count} letters</span>
      </div>

      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
          <span
            key={i}
            className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-dashed border-white/50 text-xl font-bold"
            style={{ background: 'rgba(255,255,255,0.08)' }}
          >
            ?
          </span>
        ))}
      </div>

      <p className="text-xs opacity-80">
        {failed
          ? 'Tap to play — a new word every day.'
          : players > 0
            ? `${players} ${players === 1 ? 'player' : 'players'} already tried today · 3 tries · keep your streak alive`
            : '3 tries · one word a day · keep your streak alive'}
      </p>

      <button
        className="cursor-pointer rounded-full px-6 py-3 text-base font-black shadow-lg transition-transform hover:scale-[1.03] active:scale-95"
        style={{ background: '#c4552d', color: '#fff' }}
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        Play today&apos;s Akkhor
      </button>

      {init?.alreadyPlayed && (
        <p className="text-xs font-semibold" style={{ color: '#e9a426' }}>
          You already played today — tap to see your result.
        </p>
      )}
      {init && init.streak > 0 && (
        <p className="text-xs font-semibold">🔥 {init.streak}-day streak — don&apos;t break it</p>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
