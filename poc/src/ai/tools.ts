// What Claude can do in the workspace. Every tool changes only this workspace, and every change can be undone.
import { addSurface, addTimer, browse, calculate, newText, renameFile, run, saveFile } from '../actions';
import { format } from '../logic/calc';
import { durText, NAMES, type AppId } from '../logic/intent';
import { clean, TYPES } from '../logic/kit';
import { LEVELS, openCell, type Level } from '../logic/mines';
import { advise } from '../logic/minesolve';
import { moments, say } from '../logic/recall';
import { autoTarget, canFinish, deal, drawStock, finishStep, hint, move } from '../logic/solitaire';
import { embeds, label, toUrl } from '../logic/web';
import * as S from '../store';
import { searchWeb } from './brain';
import { drawShapes, type Shape } from './draw';
import { launch } from './swarm';

type In = Record<string, unknown>;
export interface Tool {
  name: string;
  description: string;
  schema: { type: 'object'; properties: Record<string, unknown>; required?: string[] };
  /** Does the thing. Returns what Claude is told, and the line the user sees. Throws with advice when the input is unusable. */
  execute(input: In, c: Hands): Promise<Done> | Done;
}
export interface Hands { open(app: AppId): void; signal: AbortSignal }
export interface Done { tell: unknown; show: string; app?: AppId }

const st = S.useStore.getState;
const str = (v: unknown, name: string, max = 200000) => {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`${name} must be a non-empty string`);
  return v.slice(0, max);
};
const appOf = (v: unknown): AppId => {
  if (!S.APPS.includes(v as AppId)) throw new Error(`app must be one of ${S.APPS.join(', ')}`);
  return v as AppId;
};
const fileOf = (v: unknown) => {
  const f = st().apps.tiedostot.files.find((x) => x.id === v || x.name === v);
  if (!f) throw new Error(`No file ${String(v)}. Files: ${st().apps.tiedostot.files.map((x) => `${x.id} (${x.name})`).join(', ') || 'none'}`);
  return f;
};
const APP = { type: 'string', enum: S.APPS };

