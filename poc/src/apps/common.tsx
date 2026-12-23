import { useEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from '../icons';

export function useSize(): [RefObject<HTMLDivElement | null>, { w: number; h: number }] {
  const ref = useRef<HTMLDivElement>(null);
  const [s, set] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const o = new ResizeObserver(([e]) => set({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return [ref, s];
}

/** A quick flick on a drawing or card surface would otherwise count as a scroll, and the browser would swallow the next tap. */
export function useNoFling(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current!, stop = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, []);
}

// Game clocks stop by themselves after a minute without a move.
const IDLE = 60000;
export const played = (s: { elapsed: number; lastAt: number | null }, now = Date.now()) =>
  s.elapsed + (s.lastAt ? Math.min(IDLE, Math.max(0, now - s.lastAt)) : 0);
export const mmss = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}.${String(s % 60).padStart(2, '0')}`;
};
export function Played({ s, running }: { s: { elapsed: number; lastAt: number | null }; running: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const i = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(i);
  }, [running]);
  return <span className="num">{mmss(running ? played(s) : s.elapsed)}</span>;
}

export function Tool({ icon, label, onClick, disabled, pressed, text }: { icon: string; label: string; onClick: () => void; disabled?: boolean; pressed?: boolean; text?: boolean }) {
  return (
    <button type="button" className={'ib' + (text ? ' wide' : '')} title={label} aria-label={label} onClick={onClick} disabled={disabled} aria-pressed={pressed}>
      <Icon n={icon} s={20} />{text && <span>{label}</span>}
    </button>
  );
}
