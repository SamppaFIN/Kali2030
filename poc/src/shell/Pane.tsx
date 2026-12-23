import { lazy, memo, Suspense, useRef, useState, type ComponentType, type PointerEvent as PE } from 'react';
import { Icon } from '../icons';
import { PaneAi } from '../ai/PaneAi';
import { NAMES, type AppId } from '../logic/intent';
import * as S from '../store';
import type { Spot } from './layout';

const APP: Record<AppId, ComponentType> = {
  pasianssi: memo(lazy(() => import('../apps/Pasianssi'))),
  miinaharava: memo(lazy(() => import('../apps/Miinaharava'))),
  muistio: memo(lazy(() => import('../apps/Muistio'))),
  paint: memo(lazy(() => import('../apps/Paint'))),
  laskin: memo(lazy(() => import('../apps/Laskin'))),
  tiedostot: memo(lazy(() => import('../apps/Tiedostot'))),
  kiertorata: memo(lazy(() => import('../apps/Kiertorata'))),
  rakentuva: memo(lazy(() => import('../apps/Rakentuva'))),
  selain: memo(lazy(() => import('../apps/Selain'))),
  kamera: memo(lazy(() => import('../apps/Kamera'))),
  ajastin: memo(lazy(() => import('../apps/Ajastin')))
};

interface Props { app: AppId; at: Spot; mobile: boolean; W: number; H: number; past: boolean; inSplit: boolean; isMax: boolean; pref: [number, number]; covered: boolean }

export default function Pane({ app, at, mobile, W, H, past, inSplit, isMax, pref, covered }: Props) {
  const [moving, setMoving] = useState(false);
  const drag = useRef<{ x: number; y: number; r: S.Rect; on: boolean; size: boolean } | null>(null);
  const Body = APP[app], name = NAMES[app];

  const down = (e: PE<HTMLElement>, size: boolean) => {
    if (e.button || !at.front || past || (e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, r: { x: at.x, y: at.y, w: at.w, h: at.h }, on: false, size };
  };
  const moveTo = (e: PE) => {
    const d = drag.current;
    if (!d || mobile) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.hypot(dx, dy) < 5) return;
      d.on = true;
      setMoving(true);
      if ((inSplit || isMax) && !d.size) {
        // Pull the pane loose at its own size, keeping the pointer on the title bar.
        const k = (d.x - at.x) / at.w;
        d.r = { x: at.x + (d.x - at.x) - k * pref[0], y: at.y, w: pref[0], h: pref[1] };
      }
      if (inSplit) S.unsplit();
    }
    S.place(app, d.size
      ? { ...d.r, w: Math.max(300, d.r.w + dx), h: Math.max(260, d.r.h + dy) }
      : { ...d.r, x: d.r.x + dx, y: Math.max(0, d.r.y + dy) });
  };
  const up = (e: PE) => {
    const d = drag.current;
    drag.current = null;
    setMoving(false);
    if (!d) return;
    if (mobile) {
      const dx = e.clientX - d.x;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(e.clientY - d.y)) S.cycle(dx < 0 ? 1 : -1);
      return;
    }
    if (!d.on || d.size) return;
    const other = S.useStore.getState().ui.order.find((a) => a !== app);
    if (other && e.clientX < 14) { S.place(app, null); S.split(app, other); }
    else if (other && e.clientX > innerWidth - 14) { S.place(app, null); S.split(other, app); }
  };

  return (
    <section
      className={'pane' + (at.front ? ' front' : '') + (moving ? ' moving' : '')}
      aria-label={name}
      data-app={app}
      style={{
        width: at.w, height: at.h, zIndex: at.layer, visibility: at.hidden ? 'hidden' : 'visible', opacity: at.hidden ? 0 : 1,
        transform: `translate3d(${at.x}px,${at.y}px,${at.tz}px) rotateY(${at.ry}deg) scale(${at.s})`
      }}
    >
      <header
        className="bar"
        onPointerDown={(e) => down(e, false)} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up}
        onDoubleClick={(e) => { if (!mobile && !(e.target as HTMLElement).closest('button')) S.maximise(app); }}
      >
        <i className="chip" style={{ background: S.COLOUR[app] }}><Icon n={app} s={16} /></i>
        <h2>{name}</h2>
        {app !== 'kiertorata' && !covered && <PaneAi app={app} />}
        <button type="button" className="ib" title={inSplit ? 'Lopeta rinnakkain' : 'Rinnakkain'} aria-label={inSplit ? 'Lopeta rinnakkain' : 'Näytä rinnakkain'} aria-pressed={inSplit} onClick={() => (inSplit ? S.unsplit() : S.split(app))}><Icon n="split" s={19} /></button>
        {!mobile && <button type="button" className="ib" title="Koko ruutu" aria-label="Suurenna" aria-pressed={isMax} onClick={() => S.maximise(app)}><Icon n="max" s={19} /></button>}
        <button type="button" className="ib" title="Työnnä taakse" aria-label="Työnnä taakse" onClick={() => S.sendBack(app)}><Icon n="back" s={19} /></button>
        <button type="button" className="ib" title="Sulje" aria-label={`Sulje ${name}`} onClick={() => S.close(app)}><Icon n="close" s={19} /></button>
      </header>
      <div className={'body' + (covered ? ' covered' : '')} inert={!at.front || past || covered}>
        <Suspense fallback={<p className="wait">Avataan…</p>}><Body /></Suspense>
      </div>
      {covered && at.front && <div className="cover"><Icon n={app} s={40} /><p>Peitetty vieraiden ajaksi</p><button type="button" className="btn" onClick={() => S.setGuest(false)}>Lopeta vierastila</button></div>}
      {!at.front && (
        <button type="button" className="lift" onClick={() => S.open(app)} aria-label={`Tuo ${name} eteen`} style={{ '--dim': at.dim } as React.CSSProperties} />
      )}
      {at.front && !mobile && !isMax && !inSplit && (
        <div className="grip" onPointerDown={(e) => down(e, true)} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up} />
      )}
    </section>
  );
}
