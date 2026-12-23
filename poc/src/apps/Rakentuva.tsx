import { useEffect, useRef, useState } from 'react';
import { addTimer, go } from '../actions';
import { build, stopBuild, useBuild } from '../ai/build';
import { inClaude, useAi } from '../ai/brain';
import { Icon } from '../icons';
import { blank, PART_NAME, progress, totals, TYPES, type Part, type Surface } from '../logic/kit';
import { useNow } from '../shell/Sky';
import { commit, open, patch, undo, useApp, useStore } from '../store';
import { Tool } from './common';
import { forecast, type Day } from './weather';

const TASKS = ['Retki Nuuksioon lauantaina', 'Viikon ruokalista ja ostokset', 'Salitreeni', 'Kokous asiakkaan kanssa', 'Muutto uuteen kotiin'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
type Set = (p: Partial<Part>) => void;

function Weather({ place }: { place: string }) {
  const [days, setDays] = useState<{ name: string; days: Day[] } | null>(null), [error, setError] = useState('');
  useEffect(() => {
    let on = true;
    setDays(null); setError('');
    forecast(place).then((d) => on && setDays(d)).catch((e: Error) => on && setError(inClaude ? 'Sääennuste näkyy vain GitHub-versiossa.' : e.message));
    return () => { on = false; };
  }, [place]);
  if (error) return <p className="mutd">{error}</p>;
  if (!days) return <p className="mutd">Haetaan ennustetta…</p>;
  return <><p className="mutd">{days.name}</p><ol className="days">{days.days.map((d) => <li key={d.date}><span>{d.name}</span><b className="num">{d.max}°</b><small className="num">{d.min}°</small><small>{d.text}</small><small className="num">{d.rain} %</small></li>)}</ol><small className="mutd">Ennuste: Open-Meteo. Prosentti on sateen todennäköisyys.</small></>;
}
function TimerPart({ p }: { p: Part }) {
  const now = useNow(500), t = useStore((s) => s.apps.ajastin.timers.find((x) => x.label === p.title));
  const left = t?.endAt ? Math.max(0, Math.ceil((t.endAt - now) / 1000)) : t?.done ? 0 : p.seconds!;
  return <div className="count2"><span className="num big">{Math.floor(left / 60)}.{String(left % 60).padStart(2, '0')}</span>{t?.endAt ? <button type="button" className="btn" onClick={() => open('ajastin')}>Avaa ajastin</button> : <button type="button" className="btn primary" onClick={() => addTimer(p.seconds!, p.title)}>{t?.done ? 'Uudelleen' : 'Käynnistä'}</button>}</div>;
}
function Check({ p, set }: { p: Part; set: Set }) {
  const [t, setT] = useState(''), items = p.items!;
  return <>
    <ul className="chk">{items.map((x, i) => <li key={i}><label><input type="checkbox" checked={x.done} onChange={() => set({ items: items.map((y, j) => (j === i ? { ...y, done: !y.done } : y)) })} /><span>{x.t}</span></label><button type="button" className="x" aria-label={`Poista ${x.t}`} onClick={() => set({ items: items.filter((_, j) => j !== i) })}><Icon n="close" s={13} /></button></li>)}</ul>
    <form onSubmit={(e) => { e.preventDefault(); if (t.trim()) { set({ items: [...items, { t: t.trim(), done: false }] }); setT(''); } }}><input value={t} onChange={(e) => setT(e.target.value)} placeholder="Lisää kohta" aria-label={`Lisää: ${p.title}`} /></form>
  </>;
}
function Table({ p, set }: { p: Part; set: Set }) {
  const sum = totals(p), rows = p.rows!;
  return <div className="tbl"><table>
    <thead><tr>{p.columns!.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{p.columns!.map((c, j) => <td key={j}><input value={r[j] ?? ''} aria-label={`${c}, rivi ${i + 1}`} onChange={(e) => set({ rows: rows.map((q, k) => (k === i ? p.columns!.map((_, l) => (l === j ? e.target.value : (q[l] ?? ''))) : q)) })} /></td>)}</tr>)}</tbody>
    {sum.some((x) => x !== null) && <tfoot><tr>{sum.map((x, i) => <td key={i}>{i === 0 && x === null ? 'Yhteensä' : x === null ? '' : x.toLocaleString('fi-FI', { maximumFractionDigits: 2 })}</td>)}</tr></tfoot>}
  </table><button type="button" className="btn" onClick={() => set({ rows: [...rows, p.columns!.map(() => '')] })}>Lisää rivi</button></div>;
}

