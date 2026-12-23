import { useEffect, useState } from 'react';
import { download, openFile, pickFiles } from '../actions';
import { Icon } from '../icons';
import { COLOUR, commit, toast, undo, useApp, type FileItem } from '../store';
import { Tool } from './common';

function Thumb({ f }: { f: FileItem }) {
  const [url, set] = useState('');
  useEffect(() => {
    if (!f.blob) return;
    const u = URL.createObjectURL(f.blob);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [f.blob]);
  if (f.kind === 'image') return <span className="thumb">{url && <img src={url} alt="" />}</span>;
  const n = f.kind === 'video' ? 'kamera' : 'muistio';
  return <span className="thumb txt" style={{ color: COLOUR[n] }}><Icon n={n} /></span>;
}
const bytes = (f: FileItem) => {
  const n = f.blob?.size ?? new Blob([f.text ?? '']).size;
  return n < 1000 ? `${n} t` : n < 1e6 ? `${Math.round(n / 1000)} kt` : `${(n / 1e6).toFixed(1).replace('.', ',')} Mt`;
};
const when = (t: number) => new Date(t).toLocaleString('fi-FI', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Tiedostot() {
  const { files } = useApp('tiedostot');
  const [q, setQ] = useState(''), [naming, setNaming] = useState('');
  const list = files.filter((f) => !q || (f.name + ' ' + (f.text ?? '')).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.mod - a.mod || a.name.localeCompare(b.name, 'fi'));

  const rename = (f: FileItem, name: string) => {
    setNaming('');
    const n = name.trim();
    if (n && n !== f.name) commit('tiedostot', { files: files.map((x) => (x === f ? { ...f, name: n } : x)) }, `nimettiin ${n}`);
  };
  const remove = (f: FileItem) => {
    commit('tiedostot', { files: files.filter((x) => x !== f) }, `poistettiin ${f.name}`);
    toast(`${f.name} poistettu`, { label: 'Kumoa', run: () => undo('tiedostot') });
  };

  return (
    <div className="app files">
      <div className="tools">
        <Tool icon="plus" label="Tuo koneelta" text onClick={() => pickFiles('', false)} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Etsi nimestä tai sisällöstä" aria-label="Etsi tiedostoista" />
      </div>
      <ul>
        {list.map((f) => (
          <li key={f.id}>
            {naming === f.id
              ? <div className="open"><Thumb f={f} /><input autoFocus defaultValue={f.name} aria-label="Uusi nimi" onBlur={(e) => rename(f, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename(f, e.currentTarget.value); if (e.key === 'Escape') setNaming(''); }} /></div>
              : <button type="button" className="open" onClick={() => openFile(f.id)}><Thumb f={f} /><span><b>{f.name}</b><small>{when(f.mod)}, {bytes(f)}</small></span></button>}
            <Tool icon="edit" label={`Nimeä ${f.name}`} onClick={() => setNaming(f.id)} />
            <Tool icon="save" label={`Lataa ${f.name}`} onClick={() => download(f.name, f.blob ?? f.text ?? '')} />
            <Tool icon="trash" label={`Poista ${f.name}`} onClick={() => remove(f)} />
          </li>
        ))}
      </ul>
      {!list.length && <p className="none">{q ? 'Haku ei löytänyt tiedostoja.' : 'Ei tiedostoja. Tallenna muistiosta tai paintista, tai pudota tiedosto työtilaan.'}</p>}
    </div>
  );
}
