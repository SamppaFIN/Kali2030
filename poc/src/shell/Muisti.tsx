// Muisti: time is depth. The newest moment is nearest, older ones wait further down the tunnel.
import { useEffect, useMemo, useRef, useState } from 'react';
import { aiReady, converse, Trouble } from '../ai/brain';
import { Icon } from '../icons';
import { NAMES } from '../logic/intent';
import { moments, recall, say, type Moment } from '../logic/recall';
import * as S from '../store';

const date = (t: number) => {
  const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? 'Tänään' : days === 1 ? 'Eilen' : d.toLocaleDateString('fi-FI', { weekday: 'long', day: 'numeric', month: 'numeric' });
};
const close = () => S.useStore.setState({ memory: null });

function Peek({ m, snap }: { m: Moment; snap?: S.Apps }) {
  const [url, set] = useState(''), img = m.app === 'paint' ? snap?.paint.img : null;
  useEffect(() => { if (!img) { set(''); return; } const u = URL.createObjectURL(img); set(u); return () => URL.revokeObjectURL(u); }, [img]);
  if (url) return <img src={url} alt="" />;
  const tab = m.app === 'muistio' ? snap?.muistio.tabs.find((t) => t.id === snap.muistio.active) : null;
  if (tab) return <pre>{tab.text.slice(0, 220)}</pre>;
  return <ul>{m.labels.slice(-4).map((l) => <li key={l}>{l}</li>)}{m.labels.length > 4 && <li>ja {m.labels.length - 4} muuta</li>}</ul>;
}

