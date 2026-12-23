import { useEffect, useMemo, useRef, useState } from 'react';
import { run } from '../actions';
import { Icon } from '../icons';
import { AiPanel } from '../ai/AiPanel';
import { ask, inClaude, useAi } from '../ai/brain';
import { useSpeech } from '../ai/speech';
import { EXAMPLES, NAMES, parse, sure, type Result } from '../logic/intent';
import * as S from '../store';

const NONE: S.FileItem[] = [];
export function Dock() {
  const order = S.useStore((s) => s.ui.order), nav = useRef<HTMLElement>(null);
  // On a phone the row scrolls: keep the front app's icon in sight.
  useEffect(() => { const n = nav.current, b = n?.querySelector<HTMLElement>('[aria-current=true]'); if (n && b) n.scrollTo({ left: b.offsetLeft - n.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); }, [order[0]]);
  return (
    <nav className="dock" aria-label="Sovellukset" ref={nav}>
      {S.APPS.map((a) => (
        <button key={a} type="button" title={NAMES[a]} aria-label={NAMES[a]} className={order.includes(a) ? 'on' : ''} aria-current={order[0] === a}
          onClick={() => { if (S.useStore.getState().view !== null) S.look(null); S.open(a); }}>
          <i style={{ background: S.COLOUR[a] }}><Icon n={a} /></i>
        </button>
      ))}
    </nav>
  );
}

export function Intent() {
  const [text, setText] = useState('');
  const [on, setOn] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const guest = S.useStore((s) => !!s.ui.guest), all = S.useStore((s) => s.apps.tiedostot.files), files = guest ? NONE : all;
  const via = useAi((s) => s.via), busy = useAi((s) => s.busy), panel = useAi((s) => s.open);
  const rules = useMemo(() => parse(text, { files }), [text, files]);
  // Claude goes first when it is there and the rules are only guessing.
  const results = useMemo((): (Result & { claude?: boolean; swarm?: boolean })[] => {
    if (!text.trim() || (via === 'none' && inClaude)) return rules;
    const c = { title: via === 'none' ? 'Kytke Claude, niin voit pyytää vapaasti' : 'Pyydä Claudea', detail: via === 'none' ? undefined : 'Tekee tämän sovelluksilla', action: { do: 'deep' } as const, claude: true };
    if (via === 'none' || sure(text, rules[0])) return [...rules.slice(0, 5), c];
    const team = { title: 'Anna parvelle', detail: 'Usea agentti yhtä aikaa', app: 'kiertorata' as const, action: { do: 'swarm', goal: text.trim() } as const };
    return text.trim().split(/\s+/).length >= 4 ? [c, team, ...rules.slice(0, 4)] : [c, ...rules.slice(0, 5)];
  }, [rules, via, text]);
  const mic = useSpeech((t, done) => { setText(t); setSel(0); setOn(true); if (done) input.current?.focus(); }, S.toast);
  const pick = Math.min(sel, results.length - 1);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); } };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  const go = (i: number) => {
    const r = results[i];
    if (!r || (r.claude && busy)) return;
    setText(''); setSel(0); setOn(false);
    input.current?.blur();
    if (r.claude) { if (via === 'none') useAi.setState({ setup: true }); else void ask(text.trim()); return; }
    useAi.setState({ open: busy });
    run(r.action);
  };

  return (
    <div className="intent">
      {panel && !guest && !(on && text.trim()) && <AiPanel />}
      {on && (text.trim() || !panel) && (
        <div className="results" id="tulokset" role="listbox" aria-label="Ehdotukset" onPointerDown={(e) => e.preventDefault()}>
          {!text.trim() && <p>Kirjoita, mitä haluat. Esimerkiksi:</p>}
          {!text.trim() && EXAMPLES.map((x) => <button key={x} type="button" role="option" aria-selected={false} onClick={() => { setText(x); setSel(0); }}><b>{x}</b></button>)}
          {results.map((r, i) => (
            <button key={r.title} id={'tulos-' + i} type="button" role="option" aria-selected={i === pick} onClick={() => go(i)}>
              {r.claude && <i className="chip" style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}><Icon n="claude" s={16} /></i>}
              {r.app && <i className="chip" style={{ background: S.COLOUR[r.app] }}><Icon n={r.app} s={16} /></i>}
              <b>{r.title}</b>{r.detail && <span>{r.detail}</span>}
            </button>
          ))}
          {!text.trim() && !inClaude && <button type="button" onClick={() => { setOn(false); input.current?.blur(); useAi.setState({ setup: true }); }}><i className="chip" style={{ background: 'var(--acc)', color: 'var(--acc-ink)' }}><Icon n="claude" s={16} /></i><b>{via === 'key' ? 'Clauden asetukset' : 'Kytke Claude'}</b></button>}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); go(pick); }}>
        <Icon n="search" s={19} />
        <input
          ref={input} value={text} placeholder={mic.on ? 'Kuuntelen…' : busy ? 'Claude työskentelee' : 'Mitä haluat tehdä?'} aria-label="Aikomus" autoComplete="off" autoCapitalize="off" enterKeyHint="go"
          role="combobox" aria-expanded={on} aria-controls="tulokset" aria-activedescendant={results.length ? 'tulos-' + pick : undefined}
          onFocus={() => setOn(true)} onBlur={() => setOn(false)}
          onChange={(e) => { setText(e.target.value); setSel(0); setOn(true); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(Math.min(results.length - 1, pick + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(0, pick - 1)); }
            if (e.key === 'Escape') { setText(''); input.current?.blur(); }
          }}
        />
        {mic.ready && <button type="button" className="ib" aria-label={mic.on ? 'Lopeta sanelu' : 'Sanele'} title={mic.on ? 'Lopeta sanelu' : 'Sanele'} aria-pressed={mic.on} onClick={mic.toggle}><Icon n="mic" s={20} /></button>}
      </form>
    </div>
  );
}

