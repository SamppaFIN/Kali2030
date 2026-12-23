// While agents work they circle the workspace, behind whatever is in front.
import { useEffect, useRef } from 'react';
import { open, useStore } from '../store';

export default function Satellites({ W, H }: { W: number; H: number }) {
  const m = useStore((s) => s.apps.kiertorata.mission), front = useStore((s) => s.ui.order[0]);
  const nodes = useRef<(HTMLButtonElement | null)[]>([]), agents = m?.state === 'works' ? m.agents : [], n = front === 'kiertorata' ? 0 : agents.length;
  useEffect(() => {
    if (!n) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = performance.now();
    let f = 0;
    const draw = (now: number) => {
      nodes.current.forEach((e, i) => {
        if (!e) return;
        const a = (calm ? 0 : (now - t0) * 0.00012) + (i / n) * Math.PI * 2 + 0.5;
        e.style.transform = `translate(-50%, -50%) translate(${W / 2 + Math.cos(a) * W * 0.455}px, ${H * 0.52 + Math.sin(a) * H * 0.4}px) scale(${0.9 + Math.sin(a) * 0.12})`;
      });
      f = requestAnimationFrame(draw);
    };
    f = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(f);
  }, [n, W, H]);
  if (!n) return null;
  return <div className="sats">
    <svg aria-hidden="true"><ellipse cx={W / 2} cy={H * 0.52} rx={W * 0.455} ry={H * 0.4} /></svg>
    {agents.map((a, i) => <button key={a.id} ref={(e) => { nodes.current[i] = e; }} type="button" className={'sat ' + a.state} onClick={() => open('kiertorata')}><b>{a.name}</b><span className="num">{a.state === 'done' ? 'Valmis' : a.state === 'asks' ? 'Kysyy' : `${a.percent} %`}</span></button>)}
  </div>;
}
