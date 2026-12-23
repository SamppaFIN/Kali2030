// Works out what the visible numbers prove. Never looks at where the mines really are.
import { around, count, type Mines } from './mines';

export interface Advice { safe: number[]; mines: number[]; guess: { cell: number; risk: number } | null }

export function advise(s: Mines): Advice {
  const total = s.w * s.h, known = new Map<number, boolean>(); // cell -> is a mine
  if (!s.mine || s.status !== 'play') return { safe: [], mines: [], guess: s.status === 'ready' ? { cell: Math.floor(s.h / 2) * s.w + Math.floor(s.w / 2), risk: 0 } : null };
  interface Rule { cells: number[]; n: number }
  const rules = (): Rule[] => {
    const out: Rule[] = [];
    for (let i = 0; i < total; i++) {
      if (!s.open[i]) continue;
      const near = around(s, i).filter((j) => !s.open[j]);
      const cells = near.filter((j) => !known.has(j));
      if (cells.length) out.push({ cells, n: count(s, i) - near.filter((j) => known.get(j)).length });
    }
    return out;
  };
  for (let changed = true; changed; ) {
    changed = false;
    const all = rules();
    const learn = (cells: number[], mine: boolean) => cells.forEach((c) => { if (!known.has(c)) { known.set(c, mine); changed = true; } });
    for (const r of all) { if (r.n === 0) learn(r.cells, false); else if (r.n === r.cells.length) learn(r.cells, true); }
    if (changed) continue;
    // If one rule's cells lie inside another's, the rest of the other holds the difference.
    for (const a of all) {
      const inA = new Set(a.cells);
      for (const j of new Set(a.cells.flatMap((c) => around(s, c)))) {
        if (!s.open[j]) continue;
        const near = around(s, j).filter((c) => !s.open[c]), cells = near.filter((c) => !known.has(c));
        if (cells.length >= a.cells.length || !cells.length || !cells.every((c) => inA.has(c))) continue;
        const n = count(s, j) - near.filter((c) => known.get(c)).length, rest = a.cells.filter((c) => !cells.includes(c));
        if (a.n - n === 0) learn(rest, false);
        else if (a.n - n === rest.length) learn(rest, true);
      }
      if (changed) break;
    }
  }
  const safe = [...known].filter(([, m]) => !m).map(([c]) => c).sort((a, b) => a - b);
  const mines = [...known].filter(([, m]) => m).map(([c]) => c).sort((a, b) => a - b);
  let guess: Advice['guess'] = null;
  if (!safe.length) {
    const risk = new Map<number, number>(), left = Array.from({ length: total }, (_, i) => i).filter((i) => !s.open[i] && !known.has(i));
    for (const r of rules()) for (const c of r.cells) risk.set(c, Math.max(risk.get(c) ?? 0, r.n / r.cells.length));
    const base = left.length ? Math.max(0, s.n - mines.length) / left.length : 1;
    for (const c of left) { const k = risk.get(c) ?? base; if (!guess || k < guess.risk) guess = { cell: c, risk: k }; }
  }
  return { safe, mines, guess };
}
