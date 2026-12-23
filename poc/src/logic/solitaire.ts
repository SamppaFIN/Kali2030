// Klondike rules. Cards are 0..51: suit = floor(c / 13), rank = c % 13 (0 = ace).
export interface TabCard { c: number; up: boolean }
export interface Sol {
  seed: number;
  draw: 1 | 3;
  stock: number[];
  waste: number[];
  found: number[][];
  tab: TabCard[][];
  moves: number;
  elapsed: number;
  lastAt: number | null;
  won: boolean;
}
export type Pile = { k: 'waste' } | { k: 'found'; i: number } | { k: 'tab'; i: number };

export const suit = (c: number) => Math.floor(c / 13);
export const rank = (c: number) => c % 13;
/** 0 spades, 1 hearts, 2 clubs, 3 diamonds */
export const red = (c: number) => suit(c) % 2 === 1;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deal(seed: number, draw: 1 | 3 = 1): Sol {
  const r = rng(seed);
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  const tab: TabCard[][] = [];
  for (let i = 0; i < 7; i++) tab.push(d.splice(0, i + 1).map((c, j) => ({ c, up: j === i })));
  return { seed, draw, stock: d, waste: [], found: [[], [], [], []], tab, moves: 0, elapsed: 0, lastAt: null, won: false };
}

export function drawStock(s: Sol): Sol | null {
  if (!s.stock.length) {
    if (!s.waste.length) return null;
    return { ...s, stock: [...s.waste].reverse(), waste: [], moves: s.moves + 1 };
  }
  const n = Math.min(s.draw, s.stock.length);
  return {
    ...s,
    stock: s.stock.slice(0, -n),
    waste: [...s.waste, ...s.stock.slice(-n).reverse()],
    moves: s.moves + 1
  };
}

export const fitsFound = (s: Sol, c: number, i: number) => {
  const f = s.found[i];
  return f.length ? suit(f[0]) === suit(c) && rank(c) === f.length : rank(c) === 0;
};
export const fitsTab = (s: Sol, c: number, i: number) => {
  const p = s.tab[i];
  if (!p.length) return rank(c) === 12;
  const top = p[p.length - 1];
  return top.up && red(top.c) !== red(c) && rank(top.c) === rank(c) + 1;
};

/** Where a card is, and how many cards move along with it. Null if it can't be picked up. */
export function locate(s: Sol, c: number): { from: Pile; cards: number[] } | null {
  if (s.waste[s.waste.length - 1] === c) return { from: { k: 'waste' }, cards: [c] };
  for (let i = 0; i < 4; i++) {
    const f = s.found[i];
    if (f[f.length - 1] === c) return { from: { k: 'found', i }, cards: [c] };
  }
  for (let i = 0; i < 7; i++) {
    const j = s.tab[i].findIndex((x) => x.c === c);
    if (j >= 0) return s.tab[i][j].up ? { from: { k: 'tab', i }, cards: s.tab[i].slice(j).map((x) => x.c) } : null;
  }
  return null;
}

export function move(s: Sol, c: number, to: Pile): Sol | null {
  const at = locate(s, c);
  if (!at || to.k === 'waste') return null;
  if (at.from.k === to.k && 'i' in at.from && at.from.i === to.i) return null;
  if (to.k === 'found' && (at.cards.length !== 1 || !fitsFound(s, c, to.i))) return null;
  if (to.k === 'tab' && !fitsTab(s, c, to.i)) return null;

  const n: Sol = { ...s, found: [...s.found], tab: [...s.tab], moves: s.moves + 1 };
  const f = at.from;
  if (f.k === 'waste') n.waste = s.waste.slice(0, -1);
  else if (f.k === 'found') n.found[f.i] = s.found[f.i].slice(0, -1);
  else {
    const rest = s.tab[f.i].slice(0, -at.cards.length);
    if (rest.length && !rest[rest.length - 1].up) rest[rest.length - 1] = { c: rest[rest.length - 1].c, up: true };
    n.tab[f.i] = rest;
  }
  if (to.k === 'found') n.found[to.i] = [...n.found[to.i], c];
  else n.tab[to.i] = [...n.tab[to.i], ...at.cards.map((x) => ({ c: x, up: true }))];
  n.won = n.found.every((x) => x.length === 13);
  return n;
}

/** Best place for a tapped card: a foundation first, then a tableau pile. */
export function autoTarget(s: Sol, c: number): Pile | null {
  const at = locate(s, c);
  if (!at) return null;
  if (at.cards.length === 1 && at.from.k !== 'found')
    for (let i = 0; i < 4; i++) if (fitsFound(s, c, i)) return { k: 'found', i };
  // A king that already starts its pile gains nothing by moving to another empty one.
  if (at.from.k === 'tab' && rank(c) === 12 && s.tab[at.from.i].length === at.cards.length) return null;
  let empty: Pile | null = null;
  for (let i = 0; i < 7; i++) {
    if (at.from.k === 'tab' && at.from.i === i) continue;
    if (!fitsTab(s, c, i)) continue;
    if (s.tab[i].length) return { k: 'tab', i };
    empty ??= { k: 'tab', i };
  }
  return empty;
}

export const canFinish = (s: Sol) => !s.won && !s.stock.length && !s.waste.length && s.tab.every((p) => p.every((x) => x.up));

export function finishStep(s: Sol): Sol | null {
  for (const p of s.tab) {
    const top = p[p.length - 1];
    if (top) for (let i = 0; i < 4; i++) if (fitsFound(s, top.c, i)) return move(s, top.c, { k: 'found', i });
  }
  return null;
}

/** A useful next move: the card to look at, or 'stock' when only turning the stock helps. */
export function hint(s: Sol): number | 'stock' | null {
  const w = s.waste[s.waste.length - 1];
  for (const p of s.tab) {
    const top = p[p.length - 1];
    if (top && autoTarget(s, top.c)?.k === 'found') return top.c;
  }
  if (w !== undefined && autoTarget(s, w)) return w;
  for (const p of s.tab) {
    const j = p.findIndex((x) => x.up);
    // Moving a whole run is only progress if it turns a card or frees a column.
    if (j >= 0 && autoTarget(s, p[j].c)) return p[j].c;
  }
  return s.stock.length || s.waste.length ? 'stock' : null;
}
