import { commit, useStore } from '../store';

export interface Shape { type: string; x?: number; y?: number; w?: number; h?: number; x2?: number; y2?: number; d?: string; text?: string; size?: number; fill?: string; stroke?: string; opacity?: number }
const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Math.max(-5000, Math.min(5000, Number(v))) : d);

export async function drawShapes(shapes: Shape[], clear: boolean): Promise<number> {
  const p = useStore.getState().apps.paint, cv = document.createElement('canvas');
  cv.width = p.w;
  cv.height = p.h;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, p.w, p.h);
  if (p.img && !clear) c.drawImage(await createImageBitmap(p.img), 0, 0, p.w, p.h);
  c.lineCap = c.lineJoin = 'round';
  let n = 0;
  for (const s of shapes) {
    if (!s || typeof s !== 'object') continue;
    const x = num(s.x), y = num(s.y), w = num(s.w), h = num(s.h);
    const fill = HEX.test(s.fill ?? '') ? s.fill! : null, stroke = HEX.test(s.stroke ?? '') ? s.stroke! : null;
    c.globalAlpha = s.opacity === undefined ? 1 : Math.max(0, Math.min(1, num(s.opacity, 1)));
    c.lineWidth = Math.max(0.5, num(s.size, 4));
    if (s.type === 'text') {
      c.fillStyle = fill ?? stroke ?? '#111827';
      c.textBaseline = 'top';
      c.font = `600 ${Math.max(8, Math.min(400, num(s.size, 32)))}px "Familjen Grotesk", sans-serif`;
      c.fillText(String(s.text ?? '').slice(0, 300), x, y);
      n++;
      continue;
    }
    let path: Path2D;
    if (s.type === 'path') path = new Path2D(String(s.d ?? ''));
    else {
      path = new Path2D();
      if (s.type === 'rect') path.rect(x, y, w, h);
      else if (s.type === 'ellipse') path.ellipse(x, y, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
      else if (s.type === 'line') { path.moveTo(x, y); path.lineTo(num(s.x2), num(s.y2)); }
      else continue;
    }
    if (fill && s.type !== 'line') { c.fillStyle = fill; c.fill(path); }
    if (stroke || !fill || s.type === 'line') { c.strokeStyle = stroke ?? fill ?? '#111827'; c.stroke(path); }
    n++;
  }
  if (!n) throw new Error('None of the shapes could be drawn. Check type and coordinates.');
  const img = await new Promise<Blob | null>((r) => cv.toBlob(r));
  if (!img) throw new Error('The picture could not be made.');
  commit('paint', { ...useStore.getState().apps.paint, img }, 'Clauden piirros');
  return n;
}
