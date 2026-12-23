// The Claude button in every pane: ready requests that fit the app, and a field for one's own.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { NAMES, type AppId } from '../logic/intent';
import { ask, needAi, useAi } from './brain';
import { frontPicture } from './image';

const IDEAS: Partial<Record<AppId, string[]>> = {
  rakentuva: ['Mitä tästä puuttuu? Lisää se', 'Täytä tyhjät kohdat järkevillä ehdotuksilla', 'Tee tästä muistilista tiedostoon'],
  pasianssi: ['Mikä olisi paras siirto ja miksi?', 'Pelaa 10 siirtoa puolestani'],
  miinaharava: ['Missä on varmasti turvallista?', 'Avaa kaikki varmat ruudut'],
  muistio: ['Tiivistä tämä kolmeen riviin', 'Korjaa kirjoitusvirheet', 'Mitä tästä puuttuu?'],
  paint: ['Mitä kuvassa on?', 'Lisää kuvaan jotain hauskaa', 'Piirrä tälle tausta'],
  laskin: ['Selitä viimeisin lasku', 'Tee laskuista taulukko'],
  tiedostot: ['Mitä tiedostoissani on?', 'Ehdota selkeämmät nimet ja nimeä uudelleen'],
  selain: ['Etsi verkosta lisää tästä aiheesta', 'Tee aiheesta tiivistelmä tiedostoon'],
  kamera: ['Mikä tässä kuvassa on?', 'Lue kuvan teksti ja tallenna se tiedostoon', 'Tee kuitista taulukko'],
  ajastin: ['Ehdota tälle illalle aikataulu ja ajastimet']
};
const SIGHT: AppId[] = ['paint', 'kamera'];

export function PaneAi({ app }: { app: AppId }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), busy = useAi((s) => s.busy), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    addEventListener('pointerdown', out);
    addEventListener('keydown', esc, true);
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc, true); };
  }, [open]);
  const pic = open && SIGHT.includes(app) ? frontPicture() : null, blind = SIGHT.includes(app) && !pic;
  const send = (t: string) => {
    if (!t.trim()) return;
    setOpen(false);
    setText('');
    void ask(`${NAMES[app]}-sovelluksessa: ${t.trim()}`, pic ? [pic] : []);
  };
  return (
    <div className="paneai" ref={ref}>
      <button type="button" className="ib" title="Kysy Claudelta" aria-label={`Kysy Claudelta: ${NAMES[app]}`} aria-expanded={open} disabled={busy} onClick={() => { if (needAi()) setOpen(!open); }}><Icon n="claude" s={18} /></button>
      {open && (
        <div className="ideas" role="dialog" aria-label="Pyydä Claudea">
          {app === 'kamera' && blind && <p>Ota ensin kuva, niin Claude voi katsoa sitä.</p>}
          {(IDEAS[app] ?? []).filter((t) => !blind || !/kuva|kuit/i.test(t)).map((t) => <button key={t} type="button" onClick={() => send(t)}>{t}</button>)}
          <form onSubmit={(e) => { e.preventDefault(); send(text); }}><input autoFocus={matchMedia('(pointer: fine)').matches} value={text} onChange={(e) => setText(e.target.value)} placeholder="Tai pyydä itse" aria-label="Pyyntö Claudelle" /></form>
          {pic && <p>Kuva lähtee pyynnön mukana Claudelle.</p>}
        </div>
      )}
    </div>
  );
}