export function Timeline() {
  const history = S.useStore((s) => s.history), view = S.useStore((s) => s.view), front = S.useStore((s) => s.ui.order[0]);
  const [playing, setPlaying] = useState(false);
  const last = history.length - 1, i = view ?? last, h = history[i];

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const s = S.useStore.getState();
      if (s.view === null) setPlaying(false); else S.look(s.view + 1);
    }, 260);
    return () => clearInterval(t);
  }, [playing]);

  return (
    <div className={'timeline' + (view !== null ? ' past' : '')}>
      {view !== null && (
        <div className="moment">
          <p><i style={{ background: S.COLOUR[h.app] }} /><b>{S.clock(h.t, true)}</b> {h.app === 'tila' ? h.label : `${NAMES[h.app]}: ${h.label}`}</p>
          <div>
            <button type="button" className="btn primary" onClick={() => S.restore()}>Palauta kaikki</button>
            {front && <button type="button" className="btn" onClick={() => S.restore(front)}>Vain {NAMES[front].toLowerCase()}</button>}
            <button type="button" className="btn" onClick={() => { setPlaying(false); S.look(null); }}>Nykyhetkeen</button>
          </div>
        </div>
      )}
      <div className="track">
        <button type="button" className="ib" disabled={last < 1} aria-label={playing ? 'Pysäytä' : 'Toista historia'} title={playing ? 'Pysäytä' : 'Toista historia'}
          onClick={() => { if (!playing && view === null) S.look(0); setPlaying(!playing); }}><Icon n={playing ? 'pause' : 'play'} s={18} /></button>
        <div className="rail">
          <div className="ticks" aria-hidden="true">
            {history.map((x, n) => <i key={x.id} style={{ left: `${(n / Math.max(1, last)) * 100}%`, background: S.COLOUR[x.app] }} />)}
          </div>
          <input type="range" min={0} max={Math.max(1, last)} value={last ? i : 1} disabled={last < 1} aria-label="Aikajana"
            aria-valuetext={`${S.clock(h.t, true)} ${h.label}`} onChange={(e) => { setPlaying(false); S.look(+e.target.value); }} />
        </div>
        <span className="now">{view === null ? 'Nyt' : S.clock(h.t)}</span>
      </div>
    </div>
  );
}
