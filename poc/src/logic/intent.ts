// Turns a Finnish sentence into actions. Rules only: nothing leaves the device.
import { evaluate, format, looksLikeMath } from './calc';
import type { Level } from './mines';
import { label, toUrl } from './web';

export type AppId = 'pasianssi' | 'miinaharava' | 'muistio' | 'paint' | 'laskin' | 'tiedostot' | 'ajastin' | 'selain' | 'kamera' | 'kiertorata' | 'rakentuva';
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
  | { do: 'browse'; q: string } // an address or a search
  | { do: 'export' } // the latest sums, as a note
  | { do: 'seq'; list: Action[] }
  | { do: 'build'; task: string } // an interface for a task
  | { do: 'swarm'; goal: string }
  | { do: 'focus'; min: number }
  | { do: 'guest'; on: boolean }
  | { do: 'recall'; q: string }
  | { do: 'board' | 'surround' }
  | { do: 'undo' | 'deep' | 'overview' | 'closeAll' | 'timeline' };
export interface Result { title: string; detail?: string; app?: AppId; action: Action }
export interface Ctx { files: { id: string; name: string; text?: string }[] }

export const NAMES: Record<AppId, string> = {
  pasianssi: 'Pasianssi', miinaharava: 'Miinaharava', muistio: 'Muistio', paint: 'Paint',
  laskin: 'Laskin', tiedostot: 'Tiedostot', ajastin: 'Ajastin', selain: 'Selain', kamera: 'Kamera',
  kiertorata: 'Kiertorata', rakentuva: 'Rakentuva'
};
const WORDS: [AppId, RegExp][] = [
  ['kiertorata', /kiertora|agent|parvi|parve/],
  ['rakentuva', /rakentuva/],
  ['pasianssi', /pasians|solitai|kortti|kortte/],
  ['miinaharava', /miina|harava|mines/],
  ['muistio', /muistio|muistiin|notepad|editor|koodi|teksti/],
  ['kamera', /kamera|webcam|valokuv|selfie|(ota|otetaan|kuvaa) (kuva|video)/],
  ['selain', /selain|selaime|netti|browser/],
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
export const appsIn = (s: string) =>
  WORDS.map(([a, r]) => ({ a, i: s.search(r) })).filter((x, _, all) => x.i >= 0 && !(x.a === 'paint' && all.some((y) => y.a === 'kamera' && y.i >= 0) && !/paint|piir|maala/.test(s))).sort((x, y) => x.i - y.i).map((x) => x.a);

export const EXAMPLES = ['rakenna käli: retki Nuuksioon', 'parvi: järjestä uudenvuoden juhlat kahdeksalle', 'syvä fokus 25 min', 'uusi pasianssi', 'kirjoita osta maitoa', '1250 * 1,255', 'ajastin 10 min', 'mitä tein eilen', 'pasianssi ja muistio rinnakkain', 'etsi netistä revontulet', 'vie laskut muistioon ja muistuta tunnin päästä'];

// "tee tästä laskusta muistio ja muistuta tunnin päästä": every part has to be a command of its own.
const JOIN = /\s*[,;]\s*(?:ja\s+)?(?:sitten\s+|sen jälkeen\s+)?|\s+(?:ja|sekä)\s+(?:sitten\s+|sen jälkeen\s+)?|\s+sitten\s+(?=\S)/i;
const DIRECT = new Set(['open', 'new', 'timer', 'calc', 'export', 'sky', 'deep', 'overview', 'closeAll', 'note', 'browse', 'focus', 'guest', 'board']);
function chain(raw: string, ctx: Ctx): Result | null {
  const parts = raw.split(JOIN).filter(Boolean);
  if (parts.length < 2 || parts.length > 5 || /rinnakkain|vierekkäin/i.test(raw)) return null;
  const got: Result[] = [];
  for (const p of parts) {
    if (/^[\d.,]+\s*\S*$/.test(p)) return null; // "1 h ja 30 min", "3, 4 ja 5"
    const r = single(p, ctx)[0];
    if (!r || !DIRECT.has(r.action.do) || (r.action.do === 'note' && !NOTE.test(p))) return null;
    got.push(r);
  }
  return { title: got.map((r, i) => (i ? r.title.charAt(0).toLowerCase() + r.title.slice(1) : r.title)).join(', sitten '), app: got[0].app, action: { do: 'seq', list: got.map((r) => r.action) } };
}
export function parse(input: string, ctx: Ctx): Result[] {
  const raw = input.trim(), all = single(raw, ctx), c = raw ? chain(raw, ctx) : null;
  return c ? [c, ...all].slice(0, 6) : all;
}
/** True when the rules surely got it right, so that asking a language model would only slow things down. */
export function sure(input: string, r: Result | undefined): boolean {
  if (!r) return false;
  const words = input.trim().split(/\s+/).length, d = r.action.do;
  return ['focus', 'guest', 'board', 'surround', 'recall', 'swarm', 'build'].includes(d) || d === 'calc' || d === 'browse' || d === 'seq' || d === 'export' || d === 'split' || /^muistiinpano/i.test(input.trim()) || (words <= 4 && d !== 'note' && d !== 'file');
}

const NOTE = /^(kirjoita|muistiinpano|muista|merkitse)[:\s]+(.+)/is;
function single(input: string, ctx: Ctx): Result[] {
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
  if (/lasku(sta|ista|t|n)\b.*muisti|(tästä|näistä|siitä).*muisti|vie .*muistioon/.test(s))
    add({ title: 'Vie laskut muistioon', detail: 'Laskimen viimeisimmät', app: 'muistio', action: { do: 'export' } });
  const web = /^(?:etsi|hae|googlaa)\s+(?:netistä|verkosta|wikipediasta)\s+(.+)/i.exec(raw)?.[1] ?? /^(?:googlaa|wikipedia)\s+(.+)/i.exec(raw)?.[1] ?? toUrl(raw.replace(/^(avaa|mene)\s+/i, ''));
  if (web) {
    const url = toUrl(web);
    add({ title: url ? `Avaa ${label(url)}` : `Etsi verkosta: ${web}`, detail: 'Selaimessa', app: 'selain', action: { do: 'browse', q: url ?? web } });
  }
  const note = NOTE.exec(raw);
  if (note) add({ title: `Kirjoita: ${note[2].slice(0, 60)}`, detail: 'Uusi välilehti muistioon', app: 'muistio', action: { do: 'note', text: note[2] } });

  if (sec && /sitten|palaa|takaisin|kelaa|aiemmin/.test(s))
    add({ title: `Kelaa ${durText(sec)} taaksepäin`, detail: 'Koko työtila', action: { do: 'travel', ms: sec * 1000 } });
  else if (/^aikajana|^näytä aikajana/.test(s)) add({ title: 'Näytä aikajana', action: { do: 'timeline' } });
  else if (/kelaa|historia|(mitä|milloin|koska) .*(tein|teki|tehtiin|tapahtui|päätettiin|tallensin|poistin|muokkasin|piirsin|laskin)|^(avaa )?muisti$/.test(s))
    add({ title: 'Avaa Muisti', detail: 'Selaa, mitä olet tehnyt', action: { do: 'recall', q: /^(näytä |avaa )?(aikajana|historia|muisti)$/.test(s) ? '' : raw } });
  else if (sec && !note && !/fokus|keskity|rauha/.test(s)) {
    const label = raw.replace(/ajasti\w*|herätä|muistuta|minua|kuluttua|päästä|puolen|tunnin|tunti\b/gi, '').replace(new RegExp(DUR.source, 'gi'), '').trim();
    add({ title: `Ajastin ${durText(sec)}`, detail: label || 'Käynnistyy heti', app: 'ajastin', action: { do: 'timer', sec, label } });
  }

  if (/rinnakkain|vierekkäin/.test(s) && apps.length >= 2)
    add({ title: `${NAMES[apps[0]]} ja ${NAMES[apps[1]]} rinnakkain`, action: { do: 'split', a: apps[0], b: apps[1] } });
  if (/^kumoa|^peru/.test(s)) add({ title: 'Kumoa viimeisin', detail: 'Edessä oleva sovellus', action: { do: 'undo' } });
  if (/fokus|keskity|rauha/.test(s)) {
    const min = Math.max(1, Math.round((sec ?? 1500) / 60));
    add({ title: `Syvä fokus ${min} min`, detail: 'Pidättää ilmoitukset', action: { do: 'focus', min } });
  }
  const goal = /^(?:parvi|agentit|kiertorata)[:\s]+(.{4,})/i.exec(raw)?.[1];
  if (goal) add({ title: `Anna parvelle: ${goal}`, detail: 'Agentit jakavat työn', app: 'kiertorata', action: { do: 'swarm', goal } });
  const task = /^(?:rakenna|kokoa|tee)\s+(?:käli|kälin|näkymä|työpöytä)(?:\s+(?:tehtävään|varten|johon|tähän))?[:\s]+(.{3,})/i.exec(raw)?.[1];
  if (task) add({ title: `Rakenna käli: ${task}`, app: 'rakentuva', action: { do: 'build', task } });
  if (/vieras|vierait|vieraita/.test(s)) add(/lopeta|pois|lähti/.test(s) ? { title: 'Lopeta vierastila', action: { do: 'guest', on: false } } : { title: 'Vierastila', detail: 'Piilota omat asiat', action: { do: 'guest', on: true } });
  if (/seinätaulu|taulu(ksi|tila)?$|^lepotila/.test(s)) add({ title: 'Seinätaulu', detail: 'Näkyy kauas', action: { do: 'board' } });
  if (/^ympäristö|miksi .*näyttää/.test(s)) add({ title: 'Ympäristö', detail: 'Miksi työtila näyttää tältä', action: { do: 'surround' } });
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
