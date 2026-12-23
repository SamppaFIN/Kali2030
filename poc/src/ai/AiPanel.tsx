import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { COLOUR, useStore } from '../store';
import { ask, connect, currentKey, hasKey, MODELS, remembered, stop, undoAll, useAi } from './brain';

/** What Claude is doing or did, above the intent field. */
export function AiPanel() {
  const s = useAi();
  const last = useStore((x) => x.history[x.history.length - 1].id);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollTo(0, 1e6); }, [s.steps.length, s.text]);
  return (
    <section className="ai" aria-label="Claude">
      <header>
        <b>{s.ask}</b>
        {!s.busy && <button type="button" className="ib" aria-label="Sulje vastaus" onClick={() => useAi.setState({ open: false })}><Icon n="close" s={18} /></button>}
      </header>
      <div className="did" ref={end} role="status">
        {s.picture && <p className="step"><i className="chip" style={{ background: COLOUR.kamera }}><Icon n="kamera" s={15} /></i>Kuva mukana</p>}
        {s.steps.map((x) => (
          <p key={x.id} className="step"><i className="chip" style={{ background: x.app ? COLOUR[x.app] : 'var(--mut)' }}><Icon n={x.app ?? 'time'} s={15} /></i>{x.show}</p>
        ))}
        {s.text && <p className="say">{s.text}</p>}
        {s.busy && !s.text && <p className="think">{s.steps.length ? 'Jatkaa…' : 'Claude miettii…'}</p>}
        {s.error && <p className="bad">{s.error}</p>}
      </div>
      <footer>
        {s.busy && <button type="button" className="btn" onClick={stop}>Pysäytä</button>}
        {!s.busy && s.from !== null && last !== s.from && <button type="button" className="btn" onClick={undoAll}>Kumoa kaikki</button>}
        {!s.busy && s.error && <button type="button" className="btn primary" onClick={() => void ask(s.ask)}>Yritä uudelleen</button>}
        {!s.busy && s.error && s.via === 'key' && <button type="button" className="btn" onClick={() => useAi.setState({ setup: true })}>Asetukset</button>}
      </footer>
    </section>
  );
}

export function AiSetup() {
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState(''), [model, setModel] = useState(useAi.getState().model), [keep, setKeep] = useState(remembered());
  const [error, setError] = useState('');
  const had = hasKey();
  useEffect(() => { ref.current?.showModal(); }, []);
  const save = () => {
    if (!key.trim() && !had) return setError('Liitä avain ensin.');
    if (key.trim() && !/^sk-ant-/.test(key.trim())) return setError('Clauden API-avain alkaa merkeillä sk-ant-.');
    connect(key.trim() || currentKey(), model, keep);
  };
  return (
    <dialog className="setup" ref={ref} onClose={() => useAi.setState({ setup: false })} aria-labelledby="aiotsikko">
      <form method="dialog" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <h2 id="aiotsikko">Kytke Claude</h2>
        <p>Claude ymmärtää vapaata puhetta ja käyttää työtilan sovelluksia puolestasi. Tarvitset oman API-avaimen Claude Consolesta. Käyttö laskutetaan siltä tililtä.</p>
        <label>API-avain
          <input type="password" name="api-key" value={key} autoComplete="off" spellCheck={false} placeholder={had ? 'Tallennettu. Liitä uusi vaihtaaksesi.' : 'sk-ant-…'} onChange={(e) => { setKey(e.target.value); setError(''); }} />
        </label>
        <label>Malli
          <select value={model} onChange={(e) => setModel(e.target.value)}>{MODELS.map((m) => <option key={m.id} value={m.id}>{m.name}, {m.note}</option>)}</select>
        </label>
        <label className="check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Muista avain tällä laitteella</label>
        <p className="fine">Avain lähtee tästä selaimesta vain Anthropicille. Muistettuna sen voivat lukea myös muut saman osoitteen ({location.host}) sivut, joten käytä avainta, jolla on pieni kulukatto. Pyynnön mukana Claudelle menevät tiedostojen nimet, avoinna oleva teksti ja viimeisimmät laskut.</p>
        {error && <p className="bad" role="alert">{error}</p>}
        <div className="acts">
          <button type="submit" className="btn primary">Tallenna</button>
          <button type="button" className="btn" onClick={() => ref.current?.close()}>Peruuta</button>
          {had && <button type="button" className="btn" onClick={() => connect('', model, false)}>Poista avain</button>}
        </div>
      </form>
    </dialog>
  );
}
