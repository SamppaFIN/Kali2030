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
import { useEnv } from './env';
import Muisti from './Muisti';
import Satellites from './Satellites';
import Sky, { Clock, useNow } from './Sky';
import { Board, soon, Surround, volume } from './Ymparisto';
import type { AppId } from '../logic/intent';

const G: Record<Gesture, [string, () => void]> = {
  circle: ['Ympyrä: syvä fokus', () => run({ do: 'deep' })],
  zigzag: ['Siksak: kumottu', () => run({ do: 'undo' })],
  left: ['Seuraava paneeli', () => S.cycle(1)],
  right: ['Edellinen paneeli', () => S.cycle(-1)],
  up: ['Yleiskuva', () => run({ do: 'overview' })],
  check: ['Ruksi: hyväksytty', () => { if (!S.approve()) setTimeout(() => S.toast('Mikään ei odota hyväksyntää.')); }],
  down: ['Työnnettiin taakse', () => { const a = S.useStore.getState().ui.order[0]; if (a) S.sendBack(a); }]
};
const PRIVATE: AppId[] = ['muistio', 'tiedostot', 'kamera', 'selain', 'paint', 'laskin', 'kiertorata', 'rakentuva'];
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
    g.gain.value = volume();
    setTimeout(() => void a.close(), 1200);
  } catch { /* no sound available */ }
  if (useEnv.getState().noise === 'loud') document.querySelector('.shell')?.animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], { duration: 500, iterations: 3 });
  navigator.vibrate?.([200, 100, 200]);
}

/** The one thing that needs attention now, and how much of the focus session is left. */
function Now() {
  const now = useNow(1000), timers = S.useStore((s) => s.apps.ajastin.timers), m = S.useStore((s) => s.apps.kiertorata.mission), guest = S.useStore((s) => s.ui.guest);
  const asks = !guest && m?.agents.find((a) => a.state === 'asks'), next = soon(timers, now), works = !guest && m?.state === 'works' && m.agents.length > 0;
  if (asks) return <button type="button" className="needs hot" onClick={() => S.open('kiertorata')}>{asks.name} odottaa päätöstäsi</button>;
  if (next) { const l = Math.ceil((next.endAt! - now) / 1000); return <button type="button" className="needs" onClick={() => S.open('ajastin')}>{next.label} <b className="num">{Math.floor(l / 60)}.{String(l % 60).padStart(2, '0')}</b></button>; }
  if (works) return <button type="button" className="needs" onClick={() => S.open('kiertorata')}>Parvi työssä <b className="num">{Math.round(m.agents.reduce((a, x) => a + x.percent, 0) / m.agents.length)} %</b></button>;
  return null;
}
function FocusPill() {
  const now = useNow(1000), until = S.useStore((s) => s.until), held = S.useStore((s) => s.held.length), [from] = useState(Date.now);
  const left = until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
  useEffect(() => { if (until && left <= 0) { beep(); S.endFocus(); } }, [left, until]);
  if (!until) return null;
  const k = Math.max(0, Math.min(1, (until - now) / Math.max(1, until - from)));
  return (
    <div className="focus">
      <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" pathLength={1} strokeDasharray={`${k} 1`} /></svg>
      <p><b>Syvä keskittyminen</b><span className="num">{Math.floor(left / 60)}.{String(left % 60).padStart(2, '0')} jäljellä{held ? `, ${held} ilmoitusta odottaa` : ''}</span></p>
      <button type="button" className="btn" onClick={() => set({ until: until + 600000 })}>+10 min</button>
      <button type="button" className="btn" onClick={S.endFocus}>Lopeta fokus</button>
    </div>
  );
}