export const TOOLS: Tool[] = [
  {
    name: 'open_app', description: 'Brings one app to the front, opening it if needed. kamera only opens the camera app: starting the camera and taking pictures is always up to the user.',
    schema: { type: 'object', properties: { app: APP }, required: ['app'] },
    execute: (i, c) => { const app = appOf(i.app); c.open(app); return { tell: 'ok', show: `Avasi: ${NAMES[app]}`, app }; }
  },
  {
    name: 'arrange', description: 'Arranges the panes: split shows two apps side by side, focus hides everything but the front pane, overview shows all open panes, close_all closes them (content is kept).',
    schema: { type: 'object', properties: { layout: { type: 'string', enum: ['split', 'focus', 'overview', 'close_all'] }, left: APP, right: APP }, required: ['layout'] },
    execute: (i, c) => {
      if (i.layout === 'split') { const a = appOf(i.left), b = appOf(i.right); if (a === b) throw new Error('left and right must differ'); S.split(a, b); return { tell: 'ok', show: `${NAMES[a]} ja ${NAMES[b]} rinnakkain` }; }
      if (i.layout === 'close_all') { S.closeAll(); return { tell: 'ok', show: 'Sulki paneelit' }; }
      if (i.layout !== 'focus' && i.layout !== 'overview') throw new Error('Unknown layout');
      S.useStore.setState({ deep: i.layout === 'focus', overview: i.layout === 'overview' });
      return { tell: 'ok', show: i.layout === 'focus' ? 'Syvä fokus' : 'Yleiskuva' };
    }
  },
  {
    name: 'calculate', description: 'Calculates an expression exactly and adds it to the calculator tape. Use it for every sum instead of working it out yourself. Supports + - * / ^ % ( ) sqrt sin cos tan (degrees) ln log and !. "200+10%" is 220.',
    schema: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] },
    execute: (i, c) => { const e = str(i.expression, 'expression', 300), v = calculate(e); return { tell: v, show: `${e} = ${format(v)}`, app: 'laskin' }; }
  },
  {
    name: 'write_note', description: 'Creates a text or code file, saves it to the files and opens it in the editor. Returns its id. Choose the extension by content: .txt, .md, .html, .js, .py, .css, .json. An .html file can be run by the user, and must be self-contained.',
    schema: { type: 'object', properties: { name: { type: 'string', description: 'File name with extension' }, text: { type: 'string' } }, required: ['name', 'text'] },
    execute: (i, c) => {
      const text = str(i.text, 'text'), want = str(i.name, 'name', 80).replace(/[\\/]/g, '-'), taken = new Set(st().apps.tiedostot.files.map((f) => f.name));
      let name = want;
      for (let n = 2; taken.has(name); n++) name = want.replace(/(\.[^.]+)?$/, ` ${n}$1`);
      const id = saveFile(null, name, { text });
      newText(text, name, id);
      c.open('muistio');
      return { tell: { id, name }, show: `Kirjoitti tiedoston ${name}`, app: 'muistio' };
    }
  },
  {
    name: 'read_file', description: 'Returns the text of a file, including unsaved edits. Long files are cut at 20000 characters.',
    schema: { type: 'object', properties: { file: { type: 'string', description: 'File id or name' } }, required: ['file'] },
    execute: (i, c) => {
      const f = fileOf(i.file);
      if (f.kind !== 'text') throw new Error('That is not a text file. Only text files can be read.');
      const text = st().apps.muistio.tabs.find((t) => t.fileId === f.id)?.text ?? f.text ?? '';
      return { tell: { name: f.name, text: text.slice(0, 20000), cut: text.length > 20000 }, show: `Luki tiedoston ${f.name}`, app: 'tiedostot' };
    }
  },
  {
    name: 'edit_file', description: 'Changes a text file. Give either text (the whole new content) or find and replace (find must occur exactly once). Read the file first.',
    schema: { type: 'object', properties: { file: { type: 'string', description: 'File id or name' }, text: { type: 'string' }, find: { type: 'string' }, replace: { type: 'string' } }, required: ['file'] },
    execute: (i, c) => {
      const f = fileOf(i.file), m = st().apps.muistio, tab = m.tabs.find((t) => t.fileId === f.id);
      if (f.kind !== 'text') throw new Error('That is not a text file. Only text files can be edited.');
      let text = tab?.text ?? f.text ?? '';
      if (typeof i.text === 'string') text = i.text;
      else {
        const find = str(i.find, 'find'), n = text.split(find).length - 1;
        if (n !== 1) throw new Error(`find occurs ${n} times, it must occur exactly once`);
        text = text.replace(find, () => String(i.replace ?? ''));
      }
      if (tab) S.commit('muistio', { ...m, tabs: m.tabs.map((t) => (t === tab ? { ...t, text } : t)) }, `muokattiin ${f.name}`, { undo: false });
      saveFile(f.id, f.name, { text });
      if (!tab) newText(text, f.name, f.id);
      c.open('muistio');
      return { tell: 'ok', show: `Muokkasi tiedostoa ${f.name}`, app: 'muistio' };
    }
  },
  {
    name: 'set_timer', description: 'Starts a countdown that rings while the workspace is open.',
    schema: { type: 'object', properties: { seconds: { type: 'integer', minimum: 1, maximum: 86400 }, label: { type: 'string', description: 'What it is for, in the user\'s language' } }, required: ['seconds'] },
    execute: (i, c) => {
      const s = Math.round(Number(i.seconds));
      if (!(s >= 1 && s <= 86400)) throw new Error('seconds must be 1 to 86400');
      addTimer(s, typeof i.label === 'string' ? i.label.slice(0, 80) : '');
      c.open('ajastin');
      return { tell: 'ok', show: `Ajastin ${durText(s)}${i.label ? `: ${String(i.label).slice(0, 80)}` : ''}`, app: 'ajastin' };
    }
  },
  {
    name: 'browse', description: 'Opens a web address, or searches Finnish Wikipedia, in the browser app for the user to look at. You do not see the page. Give a full https address, or search words.',
    schema: { type: 'object', properties: { address_or_search: { type: 'string' } }, required: ['address_or_search'] },
    execute: (i, c) => {
      const q = str(i.address_or_search, 'address_or_search', 500), url = toUrl(q);
      browse(q);
      c.open('selain');
      return { tell: url ? (embeds(url) === 'no' ? 'Shown as a link, because the site refuses to be shown inside the workspace.' : 'Opened') : 'Search results are on screen', show: url ? `Avasi: ${label(url)}` : `Haki: ${q}`, app: 'selain' };
    }
  },
  {
    name: 'draw', description: 'Draws shapes on the Paint canvas, in order, later ones on top. Use canvas pixels as given in the workspace state. A path takes SVG path data. Compose pictures from many shapes with well-chosen colours, background first.',
    schema: {
      type: 'object',
      properties: {
        clear: { type: 'boolean', description: 'Start from a blank sheet' },
        shapes: {
          type: 'array', maxItems: 200,
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['rect', 'ellipse', 'line', 'path', 'text'] },
              x: { type: 'number', description: 'rect and text: left. ellipse: centre. line: start' }, y: { type: 'number' },
              w: { type: 'number', description: 'rect width, ellipse full width' }, h: { type: 'number' },
              x2: { type: 'number' }, y2: { type: 'number' }, d: { type: 'string' }, text: { type: 'string' },
              size: { type: 'number', description: 'text height or line width' },
              fill: { type: 'string', description: '#rrggbb' }, stroke: { type: 'string', description: '#rrggbb' }, opacity: { type: 'number' }
            },
            required: ['type']
          }
        }
      },
      required: ['shapes']
    },
    execute: async (i, c) => {
      if (!Array.isArray(i.shapes) || !i.shapes.length) throw new Error('shapes must be a non-empty array');
      c.open('paint');
      const n = await drawShapes(i.shapes.slice(0, 200) as Shape[], !!i.clear);
      return { tell: { drawn: n }, show: `Piirsi ${n} muotoa`, app: 'paint' };
    }
  },
  {
    name: 'new_game', description: 'Starts a new game of solitaire or minesweeper.',
    schema: { type: 'object', properties: { game: { type: 'string', enum: ['pasianssi', 'miinaharava'] }, level: { type: 'string', enum: Object.keys(LEVELS) }, draw: { type: 'integer', enum: [1, 3], description: 'Solitaire: cards turned at a time' } }, required: ['game'] },
    execute: (i, c) => {
      if (i.game === 'pasianssi') { S.commit('pasianssi', deal(Math.floor(Math.random() * 1e6), i.draw === 3 ? 3 : 1), 'uusi jako'); c.open('pasianssi'); return { tell: 'ok', show: 'Jakoi uuden pasianssin', app: 'pasianssi' }; }
      if (i.game !== 'miinaharava') throw new Error('game must be pasianssi or miinaharava');
      run({ do: 'new', app: 'miinaharava', level: i.level as Level | undefined });
      return { tell: 'ok', show: 'Aloitti uuden miinaharavan', app: 'miinaharava' };
    }
  },
  {
    name: 'build_interface', description: 'Builds a small working interface for a task from ready parts and shows it in Rakentuva. Parts: goal {title,text}, checklist {title,items:[string]}, table {title,columns,rows} (amount columns are totalled), weather {title,place} (live forecast), notes {title,text}, timer {title,seconds}, choice {title,options}, counter {title,value,step,target,unit}, link {title,url}. Start with a goal, then 3 to 7 parts with real, specific content for this task. Give replace to change the interface in front instead of adding a new one.',
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' }, replace: { type: 'boolean' },
        parts: { type: 'array', maxItems: 12, items: { type: 'object', properties: { type: { type: 'string', enum: [...TYPES] }, title: { type: 'string' }, text: { type: 'string' }, items: { type: 'array', items: { type: 'string' } }, columns: { type: 'array', items: { type: 'string' } }, rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } }, place: { type: 'string' }, seconds: { type: 'integer' }, options: { type: 'array', items: { type: 'string' } }, value: { type: 'number' }, step: { type: 'number' }, target: { type: 'number' }, unit: { type: 'string' }, url: { type: 'string' } }, required: ['type'] } }
      },
      required: ['title', 'parts']
    },
    execute: (i, c) => {
      const parts = clean(i.parts);
      if (!parts.length) throw new Error('No usable parts. Check the types and that lists are arrays.');
      const title = str(i.title, 'title', 80);
      addSurface(title, parts, !!i.replace);
      c.open('rakentuva');
      return { tell: { parts: parts.length }, show: `Kokosi kälin: ${title}`, app: 'rakentuva' };
    }
  },
  {
    name: 'launch_agents', description: 'Hands a big goal with several separable parts to a team of agents that work in parallel in Kiertorata and ask the user for decisions. Use only when the user asks for agents or a team, or the goal clearly needs several different pieces of work.',
    schema: { type: 'object', properties: { goal: { type: 'string' } }, required: ['goal'] },
    execute: (i, c) => { const goal = str(i.goal, 'goal', 600); launch(goal); c.open('kiertorata'); return { tell: 'The team has started. The user follows it in Kiertorata.', show: `Antoi parvelle: ${goal}`, app: 'kiertorata' }; }
  },
  {
    name: 'search_web', description: 'Searches the web for current facts and returns a short answer with sources.',
    schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    execute: async (i, c) => { const q = str(i.query, 'query', 300), r = await searchWeb(q, c.signal); return { tell: { answer: r.text, sources: r.sources.slice(0, 6) }, show: `Haki verkosta: ${q}`, app: 'selain' }; }
  },
  {
    name: 'minesweeper_advice', description: 'Works out from the visible numbers which minesweeper cells are certainly safe or mines (row and column from 1), or the least risky guess. With open true it also opens the safe cells for the user.',
    schema: { type: 'object', properties: { open: { type: 'boolean' } } },
    execute: (i, c) => {
      let m = st().apps.miinaharava;
      const a = advise(m), at = (x: number) => ({ row: Math.floor(x / m.w) + 1, column: (x % m.w) + 1 });
      let n = 0;
      if (i.open === true) for (const x of a.safe) { const next = openCell(m, x); if (next) { m = next; n++; } }
      if (n) S.commit('miinaharava', { ...m, lastAt: m.status === 'won' ? null : Date.now() }, m.status === 'won' ? 'kenttä raivattu' : 'Clauden avaukset');
      if (n) c.open('miinaharava');
      return { tell: { status: m.status, safe: a.safe.slice(0, 20).map(at), mines: a.mines.slice(0, 20).map(at), leastRisky: a.guess && { ...at(a.guess.cell), risk: Math.round(a.guess.risk * 100) + ' %' }, opened: n }, show: n ? `Avasi ${n} turvallista ruutua` : 'Tutki miinakentän', app: 'miinaharava' };
    }
  },
  {
    name: 'rename_file', description: 'Renames a file.',
    schema: { type: 'object', properties: { file: { type: 'string', description: 'File id or name' }, name: { type: 'string' } }, required: ['file', 'name'] },
    execute: (i) => { const f = fileOf(i.file), name = str(i.name, 'name', 80).replace(/[\\/]/g, '-'); renameFile(f.id, name); return { tell: 'ok', show: `${f.name} on nyt ${name}`, app: 'tiedostot' }; }
  },
  {
    name: 'focus_session', description: 'Starts a focus session: only the front pane stays and notices wait until it ends.',
    schema: { type: 'object', properties: { minutes: { type: 'integer', minimum: 1, maximum: 240 } }, required: ['minutes'] },
    execute: (i) => { const m = Math.max(1, Math.min(240, Math.round(Number(i.minutes) || 25))); S.focus(m); return { tell: 'ok', show: `Syvä fokus ${m} min` }; }
  },
  {
    name: 'play_solitaire', description: 'Plays up to 60 sensible moves in the current solitaire for the user. Returns how it went.',
    schema: { type: 'object', properties: { moves: { type: 'integer', minimum: 1, maximum: 60 } }, required: ['moves'] },
    execute: async (i, c) => {
      const max = Math.min(60, Math.max(1, Math.round(Number(i.moves) || 1)));
      c.open('pasianssi');
      let n = 0, idle = 0;
      for (; n < max; n++) {
        const s = st().apps.pasianssi, h = hint(s);
        if (s.won || h === null || idle > s.stock.length + s.waste.length + 1) break;
        const next = canFinish(s) ? finishStep(s) : h === 'stock' ? drawStock(s) : move(s, h, autoTarget(s, h)!);
        if (!next) break;
        idle = h === 'stock' ? idle + 1 : 0;
        S.commit('pasianssi', { ...next, lastAt: Date.now() }, 'Clauden siirto');
        await new Promise((r) => setTimeout(r, 120));
      }
      const s = st().apps.pasianssi;
      return { tell: { moves: n, won: s.won, onFoundations: s.found.flat().length, stuck: !s.won && n < max }, show: `Pelasi ${n} siirtoa${s.won ? ' ja voitti' : ''}`, app: 'pasianssi' };
    }
  },
  {
    name: 'history', description: 'Lists the latest steps on the timeline (newest last, with step ids for restore) and the longer memory of what was done and when (newest first).',
    schema: { type: 'object', properties: {} },
    execute: () => {
      const from = st().history[0].id;
      return { tell: { steps: st().history.slice(-40).map((h) => ({ step: h.id, time: S.clock(h.t, true), app: h.app, what: h.label })), earlier: moments(st().journal).slice(0, 80).map((m) => `${new Date(m.from).toLocaleString('fi-FI', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })} ${say(m)}${m.id >= from ? '' : ' (too old to restore)'}`) }, show: 'Katsoi muistia' };
    }
  },
  {
    name: 'restore', description: 'Takes one app, or the whole workspace when app is left out, back to how it was at a timeline step. Get the step from history.',
    schema: { type: 'object', properties: { step: { type: 'integer' }, app: APP }, required: ['step'] },
    execute: (i, c) => {
      const at = st().history.findIndex((h) => h.id === Number(i.step));
      if (at < 0) throw new Error('No such step. Call history first.');
      if (at === st().history.length - 1) throw new Error('That is the present moment.');
      const app = i.app === undefined ? undefined : appOf(i.app), t = S.clock(st().history[at].t, true);
      S.look(at);
      S.restore(app);
      S.useStore.setState({ toast: null });
      return { tell: 'ok', show: `${app ? NAMES[app] : 'Työtila'} takaisin hetkeen ${t}` };
    }
  }
];

