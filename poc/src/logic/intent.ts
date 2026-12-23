// Turns a Finnish sentence into actions. Rules only: nothing leaves the device.
import { evaluate, format, looksLikeMath } from './calc';
import type { Level } from './mines';

export type AppId = 'pasianssi' | 'miinaharava' | 'muistio' | 'paint' | 'laskin' | 'tiedostot' | 'ajastin';
export type Action =
  | { do: 'open'; app: AppId }
  | { do: 'new'; app: AppId; level?: Level }
  | { do: 'note'; text: string }
  | { do: 'calc'; expr: string }
  | { do: 'timer'; sec: number; label: string }
  | { do: 'travel'; ms: number }
  | { do: 'sky'; mode: 'auto' | 'day' | 'night' }
  | { do: 'split'; a: AppId; b: AppId }
  | { do: 'file'; id: string }
  | { do: 'undo' | 'deep' | 'overview' | 'closeAll' | 'timeline' };
export interface Result { title: string; detail?: string; app?: AppId; action: Action }
export interface Ctx { files: { id: string; name: string; text?: string }[] }

export const NAMES: Record<AppId, string> = {
  pasianssi: 'Pasianssi', miinaharava: 'Miinaharava', muistio: 'Muistio', paint: 'Paint',
  laskin: 'Laskin', tiedostot: 'Tiedostot', ajastin: 'Ajastin'
};
const WORDS: [AppId, RegExp][] = [
  ['pasianssi', /pasians|solitai|kortti|kortte/],
  ['miinaharava', /miina|harava|mines/],
  ['muistio', /muistio|muistiin|notepad|editor|koodi|teksti/],
  ['paint', /paint|piir|maala|kuva|luonnos/],
  ['laskin', /laskin|laskime|laskuri/],
  ['tiedostot', /tiedosto|kansio/],
  ['ajastin', /ajasti|herät|munakello/]
];
const UNIT: [RegExp, number][] = [[/^(s|sek)/, 1], [/^(m|min)/, 60], [/^(t|h)/, 3600]];
const DUR = /(\d+(?:[.,]\d+)?)\s*(sekun\w*|sek\w*|s|minuut\w*|min\w*|m|tunti\w*|tunnin|tunnit|h|t)(?![a-zäö])/;

