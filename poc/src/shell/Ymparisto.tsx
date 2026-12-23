// Ympäristö: what the workspace notices around it, what it changed because of that, and the wall view for when nobody is near.
import { useEffect, useRef, useState } from 'react';
import { ask, aiReady } from '../ai/brain';
import { Icon } from '../icons';
import { sun } from '../logic/sun';
import * as S from '../store';
import { listen, useEnv } from './env';
import { useNow } from './Sky';

const NOISE = { off: '', quiet: 'Hiljaista', normal: 'Tavallista', loud: 'Meluisaa' };
export const isLate = (t = Date.now()) => { const h = new Date(t).getHours(); return h >= 22 || h < 7; };
/** How loud a sound should be right now, 0 to 1. */
export function volume(): number {
  const n = useEnv.getState().noise;
  return Math.min(0.5, 0.15 * (n === 'loud' ? 3 : n === 'quiet' ? 0.5 : 1) * (isLate() && n !== 'loud' ? 0.5 : 1));
}

function reasons(now: number, ui: S.Ui, noise: string, online: boolean, next: S.Timer | undefined): string[] {
  const el = Math.round(sun(now).el), out: string[] = [];
  if (ui.sky === 'auto') out.push(el < -2.5 ? `Aurinko on ${-el}° horisontin alla, joten paneelit ovat tummat.` : `Aurinko on ${Math.max(0, el)}° korkeudella, joten paneelit ovat vaaleat.`);
  else out.push(`Valitsit itse taivaan: ${ui.sky === 'day' ? 'päivä' : 'yö'}.`);
  if (noise === 'loud') out.push('Ympärillä on melua, joten ilmoitukset ovat isompia ja äänet kovempia.');
  else if (noise === 'quiet') out.push('Ympärillä on hiljaista, joten äänet ovat vaimeita.');
  else if (isLate(now)) out.push('On myöhä, joten äänet ovat vaimeampia.');
  if (ui.guest) out.push('Paikalla on vieraita, joten omat tiedostot, tekstit ja kuvat on peitetty.');
  if (next) out.push(`${next.label} päättyy alle viidessä minuutissa, joten se näkyy yläreunassa.`);
  if (!online) out.push('Verkkoa ei ole. Claude, Selain ja sää odottavat yhteyttä, muu toimii.');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) out.push('Laitteesi toivoo vähemmän liikettä, joten siirtymät on poistettu.');
  return out;
}
export const useOnline = () => {
  const [on, set] = useState(navigator.onLine);
  useEffect(() => { const f = () => set(navigator.onLine); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f); }; }, []);
  return on;
};
export const soon = (timers: S.Timer[], now: number) => timers.filter((t) => t.endAt && t.endAt - now < 300000 && t.endAt > now).sort((a, b) => a.endAt! - b.endAt!)[0];

export function Surround() {
  const ui = S.useStore((s) => s.ui), timers = S.useStore((s) => s.apps.ajastin.timers), { noise, level } = useEnv(), now = useNow(5000), online = useOnline(), ref = useRef<HTMLDivElement>(null);
  const close = () => useEnv.setState({ panel: false });
  useEffect(() => {
    const out = (e: PointerEvent) => { const t = e.target as HTMLElement; if (!ref.current?.contains(t) && !t.closest('[data-env]')) close(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    addEventListener('pointerdown', out);
    addEventListener('keydown', esc, true);
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc, true); };
  }, []);
  const seg = <T,>(name: string, value: T, options: [T, string][], pick: (v: T) => void) => <div className="seg" role="group" aria-label={name}>{options.map(([v, n]) => <button key={n} type="button" aria-pressed={value === v} onClick={() => pick(v)}>{n}</button>)}</div>;
  return (
    <div className="surround" ref={ref} role="dialog" aria-label="Ympäristö">
      <h2>Ympäristö</h2>
      <div className="set"><span>Taivas</span>{seg('Taivas', ui.sky, [['auto', 'Oikea'], ['day', 'Päivä'], ['night', 'Yö']], S.setSky)}</div>
      <div className="set"><span>Seinätaulu, kun olet poissa</span>{seg('Seinätaulu', ui.board ?? 0, [[0, 'Ei'], [1, '1 min'], [5, '5 min']], S.setBoard)}</div>
      <div className="set"><span>Vieraita paikalla<small>Peittää omat asiat. Ei ole lukko.</small></span>{seg('Vieraita', !!ui.guest, [[false, 'Ei'], [true, 'Kyllä']], S.setGuest)}</div>
      <div className="set"><span>Kuuntele melua<small>Mittaa vain voimakkuuden, ei tallenna ääntä.</small></span>{seg('Melu', noise !== 'off', [[false, 'Ei'], [true, 'Kyllä']], (v) => void listen(v).then((e) => e && S.toast(e)))}</div>
      {noise !== 'off' && <div className="meter"><i style={{ transform: `scaleX(${level})` }} /><span>{NOISE[noise]}</span></div>}
      <h3>Miksi näyttää tältä</h3>
      <ul>{reasons(now, ui, noise, online, soon(timers, now)).map((r) => <li key={r}>{r}</li>)}</ul>
      <div className="acts"><button type="button" className="btn" onClick={() => { close(); useEnv.setState({ board: true }); }}>Näytä seinätaulu</button></div>
    </div>
  );
}

export function Board() {
  const now = useNow(1000), a = S.useStore((s) => s.apps), held = S.useStore((s) => s.held), guest = S.useStore((s) => s.ui.guest);
  const next = a.ajastin.timers.filter((t) => t.endAt).sort((x, y) => x.endAt! - y.endAt!)[0], m = a.kiertorata.mission, asks = m?.agents.find((x) => x.state === 'asks');
  const off = () => useEnv.setState({ board: false });
  useEffect(() => { const k = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); off(); }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); }, []);
  const left = next ? Math.max(0, Math.ceil((next.endAt! - now) / 1000)) : 0;
  return (
    <div className="board" role="dialog" aria-label="Seinätaulu" onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button')) off(); }}>
      <time>{S.clock(now)}</time>
      <p>{new Date(now).toLocaleDateString('fi-FI', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <ul>
        {next && <li><Icon n="ajastin" s={34} />{next.label}<b className="num">{Math.floor(left / 60)}.{String(left % 60).padStart(2, '0')}</b></li>}
        {!guest && asks && <li className="hot"><Icon n="kiertorata" s={34} />{asks.name} odottaa päätöstäsi</li>}
        {!guest && m && !asks && (m.state === 'works' || m.state === 'done') && <li><Icon n="kiertorata" s={34} />{m.state === 'done' ? 'Parvi sai työn valmiiksi' : `Parvi työssä, ${m.agents.filter((x) => x.state === 'done').length} / ${m.agents.length} valmiina`}</li>}
        {held.length > 0 && <li><Icon n="deep" s={34} />{held.length} ilmoitusta odottaa</li>}
      </ul>
      {!guest && aiReady() && <button type="button" className="btn" onClick={() => { off(); void ask('Katso työtilaa ja muistia ja kerro lyhyesti, mitä minun kannattaisi tehdä seuraavaksi. Älä muuta mitään.'); }}>Mitä seuraavaksi?</button>}
      <small>Kosketa, niin jatkat</small>
    </div>
  );
}