/** What Claude is told about the workspace with each request. */
export function context(): string {
  const { apps: a, ui } = st(), tab = a.muistio.tabs.find((t) => t.id === a.muistio.active), s = a.pasianssi, m = a.miinaharava;
  return JSON.stringify({
    time: new Date().toLocaleString('fi-FI', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    openPanesFrontFirst: ui.order,
    files: a.tiedostot.files.slice(-60).map((f) => ({ id: f.id, name: f.name, kind: f.kind })),
    editor: tab ? { name: tab.name, fileId: tab.fileId, start: tab.text.slice(0, 1200), length: tab.text.length } : null,
    calculator: a.laskin.list.slice(-6).map((x) => `${x.e} = ${x.v}`),
    paint: { width: a.paint.w, height: a.paint.h, blank: !a.paint.img },
    solitaire: { moves: s.moves, won: s.won, onFoundations: s.found.flat().length },
    minesweeper: { level: m.level, status: m.status },
    interface: a.rakentuva.list.find((x) => x.id === a.rakentuva.active) ? { title: a.rakentuva.list.find((x) => x.id === a.rakentuva.active)!.title, parts: a.rakentuva.list.find((x) => x.id === a.rakentuva.active)!.parts.map(({ id: _, ...p }) => p) } : null,
    agents: a.kiertorata.mission && { goal: a.kiertorata.mission.goal, state: a.kiertorata.mission.state },
    browser: a.selain.tabs.find((t) => t.id === a.selain.active)?.url || null,
    timers: a.ajastin.timers.slice(0, 5).map((t) => ({ label: t.label, running: !!t.endAt, done: t.done }))
  });
}
