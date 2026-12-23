import type { AppId } from '../logic/intent';
import type { Rect, Ui } from '../store';

export interface Spot extends Rect { tz: number; ry: number; s: number; front: boolean; dim: number; hidden: boolean; layer: number }
export interface Env { W: number; H: number; mobile: boolean; overview: boolean; deep: boolean; mines: [number, number] }

const PREF: Record<AppId, [number, number]> = {
  pasianssi: [760, 640], miinaharava: [400, 480], muistio: [860, 620], paint: [980, 680],
  laskin: [380, 580], tiedostot: [640, 520], ajastin: [420, 500], selain: [1060, 720], kamera: [720, 640], kiertorata: [820, 680], rakentuva: [980, 700]
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function prefer(app: AppId, e: Env): [number, number] {
  const [w, h] = app === 'miinaharava' ? [Math.max(380, e.mines[0] * 34 + 34), e.mines[1] * 34 + 152] : PREF[app];
  return [Math.min(w, e.W - 24), Math.min(h, e.H - 8)];
}
export function fronts(ui: Ui): AppId[] {
  const top = ui.order[0];
  if (!top) return [];
  if (ui.max === top) return [top];
  return ui.split?.includes(top) ? ui.split : [top];
}

export function layout(ui: Ui, e: Env): Partial<Record<AppId, Spot>> {
  const { W, H, mobile } = e, out: Partial<Record<AppId, Spot>> = {};
  const front = fronts(ui), n = ui.order.length;
  const peek = mobile && front.length === 1 ? Math.min(n - 1, 2) * 9 : 0;
  const rest = ui.order.filter((a) => !front.includes(a));

  const home = (app: AppId): Rect => {
    if (mobile) return { x: 6, y: peek, w: W - 12, h: H - peek };
    const f = ui.free[app];
    if (f) {
      const w = clamp(f.w, 300, W), h = clamp(f.h, 260, H);
      return { w, h, x: clamp(f.x, 80 - w, W - 80), y: clamp(f.y, 0, H - 44) };
    }
    const [w, h] = prefer(app, e);
    return { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h };
  };

  front.forEach((app, i) => {
    let r = home(app);
    if (front.length === 2) {
      const g = mobile ? 6 : 14;
      r = mobile
        ? { x: 6, y: i * ((H + g) / 2), w: W - 12, h: (H - g) / 2 }
        : { x: i * ((W + g) / 2), y: 0, w: (W - g) / 2, h: H };
    } else if (ui.max === app) r = { x: 0, y: 0, w: W, h: H };
    out[app] = { ...round(r), tz: 0, ry: 0, s: 1, front: true, dim: 0, hidden: false, layer: 50 };
  });

  rest.forEach((app, i) => {
    const r = home(app), k = Math.floor(i / 2) + 1, side = i % 2 ? 1 : -1;
    const far = { ry: 0, s: 1, front: false, layer: 40 - i, dim: Math.min(0.55, 0.16 + i * 0.12), hidden: e.deep };
    if (mobile) out[app] = { ...round(r), y: Math.round(peek - (i + 1) * 9 - r.h * 0.0225 * (i + 1)), tz: -10 * (i + 1), ...far, s: 1 - 0.045 * (i + 1), hidden: e.deep || i > 1 };
    else if (ui.free[app]) out[app] = { ...round(r), tz: -90 * (i + 1), ...far };
    else {
      // Lean out from behind the front pane, but keep the outer edge on screen.
      const tz = -330 * k - (side > 0 ? 90 : 0), seen = 1500 / (1500 - tz);
      const off = Math.max(60, Math.min(W * 0.27 + k * 46, (W / 2 - 12) / seen - r.w * 0.46));
      out[app] = { ...round(r), x: Math.round(r.x + side * off), tz, ...far, ry: -side * 17 };
    }
  });

  if (e.overview) {
    const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * W) / H / 1.1)))), rows = Math.ceil(n / cols);
    const cw = W / cols, ch = H / rows;
    ui.order.forEach((app, i) => {
      const [pw, ph] = mobile ? [W - 12, H] : [out[app]!.w, out[app]!.h];
      const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols;
      const cx = (W - inRow * cw) / 2 + ((i % cols) + 0.5) * cw, cy = (row + 0.5) * ch;
      out[app] = {
        w: pw, h: ph, x: Math.round(cx - pw / 2), y: Math.round(cy - ph / 2), tz: 0, ry: 0,
        s: Math.min(1, (cw - 22) / pw, (ch - 22) / ph), front: false, dim: 0, hidden: false, layer: 30
      };
    });
  }
  return out;
}
const round = (r: Rect): Rect => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
