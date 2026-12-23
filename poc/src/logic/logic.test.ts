import { describe, expect, it } from 'vitest';
import * as S from './solitaire';
import * as M from './mines';
import { evaluate, format } from './calc';
import { duration, parse, sure } from './intent';
import { recognise, type Pt } from './gesture';
import { sun } from './sun';
import { embeds, frameUrl, toUrl } from './web';
import { clean, progress, template, totals } from './kit';
import { moments, recall, span, type Entry } from './recall';
import { advise } from './minesolve';

const cards = (s: S.Sol) => [...s.stock, ...s.waste, ...s.found.flat(), ...s.tab.flat().map((x) => x.c)].sort((a, b) => a - b);
const ALL = Array.from({ length: 52 }, (_, i) => i);

describe('pasianssi', () => {
  it('jakaa 52 korttia oikein', () => {
    const s = S.deal(7);
    expect(cards(s)).toEqual(ALL);
    expect(s.tab.map((p) => p.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(s.stock.length).toBe(24);
    expect(S.deal(7)).toEqual(s);
  });
  it('kääntää pakan ympäri samaan järjestykseen', () => {
    for (const d of [1, 3] as const) {
      const a = S.deal(3, d);
      let s = a;
      for (let i = 0; i < 24 / d; i++) s = S.drawStock(s)!;
      expect(s.stock).toEqual([]);
      expect(S.drawStock(s)!.stock).toEqual(a.stock);
    }
  });
  it('ei kadota kortteja, ja osa jaoista menee läpi', () => {
    let wins = 0;
    for (let seed = 1; seed <= 150; seed++) {
      let s = S.deal(seed), idle = 0;
      for (let k = 0; k < 600 && !s.won && idle < 60; k++) {
        if (S.canFinish(s)) { s = S.finishStep(s)!; continue; }
        const h = S.hint(s);
        if (h === null) break;
        const n = h === 'stock' ? S.drawStock(s) : S.move(s, h, S.autoTarget(s, h)!);
        expect(n).not.toBeNull();
        idle = h === 'stock' ? idle + 1 : 0;
        s = n!;
      }
      expect(cards(s)).toEqual(ALL);
      for (const p of s.tab) if (p.length) expect(p[p.length - 1].up).toBe(true);
      if (s.won) wins++;
    }
    expect(wins).toBeGreaterThan(5);
  });
  it('estää laittomat siirrot', () => {
    const s = S.deal(1);
    const down = s.tab[6][0].c;
    expect(S.move(s, down, { k: 'tab', i: 0 })).toBeNull();
    for (const c of ALL) for (let i = 0; i < 7; i++) {
      const n = S.move(s, c, { k: 'tab', i });
      if (n) expect(S.fitsTab(s, c, i)).toBe(true);
    }
  });
});

describe('miinaharava', () => {
  it('ensimmäinen avaus on aina turvallinen ja miinoja on oikea määrä', () => {
    for (let k = 0; k < 200; k++) {
      const lv = (['helppo', 'keski', 'vaikea'] as const)[k % 3];
      const s = M.newMines(lv), i = Math.floor(Math.random() * s.w * s.h);
      const n = M.openCell(s, i)!;
      expect(n.status === 'play' || n.status === 'won').toBe(true);
      expect(n.mine!.filter(Boolean).length).toBe(s.n);
      expect(M.count(n, i)).toBe(0);
    }
  });
  it('voittaa, kun kaikki turvalliset on avattu, ja häviää miinaan', () => {
    let s = M.openCell(M.newMines('helppo'), 40, S.rng(5))!;
    const boom = s.mine!.indexOf(true);
    expect(M.openCell(s, boom)!.status).toBe('lost');
    s.mine!.forEach((m, i) => { if (!m && !s.open[i]) s = M.openCell(s, i)!; });
    expect(s.status).toBe('won');
  });
  it('avaa numeron ympäriltä, kun liput täsmäävät', () => {
    const s = M.openCell(M.newMines('helppo'), 40, S.rng(5))!;
    const i = s.open.findIndex((o, j) => o && M.count(s, j) === 1 && M.around(s, j).filter((k) => !s.open[k]).length > 1);
    expect(M.openCell(s, i)).toBeNull();
    const f = M.toggleFlag(s, M.around(s, i).find((k) => s.mine![k])!)!;
    const n = M.openCell(f, i)!;
    expect(M.around(n, i).every((k) => n.open[k] || n.flag[k])).toBe(true);
    expect(n.status).not.toBe('lost');
  });
});

describe('laskin', () => {
  it.each([
    ['2+3*4', 14], ['(2+3)*4', 20], ['1250 * 1,255', 1568.75], ['200+10%', 220], ['200-25%', 150], ['50*10%', 5],
    ['-2^2', -4], ['2^3^2', 512], ['2(3+4)', 14], ['√16+1', 5], ['sin(30)', 0.5], ['5!', 120], ['10÷4', 2.5], ['2^-1', 0.5]
  ])('%s = %d', (e, v) => expect(evaluate(e)).toBeCloseTo(v, 10));
  it('kertoo virheistä', () => {
    expect(() => evaluate('5/0')).toThrow('Nollalla');
    expect(() => evaluate('5+')).toThrow('kesken');
  });
  it('muotoilee suomalaisittain', () => {
    expect(format(1234567.5)).toBe('1\u00a0234\u00a0567,5');
    expect(format(0.1 + 0.2)).toBe('0,3');
    expect(format(-42)).toBe('−42');
  });
});

describe('aikomus', () => {
  const ctx = { files: [{ id: 'f1', name: 'kauppalista.txt', text: 'Osta maitoa ja leipää' }] };
  const first = (s: string) => parse(s, ctx)[0]?.action;
  it('ymmärtää komennot', () => {
    expect(first('uusi pasianssi')).toEqual({ do: 'new', app: 'pasianssi', level: undefined });
    expect(first('miinaharava vaikea')).toEqual({ do: 'new', app: 'miinaharava', level: 'vaikea' });
    expect(first('1250 * 1,255')).toMatchObject({ do: 'calc' });
    expect(first('laske 12*(3+4)')).toMatchObject({ do: 'calc', expr: '12*(3+4)' });
    expect(first('ajastin 1 h 30 min')).toMatchObject({ do: 'timer', sec: 5400 });
    expect(first('mitä tein 5 min sitten')).toEqual({ do: 'travel', ms: 300000 });
    expect(first('kirjoita Osta maitoa 5 min päästä')).toEqual({ do: 'note', text: 'Osta maitoa 5 min päästä' });
    expect(first('pasianssi ja muistio rinnakkain')).toEqual({ do: 'split', a: 'pasianssi', b: 'muistio' });
    expect(first('piirrä')).toEqual({ do: 'open', app: 'paint' });
    expect(first('etsi leipää')).toEqual({ do: 'file', id: 'f1' });
    expect(first('mitä tein')).toEqual({ do: 'recall', q: 'mitä tein' });
    expect(first('aikajana')).toEqual({ do: 'timeline' });
    expect(first('syvä fokus 45 min')).toEqual({ do: 'focus', min: 45 });
    expect(first('parvi: järjestä juhlat')).toEqual({ do: 'swarm', goal: 'järjestä juhlat' });
    expect(first('rakenna käli: retki Nuuksioon')).toEqual({ do: 'build', task: 'retki Nuuksioon' });
    expect(first('meille tulee vieraita')).toEqual({ do: 'guest', on: true });
    expect(first('avaa kiertorata')).toEqual({ do: 'open', app: 'kiertorata' });
    expect(first('jotain ihan muuta')).toMatchObject({ do: 'note' });
  });
  it('ketjuttaa teot', () => {
    expect(first('tee tästä laskusta muistio ja muistuta tunnin päästä')).toEqual({ do: 'seq', list: [{ do: 'export' }, { do: 'timer', sec: 3600, label: '' }] });
    expect(first('uusi pasianssi, sitten ajastin 10 min')).toMatchObject({ do: 'seq', list: [{ do: 'new', app: 'pasianssi' }, { do: 'timer', sec: 600 }] });
    expect(first('kirjoita osta maitoa ja ajastin 5 min')).toMatchObject({ do: 'seq', list: [{ do: 'note', text: 'osta maitoa' }, { do: 'timer' }] });
  });
  it('ei ketjuta tavallista tekstiä', () => {
    expect(first('kirjoita osta maitoa ja leipää')).toEqual({ do: 'note', text: 'osta maitoa ja leipää' });
    expect(first('ajastin 1 h ja 30 min')).toMatchObject({ do: 'timer', sec: 5400 });
    expect(first('pasianssi ja muistio rinnakkain')).toMatchObject({ do: 'split' });
  });
  it('tietää, milloin säännöt riittävät', () => {
    const ok = (s: string) => sure(s, parse(s, ctx)[0]);
    expect(['uusi pasianssi', '12*3', 'ajastin 10 min', 'pasianssi ja muistio rinnakkain'].every(ok)).toBe(true);
    expect(['kirjoita runo joulusta', 'suunnittele viikon ruokalista ja kirjoita se muistioon', 'piirrä minulle talo järven rannalle iltavalossa'].some(ok)).toBe(false);
  });
  it('poimii nimen ajastimelle', () => expect(first('ajastin 8 min kananmunat')).toEqual({ do: 'timer', sec: 480, label: 'kananmunat' }));
  it('laskee kestot', () => {
    expect(duration('90 s')).toBe(90);
    expect(duration('puoli tuntia')).toBe(1800);
    expect(duration('2 tuntia')).toBe(7200);
    expect(duration('ei mitään')).toBeNull();
  });
});

describe('selain', () => {
  it('erottaa osoitteet hauista', () => {
    expect(toUrl('yle.fi')).toBe('https://yle.fi/');
    expect(toUrl('http://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(toUrl('https://user:pw@example.com')).toBe('https://example.com/');
    for (const x of ['revontulet', 'mikä on yle.fi', 'fibonacci.js', 'Lue.txt', 'javascript:alert(1)', 'data:text/html,x', 'file:///etc', '3.14', 'localhost', '']) expect(toUrl(x)).toBeNull();
  });
  it('tietää, mitkä sivut suostuvat upotukseen', () => {
    expect([embeds('https://www.google.com/'), embeds('https://fi.m.wikipedia.org/wiki/X'), embeds('https://jokin.fi/'), embeds('https://notyle.fi/')]).toEqual(['no', 'yes', 'unknown', 'unknown']);
    expect(frameUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ')).toBe('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ');
    expect(frameUrl('https://youtu.be/aqz-KE-bpKQ?t=3')).toContain('/embed/aqz-KE-bpKQ');
    expect(frameUrl('https://www.openstreetmap.org/#map=12/61.5/23.76')).toContain('embed.html?bbox=23.6721%2C61.4707');
  });
  it('avautuu aikomuksesta', () => {
    const a = (s: string) => parse(s, { files: [] })[0].action;
    expect(a('avaa yle.fi')).toEqual({ do: 'browse', q: 'https://yle.fi/' });
    expect(a('etsi netistä revontulet Lapissa')).toEqual({ do: 'browse', q: 'revontulet Lapissa' });
    expect(a('ota kuva')).toEqual({ do: 'open', app: 'kamera' });
    expect(a('avaa selain')).toEqual({ do: 'open', app: 'selain' });
    expect(a('piirrä kuva')).toEqual({ do: 'open', app: 'paint' });
  });
});

describe('rakentuva', () => {
  it('siivoaa mallin tuottamat osat käyttökelpoisiksi', () => {
    const p = clean([
      { type: 'goal', title: 'Retki' }, { type: 'checklist', title: 'Mukaan', items: ['Vesi', { t: 'Eväät', done: true }, { text: 'Kartta' }, '', null] },
      { type: 'table', title: 'Kulut', columns: ['Mitä', '€'], rows: [['Juna', '12,50 €'], ['Ruoka', 20], ['Muu']] }, { type: 'table', columns: [] },
      { type: 'link', url: 'javascript:alert(1)' }, { type: 'link', url: 'https://yle.fi/' }, { type: 'choice', options: ['yksi'] }, { type: 'ufo' }, null, 'x', { type: 'timer', seconds: -5 }, { type: 'weather' }
    ]);
    expect(p.map((x) => x.type)).toEqual(['goal', 'checklist', 'table', 'link', 'timer']);
    expect(p[1].items).toEqual([{ t: 'Vesi', done: false }, { t: 'Eväät', done: true }, { t: 'Kartta', done: false }]);
    expect(p[2].rows![2]).toEqual(['Muu', '']);
    expect(totals(p[2])).toEqual([null, 32.5]);
    expect(progress(p)).toBeCloseTo(1 / 3);
    expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
    expect(clean('roskaa')).toEqual([]);
  });
  it('löytää mallin ja paikan tehtävästä', () => {
    const t = template('retki Nuuksioon lauantaina');
    expect(t.title).toBe('Retki Nuuksioon lauantaina');
    expect(t.parts.find((x) => x.type === 'weather')!.place).toBe('Nuuksio');
    expect(template('salitreeni').parts.some((x) => x.type === 'counter')).toBe(true);
    expect(template('jotain aivan muuta').parts.length).toBeGreaterThan(2);
  });
});

describe('muisti', () => {
  const now = new Date(2026, 11, 23, 22, 0).getTime(), H = 3600000; // a Wednesday
  const log: Entry[] = [
    { t: now - 30 * H, app: 'muistio', label: 'muokattiin budjetti.txt', id: 1 }, { t: now - 30 * H + 60000, app: 'muistio', label: 'muokattiin budjetti.txt', id: 2 },
    { t: now - 5 * H, app: 'paint', label: 'siveltimen veto', id: 3 }, { t: now - 5 * H + 1000, app: 'paint', label: 'täyttö', id: 4 }, { t: now - H, app: 'pasianssi', label: 'uusi jako', id: 5 }
  ];
  it('ryhmittää hetkiksi', () => {
    const m = moments(log);
    expect(m.map((x) => [x.app, x.count, x.id])).toEqual([['pasianssi', 1, 5], ['paint', 2, 4], ['muistio', 2, 2]]);
  });
  it('vastaa omin sanoin kysyttyyn', () => {
    const m = moments(log), app = (q: string) => recall(q, m, now).map((i) => m[i].app);
    expect(app('mitä tein eilen?')).toEqual(['muistio']);
    expect(app('Mitä tiistaina päätettiin?')).toEqual(['muistio']);
    expect(app('milloin piirsin')).toEqual(['paint']);
    expect(app('mitä tein tänään')).toEqual(['pasianssi', 'paint']);
    expect(app('missä on budjetti')).toEqual(['muistio']);
    expect(app('avaruusraketti')).toEqual([]);
    expect(span('viime viikolla', now)![1] - span('viime viikolla', now)![0]).toBe(7 * 24 * H);
  });
});

describe('miinojen päättely', () => {
  it('ei koskaan ole väärässä, ja auttaa usein', () => {
    let helped = 0, asked = 0;
    for (let seed = 1; seed <= 120; seed++) {
      let s = M.openCell(M.newMines(seed % 2 ? 'helppo' : 'keski'), 40, S.rng(seed))!;
      for (let k = 0; k < 400 && s.status === 'play'; k++) {
        const a = advise(s);
        asked++;
        a.safe.forEach((c) => expect(s.mine![c]).toBe(false));
        a.mines.forEach((c) => expect(s.mine![c]).toBe(true));
        if (!a.safe.length) break;
        helped++;
        s = M.openCell(s, a.safe[0])!;
      }
    }
    expect(helped / asked).toBeGreaterThan(0.8);
  });
});

describe('eleet', () => {
  const line = (a: Pt, b: Pt, n = 20): Pt[] => Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / (n - 1), a[1] + ((b[1] - a[1]) * i) / (n - 1)]);
  it('tunnistaa muodot', () => {
    const c: Pt[] = Array.from({ length: 50 }, (_, i) => [200 + 80 * Math.cos(i / 8), 200 + 70 * Math.sin(i / 8)]);
    expect(recognise(c)).toBe('circle');
    expect(recognise([...c].reverse())).toBe('circle');
    expect(recognise(line([0, 0], [200, 10]))).toBe('right');
    expect(recognise(line([200, 0], [0, 10]))).toBe('left');
    expect(recognise(line([0, 200], [10, 0]))).toBe('up');
    expect(recognise([...line([0, 0], [120, 20]), ...line([120, 20], [0, 50]), ...line([0, 50], [120, 80]), ...line([120, 80], [0, 110])])).toBe('zigzag');
    expect(recognise([[0, 0], [3, 3]])).toBeNull();
    expect(recognise([...line([0, 60], [40, 110]), ...line([40, 110], [140, 0])])).toBe('check');
  });
});

describe('aurinko', () => {
  it('on oikealla korkeudella Tampereella', () => {
    expect(sun(Date.UTC(2026, 11, 21, 10, 24)).el).toBeCloseTo(5.1, 0);
    expect(sun(Date.UTC(2026, 5, 21, 10, 27)).el).toBeCloseTo(51.9, 0);
    expect(sun(Date.UTC(2026, 11, 21, 10, 24)).az).toBeCloseTo(180, -1);
    expect(sun(Date.UTC(2026, 11, 21, 22, 0)).el).toBeLessThan(-40);
  });
});
