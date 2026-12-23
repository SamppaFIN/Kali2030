// The long memory: what was done and when, grouped into moments that can be searched in plain Finnish.
import { appsIn, NAMES, type AppId } from './intent';

export interface Entry { t: number; app: AppId | 'tila'; label: string; id: number }
export interface Moment { from: number; to: number; app: Entry['app']; labels: string[]; id: number; count: number }

const GAP = 4 * 60000;
/** Newest first. Repeats of the same thing in a row are one label. */
export function moments(log: Entry[]): Moment[] {
  const out: Moment[] = [];
  for (const e of log) {
    const m = out[out.length - 1];
    if (m && m.app === e.app && e.t - m.to < GAP && new Date(m.to).toDateString() === new Date(e.t).toDateString()) {
      m.to = e.t;
      m.id = e.id;
      m.count++;
      if (!m.labels.includes(e.label)) m.labels.push(e.label);
    } else out.push({ from: e.t, to: e.t, app: e.app, labels: [e.label], id: e.id, count: 1 });
  }
  return out.reverse();
}

const DAYS = ['sunnun', 'maanan', 'tiist', 'keskiviik', 'torst', 'perjan', 'lauan'];
const day = (t: number, shift = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + shift); return d.getTime(); };
/** The span of time a question is about, or null. */
export function span(q: string, now: number): [number, number] | null {
  const s = q.toLowerCase();
  if (/tänään|tänä/.test(s)) return [day(now), day(now, 1)];
  if (/toissapäiv/.test(s)) return [day(now, -2), day(now, -1)];
  if (/eilen|eilis/.test(s)) return [day(now, -1), day(now)];
  if (/viime viiko/.test(s)) return [day(now, -7 - ((new Date(now).getDay() + 6) % 7)), day(now, -((new Date(now).getDay() + 6) % 7))];
  const i = DAYS.findIndex((d) => s.includes(d));
  if (i >= 0) { const back = (new Date(now).getDay() - i + 7) % 7; return [day(now, -back), day(now, -back + 1)]; }
  return null;
}
const STOP = /^(mitä|mikä|milloin|koska|missä|kuka|tein|teki|tehtiin|tapahtui|oli|olin|minä|sen|se|ja|on|viimeksi|viime|viikolla|viikko|tänään|eilen|toissapäivänä|kun|näytä|etsi|löydä|päätettiin|jonka|joka)$/;

/** Indexes of the moments that answer the question, best first. */
export function recall(q: string, list: Moment[], now: number): number[] {
  const when = span(q, now), apps = appsIn(q.toLowerCase());
  const words = q.toLowerCase().replace(/[?!.,”"']/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.test(w) && !DAYS.some((d) => w.startsWith(d)) && !appsIn(w).length).map((w) => (w.length > 5 ? w.slice(0, -2) : w));
  if (!when && !apps.length && !words.length) return [];
  const score = (m: Moment) => {
    if (when && (m.to < when[0] || m.from >= when[1])) return -1;
    if (apps.length && !apps.includes(m.app as AppId)) return -1;
    const hay = m.labels.join(' ').toLowerCase(), hits = words.filter((w) => hay.includes(w)).length;
    return words.length && !hits ? -1 : hits;
  };
  return list.map((m, i) => ({ i, s: score(m) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.i);
}

export const say = (m: Moment) => `${m.app === 'tila' ? '' : NAMES[m.app] + ': '}${m.labels.slice(-3).join(', ')}${m.labels.length > 3 ? ` ja ${m.labels.length - 3} muuta` : ''}`;
