import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import { importFiles, run } from '../actions';
import { Icon } from '../icons';
import { recognise, type Gesture, type Pt } from '../logic/gesture';
import { AiSetup } from '../ai/AiPanel';
import { useAi } from '../ai/brain';
import * as S from '../store';
import { Dock, Intent, Timeline } from './Controls';
import { fronts, layout, prefer, type Env } from './layout';
import Pane from './Pane';
import Sky, { Clock } from './Sky';

const G: Record<Gesture, [string, () => void]> = {
  circle: ['Ympyrä: syvä fokus', () => run({ do: 'deep' })],
  zigzag: ['Siksak: kumottu', () => run({ do: 'undo' })],
  left: ['Seuraava paneeli', () => S.cycle(1)],
  right: ['Edellinen paneeli', () => S.cycle(-1)],
  up: ['Yleiskuva', () => run({ do: 'overview' })],
  down: ['Työnnettiin taakse', () => { const a = S.useStore.getState().ui.order[0]; if (a) S.sendBack(a); }]
};
const set = S.useStore.setState, get = S.useStore.getState;
const typing = (t: EventTarget | null) => !!(t as HTMLElement)?.closest?.('input, textarea, select, [contenteditable=true]');

function beep() {
  try {
    const a = new AudioContext(), g = a.createGain();
    g.connect(a.destination);
    [0, 0.25, 0.5].forEach((d) => {
      const o = a.createOscillator();
      o.frequency.value = 784;
      o.connect(g);
      o.start(a.currentTime + d);
      o.stop(a.currentTime + d + 0.14);
    });
    g.gain.value = 0.15;
    setTimeout(() => void a.close(), 1200);
  } catch { /* no sound available */ }
  navigator.vibrate?.([200, 100, 200]);
}

