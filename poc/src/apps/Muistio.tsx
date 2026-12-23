import { autocompletion, closeBrackets, closeBracketsKeymap, completeAnyWord, completionKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { crosshairCursor, drawSelection, dropCursor, EditorView, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers, rectangularSelection } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { useEffect, useRef, useState } from 'react';
import { download, newText, pickFiles, renameFile, saveFile } from '../actions';
import { needAi, Trouble } from '../ai/brain';
import { ghost, suggest } from '../ai/ghost';
import { Icon } from '../icons';
import { commit, patch, toast, useApp, useStore, type Muistio as M } from '../store';
import { Tool } from './common';

const LANG: [string, RegExp, () => Extension][] = [
  ['JavaScript', /\.(m?js|jsx)$/i, () => javascript({ jsx: true })],
  ['TypeScript', /\.tsx?$/i, () => javascript({ jsx: true, typescript: true })],
  ['HTML', /\.(html?|svg|xml|vue)$/i, () => html()],
  ['CSS', /\.css$/i, () => css()],
  ['JSON', /\.(json|webmanifest)$/i, () => json()],
  ['Python', /\.py$/i, () => python()],
  ['Markdown', /\.(md|markdown)$/i, () => markdown()]
];
const langOf = (name: string) => LANG.find(([, r]) => r.test(name));

const colours = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.modifier, t.controlKeyword], color: 'var(--c-key)', fontWeight: '600' },
  { tag: [t.string, t.regexp, t.special(t.string)], color: 'var(--c-str)' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--c-num)' },
  { tag: [t.comment, t.meta], color: 'var(--mut)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className, t.typeName], color: 'var(--c-fn)' },
  { tag: [t.tagName, t.heading], color: 'var(--c-key)', fontWeight: '600' },
  { tag: [t.attributeName, t.propertyName], color: 'var(--c-fn)' },
  { tag: t.link, textDecoration: 'underline' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' }
]);
const FI = EditorState.phrases.of({
  Find: 'Etsi', Replace: 'Korvaa', next: 'seuraava', previous: 'edellinen', all: 'valitse kaikki', 'match case': 'sama kirjainkoko',
  regexp: 'regexp', 'by word': 'kokonaiset sanat', replace: 'korvaa', 'replace all': 'korvaa kaikki', close: 'sulje',
  'Go to line': 'Siirry riville', go: 'siirry', 'current match': 'nykyinen osuma', 'replaced $ matches': 'korvattiin $ osumaa',
  'replaced match on line $': 'korvattiin osuma rivillä $', 'on line': 'rivillä'
});

