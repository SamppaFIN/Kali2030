// A suggestion from Claude inside the text: shown in place, and written only when it is accepted.
import { Prec, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, keymap, WidgetType, type DecorationSet } from '@codemirror/view';
import { offer } from '../store';
import { converse } from './brain';

interface Ghost { from: number; to: number; text: string }
const put = StateEffect.define<Ghost | null>();

class Offer extends WidgetType {
  constructor(readonly g: Ghost) { super(); }
  eq(o: Offer) { return o.g === this.g; }
  ignoreEvent() { return true; }
  toDOM(v: EditorView) {
    const box = document.createElement('span'), t = document.createElement('span'), acts = document.createElement('span');
    box.className = 'ghost';
    box.contentEditable = 'false';
    t.textContent = this.g.text;
    acts.className = 'acts2';
    for (const [name, f] of [['Hyväksy', accept], ['Ohita', reject]] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => { f(v); v.focus(); };
      acts.append(b);
    }
    box.append(t, acts);
    return box;
  }
}
const field = StateField.define<{ g: Ghost | null; d: DecorationSet }>({
  create: () => ({ g: null, d: Decoration.none }),
  update(s, tr) {
    for (const e of tr.effects) if (e.is(put)) {
      const g = e.value;
      if (!g) return { g, d: Decoration.none };
      const w = Decoration.widget({ widget: new Offer(g), side: 1 }).range(g.to);
      return { g, d: Decoration.set(g.to > g.from ? [Decoration.mark({ class: 'ghost-old' }).range(g.from, g.to), w] : [w]) };
    }
    return tr.docChanged && s.g ? { g: null, d: Decoration.none } : s; // typing on is a no
  },
  provide: (f) => EditorView.decorations.from(f, (s) => s.d)
});
let withdraw: (() => void) | null = null;
const clear = () => { withdraw?.(); withdraw = null; };

export function accept(v: EditorView): boolean {
  const g = v.state.field(field, false)?.g;
  if (!g) return false;
  clear();
  v.dispatch({ changes: { from: g.from, to: g.to, insert: g.text }, selection: { anchor: g.from + g.text.length }, effects: put.of(null), scrollIntoView: true, userEvent: 'input.complete' });
  return true;
}
export function reject(v: EditorView): boolean {
  if (!v.state.field(field, false)?.g) return false;
  clear();
  v.dispatch({ effects: put.of(null) });
  return true;
}
export const ghost = [field, Prec.highest(keymap.of([{ key: 'Tab', run: accept }, { key: 'Escape', run: reject }])), EditorView.updateListener.of((u) => { if (u.docChanged && !u.state.field(field).g) clear(); })];

/** Continues at the cursor, or improves the selected text. */
export async function suggest(v: EditorView, name: string, signal: AbortSignal): Promise<void> {
  reject(v);
  const { state } = v, r = state.selection.main, doc = state.doc, before = state.sliceDoc(Math.max(0, r.from - 4000), r.from), after = state.sliceDoc(r.to, Math.min(doc.length, r.to + 1200));
  const picked = state.sliceDoc(r.from, r.to).slice(0, 12000), rules = 'Reply with the text itself only: no quotation marks, explanations or code fences. Match the language, tone and format of the document.';
  const out = await converse({
    system: picked ? `Improve the selected part of a document: fix mistakes and make it clearer, keep the meaning and roughly the length. For code, fix bugs and keep behaviour otherwise. ${rules}` : `Continue a document from the cursor with the next one to three sentences, list items or lines of code, whichever fits. Start with a space or line break if one is needed. ${rules}`,
    turns: [{ role: 'user', content: `File: ${name}\n\nBefore:\n${before}\n\n${picked ? `Selected:\n${picked}\n\n` : '[cursor]\n\n'}After:\n${after}` }], signal
  });
  if (signal.aborted || v.state.doc !== doc) return;
  let text = out.replace(/^```\w*\n|\n```$/g, '');
  if (!picked) { const last = before.slice(-1); if (text && last && /[\p{L}\d.,:;!?]/u.test(last) && /^[\p{L}\d]/u.test(text)) text = ' ' + text; }
  if (!text.trim() || text === picked) throw new Error('same');
  v.dispatch({ effects: [put.of({ from: r.from, to: r.to, text }), EditorView.scrollIntoView(r.to)] });
  if (matchMedia('(pointer: fine)').matches) v.focus(); // so that Tab and Esc answer the suggestion; on a phone the keyboard stays down
  withdraw = offer({ yes: () => { accept(v); } });
}
