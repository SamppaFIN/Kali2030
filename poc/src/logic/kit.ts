// The parts that an interface is built from. Claude or a template picks them, this file makes sure they are usable.
export const TYPES = ['goal', 'checklist', 'table', 'weather', 'notes', 'timer', 'choice', 'counter', 'link'] as const;
export type PartType = (typeof TYPES)[number];
export interface Part {
  id: string;
  type: PartType;
  title: string;
  text?: string;
  items?: { t: string; done: boolean }[];
  columns?: string[];
  rows?: string[][];
  options?: string[];
  picked?: string;
  value?: number;
  step?: number;
  target?: number;
  unit?: string;
  seconds?: number;
  place?: string;
  url?: string;
}
export interface Surface { id: string; title: string; parts: Part[]; made: number }
export const PART_NAME: Record<PartType, string> = {
  goal: 'Tavoite', checklist: 'Lista', table: 'Taulukko', weather: 'Sää', notes: 'Muistiinpanot', timer: 'Ajastin', choice: 'Valinta', counter: 'Laskuri', link: 'Linkki'
};

let n = 0;
const id = () => 'p' + Date.now().toString(36) + (n++).toString(36);
const text = (v: unknown, max = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);
const number = (v: unknown, d: number) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);

/** Turns whatever came in into parts that work. Unknown and empty ones are dropped. */
export function clean(raw: unknown): Part[] {
  const out: Part[] = [];
  for (const r of list(raw, 14)) {
    if (!r || typeof r !== 'object') continue;
    const p = r as Record<string, unknown>, type = p.type as PartType;
    if (!TYPES.includes(type)) continue;
    const base = { id: text(p.id, 40) || id(), type, title: text(p.title, 80) || PART_NAME[type] };
    if (type === 'goal') out.push({ ...base, text: text(p.text, 300) });
    if (type === 'notes') out.push({ ...base, text: typeof p.text === 'string' ? p.text.slice(0, 8000) : '' });
    if (type === 'checklist') {
      const items = list(p.items, 40).map((i) => (i && typeof i === 'object' ? { t: text((i as { t?: unknown; text?: unknown }).t ?? (i as { text?: unknown }).text), done: !!(i as { done?: unknown }).done } : { t: text(i), done: false })).filter((i) => i.t);
      out.push({ ...base, items });
    }
    if (type === 'table') {
      const columns = list(p.columns, 6).map((c) => text(c, 40));
      if (!columns.length) continue;
      out.push({ ...base, columns, rows: list(p.rows, 60).map((row) => columns.map((_, i) => text(list(row, 6)[i], 120))) });
    }
    if (type === 'weather') { const place = text(p.place, 60); if (place) out.push({ ...base, place }); }
    if (type === 'timer') out.push({ ...base, seconds: Math.max(5, Math.min(86400, Math.round(number(p.seconds, 600)))) });
    if (type === 'choice') { const options = list(p.options, 8).map((o) => text(o, 80)).filter(Boolean); if (options.length > 1) out.push({ ...base, options, picked: options.includes(text(p.picked, 80)) ? text(p.picked, 80) : undefined }); }
    if (type === 'counter') out.push({ ...base, value: number(p.value, 0), step: number(p.step, 1) || 1, target: p.target === undefined ? undefined : number(p.target, 0), unit: text(p.unit, 12) });
    if (type === 'link') { const u = text(p.url, 500); if (/^https:\/\/[^\s]+$/.test(u)) out.push({ ...base, url: u }); }
  }
  return out;
}

const amount = (s: string) => { const m = /^[^\d-]{0,3}(-?\d[\d\s\u00a0]*(?:[.,]\d+)?)\s*\D{0,8}$/.exec(s.trim()); return m ? parseFloat(m[1].replace(/[\s\u00a0]/g, '').replace(',', '.')) : null; };
/** Column totals, for the columns where every filled cell is an amount. */
export function totals(p: Part): (number | null)[] {
  return (p.columns ?? []).map((_, i) => {
    const cells = (p.rows ?? []).map((r) => r[i]).filter((c) => c?.trim());
    const v = cells.map(amount);
    return cells.length > 1 && i > 0 && v.every((x) => x !== null) ? v.reduce<number>((a, x) => a + x!, 0) : null;
  });
}
export function progress(parts: Part[]): number | null {
  const items = parts.flatMap((p) => p.items ?? []);
  return items.length ? items.filter((i) => i.done).length / items.length : null;
}

