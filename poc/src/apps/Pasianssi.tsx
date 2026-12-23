import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import * as L from '../logic/solitaire';
import { commit, redo, undo, useApp, useStore } from '../store';
import { Played, played, Tool, useNoFling, useSize } from './common';

const RANK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT = ['Pata', 'Hertta', 'Risti', 'Ruutu'];
const PIP = [
  'M12 2C9 7 3 10 3 15a4.600 4.600 0 0 0 7.800 3.200C10.700 20 10 21.300 8.500 22h7c-1.500-.7-2.200-2-2.300-3.800A4.600 4.600 0 0 0 21 15c0-5-6-8-9-13z',
  'M12 21.500C7 17 2.500 13.300 2.500 8.500A5 5 0 0 1 12 6.200a5 5 0 0 1 9.500 2.300C21.500 13.300 17 17 12 21.500z',
  'M12 2a4.700 4.700 0 0 0-4.200 6.800A4.700 4.700 0 1 0 10.900 16c0 2.700-.7 5-2.400 6h7c-1.700-1-2.400-3.300-2.400-6a4.700 4.700 0 1 0 3.100-7.200A4.700 4.700 0 0 0 12 2z',
  'M12 1.500L20 12l-8 10.500L4 12z'
];
const Pip = ({ s }: { s: number }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PIP[s]} fill="currentColor" /></svg>;
const DECK = Array.from({ length: 52 }, (_, i) => i);

interface Spot { x: number; y: number; z: number; up: boolean }
const stamp = (prev: L.Sol, next: L.Sol): L.Sol => ({ ...next, elapsed: played(prev), lastAt: next.won ? null : Date.now() });