export default function Muistio() {
  const m = useApp('muistio');
  const tab = m.tabs.find((x) => x.id === m.active) ?? m.tabs[0];
  const saved = useStore((s) => s.apps.tiedostot.files.find((f) => f.id === tab?.fileId)?.text);
  const host = useRef<HTMLDivElement>(null), view = useRef<EditorView | null>(null);
  const states = useRef(new Map<string, EditorState>()), shown = useRef(''), timer = useRef(0), syncing = useRef(false);
  const opts = useRef({ wrap: new Compartment(), lang: new Compartment() });
  const [wrap, setWrap] = useState(true), [size, setSize] = useState(14);
  const [pos, setPos] = useState({ line: 1, col: 1, sel: 0 });
  const [thinking, setThinking] = useState(false), ai = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<string | null>(null), [naming, setNaming] = useState(false);

  const latest = useRef<() => Promise<void>>(async () => {});

  // Copies the editor's text into the workspace. Typing within 20 s is one step on the timeline.
  const flush = () => {
    clearTimeout(timer.current);
    timer.current = 0;
    const v = view.current, cur = useStore.getState().apps.muistio, x = cur.tabs.find((y) => y.id === shown.current);
    if (!v || !x || useStore.getState().view !== null) return;
    const text = v.state.doc.toString();
    if (text !== x.text) commit('muistio', { ...cur, tabs: cur.tabs.map((y) => (y === x ? { ...y, text } : y)) }, `muokattiin ${x.name}`, { merge: 20000, undo: false });
  };

  const make = (text: string, name: string) => EditorState.create({
    doc: text,
    extensions: [
      lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(), foldGutter(), drawSelection(), dropCursor(),
      EditorState.allowMultipleSelections.of(true), indentOnInput(), syntaxHighlighting(colours), bracketMatching(), closeBrackets(),
      autocompletion({ override: [completeAnyWord], activateOnTyping: matchMedia('(pointer: fine)').matches }), rectangularSelection(), crosshairCursor(), highlightActiveLine(), highlightSelectionMatches(),
      search({ top: true }), FI, ghost,
      keymap.of([
        { key: 'Mod-s', run: () => { save(); return true; } },
        { key: 'Mod-j', run: () => { void latest.current(); return true; } },
        ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, indentWithTab
      ]),
      opts.current.wrap.of(wrap ? EditorView.lineWrapping : []), opts.current.lang.of(langOf(name)?.[2]() ?? []),
      EditorView.contentAttributes.of({ 'aria-label': 'Teksti', autocapitalize: 'off', spellcheck: 'false' }),
      EditorView.domEventHandlers({ blur: () => { flush(); } }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged && !syncing.current) {
          clearTimeout(timer.current);
          timer.current = window.setTimeout(flush, 350);
        }
        if (u.docChanged || u.selectionSet) {
          const r = u.state.selection.main, l = u.state.doc.lineAt(r.head);
          setPos({ line: l.number, col: r.head - l.from + 1, sel: u.state.selection.ranges.reduce((a, x) => a + x.to - x.from, 0) });
        }
      })
    ]
  });

  useEffect(() => {
    view.current = new EditorView({ parent: host.current! });
    return () => { flush(); view.current?.destroy(); view.current = null; shown.current = ''; };
  }, []);

  useEffect(() => {
    const v = view.current;
    if (!v || !tab) return;
    if (shown.current !== tab.id) {
      if (shown.current) states.current.set(shown.current, v.state);
      const keep = states.current.get(tab.id);
      shown.current = tab.id;
      v.setState(keep && keep.doc.toString() === tab.text ? keep : make(tab.text, tab.name));
      setPreview(null);
    } else if (v.state.doc.toString() !== tab.text && !timer.current) {
      // The text changed elsewhere (time travel or restore). A pending timer means newer typing, which wins.
      syncing.current = true;
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: tab.text } });
      syncing.current = false;
    }
  }, [tab?.id, tab?.text]);
  useEffect(() => { view.current?.dispatch({ effects: opts.current.lang.reconfigure(tab ? langOf(tab.name)?.[2]() ?? [] : []) }); }, [tab?.name]);
  useEffect(() => { view.current?.dispatch({ effects: opts.current.wrap.reconfigure(wrap ? EditorView.lineWrapping : []) }); }, [wrap, tab?.id]);

  const update = (f: (x: M) => M) => { flush(); return f(useStore.getState().apps.muistio); };
  const choose = (id: string) => patch('muistio', update((x) => ({ ...x, active: id })));
  const closeTab = (id: string) => {
    const x = update((y) => y), i = x.tabs.findIndex((y) => y.id === id), gone = x.tabs[i];
    const tabs = x.tabs.filter((y) => y.id !== id), file = useStore.getState().apps.tiedostot.files.find((f) => f.id === gone.fileId);
    states.current.delete(id);
    commit('muistio', { tabs, active: x.active === id ? (tabs[Math.max(0, i - 1)]?.id ?? '') : x.active }, `suljettiin ${gone.name}`, { undo: false });
    if (gone.text && file?.text !== gone.text)
      toast(`${gone.name} suljettiin tallentamatta`, { label: 'Avaa takaisin', run: () => { const y = useStore.getState().apps.muistio; commit('muistio', { tabs: [...y.tabs, gone], active: gone.id }, `avattiin ${gone.name}`, { undo: false }); } });
  };
  function save() {
    flush();
    const x = useStore.getState().apps.muistio, cur = x.tabs.find((y) => y.id === shown.current);
    if (!cur) return;
    const id = saveFile(cur.fileId, cur.name, { text: cur.text });
    if (id !== cur.fileId) patch('muistio', { ...x, tabs: x.tabs.map((y) => (y === cur ? { ...y, fileId: id } : y)) });
    toast(`${cur.name} tallennettu tiedostoihin`);
  }
  const rename = (name: string) => {
    setNaming(false);
    const n = name.trim();
    if (!n || n === tab.name) return;
    const x = update((y) => y);
    if (useStore.getState().apps.tiedostot.files.some((f) => f.id === tab.fileId)) return renameFile(tab.fileId!, n);
    commit('muistio', { ...x, tabs: x.tabs.map((y) => (y.id === tab.id ? { ...y, name: n } : y)) }, `nimettiin ${n}`, { undo: false });
  };
  const propose = async () => {
    const v = view.current;
    if (thinking) { ai.current?.abort(); return; }
    if (!v || !tab || !needAi()) return;
    const c = (ai.current = new AbortController());
    setThinking(true);
    try { await suggest(v, tab.name, c.signal); }
    catch (e) { if (!c.signal.aborted) toast(e instanceof Trouble ? e.message : 'Tähän ei löytynyt parempaa ehdotusta.'); }
    setThinking(false);
  };
  const cmd = (f: (v: EditorView) => unknown) => { const v = view.current; if (v) { f(v); v.focus(); } };
  latest.current = propose;
  const isHtml = !!tab && /\.html?$/i.test(tab.name);

  return (
    <div className="app edit">
      <div className="tabs" role="tablist" aria-label="Avoimet tiedostot">
        {m.tabs.map((x) => (
          <div key={x.id} className={'tab' + (x.id === tab?.id ? ' on' : '')}>
            {naming && x.id === tab?.id
              ? <input autoFocus defaultValue={x.name} aria-label="Tiedoston nimi" onFocus={(e) => e.target.setSelectionRange(0, x.name.lastIndexOf('.') > 0 ? x.name.lastIndexOf('.') : x.name.length)} onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename(e.currentTarget.value); if (e.key === 'Escape') setNaming(false); }} />
              : <button type="button" role="tab" aria-selected={x.id === tab?.id} onClick={() => choose(x.id)} onDoubleClick={() => setNaming(true)}>{x.name}</button>}
            <button type="button" className="x" aria-label={`Sulje ${x.name}`} onClick={() => closeTab(x.id)}><Icon n="close" s={14} /></button>
          </div>
        ))}
        <button type="button" className="ib" aria-label="Uusi tiedosto" title="Uusi tiedosto" onClick={() => { flush(); newText(); }}><Icon n="plus" s={18} /></button>
      </div>
      <div className="tools">
        <Tool icon="folder" label="Avaa koneelta" onClick={() => { flush(); pickFiles('', true); }} />
        <Tool icon="save" label="Tallenna" text onClick={save} disabled={!tab || saved === tab.text} />
        <button type="button" className="ib wide" disabled={!tab} aria-pressed={thinking} title="Jatkaa tekstiä kohdistimesta tai parantaa valittua kohtaa (Ctrl+J)" onClick={() => void propose()}><Icon n="claude" s={18} />{thinking ? 'Miettii…' : pos.sel ? 'Paranna' : 'Jatka'}</button>
        <Tool icon="undo" label="Kumoa" onClick={() => cmd(undo)} disabled={!tab} />
        <Tool icon="redo" label="Tee uudelleen" onClick={() => cmd(redo)} disabled={!tab} />
        <Tool icon="search" label="Etsi ja korvaa" onClick={() => { const v = view.current; if (v) openSearchPanel(v); }} disabled={!tab} />
        <Tool icon="wrap" label="Rivitä pitkät rivit" pressed={wrap} onClick={() => setWrap(!wrap)} />
        <Tool icon="edit" label="Nimeä uudelleen" onClick={() => setNaming(true)} disabled={!tab} />
        {isHtml && <button type="button" className="ib wide" aria-pressed={preview !== null} onClick={() => setPreview(preview === null ? view.current!.state.doc.toString() : null)}>{preview === null ? 'Aja sivu' : 'Sulje sivu'}</button>}
        <button type="button" className="ib" aria-label="Pienempi teksti" onClick={() => setSize(Math.max(10, size - 1))}>A−</button>
        <button type="button" className="ib" aria-label="Suurempi teksti" onClick={() => setSize(Math.min(28, size + 1))}>A+</button>
        <button type="button" className="ib wide" disabled={!tab} onClick={() => { flush(); download(tab.name, view.current!.state.doc.toString()); }}>Lataa</button>
      </div>
      <div className="work">
        <div className="cm" ref={host} style={{ '--fs': size + 'px', display: tab ? undefined : 'none' } as React.CSSProperties} />
        {!tab && <p className="none">Ei avoimia tiedostoja. Luo uusi plus-painikkeesta tai avaa Tiedostoista.</p>}
        {preview !== null && <iframe title="Sivun esikatselu" sandbox="allow-scripts allow-modals" srcDoc={preview} />}
      </div>
      {tab && (
        <div className="status">
          <span>Rivi {pos.line}, sarake {pos.col}</span>
          {pos.sel > 0 && <span>{pos.sel} valittu</span>}
          <span>{tab.text.length} merkkiä</span>
          <span>{tab.text.split(/\s+/).filter(Boolean).length} sanaa</span>
          <span className="grow" />
          <span>{saved === tab.text ? 'Tallennettu' : 'Muutoksia'}</span>
          <span>{langOf(tab.name)?.[0] ?? 'Teksti'}</span>
        </div>
      )}
    </div>
  );
}
