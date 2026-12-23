import { useEffect, useRef, useState } from 'react';
import { inClaude, searchWeb } from '../ai/brain';
import { browse, go } from '../actions';
import { Icon } from '../icons';
import { embeds, frameUrl, host, label, SEARCH, toUrl, wikipedia, type Hit } from '../logic/web';
import { commit, patch, uid, useApp, useStore, type Page } from '../store';
import { Tool } from './common';

const PLACES: [string, string][] = [
  ['Wikipedia', 'https://fi.wikipedia.org/wiki/Wikipedia:Etusivu'], ['Ilmatieteen laitos', 'https://www.ilmatieteenlaitos.fi/saa/tampere'],
  ['Kartta', 'https://www.openstreetmap.org/#map=12/61.4978/23.761'], ['Excalidraw', 'https://excalidraw.com/'],
  ['Internet Archive', 'https://archive.org/'], ['Project Gutenberg', 'https://www.gutenberg.org/browse/languages/fi']
];
const MINE: [string, string][] = ['AI-Koulu', 'GlobeCiv3', 'Eldritch', 'BandRock', 'Resonance', 'Vaihtokaupat', 'Harakka', 'Kali2030'].map((n) => [n === 'Kali2030' ? 'Käli 2030 -konseptit' : n, `https://samppafin.github.io/${n}/`]);

const Out = ({ url, children }: { url: string; children: string }) => <a className="btn primary" href={url} target="_blank" rel="noopener noreferrer">{children}</a>;

function Start({ marks }: { marks: Page['marks'] }) {
  const drop = (url: string) => { const s = useStore.getState().apps.selain; commit('selain', { ...s, marks: s.marks.filter((m) => m.url !== url) }, 'kirjanmerkki pois'); };
  const list = (items: [string, string][]) => <div className="places">{items.map(([n, u]) => <button key={u} type="button" onClick={() => go(u)}><b>{n}</b><small>{host(u)}</small></button>)}</div>;
  return (
    <div className="start">
      {inClaude && <p className="none">Claudessa sivut eivät avaudu työtilan sisään, vaan omaan välilehteensä. Haku toimii täällä: Claude etsii verkosta ja kertoo lähteet.</p>}
      {marks.length > 0 && <><h3>Kirjanmerkit</h3><ul>{marks.map((m) => <li key={m.url}><button type="button" className="open" onClick={() => go(m.url)}><span><b>{m.name}</b><small>{m.url.replace(/^https:\/\/(www\.)?/, '')}</small></span></button><Tool icon="trash" label={`Poista ${m.name}`} onClick={() => drop(m.url)} /></li>)}</ul></>}
      <h3>Avautuvat täällä</h3>{list(PLACES)}
      <h3>Samin projektit</h3>{list(MINE)}
    </div>
  );
}