export default function Pasianssi() {
  const s = useApp('pasianssi');
  const canUndo = useStore((x) => !!x.past.pasianssi?.length), canRedo = useStore((x) => !!x.future.pasianssi?.length);
  const [ref, box] = useSize();
  useNoFling(ref);
  const [drag, setDrag] = useState<{ cards: number[]; dx: number; dy: number } | null>(null);
  const [glow, setGlow] = useState<number | 'stock' | null>(null);
  const [finishing, setFinishing] = useState(false);
  const from = useRef<{ x: number; y: number; c: number; cards: number[]; on: boolean } | null>(null);

  const g = Math.max(4, box.w * 0.013);
  const cw = Math.max(10, Math.min(94, (box.w - g * 8) / 7, (box.h - g * 3) / 4.4)), ch = cw * 1.42;
  const x = (i: number) => (box.w - (cw * 7 + g * 6)) / 2 + i * (cw + g);
  const top = g, tabY = top + ch + g * 2.2;

  const at = useMemo(() => {
    const m: Spot[] = [];
    s.stock.forEach((c, i) => (m[c] = { x: x(6), y: top - Math.min(3, i / 8), z: i, up: false }));
    s.waste.forEach((c, i) => {
      const fan = s.draw === 3 ? Math.max(0, Math.min(2, i - (s.waste.length - 3))) : 0;
      const shown = Math.min(3, s.waste.length);
      m[c] = { x: x(5) - (s.draw === 3 ? (shown - 1 - (i >= s.waste.length - 3 ? fan : 0)) * cw * 0.3 : 0), y: top, z: i, up: true };
    });
    s.found.forEach((f, p) => f.forEach((c, i) => (m[c] = { x: x(p), y: top, z: i, up: true })));
    s.tab.forEach((p, i) => {
      const downs = p.filter((k) => !k.up).length, ups = p.length - downs;
      const want = downs * ch * 0.15 + Math.max(0, ups - 1) * ch * 0.31, room = box.h - tabY - ch - g;
      const k = want > room ? Math.max(0.35, room / want) : 1;
      let y = tabY;
      p.forEach((q, j) => { m[q.c] = { x: x(i), y, z: j, up: q.up }; y += ch * (q.up ? 0.31 : 0.15) * k; });
    });
    return m;
  }, [s, box.w, box.h]);

  const play = (n: L.Sol | null, label: string) => { if (n) commit('pasianssi', stamp(s, n), label); return !!n; };
  const cardName = (c: number) => `${SUIT[L.suit(c)]} ${RANK[L.rank(c)]}`;
  const draw = () => play(L.drawStock(s), s.stock.length ? 'käännettiin pakasta' : 'pakka käännettiin ympäri');
  const tap = (c: number) => {
    if (s.stock.includes(c)) return void draw();
    const t = L.autoTarget(s, c);
    if (t) play(L.move(s, c, t), `${cardName(c)} ${t.k === 'found' ? 'peruspakkaan' : 'pinoon ' + ('i' in t ? t.i + 1 : '')}`);
  };

  const down = (e: PE, c: number) => {
    if (e.button || finishing) return;
    const p = L.locate(s, c);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    from.current = { x: e.clientX, y: e.clientY, c, cards: s.stock.includes(c) ? [] : (p?.cards ?? []), on: false };
  };
  const over = (e: PE) => {
    const d = from.current;
    if (!d || !d.cards.length) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on && Math.hypot(dx, dy) < 6) return;
    d.on = true;
    setDrag({ cards: d.cards, dx, dy });
  };
  const up = (e: PE) => {
    const d = from.current;
    from.current = null;
    setDrag(null);
    if (!d) return;
    if (!d.on) return tap(d.c);
    const px = at[d.c].x + e.clientX - d.x, py = at[d.c].y + e.clientY - d.y;
    // The legal pile that the card overlaps most wins.
    let best: { t: L.Pile; o: number } | null = null;
    const test = (t: L.Pile, tx: number, y1: number, y2: number) => {
      const o = Math.max(0, cw - Math.abs(px - tx)) * Math.max(0, Math.min(py + ch, y2) - Math.max(py, y1));
      if (o > 0 && (!best || o > best.o) && L.move(s, d.c, t)) best = { t, o };
    };
    for (let i = 0; i < 4; i++) test({ k: 'found', i }, x(i), top, top + ch);
    for (let i = 0; i < 7; i++) test({ k: 'tab', i }, x(i), tabY, box.h + ch);
    const b = best as { t: L.Pile; o: number } | null;
    if (b) play(L.move(s, d.c, b.t), `${cardName(d.c)} ${b.t.k === 'found' ? 'peruspakkaan' : 'pinoon ' + ((b.t as { i: number }).i + 1)}`);
  };

  useEffect(() => {
    if (!finishing) return;
    const i = setInterval(() => {
      const cur = useStore.getState().apps.pasianssi, n = L.finishStep(cur);
      if (!n || useStore.getState().view !== null) return setFinishing(false);
      commit('pasianssi', stamp(cur, n), 'loput kortit peruspakkoihin', { merge: 60000 });
      if (n.won) setFinishing(false);
    }, 85);
    return () => clearInterval(i);
  }, [finishing]);

  const newDeal = (seed: number, d = s.draw) => commit('pasianssi', L.deal(seed, d), seed === s.seed ? 'sama jako alusta' : 'uusi jako');
  const help = () => {
    const h = L.hint(s);
    setGlow(h);
    if (h === null) useStore.setState({ toast: { id: -1, text: 'Siirtoja ei enää löydy. Kumoa tai kelaa taaksepäin.' } });
    setTimeout(() => setGlow(null), 1400);
  };

  return (
    <div className="app sol">
      <div className="tools">
        <Tool icon="plus" label="Uusi jako" text onClick={() => newDeal(Math.floor(Math.random() * 1e6))} />
        <Tool icon="undo" label="Kumoa" onClick={() => undo('pasianssi')} disabled={!canUndo} />
        <Tool icon="redo" label="Tee uudelleen" onClick={() => redo('pasianssi')} disabled={!canRedo} />
        <Tool icon="hint" label="Vihje" onClick={help} disabled={s.won} />
        <button type="button" className="ib wide" onClick={() => newDeal(s.seed, s.draw === 1 ? 3 : 1)} title="Aloittaa saman jaon alusta">{s.draw === 1 ? 'Yksi kortti' : 'Kolme korttia'}</button>
        <span className="grow" />
        <span className="stat"><span className="num">{s.moves}</span> siirtoa</span>
        <span className="stat"><Played s={s} running={!s.won && s.moves > 0} /></span>
      </div>
      <div className="felt" ref={ref} style={{ '--cw': cw + 'px', '--ch': ch + 'px' } as React.CSSProperties}>
        {box.w > 0 && <>
          {[0, 1, 2, 3].map((i) => <div key={i} className="slot" style={{ transform: `translate(${x(i)}px,${top}px)` }}>A</div>)}
          {s.tab.map((_, i) => <div key={i} className="slot" style={{ transform: `translate(${x(i)}px,${tabY}px)` }}>K</div>)}
          <button type="button" className={'slot turn' + (glow === 'stock' ? ' glow' : '')} style={{ transform: `translate(${x(6)}px,${top}px)` }} onClick={draw} disabled={!s.waste.length || !!s.stock.length} aria-label="Käännä pakka ympäri">↻</button>
          {DECK.map((c) => {
            const p = at[c], i = drag ? drag.cards.indexOf(c) : -1, held = i >= 0;
            if (!p) return null;
            const isTop = s.stock[s.stock.length - 1] === c, live = p.up || isTop;
            return (
              <button
                key={c} type="button" tabIndex={live ? 0 : -1} data-card={c}
                aria-label={p.up ? cardName(c) : isTop ? 'Käännä pakasta' : 'Kortti nurin'}
                className={'card' + (p.up ? L.red(c) ? ' red' : '' : ' down') + (held ? ' held' : '') + (glow === c || (glow === 'stock' && isTop) ? ' glow' : '')}
                style={{ transform: `translate(${p.x + (held ? drag!.dx : 0)}px,${p.y + (held ? drag!.dy : 0)}px)`, zIndex: held ? 200 + i : p.z + 1 }}
                onPointerDown={(e) => down(e, c)} onPointerMove={over} onPointerUp={up} onPointerCancel={() => { from.current = null; setDrag(null); }}
                onClick={(e) => { if (e.detail === 0) tap(c); }}
              >
                {p.up && <><b>{RANK[L.rank(c)]}</b><Pip s={L.suit(c)} /><i><Pip s={L.suit(c)} /></i></>}
              </button>
            );
          })}
          {L.canFinish(s) && !finishing && <button type="button" className="btn primary finish" onClick={() => setFinishing(true)}>Vie loput kortit</button>}
          {s.won && (
            <div className="result">
              <h3>Pasianssi meni läpi</h3>
              <p>{s.moves} siirtoa, {Math.floor(s.elapsed / 60000)} min {Math.floor(s.elapsed / 1000) % 60} s</p>
              <button type="button" className="btn primary" onClick={() => newDeal(Math.floor(Math.random() * 1e6))}>Uusi jako</button>
            </div>
          )}
        </>}
      </div>
    </div>
  );
}
