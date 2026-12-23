// Addresses for the browser app: what is an address, what can be shown inside the page, and what refuses.
const FILES = /\.(txt|js|mjs|jsx|ts|tsx|css|html?|json|md|py|png|jpe?g|gif|svg|webp|xml|csv|pdf|zip)$/i;

/** A safe https address from what the user typed, or null when it is a search. */
export function toUrl(input: string): string | null {
  const s = input.trim();
  if (!s || /\s/.test(s)) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):(?!\d)/i.exec(s);
  if (scheme && !/^https?$/i.test(scheme[1])) return null;
  if (!scheme && (!/^[^/?#]+\.[a-zäöå]{2,}(:\d+)?([/?#]|$)/i.test(s) || (FILES.test(s) && !s.includes('/')))) return null;
  try {
    const u = new URL(scheme ? s : 'https://' + s);
    if (!u.hostname.includes('.')) return null;
    u.protocol = 'https:'; // plain http would be blocked inside an https page
    u.username = u.password = '';
    return u.href;
  } catch { return null; }
}

export const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

// Checked from response headers (X-Frame-Options, frame-ancestors) in December 2026.
const NO = ['google.com', 'google.fi', 'bing.com', 'duckduckgo.com', 'brave.com', 'startpage.com', 'mojeek.com', 'ecosia.org', 'youtube.com', 'github.com', 'reddit.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'linkedin.com', 'netflix.com', 'yle.fi', 'hs.fi', 'is.fi', 'iltalehti.fi', 'mtvuutiset.fi', 'tori.fi', 'kela.fi', 'finlex.fi', 'tampere.fi', 'veikkaus.fi', 'bbc.com', 'stackoverflow.com', 'developer.mozilla.org', 'w3.org', 'codepen.io', 'claude.ai', 'openstreetmap.org'];
const YES = ['wikipedia.org', 'ilmatieteenlaitos.fi', 'foreca.fi', 'archive.org', 'excalidraw.com', 'gutenberg.org', 'caniuse.com', 'threejs.org', 'muropaketti.com', 'samppafin.github.io', 'youtube-nocookie.com', 'example.com', 'embed.windy.com'];
const within = (h: string, list: string[]) => list.some((d) => h === d || h.endsWith('.' + d));

/** The address to put in the frame: the embeddable form of a video or a map, otherwise the page itself. */
export function frameUrl(url: string): string {
  const u = new URL(url), h = u.hostname.replace(/^(www|m)\./, '');
  const id = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? u.searchParams.get('v') ?? /^\/(?:shorts|embed|live)\/([\w-]+)/.exec(u.pathname)?.[1] : null;
  if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (h === 'openstreetmap.org') {
    const m = /map=(\d+)\/([\d.-]+)\/([\d.-]+)/.exec(u.hash);
    const [z, lat, lon] = m ? [+m[1], +m[2], +m[3]] : [12, 61.4978, 23.761];
    const d = 360 / 2 ** z;
    return `https://www.openstreetmap.org/export/embed.html?bbox=${[lon - d, lat - d / 3, lon + d, lat + d / 3].map((v) => v.toFixed(4)).join('%2C')}&layer=mapnik`;
  }
  return url;
}
export function embeds(url: string): 'yes' | 'no' | 'unknown' {
  const f = frameUrl(url);
  if (f !== url) return 'yes';
  const h = new URL(url).hostname;
  return within(h, YES) ? 'yes' : within(h, NO) ? 'no' : 'unknown';
}

export const SEARCH = 'haku:';
export const label = (url: string) => (!url ? 'Uusi välilehti' : url.startsWith(SEARCH) ? url.slice(SEARCH.length) : host(url));

export interface Hit { title: string; text: string; url: string; img?: string }
export async function wikipedia(q: string, signal: AbortSignal): Promise<Hit[]> {
  const p = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: q, gsrlimit: '10',
    prop: 'extracts|pageimages|info', exintro: '1', explaintext: '1', exsentences: '2', exlimit: 'max', piprop: 'thumbnail', pithumbsize: '120', inprop: 'url'
  });
  const r = await fetch('https://fi.wikipedia.org/w/api.php?' + p, { signal });
  if (!r.ok) throw new Error(r.status === 429 ? 'Wikipedia pyytää odottamaan hetken. Yritä kohta uudelleen.' : 'Wikipedia ei vastaa juuri nyt.');
  const j = (await r.json()) as { query?: { pages: Record<string, { index: number; title: string; extract?: string; fullurl: string; thumbnail?: { source: string } }> } };
  return Object.values(j.query?.pages ?? {}).sort((a, b) => a.index - b.index).map((x) => ({ title: x.title, text: x.extract ?? '', url: x.fullurl, img: x.thumbnail?.source }));
}