const L = (title: string, ...items: string[]) => ({ type: 'checklist', title, items });
const KITS: [RegExp, (task: string, place: string) => unknown[]][] = [
  [/retk|vaellu|eräily|patik|ulkoil/, (_, p) => [{ type: 'weather', title: 'Sää kohteessa', place: p || 'Nuuksio' }, L('Mukaan', 'Vettä 1,5 l', 'Eväät', 'Lämmin välikerros', 'Otsalamppu', 'Ensiapupakkaus', 'Puhelin ladattuna'), { type: 'choice', title: 'Kulkutapa', options: ['Auto', 'Juna ja bussi', 'Pyörä'] }, L('Ennen lähtöä', 'Kerro jollekin reitti', 'Tarkista paluukyyti'), { type: 'notes', title: 'Reitti' }]],
  [/matka|loma|reissu|lento/, (_, p) => [{ type: 'weather', title: 'Sää perillä', place: p || 'Helsinki' }, L('Pakkaa', 'Passi tai henkilökortti', 'Laturit', 'Lääkkeet', 'Vaatteet'), { type: 'table', title: 'Budjetti', columns: ['Kulu', '€'], rows: [['Matkat', ''], ['Majoitus', ''], ['Ruoka', '']] }, { type: 'notes', title: 'Suunnitelma' }]],
  [/juhl|bile|synttär|syntymäpäiv|illanvietto/, () => [{ type: 'table', title: 'Vieraat', columns: ['Nimi', 'Tulee', 'Ruokavalio'], rows: [['', '', ''], ['', '', '']] }, L('Hoida', 'Lähetä kutsut', 'Tilaa tai leivo kakku', 'Musiikki', 'Siivous'), { type: 'table', title: 'Kulut', columns: ['Mitä', '€'], rows: [['Ruoka', ''], ['Juoma', '']] }]],
  [/kokou|palaver|tapaami|kehityskesk/, () => [{ type: 'notes', title: 'Asialista' }, { type: 'timer', title: 'Aikaa', seconds: 1800 }, L('Päätökset'), { type: 'table', title: 'Kuka tekee', columns: ['Tehtävä', 'Kuka', 'Milloin'], rows: [['', '', ''], ['', '', '']] }]],
  [/treen|sali|kunto|punt|juoks/, () => [{ type: 'table', title: 'Sarjat', columns: ['Liike', 'Paino', 'Toistot'], rows: [['Kyykky', '', ''], ['Penkki', '', ''], ['Soutu', '', '']] }, { type: 'timer', title: 'Palautus', seconds: 120 }, { type: 'counter', title: 'Sarjoja tehty', value: 0, step: 1, target: 12 }]],
  [/osto|kaup|ruokalist|kokka/, () => [L('Ostoslista', 'Maito', 'Leipä', 'Hedelmiä'), { type: 'table', title: 'Viikon ruoat', columns: ['Päivä', 'Ruoka'], rows: ['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su'].map((d) => [d, '']) }, { type: 'counter', title: 'Budjetista käytetty', value: 0, step: 5, unit: '€', target: 100 }]],
  [/muutt/, () => [L('Ennen muuttoa', 'Tee muuttoilmoitus', 'Irtisano tai siirrä sähkö', 'Siirrä netti', 'Varaa auto', 'Hanki laatikot'), { type: 'counter', title: 'Laatikoita pakattu', value: 0, step: 1 }, { type: 'table', title: 'Apurit', columns: ['Nimi', 'Puhelin'], rows: [['', ''], ['', '']] }]],
  [/koodi|sovellu|ohjelma|projekti|julkais/, () => [L('Tehtävät', 'Rajaa ensimmäinen versio', 'Rakenna', 'Testaa', 'Julkaise'), { type: 'timer', title: 'Keskity', seconds: 1500 }, { type: 'choice', title: 'Tila', options: ['Suunnittelu', 'Teossa', 'Testissä', 'Valmis'] }, { type: 'notes', title: 'Päätökset' }]]
];
/** A ready-made set for common tasks, for when Claude is not connected. */
export function template(task: string): { title: string; parts: Part[] } {
  const s = task.toLowerCase(), kit = KITS.find(([r]) => r.test(s))?.[1];
  // "Retki Nuuksioon", "loma Roomassa": a capitalised word after the first is most likely the place.
  const w = task.trim().split(/\s+/).slice(1).find((x) => /^[A-ZÅÄÖ][a-zåäö-]{2,}$/.test(x)) ?? '';
  const place = w.replace(/(ssa|ssä|sta|stä|lla|llä|lle|seen)$/, '').replace(/(oon|uun|aan|ään|iin|een)$/, (m) => m[0]);
  const title = task.trim().slice(0, 80) || 'Uusi käli', body = kit ? kit(s, place) : [L('Tehtävät', 'Ensimmäinen askel'), { type: 'notes', title: 'Muistiinpanot' }, { type: 'timer', title: 'Keskity', seconds: 1500 }];
  return { title: title[0].toUpperCase() + title.slice(1), parts: clean([{ type: 'goal', title: title[0].toUpperCase() + title.slice(1) }, ...body]) };
}
export const blank = (type: PartType): Part =>
  clean([{ type, items: ['Uusi kohta'], columns: ['Mitä', 'Määrä'], rows: [['', ''], ['', '']], options: ['Kyllä', 'Ei'], place: 'Tampere', url: 'https://fi.wikipedia.org/' }])[0];
