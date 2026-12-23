// What the workspace senses around it. Nothing here is saved.
import { create } from 'zustand';

export type Noise = 'off' | 'quiet' | 'normal' | 'loud';
export const useEnv = create<{ board: boolean; panel: boolean; noise: Noise; level: number }>(() => ({ board: false, panel: false, noise: 'off', level: 0 }));

let stopMic: (() => void) | null = null;
export async function listen(on: boolean): Promise<string> {
  stopMic?.();
  stopMic = null;
  useEnv.setState({ noise: 'off', level: 0 });
  if (!on) return '';
  let m: MediaStream;
  try { m = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { return (e as DOMException).name === 'NotFoundError' ? 'Laitteesta ei löytynyt mikrofonia.' : 'Mikrofoni ei ole käytettävissä. Salli se selaimen asetuksista.'; }
  const a = new AudioContext(), n = a.createAnalyser(), buf = new Float32Array(2048);
  n.fftSize = 2048;
  a.createMediaStreamSource(m).connect(n);
  let avg = -60;
  // Only the loudness is measured. Sound is neither recorded nor sent.
  const i = setInterval(() => {
    n.getFloatTimeDomainData(buf);
    const db = 20 * Math.log10(Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length) + 1e-6);
    avg = avg * 0.85 + db * 0.15;
    const was = useEnv.getState().noise, up = was === 'loud' ? 3 : 0, down = was === 'quiet' ? 3 : 0;
    useEnv.setState({ noise: avg > -24 - up ? 'loud' : avg < -52 + down ? 'quiet' : 'normal', level: Math.max(0, Math.min(1, (avg + 70) / 60)) });
  }, 200);
  stopMic = () => { clearInterval(i); m.getTracks().forEach((t) => t.stop()); void a.close(); };
  useEnv.setState({ noise: 'normal' });
  return '';
}
