import { evaluate, format } from './logic/calc';
import { durText, type Action } from './logic/intent';
import { newMines } from './logic/mines';
import type { Part, Surface } from './logic/kit';
import { build } from './ai/build';
import { launch } from './ai/swarm';
import { label as pageLabel, SEARCH, toUrl } from './logic/web';
import { deal } from './logic/solitaire';
import { useEnv } from './shell/env';
import * as S from './store';

const st = S.useStore.getState;

export function newText(text = '', name?: string, fileId: string | null = null) {
  const m = st().apps.muistio;
  let n = 1;
  while (m.tabs.some((t) => t.name === `uusi ${n}.txt`)) n++;
  const tab: S.Tab = { id: S.uid(), name: name ?? `uusi ${n}.txt`, text, fileId };
  S.commit('muistio', { tabs: [...m.tabs, tab], active: tab.id }, `avattiin ${tab.name}`, { undo: false });
}
export function openFile(id: string) {
  const f = st().apps.tiedostot.files.find((x) => x.id === id);
  if (!f) return S.toast('Tiedostoa ei enää ole.');
  if (f.kind === 'video') { S.patch('kamera', { ...st().apps.kamera, show: f.id }); S.open('kamera'); return; }
  if (f.kind === 'image') {
    void imageSize(f.blob!).then(([w, h]) => {
      S.commit('paint', { img: f.blob!, w, h, name: f.name, fileId: f.id }, `avattiin ${f.name}`);
      S.open('paint');
    }).catch(() => S.toast('Kuvaa ei voitu avata. Tiedosto voi olla vioittunut.'));
    return;
  }
  const m = st().apps.muistio, tab = m.tabs.find((t) => t.fileId === id);
  if (tab) S.patch('muistio', { ...m, active: tab.id });
  else newText(f.text, f.name, f.id);
  S.open('muistio');
}
/** Creates the file, or overwrites it when `id` is still there. Returns its id. */
export function saveFile(id: string | null, name: string, data: { text: string } | { blob: Blob }): string {
  const { files } = st().apps.tiedostot, old = files.find((f) => f.id === id);
  const f: S.FileItem = { id: old?.id ?? S.uid(), name, kind: 'text' in data ? 'text' : data.blob.type.startsWith('video/') ? 'video' : 'image', ...data, mod: Date.now() };
  S.commit('tiedostot', { files: old ? files.map((x) => (x.id === old.id ? f : x)) : [...files, f] }, `tallennettiin ${name}`);
  return f.id;
}
export async function imageSize(b: Blob): Promise<[number, number]> {
  const bmp = await createImageBitmap(b);
  const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  return [Math.round(bmp.width * k), Math.round(bmp.height * k)];
}
export async function importFiles(list: Iterable<File>, thenOpen = false) {
  const add: S.FileItem[] = [];
  for (const f of list) {
    if (/^image\/(png|jpe?g|webp|gif|bmp|avif)/.test(f.type)) { add.push({ id: S.uid(), name: f.name, kind: 'image', blob: f, mod: Date.now() }); continue; }
    if (/^video\/(mp4|webm|quicktime|ogg)/.test(f.type)) {
      if (f.size > 2e8) S.toast(`${f.name} on yli 200 Mt. Tuo lyhyempi video.`);
      else add.push({ id: S.uid(), name: f.name, kind: 'video', blob: f, mod: Date.now() });
      continue;
    }
    if (f.size > 2e6) { S.toast(`${f.name} on yli 2 Mt. Muistio avaa vain pienempiä tekstitiedostoja.`); continue; }
    const text = await f.text();
    if (text.includes('\0')) { S.toast(`${f.name} ei ole teksti- tai kuvatiedosto.`); continue; }
    add.push({ id: S.uid(), name: f.name, kind: 'text', text, mod: Date.now() });
  }
  if (!add.length) return;
  S.commit('tiedostot', { files: [...st().apps.tiedostot.files, ...add] }, add.length === 1 ? `tuotiin ${add[0].name}` : `tuotiin ${add.length} tiedostoa`);
  if (thenOpen) openFile(add[0].id);
  else S.toast(add.length === 1 ? `${add[0].name} lisätty tiedostoihin` : `${add.length} tiedostoa lisätty`);
}
export function pickFiles(accept: string, thenOpen: boolean) {
  const i = document.createElement('input');
  i.type = 'file';
  i.multiple = !thenOpen;
  i.accept = accept;
  i.onchange = () => i.files && void importFiles(i.files, thenOpen);
  i.click();
}
export function download(name: string, data: Blob | string) {
  const c = (window as { claude?: { use(n: string): Promise<{ save(o: object): Promise<unknown> } | null> } }).claude;
  if (c) {
    // Inside Claude the page may only save through the viewer.
    void c.use('downloads').then((d) => (d ? d.save({ filename: name, data }) : Promise.reject())).catch(() => S.toast('Lataus ei onnistunut tässä näkymässä.'));
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function addTimer(sec: number, label = '') {
  const t: S.Timer = { id: S.uid(), label: label || durText(sec), sec, endAt: Date.now() + sec * 1000, left: sec, done: false };
  S.commit('ajastin', { timers: [t, ...st().apps.ajastin.timers] }, `ajastin ${durText(sec)}`, { undo: false });
}
export function calculate(expr: string): number {
  const v = evaluate(expr), l = st().apps.laskin;
  S.commit('laskin', { expr: '', list: [...l.list, { e: expr, v }].slice(-60) }, `laskettiin ${expr}`);
  return v;
}

export function exportSums() {
  const { list } = st().apps.laskin;
  if (!list.length) return S.toast('Laskimessa ei ole vielä laskuja.');
  newText(list.map((x) => `${x.e} = ${format(x.v)}`).join('\n') + '\n', 'laskut.txt');
  S.open('muistio');
}

/** Opens an address or a search in the front browser tab. */
export function go(url: string) {
  const s = st().apps.selain, tab = s.tabs.find((t) => t.id === s.active) ?? s.tabs[0];
  if (tab.url !== url)
    S.commit('selain', { ...s, active: tab.id, tabs: s.tabs.map((t) => (t === tab ? { ...t, url, back: [...t.back, t.url].slice(-50), fwd: [] } : t)) }, url.startsWith(SEARCH) ? `haettiin ${pageLabel(url)}` : `avattiin ${pageLabel(url)}`, { undo: false });
}
export const browse = (text: string) => go(toUrl(text) ?? SEARCH + text.trim());

export function addSurface(title: string, parts: Part[], replace = false) {
  const r = st().apps.rakentuva, old = replace ? r.list.find((x) => x.id === r.active) : undefined, s: Surface = { id: old?.id ?? S.uid(), title, parts, made: Date.now() };
  S.commit('rakentuva', { list: old ? r.list.map((x) => (x === old ? s : x)) : [...r.list, s].slice(-20), active: s.id }, old ? `muutettiin ${title}` : `rakennettiin ${title}`);
}
export function renameFile(id: string, name: string) {
  const { files } = st().apps.tiedostot, m = st().apps.muistio;
  S.commit('tiedostot', { files: files.map((f) => (f.id === id ? { ...f, name } : f)) }, `nimettiin ${name}`);
  if (m.tabs.some((t) => t.fileId === id)) S.patch('muistio', { ...m, tabs: m.tabs.map((t) => (t.fileId === id ? { ...t, name } : t)) });
}

export function run(a: Action) {
  if (st().view !== null && a.do !== 'travel') S.look(null);
  switch (a.do) {
    case 'open': return S.open(a.app);
    case 'file': return openFile(a.id);
    case 'note': newText(a.text); return S.open('muistio');
    case 'browse': browse(a.q); return S.open('selain');
    case 'export': return exportSums();
    case 'seq': {
      const from = S.mark();
      a.list.forEach(run);
      return S.toast(`Tehty ${a.list.length} asiaa`, { label: 'Kumoa kaikki', run: () => S.revertTo(from, 'kumottiin ketju') });
    }
    case 'calc': calculate(a.expr); return S.open('laskin');
    case 'timer': addTimer(a.sec, a.label); return S.open('ajastin');
    case 'travel': return S.lookBack(a.ms);
    case 'timeline': return S.useStore.setState({ timeline: true });
    case 'sky': return S.setSky(a.mode);
    case 'split': return S.split(a.a, a.b);
    case 'undo': { const f = st().ui.order[0]; return f && S.undo(f); }
    case 'deep': return st().deep ? S.endFocus() : S.focus(25);
    case 'focus': return S.focus(a.min);
    case 'guest': S.setGuest(a.on); return S.toast(a.on ? 'Omat asiat on nyt peitetty' : 'Vierastila päättyi');
    case 'board': return useEnv.setState({ board: true });
    case 'surround': return useEnv.setState({ panel: true });
    case 'recall': return st().ui.guest ? S.toast('Muisti on piilossa vieraiden ajan.') : S.useStore.setState({ memory: { q: a.q } });
    case 'build': S.open('rakentuva'); return void build(a.task);
    case 'swarm': S.open('kiertorata'); return launch(a.goal);
    case 'overview': return S.useStore.setState({ overview: !st().overview && st().ui.order.length > 0 });
    case 'closeAll': return S.closeAll();
    case 'new': {
      const p = st().apps;
      if (a.app === 'pasianssi') S.commit('pasianssi', deal(Math.floor(Math.random() * 1e6), p.pasianssi.draw), 'uusi jako');
      if (a.app === 'miinaharava') S.commit('miinaharava', newMines(a.level ?? p.miinaharava.level, p.miinaharava.best, S.portrait()), 'uusi peli', { undo: false });
      if (a.app === 'muistio') newText();
      if (a.app === 'paint') S.commit('paint', { img: null, w: S.portrait() ? 800 : 1200, h: S.portrait() ? 1000 : 760, name: 'piirros.png', fileId: null }, 'uusi piirros');
      return S.open(a.app);
    }
  }
}
