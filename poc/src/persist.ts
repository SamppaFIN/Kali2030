// Saves the workspace to IndexedDB. Each history step is written once and holds only what it changed.
import { createStore, delMany, getMany, setMany, get as dbGet } from 'idb-keyval';
import { firstApps, useStore, type Apps, type Snap, type Ui } from './store';

const V = 1;
interface Meta { v: number; ids: number[]; ui: Ui }
type Step = Omit<Snap, 'apps'> & { part: Partial<Apps> };

const db = (() => { try { return createStore('kali2030-poc', 'tila'); } catch { return null; } })();
let saved = new Map<number, Apps>();
let baseId = -1;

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
      history.push({ ...rest, apps: { ...(history[history.length - 1]?.apps ?? { selain: fresh.selain, kamera: fresh.kamera }), ...part } as Apps });
    }
    if (!history.length || !history[0].apps.pasianssi) return;
    saved = new Map(history.map((h) => [h.id, h.apps]));
    baseId = history[0].id;
    useStore.setState({ history, apps: history[history.length - 1].apps, ui: meta.ui });
  } catch (e) {
    console.warn('Tallennettua työtilaa ei voitu lukea', e);
  }
}

let busy = false, again = false;
export async function save() {
  if (!db) return;
  if (busy) { again = true; return; }
  busy = true;
  const { history, ui } = useStore.getState();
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
    await setMany(put, db);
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
