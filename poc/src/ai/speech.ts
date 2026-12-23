// Speech to text for the intent field. Inside Claude the viewer's dictation is used, elsewhere the browser's own.
import { useEffect, useRef, useState } from 'react';
import { inClaude } from './brain';

interface Dictation {
  start(): Promise<unknown>; stop(): Promise<unknown>;
  onPartial(f: (e: { text: string }) => void): void; onFinal(f: (e: { text: string }) => void): void; onState(f: (e: { state: string }) => void): void;
}
interface Rec {
  lang: string; interimResults: boolean; start(): void; stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
}
const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec; claude?: { use(n: string): Promise<unknown> } };
const Native = inClaude ? undefined : (w.SpeechRecognition ?? w.webkitSpeechRecognition);

export function useSpeech(onText: (t: string, done: boolean) => void, onFail: (why: string) => void) {
  const [ready, setReady] = useState(!!Native), [on, setOn] = useState(false);
  const cb = useRef({ onText, onFail }), rec = useRef<Rec | null>(null), dict = useRef<Dictation | null>(null), said = useRef('');
  cb.current = { onText, onFail };

  useEffect(() => {
    if (!inClaude) return;
    void w.claude!.use('dictation').then((x) => {
      const d = x as Dictation | null;
      if (!d) return;
      dict.current = d;
      d.onPartial(({ text }) => cb.current.onText((said.current + ' ' + text).trim(), false));
      d.onFinal(({ text }) => { said.current = (said.current + ' ' + text).trim(); cb.current.onText(said.current, false); });
      d.onState(({ state }) => { setOn(state === 'listening'); if (state === 'idle' && said.current) { cb.current.onText(said.current, true); said.current = ''; } });
      setReady(true);
    }).catch(() => { /* typing works */ });
  }, []);

  const toggle = () => {
    if (on) { void dict.current?.stop(); rec.current?.stop(); return; }
    said.current = '';
    if (dict.current) { dict.current.start().catch((e: { code?: string }) => { if (e.code === 'not_granted') setReady(false); }); return; }
    if (!Native) return;
    const r = new Native();
    rec.current = r;
    r.lang = 'fi-FI';
    r.interimResults = true;
    r.onresult = (e) => { said.current = Array.from(e.results, (x) => x[0].transcript).join(' ').trim(); cb.current.onText(said.current, false); };
    r.onerror = (e) => cb.current.onFail(e.error === 'not-allowed' ? 'Selain ei saa käyttää mikrofonia. Salli se sivun asetuksista.' : e.error === 'no-speech' ? 'En kuullut mitään.' : 'Puheentunnistus ei toiminut. Kirjoita sen sijaan.');
    r.onend = () => { setOn(false); if (said.current) cb.current.onText(said.current, true); };
    try { r.start(); setOn(true); } catch { setOn(false); }
  };
  return { ready, on, toggle };
}
