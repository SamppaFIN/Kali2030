// Pictures for Claude: small enough to be quick, never sent without the user asking about them.
import { useStore } from '../store';

export async function shrink(b: Blob, max = 1200): Promise<Blob> {
  const bmp = await createImageBitmap(b), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((r) => (r ? ok(r) : no(new Error('image'))), 'image/jpeg', 0.85));
}
export const base64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1]);
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});
/** The picture in the front pane, if there is one to talk about. */
export function frontPicture(): Blob | null {
  const { apps: a, ui } = useStore.getState(), f = ui.order[0];
  if (f === 'paint') return a.paint.img;
  if (f !== 'kamera') return null;
  const id = a.kamera.show ?? a.kamera.shots[a.kamera.shots.length - 1];
  const p = a.tiedostot.files.find((x) => x.id === id);
  return p?.kind === 'image' ? p.blob! : null;
}
export const aboutPicture = (t: string) => /kuva|piirros|piirrok|tämä|tässä|tästä|näkyy|näet|katso|kuitti|lue /i.test(t);
