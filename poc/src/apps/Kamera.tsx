import { useEffect, useRef, useState } from 'react';
import { download, openFile, saveFile } from '../actions';
import { inClaude } from '../ai/brain';
import { Icon } from '../icons';
import { fronts } from '../shell/layout';
import { patch, toast, useApp, useStore, type FileItem } from '../store';
import { mmss, Tool } from './common';

export const LOOKS: [string, string][] = [
  ['Tavallinen', 'none'], ['Mustavalko', 'grayscale(1) contrast(1.15)'], ['Lämmin', 'sepia(.4) saturate(1.35)'],
  ['Viileä', 'hue-rotate(18deg) saturate(.85) brightness(1.06)'], ['Jyrkkä', 'contrast(1.6) saturate(1.5)'], ['Negatiivi', 'invert(1)']
];
const CAN_FILTER = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;
const LIMIT = 120; // seconds of video
const TYPES = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm', 'video/mp4'];

const why = (e: unknown) => {
  const n = (e as DOMException)?.name;
  if (n === 'NotAllowedError') return inClaude ? 'Kamera ei ole käytettävissä tässä näkymässä. Claude-puhelinsovelluksessa se ei toimi: avaa työtila selaimessa.' : 'Selain ei saa käyttää kameraa. Salli se osoiterivin asetuksista ja yritä uudelleen.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Laitteesta ei löytynyt kameraa.';
  if (n === 'NotReadableError') return 'Kamera on toisen ohjelman käytössä. Sulje se ja yritä uudelleen.';
  return 'Kamera ei käynnistynyt.';
};
const stamp = () => new Date().toLocaleString('sv-SE').replace(/:/g, '.');

function Media({ f }: { f: FileItem }) {
  const [url, set] = useState('');
  useEffect(() => { const u = URL.createObjectURL(f.blob!); set(u); return () => URL.revokeObjectURL(u); }, [f.blob]);
  if (!url) return null;
  return f.kind === 'video' ? <video src={url} controls autoPlay playsInline aria-label={f.name} /> : <img src={url} alt={f.name} />;
}
function Mini({ f }: { f: FileItem }) {
  const [url, set] = useState('');
  useEffect(() => { const u = URL.createObjectURL(f.blob!); set(u); return () => URL.revokeObjectURL(u); }, [f.blob]);
  return f.kind === 'video' ? <><video src={url ? url + '#t=0.1' : undefined} muted playsInline preload="metadata" /><Icon n="play" s={16} /></> : <img src={url || undefined} alt="" />;
}

