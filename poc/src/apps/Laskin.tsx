import { useEffect, useMemo, useRef, useState } from 'react';
import { calculate, newText } from '../actions';
import { evaluate, format } from '../logic/calc';
import { commit, open, useApp } from '../store';
import { Tool } from './common';

const KEYS = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', ',', '%', '='];
const MORE = ['√', '^', 'π', 'sin(', 'cos(', 'log(', '!', '⌫'];

export default function Laskin() {
  const s = useApp('laskin');
  const [expr, setExpr] = useState(''), [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null);
  const live = useMemo(() => { try { return /[^\d.,\s]/.test(expr) ? format(evaluate(expr)) : ''; } catch { return ''; } }, [expr]);
  useEffect(() => { list.current?.scrollTo(0, 1e6); }, [s.list]);

  const equals = () => {
    if (!expr.trim()) return;
    try { const v = calculate(expr); setExpr(format(v).replace(/\u00a0/g, '')); setError(''); }
    catch (e) { setError((e as Error).message); }
  };
  const insert = (t: string) => {
    const i = input.current!, a = i.selectionStart ?? expr.length, b = i.selectionEnd ?? a;
    setExpr(expr.slice(0, a) + t + expr.slice(b));
    setError('');
    requestAnimationFrame(() => i.setSelectionRange(a + t.length, a + t.length));
  };
  const press = (k: string) => {
    if (k === '=') return equals();
    if (k === 'C') { setExpr(''); setError(''); return; }
    if (k === '⌫') { setExpr(expr.slice(0, -1)); return; }
    insert(k);
  };

  return (
    <div className="app calc">
      <div className="tape" ref={list} aria-label="Lasketut">
        {!s.list.length && <p className="none">Laskut jäävät tähän. Napauta tulosta, niin voit jatkaa siitä.</p>}
        {s.list.map((x, i) => (
          <div key={i}><button type="button" onClick={() => setExpr(x.e)} title="Muokkaa laskua">{x.e}</button><button type="button" className="num" onClick={() => insert(format(x.v).replace(/\u00a0/g, ''))} title="Käytä tulosta">{format(x.v)}</button></div>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); equals(); }}>
        <input ref={input} className="num" value={expr} inputMode={matchMedia('(pointer: coarse)').matches ? 'none' : 'text'} aria-label="Lasku" placeholder="0" autoComplete="off" onChange={(e) => { setExpr(e.target.value); setError(''); }} />
        <output className={error ? 'bad' : 'num'}>{error || (live && '= ' + live)}</output>
      </form>
      <div className="more">{MORE.map((k) => <button key={k} type="button" aria-label={k === '⌫' ? 'Poista merkki' : k} onClick={() => press(k)}>{k.replace('(', '')}</button>)}</div>
      <div className="keys">{KEYS.map((k) => <button key={k} type="button" className={/[÷×−+]/.test(k) ? 'op' : k === '=' ? 'eq' : k === 'C' ? 'op' : ''} onClick={() => press(k)}>{k}</button>)}</div>
      <div className="tools">
        <Tool icon="muistio" label="Vie muistioon" text disabled={!s.list.length} onClick={() => { newText(s.list.map((x) => `${x.e} = ${format(x.v)}`).join('\n') + '\n', 'laskut.txt'); open('muistio'); }} />
        <Tool icon="trash" label="Tyhjennä" text disabled={!s.list.length} onClick={() => commit('laskin', { expr: '', list: [] }, 'tyhjennettiin')} />
      </div>
    </div>
  );
}
