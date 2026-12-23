// Recursive-descent calculator. Finnish decimal comma, percent the way a pocket calculator does it.
export class CalcError extends Error {}

const FN: Record<string, (x: number) => number> = {
  sin: (x) => Math.sin((x * Math.PI) / 180),
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  sqrt: Math.sqrt, '√': Math.sqrt, ln: Math.log, log: Math.log10, abs: Math.abs
};

type Tok = { k: 'n'; v: number } | { k: 'o'; v: string } | { k: 'f'; v: string };

function lex(src: string): Tok[] {
  const s = src.replace(/×|·/g, '*').replace(/÷|:/g, '/').replace(/−|–/g, '-').replace(/\s+/g, '').toLowerCase();
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const num = /^(\d+([.,]\d+)?|[.,]\d+)(e[+-]?\d+)?/.exec(s.slice(i));
    if (num) { out.push({ k: 'n', v: parseFloat(num[0].replace(',', '.')) }); i += num[0].length; continue; }
    const word = /^(sqrt|sin|cos|tan|ln|log|abs|pi|e|√|π)/.exec(s.slice(i));
    if (word) {
      const w = word[0];
      out.push(w === 'pi' || w === 'π' ? { k: 'n', v: Math.PI } : w === 'e' ? { k: 'n', v: Math.E } : { k: 'f', v: w });
      i += w.length;
      continue;
    }
    if ('+-*/^%()!'.includes(s[i])) { out.push({ k: 'o', v: s[i++] }); continue; }
    throw new CalcError(`Merkki ”${s[i]}” ei kuulu laskuun`);
  }
  return out;
}

export function evaluate(src: string): number {
  const t = lex(src);
  let p = 0;
  const op = (v: string) => t[p]?.k === 'o' && t[p].v === v;
  const eat = (v: string) => (op(v) ? (p++, true) : false);

  function sum(): number {
    let a = product().v;
    for (;;) {
      const plus = op('+');
      if (!plus && !op('-')) return a;
      p++;
      const b = product();
      const v = b.pct ? a * b.v : b.v;
      a = plus ? a + v : a - v;
    }
  }
  function product(): { v: number; pct: boolean } {
    const first = unary();
    let { v, pct } = first;
    for (;;) {
      if (eat('*')) v *= unary().v;
      else if (eat('/')) {
        const d = unary().v;
        if (d === 0) throw new CalcError('Nollalla ei voi jakaa');
        v /= d;
      } else if (t[p] && (t[p].k !== 'o' || op('('))) v *= unary().v;
      else return { v, pct };
      pct = false;
    }
  }
  function unary(): { v: number; pct: boolean } {
    if (eat('-')) { const u = unary(); return { v: -u.v, pct: u.pct }; }
    if (eat('+')) return unary();
    return power();
  }
  function power(): { v: number; pct: boolean } {
    let v = atom(), pct = false;
    for (;;) {
      if (eat('%')) { v /= 100; pct = true; }
      else if (eat('!')) {
        if (v < 0 || v > 170 || v % 1) throw new CalcError('Kertoma toimii kokonaisluvuilla 0–170');
        let f = 1;
        for (let i = 2; i <= v; i++) f *= i;
        v = f;
      } else break;
    }
    if (eat('^')) return { v: Math.pow(v, unary().v), pct: false };
    return { v, pct };
  }
  function atom(): number {
    const x = t[p++];
    if (!x) throw new CalcError('Lasku jää kesken');
    if (x.k === 'n') return x.v;
    if (x.k === 'f') {
      if (eat('(')) { const v = sum(); eat(')'); return FN[x.v](v); }
      return FN[x.v](atom());
    }
    if (x.v === '(') { const v = sum(); eat(')'); return v; }
    throw new CalcError('Lasku jää kesken');
  }

  if (!t.length) throw new CalcError('Kirjoita lasku');
  const v = sum();
  if (p < t.length) throw new CalcError('Tarkista sulut');
  if (!Number.isFinite(v)) throw new CalcError('Tulos ei ole luku');
  return v;
}

export function format(v: number): string {
  const r = parseFloat(v.toPrecision(12));
  if (r !== 0 && (Math.abs(r) >= 1e15 || Math.abs(r) < 1e-9)) return r.toExponential().replace('.', ',').replace('e+', 'e');
  const [a, b] = Math.abs(r).toString().includes('e') ? [Math.abs(r).toFixed(12).replace(/0+$/, ''), ''] : Math.abs(r).toString().split('.');
  return (r < 0 ? '−' : '') + a.replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + (b ? ',' + b : '');
}

export const looksLikeMath = (s: string) => /\d/.test(s) && /[-+*/^%×÷!√(]|sqrt|sin|cos|tan|log|ln/i.test(s) && /^[\d\s.,+\-*/^%×÷!√π():a-z−–·]+$/i.test(s);