export default function Muisti({ first }: { first: string }) {
  const journal = S.useStore((s) => s.journal), history = S.useStore((s) => s.history);
  const list = useMemo(() => moments(journal), [journal]);
  const [pos, setPos] = useState(-1.5), aim = useRef(0), drag = useRef<{ y: number; at: number; moved: boolean } | null>(null);
  const [q, setQ] = useState(first), [hits, setHits] = useState<number[] | null>(null), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const ctl = useRef<AbortController | null>(null), field = useRef<HTMLInputElement>(null);
  const to = (i: number) => { aim.current = Math.max(0, Math.min(list.length - 1, i)); };

  useEffect(() => {
    let f = 0, last = performance.now();
    const step = (now: number) => {
      const k = 1 - Math.exp(-Math.min(200, now - last) * 0.0085);
      last = now;
      setPos((p) => { const d = aim.current - p; return Math.abs(d) < 0.01 ? aim.current : p + d * k; }); f = requestAnimationFrame(step); };
    f = requestAnimationFrame(step);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.target === field.current) return;
      if (e.key === 'ArrowUp') to(Math.round(aim.current) + 1);
      if (e.key === 'ArrowDown') to(Math.round(aim.current) - 1);
    };
    addEventListener('keydown', key, true);
    return () => { cancelAnimationFrame(f); removeEventListener('keydown', key, true); ctl.current?.abort(); };
  }, [list.length]);

  const search = async (question: string) => {
    ctl.current?.abort();
    setText('');
    if (!question.trim()) { setHits(null); return; }
    const found = recall(question, list, Date.now());
    setHits(found);
    if (found.length) to(found[0]);
    if (!aiReady()) { setText(found.length ? `${found.length === 1 ? 'Löytyi yksi hetki.' : `Löytyi ${found.length} hetkeä, lähin edessä.`}` : 'Muistista ei löytynyt sellaista hetkeä.'); return; }
    const c = (ctl.current = new AbortController());
    setBusy(true);
    try {
      const out = await converse({
        system: 'You answer questions about what the user has done in their workspace, from the log only. Answer in the user\'s language in one or two plain sentences with times. If the log does not tell, say so. End with the number of the best matching moment in square brackets, for example [12], or [-] when none fits.',
        turns: [{ role: 'user', content: `Now: ${new Date().toLocaleString('fi-FI')}\nLog, newest first:\n${list.slice(0, 300).map((m, i) => `${i}. ${new Date(m.from).toLocaleString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })} ${say(m)}`).join('\n')}\n\nQuestion: ${question}` }],
        signal: c.signal
      });
      const n = /\[(\d+)\]/.exec(out)?.[1];
      setText(out.replace(/\s*\[[\d-]*\]\s*/g, ' ').trim());
      if (n && list[+n]) { to(+n); setHits([+n, ...found.filter((x) => x !== +n)]); }
    } catch (e) { if (!c.signal.aborted) setText(e instanceof Trouble ? e.message : 'Kysymys ei mennyt perille. Yritä uudelleen.'); }
    if (ctl.current === c) setBusy(false);
  };
  useEffect(() => { if (first) void search(first); else field.current?.focus({ preventScroll: true }); }, []);

  const near = Math.round(pos), turn = (n: number) => { if (!hits?.length) return; const k = hits.indexOf(Math.round(aim.current)); to(hits[(k + n + hits.length) % hits.length]); };
  return (
    <div className="memory" role="dialog" aria-label="Muisti"
      onWheel={(e) => to(aim.current + Math.sign(e.deltaY) * -0.6 * Math.min(2, Math.abs(e.deltaY) / 60))}
      onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button, input, form')) drag.current = { y: e.clientY, at: aim.current, moved: false }; }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; if (Math.abs(e.clientY - d.y) > 6) d.moved = true; to(d.at + (e.clientY - d.y) / 70); }}
      onPointerUp={() => { if (drag.current?.moved) to(Math.round(aim.current)); drag.current = null; }}>
      <div className="tunnel">
        {[0, 1, 2, 3, 4, 5, 6].map((k) => <i key={k} style={{ transform: `translate3d(-50%, -50%, ${-((k + 1 - (((pos % 1) + 1) % 1)) * 420)}px)`, opacity: 0.55 - k * 0.07 }} />)}
        {list.map((m, i) => {
          const d = i - pos;
          if (d <= -0.98 || d > 9) return null;
          const snap = history.find((h) => h.id === m.id) ?? history.find((h) => h.id >= m.id && h.app === m.app), here = i === near, hit = hits?.includes(i);
          return (
            <article key={m.id} className={(here ? 'here' : '') + (hit ? ' hit' : '')} style={{ zIndex: 500 - i, pointerEvents: d < -0.4 ? 'none' : undefined, opacity: d < 0 ? Math.max(0, 1 + d) : Math.max(0.12, 1 - d * 0.1), transform: `translate(-50%, -50%) translate3d(${here ? 0 : (i % 2 ? 1 : -1) * Math.min(1, Math.abs(d)) * 150}px, ${-d * 34}px, ${-d * 300}px)` }}>
              <header><i className="chip" style={{ background: S.COLOUR[m.app] }}><Icon n={m.app === 'tila' ? 'time' : m.app} s={16} /></i><b>{m.app === 'tila' ? 'Työtila' : NAMES[m.app]}</b><time>{date(m.from)} {S.clock(m.from)}</time></header>
              <Peek m={m} snap={d < 4 ? snap?.apps : undefined} />
              {here && <footer>{snap && history.indexOf(snap) < history.length - 1
                ? <button type="button" className="btn primary" onClick={() => { S.look(history.indexOf(snap)); if (m.app !== 'tila') S.open(m.app); close(); }}>Palaa tähän hetkeen</button>
                : <span>{snap ? 'Tämä on nykyhetki' : 'Liian vanha palautettavaksi'}</span>}</footer>}
              {!here && <button type="button" className="lift" aria-label={`Lennä hetkeen ${date(m.from)} ${S.clock(m.from)}`} onClick={() => { if (!drag.current?.moved) to(i); }} />}
            </article>
          );
        })}
        {!list.length && <p className="empty">Muisti täyttyy, kun teet työtilassa jotain.</p>}
      </div>
      <div className="askm">
        {(text || busy) && <p role="status">{busy && !text ? 'Claude muistelee…' : text}{(hits?.length ?? 0) > 1 && <><button type="button" className="ib" aria-label="Uudempi osuma" onClick={() => turn(-1)}><Icon n="left" s={18} /></button><button type="button" className="ib" aria-label="Vanhempi osuma" onClick={() => turn(1)}><Icon n="right" s={18} /></button></>}</p>}
        <form onSubmit={(e) => { e.preventDefault(); void search(q); field.current?.blur(); }}>
          <Icon n="search" s={19} /><input ref={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kysy muistilta: mitä tein eilen?" aria-label="Kysy muistilta" enterKeyHint="search" />
          <button type="button" className="ib" aria-label="Sulje Muisti" onClick={close}><Icon n="close" /></button>
        </form>
        {list.length > 1 && <input type="range" min={0} max={list.length - 1} step={1} value={list.length - 1 - Math.max(0, Math.min(list.length - 1, near))} aria-label="Hetki" onChange={(e) => to(list.length - 1 - +e.target.value)} />}
      </div>
    </div>
  );
}