function Search({ q }: { q: string }) {
  const [hits, setHits] = useState<Hit[] | null>(null), [answer, setAnswer] = useState(''), [error, setError] = useState(''), [again, setAgain] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setHits(null); setAnswer(''); setError('');
    const done = inClaude
      ? searchWeb(q, c.signal, setAnswer).then((r) => { setAnswer(r.text); setHits(r.sources.map((s) => ({ title: s.title || host(s.url), text: host(s.url), url: s.url }))); })
      : wikipedia(q, c.signal).then(setHits);
    done.catch((e: Error) => { if (!c.signal.aborted) { setHits([]); setError(e instanceof TypeError ? 'Haku ei onnistunut. Tarkista verkko.' : e.message); } });
    return () => c.abort();
  }, [q, again]);
  const web = `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
  return (
    <div className="start">
      {answer && <p className="answer">{answer}</p>}
      {!hits && !answer && <p className="none">{inClaude ? 'Claude etsii verkosta…' : 'Haetaan Wikipediasta…'}</p>}
      {error && <p className="none bad">{error} <button type="button" className="btn" onClick={() => setAgain(again + 1)}>Yritä uudelleen</button></p>}
      {hits && !hits.length && !error && !answer && <p className="none">Wikipediasta ei löytynyt mitään haulla ”{q}”.</p>}
      {!!hits?.length && <ul>
        {hits.map((h) => {
          const inside = <>{h.img && <img src={h.img} alt="" loading="lazy" />}<span><b>{h.title}</b><small>{h.text}</small></span></>;
          return <li key={h.url}>{inClaude ? <a className="open" href={h.url} target="_blank" rel="noopener noreferrer">{inside}</a> : <button type="button" className="open" onClick={() => go(h.url)}>{inside}</button>}</li>;
        })}
      </ul>}
      <p className="wider"><a className="btn" href={web} target="_blank" rel="noopener noreferrer">Hae koko verkosta uuteen välilehteen</a></p>
    </div>
  );
}

function Site({ url, seen }: { url: string; seen: boolean }) {
  const [state, setState] = useState<'load' | 'ready'>('load'), [tip, setTip] = useState(true);
  const how = inClaude ? 'no' : embeds(url), h = host(url);
  if (how === 'no') return (
    <div className="refused" hidden={!seen}>
      <h3>{inClaude ? `${h} avautuu omaan välilehteen` : `${h} ei suostu näkymään työtilan sisällä`}</h3>
      <p>{inClaude ? 'Claude ei näytä muita sivustoja työtilan sisällä.' : 'Sivusto on kieltänyt näyttämisen toisen sivun sisällä. Sen voi avata vain omaan välilehteen.'}</p>
      <Out url={url}>Avaa välilehdessä</Out>
    </div>
  );
  return (
    <div className="site" hidden={!seen}>
      {state === 'load' && <p className="loading">Avataan {h}…</p>}
      <iframe
        title={h} src={frameUrl(url)} onLoad={() => setState('ready')} referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen; encrypted-media; picture-in-picture"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-pointer-lock"
      />
      {how === 'unknown' && tip && <p className="tip"><span>Jäikö sivu tyhjäksi? Silloin {h} estää upotuksen.</span><a href={url} target="_blank" rel="noopener noreferrer">Avaa välilehdessä</a><button type="button" className="ib" aria-label="Piilota vihje" onClick={() => setTip(false)}><Icon n="close" s={16} /></button></p>}
    </div>
  );
}

export default function Selain() {
  const s = useApp('selain');
  const tab = s.tabs.find((t) => t.id === s.active) ?? s.tabs[0], url = tab?.url ?? '';
  const shown = url.startsWith(SEARCH) ? url.slice(SEARCH.length) : url;
  const [text, setText] = useState(shown), [nonce, setNonce] = useState<Record<string, number>>({});
  const input = useRef<HTMLInputElement>(null), visited = useRef(new Set<string>());
  if (tab) visited.current.add(tab.id);
  useEffect(() => { setText(shown); }, [shown, tab?.id]);

  const set = (n: Partial<Page>, what?: string) => (what ? commit('selain', { ...s, ...n }, what, { undo: false }) : patch('selain', { ...s, ...n }));
  const hop = (from: 'back' | 'fwd', to: 'back' | 'fwd') => {
    const list = tab[from], next = list[list.length - 1];
    if (next === undefined) return;
    set({ tabs: s.tabs.map((t) => (t === tab ? { ...t, url: next, [from]: list.slice(0, -1), [to]: [...tab[to], url] } : t)) }, next ? `avattiin ${label(next)}` : 'aloitussivu');
  };
  const add = () => { const id = uid(); set({ tabs: [...s.tabs, { id, url: '', back: [], fwd: [] }], active: id }); requestAnimationFrame(() => input.current?.focus()); };
  const close = (id: string) => {
    const i = s.tabs.findIndex((t) => t.id === id), tabs = s.tabs.filter((t) => t.id !== id);
    if (!tabs.length) tabs.push({ id: uid(), url: '', back: [], fwd: [] });
    set({ tabs, active: s.active === id ? tabs[Math.max(0, i - 1)].id : s.active }, `suljettiin ${label(s.tabs[i].url)}`);
  };
  const site = !!url && !url.startsWith(SEARCH), marked = s.marks.some((m) => m.url === url);

  return (
    <div className="app web">
      <div className="tabs" role="tablist" aria-label="Selaimen välilehdet">
        {s.tabs.map((t) => (
          <div key={t.id} className={'tab' + (t === tab ? ' on' : '')}>
            <button type="button" role="tab" aria-selected={t === tab} onClick={() => set({ active: t.id })}>{label(t.url)}</button>
            <button type="button" className="x" aria-label={`Sulje ${label(t.url)}`} onClick={() => close(t.id)}><Icon n="close" s={14} /></button>
          </div>
        ))}
        <button type="button" className="ib" aria-label="Uusi välilehti" title="Uusi välilehti" onClick={add}><Icon n="plus" s={18} /></button>
      </div>
      <div className="tools">
        <Tool icon="left" label="Edellinen" onClick={() => hop('back', 'fwd')} disabled={!tab?.back.length} />
        <Tool icon="right" label="Seuraava" onClick={() => hop('fwd', 'back')} disabled={!tab?.fwd.length} />
        <Tool icon="reload" label="Lataa uudelleen" onClick={() => setNonce({ ...nonce, [tab.id]: (nonce[tab.id] ?? 0) + 1 })} disabled={!url} />
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { browse(text); input.current?.blur(); } }}>
          <input ref={input} value={text} aria-label="Osoite tai haku" placeholder="Osoite tai haku" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go"
            onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setText(shown); e.currentTarget.blur(); } }} />
        </form>
        <Tool icon="star" label={marked ? 'Poista kirjanmerkki' : 'Lisää kirjanmerkki'} pressed={marked} disabled={!site}
          onClick={() => commit('selain', { ...s, marks: marked ? s.marks.filter((m) => m.url !== url) : [...s.marks, { url, name: host(url) }] }, marked ? 'kirjanmerkki pois' : `kirjanmerkki ${host(url)}`)} />
        {site && <a className="ib" href={url} target="_blank" rel="noopener noreferrer" aria-label="Avaa omaan välilehteen" title="Avaa omaan välilehteen"><Icon n="out" s={20} /></a>}
      </div>
      <div className="view">
        {url === '' && <Start marks={s.marks} />}
        {url.startsWith(SEARCH) && <Search key={(nonce[tab.id] ?? 0) + url} q={shown} />}
        {/* Tabs that have been looked at stay loaded, so switching does not lose what was typed on the page. */}
        {s.tabs.filter((t) => visited.current.has(t.id) && toUrl(t.url)).map((t) => <Site key={`${t.id} ${nonce[t.id] ?? 0} ${t.url}`} url={t.url} seen={t === tab} />)}
      </div>
    </div>
  );
}
