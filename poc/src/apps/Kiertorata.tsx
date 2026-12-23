import { useEffect, useRef, useState } from 'react';
import { needAi, useAi } from '../ai/brain';
import { answer, clearSwarm, launch, stopSwarm } from '../ai/swarm';
import { Icon } from '../icons';
import { useApp, useStore, type Agent } from '../store';
import { useSize } from './common';

const STATE: Record<Agent['state'], string> = { waits: 'Odottaa vuoroa', works: 'Työssä', asks: 'Odottaa sinua', done: 'Valmis', failed: 'Ei onnistunut', stopped: 'Pysäytetty' };
const GOALS = ['Järjestä uudenvuoden juhlat kahdeksalle', 'Suunnittele viikonloppuretki Nuuksioon', 'Tee työhakemuspohja ja muistilista haastatteluun', 'Suunnittele viikon ruoat ja ostoslista alle 90 eurolla'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function Orbit({ goal, agents, live, pick }: { goal: string; agents: Agent[]; live: boolean; pick: (id: string) => void }) {
  const [ref, box] = useSize();
  const nodes = useRef<(HTMLButtonElement | null)[]>([]), turn = useRef(0.6), drag = useRef<{ x: number; t: number } | null>(null), moved = useRef(false);
  useEffect(() => {
    if (!box.w) return;
    let f = 0, last = performance.now();
    const rx = Math.min(box.w * 0.4, 330), ry = Math.min(box.h * 0.33, 92);
    const draw = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (live && !drag.current && !calm) turn.current += dt * 0.00022;
      nodes.current.forEach((n, i) => {
        if (!n) return;
        const a = turn.current + (i / agents.length) * Math.PI * 2, d = (Math.sin(a) + 1) / 2; // 1 = nearest
        n.style.transform = `translate(-50%, -50%) translate(${box.w / 2 + Math.cos(a) * rx}px, ${box.h / 2 + Math.sin(a) * ry}px) scale(${0.78 + d * 0.3})`;
        n.style.zIndex = String(Math.round(d * 20) + (d > 0.5 ? 20 : 0));
        n.style.opacity = String(0.62 + d * 0.38);
      });
      f = requestAnimationFrame(draw);
    };
    f = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(f);
  }, [box.w, box.h, live, agents.length]);
  return (
    <div className="orbit" ref={ref}
      onPointerDown={(e) => { drag.current = { x: e.clientX, t: turn.current }; moved.current = false; }}
      onPointerMove={(e) => { const d = drag.current; if (!d) return; if (Math.abs(e.clientX - d.x) > 5) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId); } turn.current = d.t - (e.clientX - d.x) * 0.006; }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <svg aria-hidden="true"><ellipse cx="50%" cy="50%" rx={Math.min(box.w * 0.4, 330)} ry={Math.min(box.h * 0.33, 92)} /></svg>
      <div className={'core' + (live ? ' live' : '')}><b>{goal}</b></div>
      {agents.map((a, i) => (
        <button key={a.id} ref={(n) => { nodes.current[i] = n; }} type="button" className={'sat ' + a.state} onClick={() => { if (!moved.current) pick(a.id); }}>
          <b>{a.name}</b><span>{a.state === 'asks' ? 'Kysyy sinulta' : a.state === 'works' ? `${a.percent} %` : STATE[a.state]}</span>
        </button>
      ))}
    </div>
  );
}

export default function Kiertorata() {
  const { mission: m } = useApp('kiertorata');
  const via = useAi((s) => s.via), past = useStore((s) => s.view !== null);
  const [text, setText] = useState(''), [open, setOpen] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const live = !!m && (m.state === 'works' || m.state === 'plans');
  const start = (g: string) => { if (g.trim() && needAi()) { setText(''); setOpen(null); launch(g); } };
  const pick = (id: string) => { setOpen(open === id ? null : id); list.current?.querySelector(`[data-agent="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };

  return (
    <div className="app swarm">
      {!m && (
        <div className="intro">
          <h3>Kerro tavoite, parvi hoitaa</h3>
          <p>Claude jakaa tavoitteen agenteille. Ne laskevat, hakevat tietoa, kirjoittavat tiedostoja ja rakentavat käliä yhtä aikaa, ja kysyvät sinulta, kun päätös on sinun.</p>
          <div className="goals">{GOALS.map((g) => <button key={g} type="button" className="btn" onClick={() => (via === 'none' ? setText(g) : start(g))}>{g}</button>)}</div>
        </div>
      )}
      {m && <>
        <Orbit goal={m.goal} agents={m.agents} live={live} pick={pick} />
        {m.state === 'plans' && <p className="line">Claude jakaa työtä…</p>}
        {m.summary && <p className="sum">{m.summary}</p>}
        {m.error && <p className="line bad">{m.error}</p>}
        <ul ref={list}>
          {m.agents.map((a) => (
            <li key={a.id} data-agent={a.id} className={a.state}>
              <button type="button" className="who" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>
                <b>{a.name}</b><span>{a.state === 'waits' && a.after.length ? `Odottaa: ${a.after.join(', ')}` : a.state === 'works' ? (a.log.at(-1) ?? 'Aloittaa') : STATE[a.state]}</span><em className="num">{a.state === 'works' || a.state === 'asks' ? `${a.percent} %` : ''}</em>
              </button>
              <i className="bar2" style={{ transform: `scaleX(${a.percent / 100})` }} />
              {a.question && (
                <div className="ask"><p>{a.question.text}</p><div>{a.question.options.map((o, n) => <button key={o} type="button" className={'btn' + (n ? '' : ' primary')} disabled={past} onClick={() => answer(a.id, o)}>{o}</button>)}</div></div>
              )}
              {a.result && (open === a.id || a.state === 'done' || a.state === 'failed') && <p className="res">{a.result}</p>}
              {open === a.id && <div className="log"><p>{a.task}</p>{a.log.map((l, i) => <p key={i}>{l}</p>)}</div>}
            </li>
          ))}
        </ul>
      </>}
      <form className="go" onSubmit={(e) => { e.preventDefault(); start(text); }}>
        {live
          ? <><p>{m!.agents.filter((a) => a.state === 'done').length} / {m!.agents.length || '–'} agenttia valmiina</p><button type="button" className="btn" onClick={stopSwarm}>Pysäytä</button></>
          : <><input value={text} onChange={(e) => setText(e.target.value)} placeholder={m ? 'Uusi tavoite' : 'Mitä haluat saada aikaan?'} aria-label="Tavoite" />
            {m && !text && <button type="button" className="ib" aria-label="Sulje tehtävä" onClick={clearSwarm}><Icon n="trash" s={19} /></button>}
            {m && !text && m.state !== 'done' && <button type="button" className="btn" onClick={() => start(m.goal)}>Yritä uudelleen</button>}
            {(!m || text) && <button type="submit" className="btn primary" disabled={!text.trim()}>{via === 'none' ? 'Kytke Claude' : 'Käynnistä'}</button>}</>}
      </form>
    </div>
  );
}
