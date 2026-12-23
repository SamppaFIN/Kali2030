import { useState } from 'react';
import { addTimer } from '../actions';
import { duration, durText } from '../logic/intent';
import { useNow } from '../shell/Sky';
import { commit, useApp, type Timer } from '../store';
import { Tool } from './common';

const left = (t: Timer, now: number) => (t.endAt ? Math.max(0, Math.ceil((t.endAt - now) / 1000)) : t.left);
const show = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}.${p(m)}.${p(s % 60)}` : `${m}.${p(s % 60)}`;
};

export default function Ajastin() {
  const { timers } = useApp('ajastin');
  const now = useNow(250);
  const [text, setText] = useState(''), [error, setError] = useState('');
  const put = (t: Timer, n: Partial<Timer>, label: string) => commit('ajastin', { timers: timers.map((x) => (x === t ? { ...t, ...n } : x)) }, `${t.label} ${label}`, { undo: false });
  const start = () => {
    const sec = duration(/^\s*\d+([.,]\d+)?\s*$/.test(text) ? text + ' min' : text);
    if (!sec) return setError('Anna kesto, esimerkiksi 12 min tai 1 h 30 min.');
    if (sec > 86400) return setError('Ajastin toimii enintään 24 tuntia.');
    addTimer(sec);
    setText(''); setError('');
  };

  return (
    <div className="app timers">
      <form onSubmit={(e) => { e.preventDefault(); start(); }}>
        <input value={text} onChange={(e) => { setText(e.target.value); setError(''); }} placeholder="Kesto, esim. 12 min" aria-label="Kesto" />
        <button type="submit" className="btn primary">Käynnistä</button>
      </form>
      {error && <p className="bad" role="alert">{error}</p>}
      <div className="quick">{[60, 300, 600, 1500].map((s) => <button key={s} type="button" className="btn" onClick={() => addTimer(s)}>{durText(s)}</button>)}</div>
      <ul>
        {timers.map((t) => {
          const l = left(t, now);
          return (
            <li key={t.id} className={t.done ? 'done' : ''}>
              <div><span className="num big">{t.done ? 'Valmis' : show(l)}</span><small>{t.label}</small></div>
              {t.endAt
                ? <Tool icon="pause" label="Tauko" onClick={() => put(t, { endAt: null, left: l }, 'tauolla')} />
                : <Tool icon="play" label={t.done ? 'Uudelleen' : 'Jatka'} onClick={() => put(t, { endAt: Date.now() + (t.done ? t.sec : t.left) * 1000, done: false }, 'käynnissä')} />}
              <Tool icon="trash" label="Poista ajastin" onClick={() => commit('ajastin', { timers: timers.filter((x) => x !== t) }, `${t.label} poistettu`, { undo: false })} />
              <i className="bar2" style={{ transform: `scaleX(${t.done ? 0 : l / t.sec})` }} />
            </li>
          );
        })}
      </ul>
      {!timers.length && <p className="none">Ei ajastimia. Ajastin soi, kun työtila on auki selaimessa.</p>}
    </div>
  );
}
