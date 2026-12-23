export type Level = 'helppo' | 'keski' | 'vaikea';
export interface Mines {
  level: Level;
  w: number;
  h: number;
  n: number;
  mine: boolean[] | null; // placed on the first opening, so that one is always safe
  open: boolean[];
  flag: boolean[];
  status: 'ready' | 'play' | 'won' | 'lost';
  hit: number | null;
  elapsed: number;
  lastAt: number | null;
  rewound: boolean; // the player went back in time, so the result is not a record
  best: Partial<Record<Level, number>>;
}

export const LEVELS: Record<Level, { w: number; h: number; n: number; name: string }> = {
  helppo: { w: 9, h: 9, n: 10, name: 'Helppo' },
  keski: { w: 16, h: 16, n: 40, name: 'Keskitaso' },
  vaikea: { w: 30, h: 16, n: 99, name: 'Vaikea' }
};

export function newMines(level: Level, best: Mines['best'] = {}, portrait = false): Mines {
  const l = LEVELS[level];
  const [w, h] = portrait ? [Math.min(l.w, l.h), Math.max(l.w, l.h)] : [l.w, l.h];
  const no = Array(w * h).fill(false);
  return { level, w, h, n: l.n, mine: null, open: no, flag: no, status: 'ready', hit: null, elapsed: 0, lastAt: null, rewound: false, best };
}

export function around(s: { w: number; h: number }, i: number): number[] {
  const x = i % s.w, y = Math.floor(i / s.w), out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const a = x + dx, b = y + dy;
      if ((dx || dy) && a >= 0 && b >= 0 && a < s.w && b < s.h) out.push(b * s.w + a);
    }
  return out;
}

export const count = (s: Mines, i: number) => (s.mine ? around(s, i).filter((j) => s.mine![j]).length : 0);

function place(s: Mines, safe: number, rand: () => number): boolean[] {
  const keep = new Set([safe, ...around(s, safe)]);
  const free = Array.from({ length: s.w * s.h }, (_, i) => i).filter((i) => !keep.has(i));
  const mine = Array(s.w * s.h).fill(false);
  for (let k = 0; k < s.n; k++) {
    const j = k + Math.floor(rand() * (free.length - k));
    [free[k], free[j]] = [free[j], free[k]];
    mine[free[k]] = true;
  }
  return mine;
}

function reveal(s: Mines, starts: number[]): Mines {
  const open = [...s.open];
  const hit = starts.find((i) => s.mine![i] && !s.flag[i]);
  if (hit !== undefined) {
    open[hit] = true;
    return { ...s, open, hit, status: 'lost' };
  }
  const q = starts.filter((i) => !open[i] && !s.flag[i]);
  q.forEach((i) => (open[i] = true));
  while (q.length) {
    const i = q.pop()!;
    if (count(s, i)) continue;
    for (const j of around(s, i)) if (!open[j] && !s.flag[j]) { open[j] = true; q.push(j); }
  }
  const left = open.reduce((a, o, i) => a + (!o && !s.mine![i] ? 1 : 0), 0);
  if (left) return { ...s, open, status: 'play' };
  return { ...s, open, status: 'won', flag: s.mine!.slice() };
}

export function openCell(s: Mines, i: number, rand: () => number = Math.random): Mines | null {
  if (s.status === 'won' || s.status === 'lost' || s.flag[i]) return null;
  if (s.open[i]) {
    // Opening a number whose mines are all flagged opens the rest around it.
    const a = around(s, i), n = count(s, i);
    const rest = a.filter((j) => !s.open[j] && !s.flag[j]);
    if (!n || !rest.length || a.filter((j) => s.flag[j]).length !== n) return null;
    return reveal(s, rest);
  }
  const t = s.mine ? s : { ...s, mine: place(s, i, rand) };
  return reveal(t, [i]);
}

export function toggleFlag(s: Mines, i: number): Mines | null {
  if (s.status === 'won' || s.status === 'lost' || s.open[i]) return null;
  const flag = [...s.flag];
  flag[i] = !flag[i];
  return { ...s, flag };
}
