// Saves the workspace to IndexedDB. Each history step is written once and holds only what it changed.
import { createStore, delMany, getMany, setMany, get as dbGet } from 'idb-keyval';
import type { Entry } from './logic/recall';
import { firstApps, useStore, type Apps, type Snap, type Ui } from './store';

const V = 1;
interface Meta { v: number; ids: number[]; ui: Ui }
type Step = Omit<Snap, 'apps'> & { part: Partial<Apps> };

const db = (() => { try { return createStore('kali2030-poc', 'tila'); } catch { return null; } })();
let saved = new Map<number, Apps>();
let baseId = -1;
let savedLog: Entry[] | null = null;

const diff = (a: Apps, b: Apps) =>
  Object.fromEntries(Object.entries(b).filter(([k, v]) => a[k as keyof Apps] !== v)) as Partial<Apps>;

export async function load() {
  if (!db) return;
  try {
    const meta = await dbGet<Meta>('meta', db);
    if (!meta || meta.v !== V || !meta.ids.length) return;
    const steps = await getMany<Step>(meta.ids.map((i) => 's' + i), db);
    const history: Snap[] = [], fresh = firstApps(); // apps added since the workspace was saved start empty
    for (const s of steps) {
      if (!s) break;
      const { part, ...rest } = s;
      history.push({ ...rest, apps: { ...(history[history.length - 1]?.apps ?? fresh), ...part } as Apps });
    }
    if (!history.length || !history[0].apps.pasianssi) return;
    saved = new Map(history.map((h) => [h.id, h.apps]));
    baseId = history[0].id;
    const journal = (await dbGet<Entry[]>('loki', db)) ?? history.slice(1).map(({ id, t, app, label }) => ({ id, t, app, label }));
    savedLog = journal;
    // Agents do not survive a closed page.
    const last = history[history.length - 1], m = last.apps.kiertorata.mission;
    if (m && (m.state === 'works' || m.state === 'plans'))
      last.apps = { ...last.apps, kiertorata: { mission: { ...m, state: 'stopped', error: 'Sivu suljettiin kesken työn.', agents: m.agents.map((a) => (a.state === 'done' || a.state === 'failed' ? a : { ...a, state: 'stopped', question: null })) } } };
    useStore.setState({ history, journal, apps: history[history.length - 1].apps, ui: meta.ui });
  } catch (e) {
    console.warn('Tallennettua työtilaa ei voitu lukea', e);
  }
}

let busy = false, again = false;
export async function save() {
  if (!db) return;
  if (busy) { again = true; return; }
  busy = true;
  const { history, ui, journal } = useStore.getState();
  try {
    const put: [string, unknown][] = [], next = new Map<number, Apps>();
    history.forEach((h, i) => {
      next.set(h.id, h.apps);
      const base = i === 0 && h.id !== baseId;
      if (saved.get(h.id) === h.apps && !base) return;
      const { apps, ...rest } = h;
      put.push(['s' + h.id, { ...rest, part: i === 0 ? apps : diff(history[i - 1].apps, apps) } satisfies Step]);
    });
    put.push(['meta', { v: V, ids: history.map((h) => h.id), ui } satisfies Meta]);
    if (journal !== savedLog) put.push(['loki', journal]);
    await setMany(put, db);
    savedLog = journal;
    const gone = [...saved.keys()].filter((id) => !next.has(id)).map((id) => 's' + id);
    if (gone.length) await delMany(gone, db);
    saved = next;
    baseId = history[0].id;
  } catch (e) {
    console.warn('Tallennus epäonnistui', e);
  }
  busy = false;
  if (again) { again = false; void save(); }
}

export function autosave() {
  let t = 0;
  useStore.subscribe((s, p) => {
    if (s.history === p.history && s.ui === p.ui) return;
    clearTimeout(t);
    t = window.setTimeout(save, 500);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void save(); });
}