export default function App() {
  const ui = S.useStore((s) => s.ui), view = S.useStore((s) => s.view);
  const overview = S.useStore((s) => s.overview), deep = S.useStore((s) => s.deep), timeline = S.useStore((s) => s.timeline);
  const toast = S.useStore((s) => s.toast), setup = useAi((s) => s.setup), memory = S.useStore((s) => s.memory);
  const { board, panel, noise } = useEnv(), rest = ui.board ?? 0;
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

  // Nobody near for a while: show the wall view. Being on a web page in the browser app counts as being here.
  useEffect(() => {
    if (!rest) return;
    let last = Date.now();
    const here = () => { last = Date.now(); }, kinds = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'visibilitychange'];
    kinds.forEach((k) => addEventListener(k, here, { passive: true }));
    const i = setInterval(() => {
      if (document.hidden || document.activeElement?.tagName === 'IFRAME' || document.querySelector('.cam .live')?.matches('[style*="visible"]')) here();
      else if (Date.now() - last > rest * 60000) useEnv.setState({ board: true });
    }, 2000);
    return () => { kinds.forEach((k) => removeEventListener(k, here)); clearInterval(i); };
  }, [rest]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const s = get();
      if (e.key === 'Escape') {
        if (s.view !== null) S.look(null);
        else if (s.overview) set({ overview: false });
        else if (s.deep) S.endFocus();
        setEle(false);
      }
      if (e.altKey && !e.ctrlKey && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); S.open(S.APPS[+e.code[5] - 1]); }
      if (e.altKey && e.code === 'KeyM') { e.preventDefault(); run({ do: 'recall', q: '' }); }
      if (e.altKey && e.key === 'Enter') { e.preventDefault(); if (!S.approve()) S.toast('Mikään ei odota hyväksyntää.'); }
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
      className={'shell' + (deep ? ' deep' : '') + (view !== null ? ' inpast' : '') + (timeline || view !== null ? ' tl' : '') + (noise === 'loud' ? ' loud' : '')}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } }}
      onDragLeave={(e) => { if (!e.relatedTarget) setDropping(false); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void importFiles(e.dataTransfer.files, e.dataTransfer.files.length === 1); } setDropping(false); }}
    >
      <Sky />
      <header className="top hud">
        <Clock />
        <Now />
        <div className="tools">
          <button type="button" className="ib" title="Piirrä ele" aria-label="Piirrä ele" aria-pressed={ele} onClick={() => setEle(!ele)}><Icon n="ele" /></button>
          <button type="button" className="ib" title="Yleiskuva (Alt+W)" aria-label="Yleiskuva" aria-pressed={overview} onClick={() => run({ do: 'overview' })}><Icon n="overview" /></button>
          <button type="button" className="ib" title="Syvä fokus" aria-label="Syvä fokus" onClick={() => run({ do: 'deep' })}><Icon n="deep" /></button>
          <button type="button" className="ib" title="Muisti (Alt+M)" aria-label="Muisti" onClick={() => run({ do: 'recall', q: '' })}><Icon n="memory" /></button>
          <button type="button" className="ib" data-env title="Ympäristö" aria-label="Ympäristö" aria-expanded={panel} onClick={() => useEnv.setState({ panel: !panel })}><Icon n="sun" /></button>
        </div>
      </header>

      <main className="stage" ref={stage} {...(ele ? {} : penProps)}>
        {!mobile && !overview && !ui.guest && <Satellites W={box.W} H={box.H} />}
        {shown.map((a) => (
          <Pane key={a} app={a} at={spots[a]!} mobile={mobile} W={box.W} H={box.H} past={view !== null}
            inSplit={front.length === 2 && front.includes(a)} isMax={ui.max === a && front[0] === a} pref={prefer(a, env)} covered={!!ui.guest && PRIVATE.includes(a)} />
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

      {deep && <FocusPill />}
      {panel && !deep && <Surround />}
      {memory && <Muisti key={memory.q} first={memory.q} />}
      {board && <Board />}
      {ele && (
        <div className="pad" {...penProps}>
          <ul>
            <li><b>Ympyrä</b> syvä fokus</li><li><b>Ruksi</b> hyväksy</li><li><b>Siksak</b> kumoa</li><li><b>Vasen, oikea</b> vaihda paneelia</li>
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
