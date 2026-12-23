import { useEffect, useLayoutEffect, useState } from 'react';
import { rng } from '../logic/solitaire';
import { skyColours, sun } from '../logic/sun';
import { clock, useStore } from '../store';

const HORIZON = 74; // % from the top
const r = rng(11);
const STARS = Array.from({ length: 90 }, () => [r() * 1600, Math.pow(r(), 1.4) * 640, 0.6 + r() * 1.1]);

// Spruces on the far shore: a jagged line, denser and taller towards the edges.
function shore(seed: number, tall: number, step: number) {
  const q = rng(seed);
  let d = 'M0 120', x = 0;
  while (x < 1600) {
    const edge = Math.abs(x - 800) / 800, h = tall * (0.35 + 0.65 * edge * edge) * (0.55 + q() * 0.6), w = step * (0.7 + q() * 0.7);
    d += `L${x.toFixed(0)} ${(118 - h * 0.35).toFixed(0)}L${(x + w * 0.3).toFixed(0)} ${(118 - h * 0.55).toFixed(0)}L${(x + w / 2).toFixed(0)} ${(118 - h).toFixed(0)}L${(x + w * 0.7).toFixed(0)} ${(118 - h * 0.55).toFixed(0)}`;
    x += w;
  }
  return d + 'L1600 120Z';
}
const FAR = shore(3, 46, 13), NEAR = shore(8, 92, 21);

export function useNow(ms: number) {
  const [now, set] = useState(Date.now);
  useEffect(() => { const i = setInterval(() => set(Date.now()), ms); return () => clearInterval(i); }, [ms]);
  return now;
}

export default function Sky() {
  const now = useNow(20000);
  const mode = useStore((s) => s.ui.sky);
  const past = useStore((s) => (s.view === null ? null : s.history[s.view].t));
  const real = sun(past ?? now);
  const { el, az } = mode === 'day' ? { el: 24, az: 140 } : mode === 'night' ? { el: -22, az: 250 } : real;
  const [zenith, mid, low] = skyColours(el);
  const night = el < -2.5;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = night ? 'night' : 'day';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', zenith);
  }, [night, zenith]);

  const sx = Math.min(96, Math.max(4, 4 + ((az - 40) / 280) * 92)), sy = HORIZON - el * 1.27;
  const glow = Math.max(0, Math.min(1, (el + 12) / 12));
  const trees = night ? ['#132450', '#0B1738'] : el < 6 ? ['#56699F', '#2A3C6B'] : ['#5D8FA8', '#23566B'];
  return (
    <div className="sky" aria-hidden="true" style={{ background: `linear-gradient(${zenith}, ${mid} ${HORIZON * 0.62}%, ${low} ${HORIZON}%)` }}>
      <svg className="stars" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMin slice" style={{ opacity: Math.max(0, Math.min(1, (-el - 5) / 8)) }}>
        {STARS.map(([x, y, s], i) => <circle key={i} cx={x} cy={y} r={s} fill="#fff" opacity={0.35 + s * 0.35} />)}
      </svg>
      <div className="glow" style={{ left: sx + '%', top: Math.min(sy, HORIZON) + '%', opacity: glow * 0.8 }} />
      <div className="sun" style={{ left: sx + '%', top: sy + '%' }} />
      <div className="lake" style={{ top: HORIZON + '%', background: `linear-gradient(${low}, ${mid} 38%, ${zenith})` }}>
        <div className="path" style={{ left: sx + '%', opacity: glow * 0.75 }} />
      </div>
      <svg className="trees" style={{ top: `calc(${HORIZON}% - 118px)` }} viewBox="0 0 1600 120" preserveAspectRatio="xMidYMax slice">
        <path d={FAR} fill={trees[0]} />
        <path d={NEAR} fill={trees[1]} />
      </svg>
    </div>
  );
}

export function Clock() {
  const now = useNow(1000);
  const past = useStore((s) => (s.view === null ? null : s.history[s.view].t));
  const auto = useStore((s) => s.ui.sky === 'auto');
  const t = past ?? now, el = Math.round(sun(t).el);
  return (
    <div className="clock">
      <b className={past ? 'then' : ''}>{clock(t)}</b>
      <span>{new Date(t).toLocaleDateString('fi-FI', { weekday: 'short', day: 'numeric', month: 'long' })}</span>
      {auto && <span className="sunline">Aurinko {Math.abs(el)}° horisontin {el < 0 ? 'alla' : 'yllä'} Tampereella</span>}
    </div>
  );
}
