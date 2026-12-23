// Rakentuva: an interface for a task. Claude picks the parts, or a ready-made set does when Claude is not connected.
import { create } from 'zustand';
import { addSurface } from '../actions';
import { template } from '../logic/kit';
import * as S from '../store';
import { aiReady, converse, Trouble } from './brain';
import { context, TOOLS } from './tools';

export const useBuild = create<{ busy: string; error: string; offline: boolean }>(() => ({ busy: '', error: '', offline: false }));
let ctl: AbortController | null = null;
export const stopBuild = () => ctl?.abort();

export async function build(task: string, change = false) {
  if (useBuild.getState().busy) return;
  const plain = () => { const t = template(task); addSurface(t.title, t.parts); };
  if (!aiReady()) {
    if (change) return;
    plain();
    useBuild.setState({ offline: true, error: '' });
    return;
  }
  ctl = new AbortController();
  useBuild.setState({ busy: task, error: '', offline: false });
  const before = S.useStore.getState().apps.rakentuva;
  try {
    await converse({
      system: `You build small working interfaces. Call build_interface once${change ? ' with replace true, keeping what the user has already filled in unless asked to change it' : ''}, then stop. Write all content in the user's language. Be concrete: real items, sensible amounts, real places. Leave personal facts you don't know empty for the user to fill in.`,
      turns: [{ role: 'user', content: `Workspace now: ${context()}\n\n${change ? 'Change the interface in front' : 'Build an interface for this task'}: ${task}` }],
      tools: TOOLS.filter((t) => t.name === 'build_interface'), signal: ctl.signal
    });
    if (S.useStore.getState().apps.rakentuva === before) throw new Trouble('Claude ei saanut kälistä valmista. Kuvaile tehtävä tarkemmin.');
  } catch (e) {
    if (!ctl.signal.aborted) useBuild.setState({ error: e instanceof Trouble ? e.message : 'Rakentaminen ei onnistunut. Yritä uudelleen.' });
  }
  useBuild.setState({ busy: '' });
}