export default function App() {
  const ui = S.useStore((s) => s.ui), view = S.useStore((s) => s.view);
  const overview = S.useStore((s) => s.overview), deep = S.useStore((s) => s.deep), timeline = S.useStore((s) => s.timeline);
  const toast = S.useStore((s) => s.toast), setup = useAi((s) => s.setup);
  const mw = S.useApp('miinaharava').w, mh = S.useApp('miinaharava').h;
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ W: innerWidth, H: innerHeight - 160 });
  const [ele, setEle] = useState(false);
  const [ink, setInk] = useState<Pt[]>([]);
  const [dropping, setDropping] = useState(false);
  const pen = useRef<Pt[] | null>(null);
  const mobile = box.W < 720;

  useEffect(() => {
    const o = new ResizeObserver(([e]) => setBox({ W: Math.round(e.contentRect.width), H: Math.round(e.contentRect.height) }));
    o.observe(stage.current!);
    return () => o.disconnect();
  }, []);

  // Timers ring wherever the user is.
  useEffect(() => {
    const i = setInterval(() => {
      const { timers } = get().apps.ajastin, now = Date.now();
      const due = timers.filter((t) => t.endAt && t.endAt <= now);
      if (!due.length || get().view !== null) return;
      S.commit('ajastin', { timers: timers.map((t) => (due.includes(t) ? { ...t, endAt: null, left: 0, done: true } : t)) }, `${due[0].label} päättyi`, { undo: false });
      beep();
      S.toast(`Ajastin päättyi: ${due[0].label}`, { label: 'Näytä', run: () => S.open('ajastin') });
    }, 400);
    return () => clearInterval(i);
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const s = get();
      if (e.key === 'Escape') {
        if (s.view !== null) S.look(null);
        else if (s.overview) set({ overview: false });
        else if (s.deep) set({ deep: false });
        setEle(false);
      }
      if (e.altKey && !e.ctrlKey && /^Digit[1-7]$/.test(e.code)) { e.preventDefault(); S.open(S.APPS[+e.code[5] - 1]); }
      if (e.altKey && e.code === 'KeyQ') { e.preventDefault(); S.cycle(e.shiftKey ? -1 : 1); }
      if (e.altKey && e.code === 'KeyW') { e.preventDefault(); run({ do: 'overview' }); }
      if ((e.ctrlKey || e.metaKey) && !typing(e.target) && s.ui.order[0]) {
        const z = e.key.toLowerCase();
        if (z === 'z') { e.preventDefault(); (e.shiftKey ? S.redo : S.undo)(s.ui.order[0]); }
        if (z === 'y') { e.preventDefault(); S.redo(s.ui.order[0]); }
      }
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);

  const env: Env = { ...box, mobile, overview, deep, mines: [mw, mh] };
  const spots = useMemo(() => layout(ui, env), [ui, box, overview, deep, mw, mh]);
  const front = fronts(ui);
  // Keep DOM order stable so that a change of depth never remounts or reorders anything.
  const shown = S.APPS.filter((a) => spots[a]);

  const penDown = (e: PE<HTMLElement>) => {
    if (e.button || (!ele && e.target !== e.currentTarget)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pen.current = [[e.clientX, e.clientY]];
  };
  const penMove = (e: PE) => {
    if (!pen.current) return;
    pen.current.push([e.clientX, e.clientY]);
    setInk([...pen.current]);
  };
  const penUp = () => {
    const p = pen.current;
    pen.current = null;
    setInk([]);
    if (!p) return;
    const g = recognise(p);
    if (g) { setEle(false); G[g][1](); S.toast(G[g][0]); }
    else if (ele) S.toast('Elettä ei tunnistettu. Piirrä suurempi ympyrä, viiva tai siksak.');
    else if (overview) set({ overview: false });
  };
  const penProps = { onPointerDown: penDown, onPointerMove: penMove, onPointerUp: penUp, onPointerCancel: penUp };

  return (
    <div
      className={'shell' + (deep ? ' deep' : '') + (view !== null ? ' inpast' : '') + (timeline || view !== null ? ' tl' : '')}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } }}
      onDragLeave={(e) => { if (!e.relatedTarget) setDropping(false); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void importFiles(e.dataTransfer.files, e.dataTransfer.files.length === 1); } setDropping(false); }}
    >
      <Sky />
      <header className="top hud">
        <Clock />
        <div className="tools">
          <button type="button" className="ib" title="Piirrä ele" aria-label="Piirrä ele" aria-pressed={ele} onClick={() => setEle(!ele)}><Icon n="ele" /></button>
          <button type="button" className="ib" title="Yleiskuva (Alt+W)" aria-label="Yleiskuva" aria-pressed={overview} onClick={() => run({ do: 'overview' })}><Icon n="overview" /></button>
          <button type="button" className="ib" title="Syvä fokus" aria-label="Syvä fokus" onClick={() => run({ do: 'deep' })}><Icon n="deep" /></button>
          <button type="button" className="ib" aria-label="Vaihda taivasta" title={{ auto: 'Taivas: oikea aurinko', day: 'Taivas: päivä', night: 'Taivas: yö' }[ui.sky]}
            onClick={() => {
              const n = ({ auto: 'day', day: 'night', night: 'auto' } as const)[ui.sky];
              S.setSky(n);
              S.toast({ auto: 'Taivas seuraa oikeaa aurinkoa', day: 'Taivas: päivä', night: 'Taivas: yö' }[n]);
            }}><Icon n="sun" /></button>
        </div>
      </header>

      <main className="stage" ref={stage} {...(ele ? {} : penProps)}>
        {shown.map((a) => (
          <Pane key={a} app={a} at={spots[a]!} mobile={mobile} W={box.W} H={box.H} past={view !== null}
            inSplit={front.length === 2 && front.includes(a)} isMax={ui.max === a && front[0] === a} pref={prefer(a, env)} />
        ))}
        {!ui.order.length && <p className="empty">Työtila on tyhjä. Avaa sovellus alareunasta tai kirjoita, mitä haluat tehdä.</p>}
      </main>

      <footer className="foot hud">
        <Timeline />
        <div className="row">
          <Dock />
          <Intent />
          <button type="button" className="ib tlb" aria-pressed={timeline || view !== null} aria-label="Aikajana"
            onClick={() => { if (timeline || view !== null) { S.look(null); set({ timeline: false }); } else set({ timeline: true }); }}><Icon n="time" /></button>
        </div>
      </footer>

      {deep && <button type="button" className="btn out" onClick={() => set({ deep: false })}>Lopeta fokus</button>}
      {ele && (
        <div className="pad" {...penProps}>
          <ul>
            <li><b>Ympyrä</b> syvä fokus</li><li><b>Siksak</b> kumoa</li><li><b>Vasen, oikea</b> vaihda paneelia</li>
            <li><b>Ylös</b> yleiskuva</li><li><b>Alas</b> työnnä taakse</li>
          </ul>
        </div>
      )}
      {ink.length > 1 && <svg className="ink" aria-hidden="true"><polyline points={ink.map((p) => p.join(',')).join(' ')} /></svg>}
      {setup && <AiSetup />}
      {dropping && <div className="drop">Pudota tiedosto työtilaan</div>}
      <div className="toasts" role="status">
        {toast && (
          <div className="toast" key={toast.id}>
            {toast.text}
            {toast.action && <button type="button" onClick={() => { toast.action!.run(); if (get().toast?.id === toast.id) set({ toast: null }); }}>{toast.action.label}</button>}
          </div>
        )}
      </div>
    </div>
  );
}
