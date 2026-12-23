import { create } from 'zustand';
import { deal, type Sol } from './logic/solitaire';
import { newMines, type Mines } from './logic/mines';
import { NAMES, type AppId } from './logic/intent';
import type { Surface } from './logic/kit';
import type { Entry } from './logic/recall';

export interface Tab { id: string; name: string; text: string; fileId: string | null }
export interface Muistio { tabs: Tab[]; active: string }
export interface Paint { img: Blob | null; w: number; h: number; name: string; fileId: string | null }
export interface Laskin { expr: string; list: { e: string; v: number }[] }
export interface FileItem { id: string; name: string; kind: 'text' | 'image' | 'video'; text?: string; blob?: Blob; mod: number }
export interface Timer { id: string; label: string; sec: number; endAt: number | null; left: number; done: boolean }
export interface WebTab { id: string; url: string; back: string[]; fwd: string[] } // '' is the start page, 'haku:…' a search
export interface Page { tabs: WebTab[]; active: string; marks: { url: string; name: string }[] }
export interface Kamera { look: string; mirror: boolean; sound: boolean; shots: string[]; show: string | null }
export interface Agent {
  id: string; name: string; task: string; after: string[];
  state: 'waits' | 'works' | 'asks' | 'done' | 'failed' | 'stopped';
  percent: number; log: string[]; result: string;
  question: { text: string; options: string[] } | null;
}
export interface Mission { id: string; goal: string; state: 'plans' | 'works' | 'done' | 'failed' | 'stopped'; agents: Agent[]; summary: string; error: string }
export interface Apps {
  pasianssi: Sol; miinaharava: Mines; muistio: Muistio; paint: Paint; laskin: Laskin;
  tiedostot: { files: FileItem[] }; ajastin: { timers: Timer[] };
  selain: Page; kamera: Kamera;
  kiertorata: { mission: Mission | null }; rakentuva: { list: Surface[]; active: string };
}
export interface Snap { id: number; t: number; app: AppId | 'tila'; label: string; apps: Apps }
export interface Rect { x: number; y: number; w: number; h: number }
export interface Ui {
  order: AppId[]; // open panes, the nearest first
  free: Partial<Record<AppId, Rect>>; // panes the user has placed by hand
  split: [AppId, AppId] | null;
  max: AppId | null;
  sky: 'auto' | 'day' | 'night';
  guest?: boolean; // private panes are covered
  board?: number; // minutes of rest before the wall view, 0 = never
}
export interface Toast { id: number; text: string; action?: { label: string; run: () => void } }

export const APPS: AppId[] = ['kiertorata', 'rakentuva', 'pasianssi', 'miinaharava', 'muistio', 'paint', 'laskin', 'tiedostot', 'selain', 'kamera', 'ajastin'];
export const COLOUR: Record<AppId | 'tila', string> = {
  pasianssi: '#1E8A66', miinaharava: '#C2483A', muistio: '#2C62D6', paint: '#B3479B',
  kiertorata: '#D9622B', rakentuva: '#3E7D3A',
  laskin: '#B86E0C', tiedostot: '#4E6A8F', ajastin: '#7A55C7', selain: '#0E7C86', kamera: '#7A5A36', tila: '#FF9A4A'
};
const CAP = 240;
export const uid = () => Math.random().toString(36).slice(2, 10);
export const portrait = () => innerWidth < 720 && innerHeight > innerWidth;

