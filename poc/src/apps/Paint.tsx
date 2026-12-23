import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { download, pickFiles, run, saveFile } from '../actions';
import { commit, patch, redo, toast, undo, useApp, useStore } from '../store';
import { Tool, useNoFling, useSize } from './common';

type Kind = 'brush' | 'eraser' | 'line' | 'rect' | 'ellipse' | 'fill' | 'pick' | 'text';
const TOOLS: [Kind, string][] = [
  ['brush', 'Sivellin'], ['eraser', 'Kumi'], ['line', 'Viiva'], ['rect', 'Suorakulmio'],
  ['ellipse', 'Ellipsi'], ['fill', 'Täyttö'], ['text', 'Teksti'], ['pick', 'Poimi väri']
];
const SWATCH = ['#111827', '#6B7280', '#FFFFFF', '#B42318', '#F2542D', '#FFB020', '#FFE066', '#2E9E5B', '#0E6E6E', '#3BA7E0', '#2447C4', '#7B4FC9', '#D6569E', '#8A5A34'];
type Pt = { x: number; y: number; p: number };

export function floodFill(d: ImageData, sx: number, sy: number, [r, g, b]: number[], tol = 36) {
  const { data, width: w, height: h } = d, at = (sy * w + sx) * 4;
  const o = [data[at], data[at + 1], data[at + 2]];
  if (Math.abs(o[0] - r) + Math.abs(o[1] - g) + Math.abs(o[2] - b) < 3) return false;
  const seen = new Uint8Array(w * h);
  const same = (i: number) => !seen[i] && Math.abs(data[i * 4] - o[0]) + Math.abs(data[i * 4 + 1] - o[1]) + Math.abs(data[i * 4 + 2] - o[2]) <= tol * 3;
  const q = [sy * w + sx];
  while (q.length) {
    const i = q.pop()!;
    if (!same(i)) continue;
    const y = Math.floor(i / w);
    let a = i, z = i;
    while (a > y * w && same(a - 1)) a--;
    while (z < y * w + w - 1 && same(z + 1)) z++;
    for (let k = a; k <= z; k++) { seen[k] = 1; data[k * 4] = r; data[k * 4 + 1] = g; data[k * 4 + 2] = b; data[k * 4 + 3] = 255; }
    for (const n of [-w, w]) for (let k = a; k <= z; k++) {
      const j = k + n;
      if (j >= 0 && j < w * h && same(j) && (k === z || !same(j + 1))) q.push(j);
    }
  }
  return true;
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export default function Paint() {
  const s = useApp('paint');
  const canUndo = useStore((x) => !!x.past.paint?.length), canRedo = useStore((x) => !!x.future.paint?.length);
  const [box, area] = useSize();
  useNoFling(box);
  const [tool, setTool] = useState<Kind>('brush'), [colour, setColour] = useState(SWATCH[0]), [size, setSize] = useState(8), [filled, setFilled] = useState(false);
  const [typing, setTyping] = useState<{ x: number; y: number } | null>(null);
  const cv = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null);
  const drawn = useRef<Blob | null | undefined>(undefined), stroke = useRef<Pt[] | null>(null), shift = useRef(false), jobs = useRef(0);
  const k = Math.min((area.w - 16) / s.w, (area.h - 16) / s.h) || 0.1;

  // Draw the stored picture whenever it is not the one already on the canvas.
  useEffect(() => {
    if (drawn.current === s.img && drawn.current !== undefined && cv.current!.width === s.w) return;
    let live = true;
    drawn.current = s.img;
    const c = cv.current!, x = c.getContext('2d', { willReadFrequently: true })!;
    const blank = () => { if (c.width !== s.w || c.height !== s.h) { c.width = s.w; c.height = s.h; } x.fillStyle = '#fff'; x.fillRect(0, 0, s.w, s.h); };
    if (!s.img) blank();
    else createImageBitmap(s.img).then((b) => { if (live) { blank(); x.drawImage(b, 0, 0, s.w, s.h); } }).catch(() => toast('Kuvaa ei voitu näyttää.'));
    return () => { live = false; };
  }, [s.img, s.w, s.h]);

  const keep = (label: string) => {
    const job = ++jobs.current;
    cv.current!.toBlob((b) => {
      if (!b || job !== jobs.current) return; // a newer stroke is already on its way
      drawn.current = b;
      commit('paint', { ...useStore.getState().apps.paint, img: b }, label);
    });
  };
  const at = (e: { clientX: number; clientY: number; pressure?: number; pointerType?: string }): Pt => {
    const r = cv.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * s.w, y: ((e.clientY - r.top) / r.height) * s.h, p: e.pointerType === 'pen' && e.pressure ? 0.35 + e.pressure * 1.3 : 1 };
  };
  const style = (c: CanvasRenderingContext2D) => {
    c.strokeStyle = c.fillStyle = tool === 'eraser' ? '#ffffff' : colour;
    c.lineWidth = tool === 'eraser' ? size * 2.5 : size;
    c.lineCap = c.lineJoin = 'round';
  };
  const segment = (c: CanvasRenderingContext2D, p: Pt[]) => {
    style(c);
    const n = p.length, w = c.lineWidth;
    c.lineWidth = w * p[n - 1].p;
    c.beginPath();
    if (n === 1) { c.arc(p[0].x, p[0].y, c.lineWidth / 2, 0, 7); c.fill(); return; }
    const mid = (a: Pt, b: Pt) => [(a.x + b.x) / 2, (a.y + b.y) / 2] as const;
    if (n === 2) { c.moveTo(p[0].x, p[0].y); c.lineTo(...mid(p[0], p[1])); }
    else { c.moveTo(...mid(p[n - 3], p[n - 2])); c.quadraticCurveTo(p[n - 2].x, p[n - 2].y, ...mid(p[n - 2], p[n - 1])); }
    c.stroke();
  };
  const shape = (c: CanvasRenderingContext2D, a: Pt, b: Pt) => {
    style(c);
    let w = b.x - a.x, h = b.y - a.y;
    if (shift.current) {
      if (tool === 'line') { const g = Math.round(Math.atan2(h, w) / (Math.PI / 4)) * (Math.PI / 4), d = Math.hypot(w, h); w = Math.cos(g) * d; h = Math.sin(g) * d; }
      else { const m = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * m; h = Math.sign(h || 1) * m; }
    }
    c.beginPath();
    if (tool === 'line') { c.moveTo(a.x, a.y); c.lineTo(a.x + w, a.y + h); }
    if (tool === 'rect') { c.lineJoin = 'miter'; c.rect(a.x, a.y, w, h); }
    if (tool === 'ellipse') c.ellipse(a.x + w / 2, a.y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, 7);
    if (filled && tool !== 'line') c.fill(); else c.stroke();
  };
  const ctx = (r: typeof cv) => r.current!.getContext('2d', { willReadFrequently: r === cv })!;

  const down = (e: PE<HTMLElement>) => {
    if (e.button || !e.isPrimary) return;
    const p = at(e), ix = Math.floor(p.x), iy = Math.floor(p.y), inside = ix >= 0 && iy >= 0 && ix < s.w && iy < s.h;
    if (tool === 'text') { e.preventDefault(); if (inside) setTyping({ x: p.x, y: p.y }); return; }
    if (tool === 'pick') {
      if (!inside) return;
      const d = ctx(cv).getImageData(ix, iy, 1, 1).data;
      setColour('#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase());
      setTool('brush');
      return;
    }
    if (tool === 'fill') {
      if (!inside) return;
      const d = ctx(cv).getImageData(0, 0, s.w, s.h);
      if (floodFill(d, ix, iy, rgb(colour))) { ctx(cv).putImageData(d, 0, 0); keep('täyttö'); }
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    stroke.current = [p];
    if (tool === 'brush' || tool === 'eraser') segment(ctx(cv), stroke.current);
  };
  const moveTo = (e: PE) => {
    const l = stroke.current;
    if (!l) return;
    shift.current = e.shiftKey;
    if (tool === 'brush' || tool === 'eraser') {
      const many = e.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const q of many.length ? many : [e.nativeEvent]) { l.push(at(q)); segment(ctx(cv), l); }
    } else {
      const c = ctx(top);
      c.clearRect(0, 0, s.w, s.h);
      l[1] = at(e);
      shape(c, l[0], l[1]);
    }
  };
  const up = () => {
    const l = stroke.current;
    stroke.current = null;
    if (!l) return;
    if (tool === 'brush' || tool === 'eraser') {
      if (l.length > 1) { const c = ctx(cv), a = l[l.length - 2], b = l[l.length - 1]; style(c); c.beginPath(); c.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); c.lineTo(b.x, b.y); c.stroke(); }
      keep(tool === 'eraser' ? 'pyyhittiin' : 'siveltimen veto');
    } else {
      ctx(top).clearRect(0, 0, s.w, s.h);
      if (!l[1]) return;
      shape(ctx(cv), l[0], l[1]);
      keep({ line: 'viiva', rect: 'suorakulmio', ellipse: 'ellipsi' }[tool as 'line']);
    }
  };
  const write = (text: string) => {
    const p = typing;
    setTyping(null);
    if (!p || !text.trim()) return;
    const c = ctx(cv);
    c.fillStyle = colour;
    c.textBaseline = 'middle';
    c.font = `600 ${14 + size * 2}px "Familjen Grotesk", sans-serif`;
    c.fillText(text, p.x, p.y);
    keep('teksti');
  };
  const save = () => cv.current!.toBlob((b) => {
    if (!b) return;
    const id = saveFile(s.fileId, s.name, { blob: b });
    if (id !== s.fileId) patch('paint', { ...useStore.getState().apps.paint, fileId: id });
    toast(`${s.name} tallennettu tiedostoihin`, { label: 'Näytä', run: () => run({ do: 'open', app: 'tiedostot' }) });
  });

  return (
    <div className="app paint">
      <div className="tools">
        <Tool icon="plus" label="Uusi piirros" onClick={() => run({ do: 'new', app: 'paint' })} />
        <Tool icon="folder" label="Avaa kuva" onClick={() => pickFiles('image/*', true)} />
        <Tool icon="save" label="Tallenna" text onClick={save} />
        <Tool icon="undo" label="Kumoa" onClick={() => undo('paint')} disabled={!canUndo} />
        <Tool icon="redo" label="Tee uudelleen" onClick={() => redo('paint')} disabled={!canRedo} />
        <button type="button" className="ib wide" onClick={() => cv.current!.toBlob((b) => b && download(s.name.replace(/\.[^.]+$/, '') + '.png', b))}>Lataa PNG</button>
      </div>
      <div className="tools">
        {TOOLS.map(([t, n]) => <Tool key={t} icon={t} label={n} pressed={tool === t} onClick={() => setTool(t)} />)}
        <label className="size"><span className="dotp" style={{ width: Math.min(26, Math.max(3, size)), height: Math.min(26, Math.max(3, size)), background: tool === 'eraser' ? 'var(--mut)' : colour }} />
          <input type="range" min={1} max={60} value={size} aria-label="Koko" onChange={(e) => setSize(+e.target.value)} /></label>
        {(tool === 'rect' || tool === 'ellipse') && <label className="check"><input type="checkbox" checked={filled} onChange={(e) => setFilled(e.target.checked)} />Täytetty</label>}
      </div>
      <div className="easel" ref={box} onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up}>
        <div className="sheet" style={{ width: s.w * k, height: s.h * k }}>
          <canvas ref={cv} aria-label="Piirros" style={{ cursor: tool === 'text' ? 'text' : 'crosshair' }} />
          <canvas ref={top} width={s.w} height={s.h} />
          {typing && <input className="write" autoFocus placeholder="Kirjoita" aria-label="Teksti kuvaan" onPointerDown={(e) => e.stopPropagation()}
            style={{ left: typing.x * k, top: typing.y * k, fontSize: Math.max(12, (14 + size * 2) * k), color: colour }}
            onBlur={(e) => write(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') write(e.currentTarget.value); if (e.key === 'Escape') setTyping(null); }} />}
        </div>
      </div>
      <div className="swatches">
        {SWATCH.map((c) => <button key={c} type="button" aria-label={`Väri ${c}`} aria-pressed={colour === c} style={{ background: c }} onClick={() => { setColour(c); if (tool === 'eraser' || tool === 'pick') setTool('brush'); }} />)}
        <input type="color" value={colour.toLowerCase()} aria-label="Oma väri" title="Oma väri" onChange={(e) => setColour(e.target.value.toUpperCase())} />
      </div>
    </div>
  );
}