export function duration(s: string): number | null {
  let rest = s.toLowerCase(), sec = 0, any = false;
  for (let m = DUR.exec(rest); m; m = DUR.exec(rest)) {
    sec += parseFloat(m[1].replace(',', '.')) * UNIT.find(([r]) => r.test(m![2]))![1];
    any = true;
    rest = rest.slice(m.index + m[0].length);
  }
  if (!any && /puol(i|en|essa)\s*tun/.test(rest)) return 1800;
  if (!any && /\btunti|\btunnin/.test(rest)) return 3600;
  return any && sec > 0 ? Math.round(sec) : null;
}
export function durText(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return [h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(' ');
}
const appsIn = (s: string) =>
  WORDS.map(([a, r]) => ({ a, i: s.search(r) })).filter((x) => x.i >= 0).sort((x, y) => x.i - y.i).map((x) => x.a);

export const EXAMPLES = ['uusi pasianssi', 'kirjoita osta maitoa', '1250 * 1,255', 'ajastin 10 min', 'mitä tein 5 min sitten', 'pasianssi ja muistio rinnakkain'];

export function parse(input: string, ctx: Ctx): Result[] {
  const raw = input.trim();
  if (!raw) return [];
  const s = raw.toLowerCase();
  const out: Result[] = [];
  const add = (r: Result) => { if (!out.some((o) => o.title === r.title)) out.push(r); };
  const apps = appsIn(s);
  const sec = duration(s);

  const expr = s.replace(/^(laske|paljonko on|mitä on)\s+/, '').replace(/\s*[=?]+$/, '');
  if (looksLikeMath(expr)) {
    try { add({ title: `= ${format(evaluate(expr))}`, detail: 'Avaa laskimessa', app: 'laskin', action: { do: 'calc', expr } }); } catch { /* not a sum after all */ }
  }
  const note = /^(kirjoita|muistiinpano|muista|merkitse)[:\s]+(.+)/is.exec(raw);
  if (note) add({ title: `Kirjoita: ${note[2].slice(0, 60)}`, detail: 'Uusi välilehti muistioon', app: 'muistio', action: { do: 'note', text: note[2] } });

  if (sec && /sitten|palaa|takaisin|kelaa|aiemmin/.test(s))
    add({ title: `Kelaa ${durText(sec)} taaksepäin`, detail: 'Koko työtila', action: { do: 'travel', ms: sec * 1000 } });
  else if (/kelaa|historia|mitä tein|aikajana/.test(s))
    add({ title: 'Näytä aikajana', detail: 'Selaa, mitä olet tehnyt', action: { do: 'timeline' } });
  else if (sec && !note) {
    const label = raw.replace(/ajasti\w*|herätä|muistuta|kuluttua|päästä/gi, '').replace(new RegExp(DUR.source, 'gi'), '').trim();
    add({ title: `Ajastin ${durText(sec)}`, detail: label || 'Käynnistyy heti', app: 'ajastin', action: { do: 'timer', sec, label } });
  }

  if (/rinnakkain|vierekkäin/.test(s) && apps.length >= 2)
    add({ title: `${NAMES[apps[0]]} ja ${NAMES[apps[1]]} rinnakkain`, action: { do: 'split', a: apps[0], b: apps[1] } });
  if (/^kumoa|^peru/.test(s)) add({ title: 'Kumoa viimeisin', detail: 'Edessä oleva sovellus', action: { do: 'undo' } });
  if (/fokus|keskity|rauha/.test(s)) add({ title: 'Syvä fokus', detail: 'Piilota kaikki muu', action: { do: 'deep' } });
  if (/yleiskuva|kaikki auki|näytä kaikki/.test(s)) add({ title: 'Yleiskuva', detail: 'Kaikki avoimet vierekkäin', action: { do: 'overview' } });
  if (/sulje kaikki|tyhjennä työtila/.test(s)) add({ title: 'Sulje kaikki paneelit', detail: 'Sisältö säilyy', action: { do: 'closeAll' } });
  if (/^yö|pimeä|tumma/.test(s)) add({ title: 'Yötaivas', action: { do: 'sky', mode: 'night' } });
  if (/^päivä|valoisa|vaalea/.test(s)) add({ title: 'Päivätaivas', action: { do: 'sky', mode: 'day' } });
  if (/oikea taivas|aurin/.test(s)) add({ title: 'Oikea taivas', detail: 'Auringon mukaan', action: { do: 'sky', mode: 'auto' } });

  const fresh = /^uusi|^uude|^aloita|^pelaa/.test(s);
  const level: Level | undefined = /help/.test(s) ? 'helppo' : /kesk/.test(s) ? 'keski' : /vaik/.test(s) ? 'vaikea' : undefined;
  if (!note) for (const app of apps) {
    if (fresh || (level && app === 'miinaharava'))
      add({ title: `Uusi: ${NAMES[app]}${level && app === 'miinaharava' ? `, ${level}` : ''}`, app, action: { do: 'new', app, level } });
    add({ title: `Avaa ${NAMES[app]}`, app, action: { do: 'open', app } });
  }
  if (s.length >= 2) {
    for (const [id, n] of Object.entries(NAMES) as [AppId, string][]) if (n.toLowerCase().startsWith(s)) add({ title: `Avaa ${n}`, app: id, action: { do: 'open', app: id } });
    const q = s.replace(/^(etsi|hae|avaa|missä)\s+/, '');
    for (const f of ctx.files) {
      const at = f.text?.toLowerCase().indexOf(q) ?? -1;
      if (f.name.toLowerCase().includes(q)) add({ title: `Avaa ${f.name}`, detail: 'Tiedosto', app: 'tiedostot', action: { do: 'file', id: f.id } });
      else if (at >= 0) add({ title: `Avaa ${f.name}`, detail: `…${f.text!.slice(Math.max(0, at - 16), at + q.length + 24).replace(/\s+/g, ' ')}…`, app: 'tiedostot', action: { do: 'file', id: f.id } });
    }
  }
  if (!out.length) add({ title: `Kirjoita muistiin: ${raw.slice(0, 60)}`, detail: 'Uusi välilehti muistioon', app: 'muistio', action: { do: 'note', text: raw } });
  return out.slice(0, 6);
}