const HELLO = `Tervetuloa Tila-työtilaan

Tämä on oikea tekstitiedosto. Muokkaa sitä vapaasti.

Kokeile näitä:
1. Siirrä pasianssissa pari korttia ja vedä sitten alareunan
   aikajanaa vasemmalle. Koko työtila kelautuu taaksepäin.
2. Kirjoita aikomuskenttään "ajastin 5 min" tai "1250 * 1,255".
3. Avaa Paint, piirrä jotain ja tallenna se Tiedostoihin.

Kaikki tallentuu vain tähän selaimeen.
`;
const JS = `// Kopioi, muokkaa, kumoa. Haku ja korvaus: Ctrl+F
function fibonacci(n) {
  let [a, b] = [0, 1];
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

console.log(Array.from({ length: 10 }, (_, i) => fibonacci(i)));
`;
const HTML = `<!doctype html>
<html lang="fi">
<style>
  body { font: 20px system-ui; display: grid; place-items: center; height: 90vh; }
  button { font: inherit; padding: 12px 24px; }
</style>
<button onclick="this.textContent = 'Painettu ' + (++n) + ' kertaa'">Paina minua</button>
<script>let n = 0;</script>
</html>
`;

export function firstApps(): Apps {
  const now = Date.now();
  const files: FileItem[] = [
    { id: 'lue', name: 'Lue minut.txt', kind: 'text', text: HELLO, mod: now },
    { id: 'fib', name: 'fibonacci.js', kind: 'text', text: JS, mod: now },
    { id: 'nappi', name: 'nappi.html', kind: 'text', text: HTML, mod: now }
  ];
  return {
    pasianssi: deal(Math.floor(Math.random() * 1e6)),
    miinaharava: newMines('helppo'),
    muistio: { tabs: files.map((f) => ({ id: 't-' + f.id, name: f.name, text: f.text!, fileId: f.id })), active: 't-lue' },
    paint: { img: null, w: portrait() ? 800 : 1200, h: portrait() ? 1000 : 760, name: 'piirros.png', fileId: null },
    laskin: { expr: '', list: [] },
    tiedostot: { files },
    ajastin: { timers: [] },
    selain: { tabs: [{ id: 'w1', url: '', back: [], fwd: [] }], active: 'w1', marks: [] },
    kamera: { look: 'Tavallinen', mirror: true, sound: true, shots: [], show: null },
    kiertorata: { mission: null },
    rakentuva: { list: [], active: '' }
  };
}

interface State {
  apps: Apps;
  history: Snap[];
  journal: Entry[]; // the long memory: only what was done, far beyond the steps that can be restored
  view: number | null; // index in history while looking at the past
  past: Partial<Record<AppId, unknown[]>>;
  future: Partial<Record<AppId, unknown[]>>;
  ui: Ui;
  overview: boolean;
  deep: boolean;
  until: number | null; // when the focus session ends
  held: string[]; // notices waiting for the session to end
  memory: { q: string } | null; // the time tunnel is open
  timeline: boolean;
  toast: Toast | null;
}
const start = firstApps();
export const useStore = create<State>(() => ({
  apps: start,
  history: [{ id: 1, t: Date.now(), app: 'tila', label: 'Työtila avattiin', apps: start }],
  journal: [], view: null, past: {}, future: {},
  ui: { order: ['pasianssi', 'muistio', 'miinaharava'], free: {}, split: null, max: null, sky: 'auto' },
  overview: false, deep: false, until: null, held: [], memory: null, timeline: false, toast: null
}));
const get = useStore.getState, set = useStore.setState;

/** What an app shows: its present state, or the past one while the timeline is being scrubbed. */
export function useApp<K extends AppId>(id: K): Apps[K] {
  return useStore((s) => (s.view === null ? s.apps : s.history[s.view].apps)[id]);
}

function push(apps: Apps, app: Snap['app'], label: string, merge?: number) {
  const { history } = get(), last = history[history.length - 1], now = Date.now();
  if (merge && last.app === app && last.label === label && now - last.t < merge && history.length > 1)
    return set({ apps, history: [...history.slice(0, -1), { ...last, apps }] });
  const next = [...history, { id: last.id + 1, t: now, app, label, apps }], { view, journal } = get(), cut = Math.max(0, next.length - CAP);
  // Agents may work while the user looks at the past: keep the same moment in view when old steps fall off.
  set({ apps, history: next.slice(cut), journal: [...journal, { id: last.id + 1, t: now, app, label }].slice(-3000), view: view === null ? null : Math.max(0, view - cut) });
}

