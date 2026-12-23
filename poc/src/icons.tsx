import type { ReactNode } from 'react';
import type { AppId } from './logic/intent';

const P: Record<string, ReactNode> = {
  pasianssi: <><rect x="4" y="5" width="10" height="14" rx="2" transform="rotate(-9 9 12)" /><path d="M14.5 6.2l4 .9a1.6 1.6 0 0 1 1.2 2l-2.4 9a1.6 1.6 0 0 1-2 1.1l-1-.3" /><path d="M9 9.6l1.8 2.6-1.6 2.6-2-2.4z" fill="currentColor" /></>,
  miinaharava: <><circle cx="11.5" cy="13" r="5.5" fill="currentColor" stroke="none" /><path d="M11.5 4.5v17M3 13h17M5.6 7l11.8 12M17.4 7L5.6 19" /></>,
  muistio: <><path d="M6 3.5h9l4 4v13H6z" /><path d="M9 11h7M9 14h7M9 17h4" /></>,
  paint: <><path d="M19.5 4.5c-4 1.500-8 5-9.700 8.300l2.700 2.700c3.300-1.700 6.500-6.500 7-11z" /><path d="M9.300 13.500c-3 0-3.300 2.500-3.500 3.800-.1 1-.9 1.700-1.800 2 3.800 1 8-.3 7.900-3.200" fill="currentColor" /></>,
  laskin: <><rect x="5" y="3.500" width="14" height="17" rx="2.500" /><path d="M8.500 7.500h7" /><path d="M8.500 12h.01M12 12h.01M15.500 12h.01M8.500 16h.01M12 16h.01M15.500 16h.01" strokeWidth="2.400" /></>,
  tiedostot: <path d="M3.500 18.500v-12h6l2 2.500h9v9.500z" />,
  ajastin: <><circle cx="12" cy="13.500" r="7" /><path d="M12 9.500v4l2.500 1.500M9.500 3.500h5" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  back: <><rect x="4" y="9" width="12" height="11" rx="2" /><path d="M8.500 5.500H18a2 2 0 0 1 2 2V16" opacity=".55" /></>,
  split: <><rect x="3.500" y="5" width="17" height="14" rx="2" /><path d="M12 5v14" /></>,
  max: <path d="M4.500 9.500v-5h5M19.500 14.500v5h-5M14.500 4.500h5v5M9.500 19.500h-5v-5" />,
  overview: <><rect x="4" y="4" width="7" height="7" rx="1.500" /><rect x="13" y="4" width="7" height="7" rx="1.500" /><rect x="4" y="13" width="7" height="7" rx="1.500" /><rect x="13" y="13" width="7" height="7" rx="1.500" /></>,
  deep: <><circle cx="12" cy="12" r="3" fill="currentColor" /><circle cx="12" cy="12" r="8" /></>,
  ele: <path d="M4 16c1-7 5-11 7.500-9.500S8 16 11 17s4.500-7 9-9" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400" /></>,
  time: <><path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500" /><path d="M4 4v4.500h4.500M12 8v4.500l3 1.500" /></>,
  undo: <path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />,
  redo: <path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3" />,
  plus: <path d="M12 5v14M5 12h14" />,
  flag: <><path d="M7 21V4" /><path d="M7 4.500l10 4-10 4z" fill="currentColor" /></>,
  save: <><path d="M12 4v10M7.500 10L12 14.500 16.500 10M5 19.500h14" /></>,
  folder: <path d="M3.500 18.500v-12h6l2 2.500h9v9.500z" />,
  search: <><circle cx="10.500" cy="10.500" r="6" /><path d="M15 15l5 5" /></>,
  play: <path d="M8 5l11 7-11 7z" fill="currentColor" />,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="3" />,
  trash: <path d="M5 7h14M9.500 7V4.500h5V7M7 7l1 13h8l1-13" />,
  edit: <path d="M5 19l1-4L16.500 4.500l3 3L9 18z" />,
  brush: <><path d="M19.500 4.500c-4 1.500-8 5-9.700 8.300l2.700 2.700c3.300-1.700 6.500-6.500 7-11z" /><path d="M9.300 13.500c-3 0-3.300 2.500-3.500 3.800-.1 1-.9 1.700-1.800 2 3.800 1 8-.3 7.900-3.200" fill="currentColor" /></>,
  eraser: <><path d="M9 19.500L4 14.500 14 4.500l6 6-9 9z" /><path d="M9 9.500l6 6M9 19.500h11" /></>,
  line: <path d="M5 19L19 5" />,
  rect: <rect x="4" y="6" width="16" height="12" />,
  ellipse: <ellipse cx="12" cy="12" rx="8.500" ry="6" />,
  fill: <><path d="M11 4l8 8-7 7-8-8z" /><path d="M4.500 11.500h14" /><path d="M20.500 15.500c1 1.600 1.200 2.300 1.200 2.900a1.300 1.300 0 0 1-2.600 0c0-.6.4-1.300 1.400-2.900z" fill="currentColor" /></>,
  pick: <path d="M4 20l1-4 8-8 3 3-8 8zM12 6l6 6M15 9l3-3a2 2 0 0 1 3 3l-3 3" />,
  text: <path d="M5 7V5h14v2M12 5v14M9 19h6" />,
  wrap: <path d="M4 6h16M4 12h13a3 3 0 0 1 0 6h-4M15 15.500L12.500 18l2.500 2.500M4 18h4" />,
  claude: <path d="M12 3.500c.6 4.600 3.300 7.400 8 8.500-4.700 1.100-7.400 3.900-8 8.500-.6-4.600-3.300-7.400-8-8.500 4.700-1.100 7.400-3.900 8-8.500z" fill="currentColor" />,
  mic: <><rect x="9" y="3.500" width="6" height="11" rx="3" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" /></>,
  hint: <><path d="M9 17.500c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8z" /><path d="M10 21h4" /></>
};
export type IconName = keyof typeof P | AppId;
export const Icon = ({ n, s = 22 }: { n: string; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
);
