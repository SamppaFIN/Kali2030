export type Pt = [number, number];
export type Gesture = 'circle' | 'zigzag' | 'left' | 'right' | 'up' | 'down' | 'check';

export function recognise(raw: Pt[]): Gesture | null {
  // Thin the path so that jitter between samples does not count as turning.
  const p: Pt[] = [];
  for (const q of raw) if (!p.length || Math.hypot(q[0] - p[p.length - 1][0], q[1] - p[p.length - 1][1]) >= 9) p.push(q);
  if (p.length < 4) return null;
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), size = Math.hypot(w, h);
  if (size < 50) return null;
  const a = p[0], b = p[p.length - 1], gap = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let len = 0, turn = 0;
  for (let i = 1; i < p.length; i++) {
    len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (i > 1) {
      let d = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]) - Math.atan2(p[i - 1][1] - p[i - 2][1], p[i - 1][0] - p[i - 2][0]);
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      turn += d;
    }
  }
  if (gap / len > 0.85) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }
  // A tick: down to one low point and up again further than it came, moving right all the way.
  const low = ys.indexOf(Math.max(...ys)), fall = ys[low] - ys[0], rise = ys[low] - ys[ys.length - 1];
  const steady = p.every((q, i) => !i || q[0] >= p[i - 1][0] - 6);
  if (low > 0 && low < p.length - 1 && fall > 12 && rise > fall * 1.15 && steady && xs[low] - xs[0] < (xs[xs.length - 1] - xs[0]) * 0.6) return 'check';
  // Direction changes along x, counted only once the pen has travelled a fifth of the width back.
  let flips = 0, dir = 0, peak = xs[0];
  for (const x of xs) {
    if (dir >= 0 && x > peak) { peak = x; dir = 1; } else if (dir <= 0 && x < peak) { peak = x; dir = -1; }
    else if (Math.abs(x - peak) > w * 0.2) { flips++; dir = -dir; peak = x; }
  }
  if (flips >= 2 && Math.abs(turn) < 4.4) return 'zigzag';
  if (Math.abs(turn) > 4.4 && gap < size * 0.55) return 'circle';
  return null;
}