/** `merge` folds repeats of the same action within that many ms into one step. */
export function commit<K extends AppId>(app: K, next: Apps[K], label: string, o: { merge?: number; undo?: boolean } = {}) {
  const s = get();
  if (next === s.apps[app]) return;
  const last = s.history[s.history.length - 1];
  const folded = !!o.merge && last.app === app && last.label === label && Date.now() - last.t < o.merge;
  if (o.undo !== false && !folded)
    set({ past: { ...s.past, [app]: [...(s.past[app] ?? []), s.apps[app]].slice(-200) }, future: { ...s.future, [app]: [] } });
  push({ ...s.apps, [app]: next }, app, label, o.merge);
}
/** Changes that are not worth a place in history, such as a caret position or a running clock. */
export function patch<K extends AppId>(app: K, next: Apps[K]) {
  const s = get();
  const apps = { ...s.apps, [app]: next }, last = s.history[s.history.length - 1];
  set({ apps, history: [...s.history.slice(0, -1), { ...last, apps }] });
}
function hop(app: AppId, from: 'past' | 'future', to: 'past' | 'future', label: string) {
  const s = get(), a = s[from][app] ?? [];
  if (!a.length || s.view !== null) return;
  const b = [...(s[to][app] ?? []), s.apps[app]];
  set({ [from]: { ...s[from], [app]: a.slice(0, -1) }, [to]: { ...s[to], [app]: b } } as Partial<State>);
  push({ ...s.apps, [app]: a[a.length - 1] } as Apps, app, label);
}
export const undo = (app: AppId) => hop(app, 'past', 'future', 'kumottu');
export const redo = (app: AppId) => hop(app, 'future', 'past', 'tehty uudelleen');

// ---- time travel
export const look = (i: number | null) => {
  const n = get().history.length;
  set({ view: i === null || i >= n - 1 ? null : Math.max(0, i) });
};
export function lookBack(ms: number) {
  const { history } = get(), t = Date.now() - ms;
  let i = history.length - 1;
  while (i > 0 && history[i].t > t) i--;
  set({ timeline: true });
  look(i);
  if (i >= history.length - 1) toast('Mitään ei ole muuttunut sen jälkeen.');
}
export function restore(only?: AppId) {
  const s = get();
  if (s.view === null) return;
  const snap = s.history[s.view], was = snap.apps, cur = s.apps;
  let next: Apps;
  if (only) next = { ...cur, [only]: was[only] };
  else {
    // Going back never loses files made since, and running timers keep running.
    const kept = cur.tiedostot.files.filter((f) => !was.tiedostot.files.some((g) => g.id === f.id));
    next = { ...was, ajastin: cur.ajastin, kiertorata: cur.kiertorata, tiedostot: kept.length ? { files: [...was.tiedostot.files, ...kept] } : was.tiedostot };
  }
  if (next.miinaharava !== cur.miinaharava)
    next.miinaharava = { ...next.miinaharava, best: cur.miinaharava.best, rewound: next.miinaharava.status !== 'ready', lastAt: null };
  if (next.pasianssi !== cur.pasianssi) next.pasianssi = { ...next.pasianssi, lastAt: null };
  const at = clock(snap.t, true);
  const past = { ...s.past };
  for (const a of APPS) if (next[a] !== cur[a]) past[a] = [...(past[a] ?? []), cur[a]];
  set({ view: null, past, future: {} });
  push(next, 'tila', only ? `${NAMES[only]} palautettiin hetkeen ${at}` : `Palautettiin hetkeen ${at}`);
  const back = get().history.length - 2;
  toast(only ? `${NAMES[only]} palautettu hetkeen ${at}` : `Työtila palautettu hetkeen ${at}`, {
    label: 'Kumoa', run: () => { look(back); restore(only); }
  });
}

