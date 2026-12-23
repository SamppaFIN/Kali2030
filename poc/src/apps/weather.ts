export interface Day { date: string; name: string; max: number; min: number; rain: number; text: string }

const SKY: [number, string][] = [[0, 'Selkeää'], [2, 'Poutaa'], [3, 'Pilvistä'], [48, 'Sumua'], [57, 'Tihkua'], [67, 'Sadetta'], [77, 'Lunta'], [82, 'Sadekuuroja'], [86, 'Lumikuuroja'], [99, 'Ukkosta']];
export const sky = (code: number) => SKY.find(([c]) => code <= c)?.[1] ?? '';
const seen = new Map<string, Promise<{ name: string; days: Day[] }>>();

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url).catch(() => { throw new Error('Ennustetta ei saatu. Tarkista verkko.'); });
  if (!r.ok) throw new Error(r.status === 429 ? 'Sääpalvelu pyytää odottamaan hetken.' : 'Sääpalvelu ei vastaa.');
  return r.json() as Promise<T>;
}
export function forecast(place: string): Promise<{ name: string; days: Day[] }> {
  const k = place.toLowerCase(), had = seen.get(k);
  if (had) return had;
  const p = (async () => {
    const g = await json<{ results?: { name: string; country?: string; latitude: number; longitude: number }[] }>(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1&language=fi`);
    const at = g.results?.[0];
    if (!at) throw new Error(`Paikkaa ”${place}” ei löytynyt.`);
    const f = await json<{ daily: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[]; weather_code: number[] } }>(`https://api.open-meteo.com/v1/forecast?latitude=${at.latitude}&longitude=${at.longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=5`);
    return {
      name: at.name + (at.country && at.country !== 'Suomi' ? `, ${at.country}` : ''),
      days: f.daily.time.map((date, i) => ({ date, name: new Date(date + 'T12:00').toLocaleDateString('fi-FI', { weekday: 'short' }), max: Math.round(f.daily.temperature_2m_max[i]), min: Math.round(f.daily.temperature_2m_min[i]), rain: f.daily.precipitation_probability_max[i] ?? 0, text: sky(f.daily.weather_code[i]) }))
    };
  })();
  seen.set(k, p);
  p.catch(() => seen.delete(k));
  setTimeout(() => seen.delete(k), 1800000);
  return p;
}
