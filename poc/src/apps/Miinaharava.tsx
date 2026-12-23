import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../icons';
import * as L from '../logic/mines';
import { advise } from '../logic/minesolve';
import { commit, portrait, toast, undo, useApp, useStore } from '../store';
import { mmss, Played, played, Tool, useSize } from './common';

interface CellProps { i: number; label: string; cls: string; text: string; focus: boolean }
const Cell = memo(({ i, label, cls, text, focus }: CellProps) => (
  <button type="button" data-i={i} className={'cell ' + cls} aria-label={label} tabIndex={focus ? 0 : -1}>
    {text === 'flag' ? <Icon n="flag" s={17} /> : text === 'mine' ? <Icon n="miinaharava" s={18} /> : text}
  </button>
));

export default function Miinaharava() {
  const s = useApp('miinaharava');
  const [flagging, setFlagging] = useState(false);
  const [cur, setCur] = useState(0), [tips, setTips] = useState<number[]>([]);
  const [ref, box] = useSize();
  const grid = useRef<HTMLDivElement>(null);
  const press = useRef<{ t: number; i: number; x: number; y: number; done: boolean } | null>(null);
  const over = s.status === 'won' || s.status === 'lost';
  const nums = useMemo(() => s.open.map((_, i) => L.count(s, i)), [s.mine]);
  const size = Math.max(30, Math.min(44, Math.floor(Math.min((box.w - 16) / s.w, (box.h - 16) / s.h))));
  const left = s.n - s.flag.filter(Boolean).length;

  const act = (n: L.Mines | null, label: string, merge?: number) => {
    if (!n) return;
    const ended = n.status === 'won' || n.status === 'lost';
    const next = { ...n, elapsed: s.mine ? played(s) : 0, lastAt: ended ? null : Date.now() };
    if (n.status === 'won' && !s.rewound) {
      const b = n.best[n.level];
      if (b === undefined || next.elapsed < b) next.best = { ...n.best, [n.level]: next.elapsed };
    }
    commit('miinaharava', next, n.status === 'lost' ? 'osuma miinaan' : n.status === 'won' ? 'kenttä raivattu' : label, { merge });
    if (n.status === 'lost') navigator.vibrate?.(180);
  };
  const flag = (i: number) => act(L.toggleFlag(s, i), s.flag[i] ? 'lippu pois' : 'lippu');
  const open = (i: number) => (flagging && !s.open[i] ? flag(i) : act(L.openCell(s, i), 'avattiin ruutu'));
  const start = (level: L.Level) => { setCur(0); commit('miinaharava', L.newMines(level, s.best, portrait()), 'uusi peli', { undo: false }); };
  // Step back to just before the mine. The result no longer counts as a record.
  const rewind = () => {
    undo('miinaharava');
    const m = useStore.getState().apps.miinaharava;
    commit('miinaharava', { ...m, rewound: true, lastAt: null }, 'palattiin ennen miinaa', { undo: false });
  };

  const help = () => {
    const a = advise(s), at = (i: number) => `rivi ${Math.floor(i / s.w) + 1}, sarake ${(i % s.w) + 1}`;
    setTips(a.safe.length ? a.safe : a.guess ? [a.guess.cell] : []);
    if (!a.safe.length && a.guess && s.status === 'play') toast(`Varmaa ruutua ei ole. Pienin riski on ${at(a.guess.cell)}: noin ${Math.round(a.guess.risk * 100)} %.`);
    setTimeout(() => setTips([]), 2600);
  };
  const cell = (e: { target: EventTarget }) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
    return b ? +b.dataset.i! : -1;
  };
  const cancel = () => { if (press.current) clearTimeout(press.current.t); };
  useEffect(() => cancel, []);

  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -s.w, ArrowDown: s.w }[e.key];
    if (d) {
      e.preventDefault();
      const n = cur + d;
      if (n < 0 || n >= s.w * s.h || (Math.abs(d) === 1 && Math.floor(n / s.w) !== Math.floor(cur / s.w))) return;
      setCur(n);
      grid.current?.querySelector<HTMLElement>(`[data-i="${n}"]`)?.focus();
    } else if (e.key === 'f' || e.key === 'l') { e.preventDefault(); flag(cur); }
  };

  return (
    <div className="app mines">
      <div className="tools">
        <select value={s.level} onChange={(e) => start(e.target.value as L.Level)} aria-label="Vaikeustaso">
          {(Object.keys(L.LEVELS) as L.Level[]).map((l) => <option key={l} value={l}>{L.LEVELS[l].name}</option>)}
        </select>
        <Tool icon="plus" label="Uusi peli" onClick={() => start(s.level)} />
        <Tool icon="flag" label="Liputa" text pressed={flagging} onClick={() => setFlagging(!flagging)} />
        <Tool icon="hint" label="Vihje" onClick={help} disabled={over} />
        <span className="grow" />
        <span className="stat"><span className="num">{left}</span> miinaa</span>
        <span className="stat"><Played s={s} running={s.status === 'play'} /></span>
      </div>
      <div className="field" ref={ref}>
        <div
          ref={grid} className={'grid' + (over ? ' over' : '')} role="group" aria-label={`Miinakenttä ${s.w} × ${s.h}`}
          style={{ gridTemplateColumns: `repeat(${s.w}, ${size}px)`, gridAutoRows: size + 'px' }}
          onKeyDown={key}
          onContextMenu={(e) => { e.preventDefault(); const i = cell(e); if (i >= 0 && !press.current?.done) flag(i); }}
          onPointerDown={(e) => {
            cancel();
            const i = cell(e);
            press.current = { i, x: e.clientX, y: e.clientY, done: false, t: 0 };
            if (e.pointerType !== 'mouse' && i >= 0 && !s.open[i])
              press.current.t = window.setTimeout(() => { press.current!.done = true; navigator.vibrate?.(25); flag(i); }, 340);
          }}
          onPointerMove={(e) => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 9) cancel(); }}
          onPointerUp={cancel} onPointerCancel={cancel}
          onClick={(e) => { const i = cell(e); if (i < 0 || (press.current?.done && e.detail)) return; setCur(i); open(i); }}
        >
          {s.open.map((o, i) => {
            const mine = !!s.mine?.[i], n = nums[i], pos = `rivi ${Math.floor(i / s.w) + 1}, sarake ${(i % s.w) + 1}`;
            const showMine = s.status === 'lost' && mine && !s.flag[i], wrong = s.status === 'lost' && s.flag[i] && !mine;
            const text = showMine ? 'mine' : s.flag[i] ? 'flag' : o && n ? String(n) : '';
            const cls = (o || showMine ? 'open' : '') + (o && n ? ' n' + n : '') + (s.hit === i ? ' hit' : '') + (wrong ? ' wrong' : '') + (s.flag[i] ? ' flagged' : '') + (tips.includes(i) ? ' tip2' : '');
            return <Cell key={i} i={i} cls={cls} text={text} focus={i === cur} label={`${pos}: ${showMine ? 'miina' : s.flag[i] ? 'lippu' : o ? (n || 'tyhjä') : 'avaamatta'}`} />;
          })}
        </div>
      </div>
      <div className={'verdict ' + s.status} role="status">
        {s.status === 'lost' && <><b>Osuit miinaan.</b><button type="button" className="btn primary" onClick={rewind}>Palaa ennen miinaa</button></>}
        {s.status === 'won' && <><b>Kenttä raivattu ajassa {mmss(s.elapsed)}.</b>{s.rewound && <span>Kävit ajassa taaksepäin, joten tulos ei ole ennätys.</span>}<button type="button" className="btn primary" onClick={() => start(s.level)}>Uusi peli</button></>}
        {!over && <span>{s.best[s.level] !== undefined ? `Paras aikasi: ${mmss(s.best[s.level]!)}` : 'Paina pitkään tai klikkaa hiiren oikealla, niin liputat ruudun.'}</span>}
      </div>
    </div>
  );
}