export default function Kamera() {
  const s = useApp('kamera'), files = useApp('tiedostot').files;
  // The camera runs only while its pane is in front, in the present and on screen.
  const visible = useStore((x) => x.view === null && !x.overview && fronts(x.ui).includes('kamera'));
  const [on, setOn] = useState(false), [away, setAway] = useState(document.hidden), [back, setBack] = useState(false), [many, setMany] = useState(false);
  const [ready, setReady] = useState(false), [error, setError] = useState(''), [mode, setMode] = useState<'photo' | 'video'>('photo');
  const [wait, setWait] = useState(0), [count, setCount] = useState(0), [flash, setFlash] = useState(0), [since, setSince] = useState<number | null>(null), [, tick] = useState(0);
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), rec = useRef<MediaRecorder | null>(null);
  const shots = files.filter((f) => s.shots.includes(f.id)).sort((a, b) => b.mod - a.mod), seen = files.find((f) => f.id === s.show && f.blob);
  const live = on && visible && !away && !seen, look = LOOKS.find(([n]) => n === s.look)?.[1] ?? 'none', css = mode === 'video' || !CAN_FILTER ? 'none' : look;

  useEffect(() => { const f = () => setAway(document.hidden); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useEffect(() => {
    if (!live) return;
    let gone = false;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) { setError('Tämä selain ei tue kameraa.'); setOn(false); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: back ? 'environment' : 'user', width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(async (m) => {
      if (gone) return m.getTracks().forEach((t) => t.stop());
      stream.current = m;
      const v = video.current!;
      v.srcObject = m;
      await v.play().catch(() => { /* replaced by a newer stream */ });
      setReady(true);
      const d = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setMany(d.filter((x) => x.kind === 'videoinput').length > 1);
    }).catch((e) => { if (!gone) { setError(why(e)); setOn(false); } });
    return () => {
      gone = true;
      if (rec.current?.state === 'recording') rec.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setReady(false);
      setCount(0);
    };
  }, [live, back]);

  const keep = (blob: Blob, name: string) => {
    const id = saveFile(null, name, { blob }), k = useStore.getState().apps.kamera;
    patch('kamera', { ...k, shots: [...k.shots, id].slice(-60) });
    toast(`${name} tallennettu tiedostoihin`);
  };
  const shoot = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement('canvas'), x = c.getContext('2d')!;
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    if (CAN_FILTER) x.filter = look;
    if (s.mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
    x.drawImage(v, 0, 0);
    setFlash((n) => n + 1);
    c.toBlob((b) => { if (b) keep(b, `kuva ${stamp()}.jpg`); else toast('Kuvan tallennus ei onnistunut.'); }, 'image/jpeg', 0.92);
  };
  const record = async () => {
    const m = stream.current;
    if (!m) return;
    const type = TYPES.find((t) => window.MediaRecorder?.isTypeSupported(t));
    if (!type) return toast('Tämä selain ei osaa kuvata videota.');
    const mic = s.sound ? await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => { toast('Mikrofoni ei ole käytössä. Video kuvataan ilman ääntä.'); return null; }) : null;
    if (stream.current !== m) return mic?.getTracks().forEach((t) => t.stop());
    const r = new MediaRecorder(new MediaStream([...m.getVideoTracks(), ...(mic?.getAudioTracks() ?? [])]), { mimeType: type, videoBitsPerSecond: 3e6 }), parts: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => {
      mic?.getTracks().forEach((t) => t.stop());
      rec.current = null;
      setSince(null);
      const kind = type.split(';')[0];
      if (parts.length) keep(new Blob(parts, { type: kind }), `video ${stamp()}.${kind.split('/')[1]}`);
    };
    rec.current = r;
    r.start(1000);
    setSince(Date.now());
  };
  useEffect(() => {
    if (since === null) return;
    const i = setInterval(() => { tick((n) => n + 1); if (Date.now() - since > LIMIT * 1000) rec.current?.stop(); }, 250);
    return () => clearInterval(i);
  }, [since]);
  const act = () => (mode === 'photo' ? shoot() : void record());
  const press = () => {
    if (since !== null) return rec.current?.stop();
    if (count) return setCount(0);
    if (wait) setCount(wait); else act();
  };
  useEffect(() => {
    if (!count) return;
    const t = setTimeout(() => { if (count === 1) act(); setCount(count - 1); }, 1000);
    return () => clearTimeout(t);
  }, [count]);

  if (seen) return (
    <div className="app cam">
      <div className="tools">
        <Tool icon="left" label="Kameraan" text onClick={() => patch('kamera', { ...s, show: null })} />
        {seen.kind === 'image' && <Tool icon="paint" label="Avaa paintissa" text onClick={() => openFile(seen.id)} />}
        <Tool icon="save" label="Lataa" text onClick={() => download(seen.name, seen.blob!)} />
        <span className="stat">{seen.name}</span>
      </div>
      <div className="lens"><Media f={seen} /></div>
    </div>
  );
  return (
    <div className="app cam">
      <div className="lens">
        <video ref={video} className="live" muted playsInline aria-label="Kameran kuva" style={{ filter: css, transform: s.mirror ? 'scaleX(-1)' : undefined, visibility: ready ? 'visible' : 'hidden' }} />
        {!on && (
          <div className="off">
            <Icon n="kamera" s={52} />
            {error && <p role="alert">{error}</p>}
            <button type="button" className="btn primary" onClick={() => setOn(true)}>Käynnistä kamera</button>
            <small>Kuvat tallentuvat vain tähän selaimeen.</small>
          </div>
        )}
        {on && !ready && live && <div className="off"><p>Kamera käynnistyy…</p></div>}
        {count > 0 && <div className="count" role="status">{count}</div>}
        {flash > 0 && <i key={flash} className="flash" />}
        {since !== null && <span className="rec num">{mmss(Date.now() - since)}</span>}
      </div>
      <div className="looks" hidden={!ready || mode === 'video' || !CAN_FILTER} role="group" aria-label="Sävy">
        {LOOKS.map(([n]) => <button key={n} type="button" aria-pressed={s.look === n} onClick={() => patch('kamera', { ...s, look: n })}>{n}</button>)}
      </div>
      <div className="shutter">
        <div className="opts">
          <div className="seg" role="group" aria-label="Kuvaustapa">
            {([['photo', 'Kuva'], ['video', 'Video']] as const).map(([m, n]) => <button key={m} type="button" aria-pressed={mode === m} disabled={since !== null} onClick={() => setMode(m)}>{n}</button>)}
          </div>
          <button type="button" className="ib wide" aria-label={`Itselaukaisin ${wait || 'pois'}`} disabled={since !== null} onClick={() => setWait(wait === 0 ? 3 : wait === 3 ? 10 : 0)}><Icon n="ajastin" s={19} />{wait ? `${wait} s` : ''}</button>
        </div>
        <button type="button" className={'fire' + (mode === 'video' ? ' v' : '') + (since !== null ? ' run' : '')} disabled={!ready} onClick={press} aria-label={since !== null ? 'Lopeta kuvaus' : count ? 'Peru' : mode === 'photo' ? 'Ota kuva' : 'Kuvaa video'}><i /></button>
        <div className="opts end">
          {mode === 'video' && <Tool icon="mic" label={s.sound ? 'Ääni mukana' : 'Ilman ääntä'} pressed={s.sound} disabled={since !== null} onClick={() => patch('kamera', { ...s, sound: !s.sound })} />}
          <Tool icon="mirror" label="Peilikuva" pressed={s.mirror} onClick={() => patch('kamera', { ...s, mirror: !s.mirror })} />
          {many && <Tool icon="flip" label="Vaihda kameraa" disabled={!ready || since !== null} onClick={() => { patch('kamera', { ...s, mirror: back }); setBack(!back); }} />}
          {ready && since === null && <Tool icon="close" label="Sammuta kamera" onClick={() => setOn(false)} />}
        </div>
      </div>
      {shots.length > 0 && <div className="roll">{shots.map((f) => <button key={f.id} type="button" aria-label={`Näytä ${f.name}`} onClick={() => patch('kamera', { ...s, show: f.id })}><Mini f={f} /></button>)}</div>}
    </div>
  );
}