function Body({ p, set, parts }: { p: Part; set: Set; parts: Part[] }) {
  switch (p.type) {
    case 'goal': { const k = progress(parts); return <>{p.text && <p>{p.text}</p>}{k !== null && <div className="prog"><i style={{ transform: `scaleX(${k})` }} /><span className="num">{Math.round(k * 100)} % tehty</span></div>}</>; }
    case 'checklist': return <Check p={p} set={set} />;
    case 'table': return <Table p={p} set={set} />;
    case 'weather': return <Weather place={p.place!} />;
    case 'notes': return <textarea value={p.text} rows={4} aria-label={p.title} placeholder="Kirjoita tähän" onChange={(e) => set({ text: e.target.value })} />;
    case 'timer': return <TimerPart p={p} />;
    case 'choice': return <div className="pick" role="group" aria-label={p.title}>{p.options!.map((o) => <button key={o} type="button" aria-pressed={p.picked === o} onClick={() => set({ picked: p.picked === o ? undefined : o })}>{o}</button>)}</div>;
    case 'counter': return <div className="count2"><button type="button" className="btn" aria-label="Vähennä" onClick={() => set({ value: p.value! - p.step! })}>−</button><span className="num big">{p.value!.toLocaleString('fi-FI')}{p.unit && <small> {p.unit}</small>}</span><button type="button" className="btn" aria-label="Lisää" onClick={() => set({ value: p.value! + p.step! })}>+</button>{p.target !== undefined && <small className="mutd">Tavoite {p.target} {p.unit}</small>}</div>;
    case 'link': return <button type="button" className="btn" onClick={() => { go(p.url!); open('selain'); }}>{p.url!.replace(/^https:\/\/(www\.)?/, '').slice(0, 40)}</button>;
  }
}

