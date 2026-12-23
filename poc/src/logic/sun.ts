// Low-precision solar position (good to a fraction of a degree), for the sky behind the panes.
export const TAMPERE = { lat: 61.5, lon: 23.76 };
const R = Math.PI / 180;

export function sun(t: number, { lat, lon } = TAMPERE): { el: number; az: number } {
  const d = t / 864e5 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * R;
  const L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  const e = (23.439 - 3.6e-7 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const H = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * R - ra;
  const f = lat * R;
  const el = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H)) / R;
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(H)) / R;
  return { el, az: (az + 360) % 360 };
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
// elevation, zenith, middle, horizon
const STOPS: [number, RGB, RGB, RGB][] = ([
  [-18, '#0D1738', '#15255A', '#24407F'],
  [-9, '#142352', '#2B4590', '#7C7BB5'],
  [-4, '#2C4A93', '#6F7FBE', '#F2A07B'],
  [0, '#7FA3DB', '#B9C3E2', '#FFC08C'],
  [8, '#74B0E6', '#A9D0EE', '#F3E9DA'],
  [30, '#5FA6E4', '#9BCBEF', '#DDEFF8']
] as [number, string, string, string][]).map(([e, a, b, c]) => [e, hex(a), hex(b), hex(c)]);

export function skyColours(el: number): [string, string, string] {
  const e = Math.min(30, Math.max(-18, el));
  let i = 0;
  while (i < STOPS.length - 2 && STOPS[i + 1][0] < e) i++;
  const a = STOPS[i], b = STOPS[i + 1], k = (e - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((j) => {
    const p = a[j] as RGB, q = b[j] as RGB;
    return `rgb(${p.map((v, n) => Math.round(v + (q[n] - v) * k)).join(',')})`;
  }) as [string, string, string];
}