/** Puts everything back exactly as it was at one step. What happened in between stays on the timeline. */
export function revertTo(id: number, label: string) {
  const s = get(), snap = s.history.find((h) => h.id === id);
  if (!snap) return toast('Se hetki on jo pudonnut aikajanalta.');
  set({ view: null });
  push({ ...snap.apps, kiertorata: s.apps.kiertorata }, 'tila', label);
}
export const mark = () => { const h = get().history; return h[h.length - 1].id; };

// ---- panes
const ui = (p: Partial<Ui>) => set({ ui: { ...get().ui, ...p } });
export function open(app: AppId) {
  const { ui: u } = get();
  const inSplit = u.split?.includes(app);
  set({ overview: false });
  ui({ order: [app, ...u.order.filter((a) => a !== app)], split: inSplit ? u.split : null, max: u.max === app ? app : null });
}
export function close(app: AppId) {
  const { ui: u } = get(), free = { ...u.free };
  delete free[app];
  ui({ order: u.order.filter((a) => a !== app), free, split: u.split?.includes(app) ? null : u.split, max: u.max === app ? null : u.max });
  if (!get().ui.order.length) { set({ overview: false }); endFocus(); }
}
export function sendBack(app: AppId) {
  const { ui: u } = get();
  ui({ order: [...u.order.filter((a) => a !== app), app], split: null, max: null });
}
export function cycle(dir: 1 | -1) {
  const { order } = get().ui;
  if (order.length < 2) return;
  ui({ order: dir > 0 ? [...order.slice(1), order[0]] : [order[order.length - 1], ...order.slice(0, -1)], split: null, max: null });
}
export function split(a: AppId, b?: AppId) {
  const { ui: u } = get(), other = b ?? u.order.find((x) => x !== a);
  if (!other) return toast('Avaa ensin toinen sovellus rinnalle.');
  set({ overview: false });
  ui({ split: [a, other], max: null, order: [a, other, ...u.order.filter((x) => x !== a && x !== other)] });
}
export const unsplit = () => ui({ split: null });
export const maximise = (app: AppId) => ui({ max: get().ui.max === app ? null : app, split: null });
export const place = (app: AppId, r: Rect | null) => {
  const free = { ...get().ui.free };
  if (r) free[app] = r; else delete free[app];
  ui({ free, max: null });
};
export const setGuest = (guest: boolean) => { ui({ guest }); set({ memory: null }); };
export const setBoard = (board: number) => ui({ board });
export const setSky = (sky: Ui['sky']) => ui({ sky });
export const closeAll = () => { ui({ order: [], free: {}, split: null, max: null }); set({ overview: false }); endFocus(); };

// ---- focus session: deep focus that holds notices back until it ends
export function focus(min: number) {
  if (!get().ui.order.length) return toast('Avaa ensin sovellus, johon haluat keskittyä.');
  set({ deep: true, until: Date.now() + min * 60000, held: [], overview: false, memory: null, timeline: false });
}
export function endFocus() {
  const { held, deep } = get();
  if (!deep) return;
  set({ deep: false, until: null, held: [] });
  if (held.length) toast(held.length === 1 ? held[0] : `Fokuksen aikana tapahtui ${held.length} asiaa: ${held.slice(-3).join(' · ')}`);
}
/** News from the background. During a focus session it waits. */
export function notify(text: string, action?: Toast['action']) {
  if (get().deep) set({ held: [...get().held, text] });
  else toast(text, action);
}

// ---- one thing at a time can wait for a yes: a text suggestion first, then an agent's question
type Approval = { yes(): void };
const approvals = new Set<Approval>();
export const offer = (a: Approval) => { approvals.add(a); return () => { approvals.delete(a); }; };
export function approve(): boolean {
  const a = [...approvals].pop();
  if (!a) return false;
  a.yes();
  return true;
}

let toasts = 0;
export function toast(text: string, action?: Toast['action']) {
  const id = ++toasts;
  set({ toast: { id, text, action } });
  setTimeout(() => { if (get().toast?.id === id) set({ toast: null }); }, action ? 7000 : 4000);
}
export const clock = (t: number, sec = false) =>
  new Date(t).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit', second: sec ? '2-digit' : undefined });