/** Dots fly in and gather along the edges of the parts, then the parts take their place. */
function assemble(host: HTMLElement, cv: HTMLCanvasElement) {
  const box = host.getBoundingClientRect(), x = cv.getContext('2d')!;
  cv.width = box.width; cv.height = box.height;
  const rects = [...host.querySelectorAll<HTMLElement>('.part')].map((p) => { const r = p.getBoundingClientRect(), k = box.width / (host.offsetWidth ? box.width : 1); return { x: (r.left - box.left) / k, y: (r.top - box.top) / k, w: r.width / k, h: Math.min(r.height / k, box.height) }; }).filter((r) => r.y < box.height);
  if (!rects.length) return;
  const dots = Array.from({ length: 420 }, (_, i) => {
    const r = rects[i % rects.length], t = Math.random() * 2 * (r.w + r.h);
    const [ex, ey] = t < r.w ? [t, 0] : t < r.w + r.h ? [r.w, t - r.w] : t < 2 * r.w + r.h ? [t - r.w - r.h, r.h] : [0, t - 2 * r.w - r.h];
    return { sx: Math.random() * box.width, sy: box.height + Math.random() * 60, ex: r.x + ex, ey: r.y + ey, d: Math.random() * 0.35 };
  });
  const start = performance.now(), ink = getComputedStyle(host).getPropertyValue('--acc');
  const draw = (now: number) => {
    const t = (now - start) / 900;
    x.clearRect(0, 0, cv.width, cv.height);
    if (t > 1.35) return;
    x.fillStyle = ink;
    x.globalAlpha = t < 1 ? 0.9 : Math.max(0, 1 - (t - 1) / 0.35);
    for (const p of dots) { const k = Math.max(0, Math.min(1, (t - p.d) / 0.62)), e = 1 - (1 - k) ** 3; x.fillRect(p.sx + (p.ex - p.sx) * e, p.sy + (p.ey - p.sy) * e, 2.5, 2.5); }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

export default function Rakentuva() {
  const s = useApp('rakentuva'), via = useAi((x) => x.via), { busy, error, offline } = useBuild();
  const past = useStore((x) => x.view !== null), can = useStore((x) => !!x.past.rakentuva?.length);
  const cur = s.list.find((x) => x.id === s.active), [text, setText] = useState(''), [adding, setAdding] = useState(false);
  const host = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), born = useRef(0);
  const fresh = !!cur && Date.now() - cur.made < 1500 && !calm && !past;
  useEffect(() => {
    if (!cur || !fresh || born.current === cur.made) return;
    born.current = cur.made;
    assemble(host.current!, cv.current!);
  }, [cur?.id, cur?.made]);

  const change = (f: (x: Surface) => Surface, label: string, merge = false) => cur && commit('rakentuva', { ...s, list: s.list.map((x) => (x === cur ? f(x) : x)) }, label, merge ? { merge: 15000 } : {});
  const set = (p: Part): Set => (n) => change((x) => ({ ...x, parts: x.parts.map((q) => (q === p ? { ...q, ...n } : q)) }), `täytettiin ${p.title}`, true);
  const drop = (id: string) => commit('rakentuva', { list: s.list.filter((x) => x.id !== id), active: s.active === id ? (s.list.filter((x) => x.id !== id).at(-1)?.id ?? '') : s.active }, `purettiin ${s.list.find((x) => x.id === id)?.title}`);

  return (
    <div className="app built">
      {s.list.length > 0 && (
        <div className="tabs" role="tablist" aria-label="Rakennetut kälit">
          {s.list.map((x) => <div key={x.id} className={'tab' + (x === cur ? ' on' : '')}><button type="button" role="tab" aria-selected={x === cur} onClick={() => patch('rakentuva', { ...s, active: x.id })}>{x.title}</button><button type="button" className="x" aria-label={`Pura ${x.title}`} onClick={() => drop(x.id)}><Icon n="close" s={14} /></button></div>)}
          <button type="button" className="ib" aria-label="Uusi käli" title="Uusi käli" onClick={() => patch('rakentuva', { ...s, active: '' })}><Icon n="plus" s={18} /></button>
        </div>
      )}
      <div className="bench" ref={host}>
        <canvas ref={cv} aria-hidden="true" />
        {!cur && (
          <div className="intro">
            <h3>Kerro tehtävä, käli kokoaa itsensä</h3>
            <p>{via === 'none' ? 'Ilman Claudea saat valmiin pohjan yleisimpiin tehtäviin. Kun kytket Clauden, osat ja sisältö tehdään juuri sinun tehtävääsi.' : 'Claude valitsee osat ja sisällön tehtävän mukaan. Kaikki osat toimivat, ja voit muuttaa niitä vapaasti.'}</p>
            <div className="goals">{TASKS.map((t) => <button key={t} type="button" className="btn" disabled={!!busy} onClick={() => void build(t)}>{t}</button>)}</div>
          </div>
        )}
        {cur && (
          <div className={'parts' + (fresh ? ' fresh' : '')} key={cur.id + cur.made}>
            {cur.parts.map((p, i) => (
              <section key={p.id} className={'part ' + p.type} style={{ '--i': i } as React.CSSProperties} aria-label={p.title}>
                <header><h3>{p.title}</h3><button type="button" className="x" aria-label={`Poista osa ${p.title}`} onClick={() => change((x) => ({ ...x, parts: x.parts.filter((q) => q !== p) }), `poistettiin osa ${p.title}`)}><Icon n="close" s={14} /></button></header>
                <Body p={p} set={set(p)} parts={cur.parts} />
              </section>
            ))}
          </div>
        )}
      </div>
      {adding && cur && <div className="addrow">{TYPES.filter((t) => t !== 'goal').map((t) => <button key={t} type="button" onClick={() => { change((x) => ({ ...x, parts: [...x.parts, blank(t)] }), `lisättiin ${PART_NAME[t].toLowerCase()}`); setAdding(false); }}>{PART_NAME[t]}</button>)}</div>}
      {error && <p className="line bad" role="alert">{error}</p>}
      {offline && cur && !error && <p className="line">Tämä on valmis pohja. <button type="button" onClick={() => useAi.setState({ setup: true })}>Kytke Claude</button>, niin sisältö tehdään tehtävääsi.</p>}
      <form className="go" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) { void build(text.trim(), !!cur && via !== 'none'); setText(''); } }}>
        {busy ? <><p>Rakennetaan: {busy}</p><button type="button" className="btn" onClick={stopBuild}>Pysäytä</button></> : <>
          {cur && <Tool icon="undo" label="Kumoa" onClick={() => undo('rakentuva')} disabled={!can} />}
          {cur && <Tool icon="plus" label="Lisää osa" pressed={adding} onClick={() => setAdding(!adding)} />}
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={cur && via !== 'none' ? 'Muuta: esim. lisää budjetti' : 'Mihin tarvitset kälin?'} aria-label="Tehtävä" />
          <button type="submit" className="btn primary" disabled={!text.trim()}>{cur && via !== 'none' ? 'Muuta' : 'Rakenna'}</button>
        </>}
      </form>
    </div>
  );
}
