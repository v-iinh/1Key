import type { ReactNode } from 'react';

/**
 * Every icon in the app, drawn on a 24px grid with round strokes.
 * Each entry keeps the stroke settings it was designed with; `Icon` can override them where a spot needs a variant
 * (for example the sidebar uses a slightly lighter 1.8 stroke).
 * Generated from the original markup, so shapes match exactly.
 */
interface IconSpec {
  body: ReactNode;
  /** stroke width, default 1.9 */
  w?: number;
  /** round line caps, default true */
  cap?: boolean;
  /** round line joins, default true */
  join?: boolean;
}

export const ICONS = {
  alert: { body: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5M12 15.8h.01" /></> },
  archive: { body: <><rect x="3" y="4" width="18" height="5" rx="1.5" /><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" /></> },
  arrowRight: { body: <><path d="m9 18 6-6-6-6" /></>, w: 2 },
  bank: { body: <><path d="M3 9.5 12 4l9 5.5M4.5 10v8M9.5 10v8M14.5 10v8M19.5 10v8M3 20.5h18" /></> },
  bell: { body: <><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" /></>, w: 1.8 },
  bookmark: { body: <><path d="M6 4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1V21l-6-4-6 4z" /></> },
  card: { body: <><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6.5 15h4" /></> },
  check: { body: <><path d="m5 12.5 4.5 4.5L19 7.5" /></> },
  chev: { body: <><path d="m9 5 7 7-7 7" /></> },
  close: { body: <><path d="M6 6l12 12M18 6 6 18" /></> },
  copy: { body: <><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></> },
  database: { body: <><ellipse cx="12" cy="5.5" rx="7.5" ry="2.5" /><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5" /></>, w: 1.8 },
  devices: { body: <><rect x="3" y="4.5" width="13" height="10" rx="2" /><rect x="15.5" y="9" width="5.5" height="10.5" rx="1.5" /><path d="M6.5 18.5h6" /></> },
  download: { body: <><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 15v4h14v-4" /></> },
  edit: { body: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></> },
  eye: { body: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></> },
  eyeOff: { body: <><path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.4 7.6A16.6 16.6 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.7 0 3.2-.5 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2" /></> },
  filter: { body: <><path d="M4 6h16M7 12h10M10 18h4" /></> },
  folder: { body: <><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z" /></> },
  folderOut: { body: <><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z" /><path d="M9.5 13h5" /></> },
  folderPlus: { body: <><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z" /><path d="M12 10.5v5M9.5 13h5" /></> },
  gear: { body: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></> },
  grid: { body: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></> },
  gridRounded: { body: <><rect x="3.5" y="3.5" width="7" height="7" rx="2" /><rect x="13.5" y="3.5" width="7" height="7" rx="2" /><rect x="3.5" y="13.5" width="7" height="7" rx="2" /><rect x="13.5" y="13.5" width="7" height="7" rx="2" /></>, w: 1.8, cap: false },
  image: { body: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="m4 18 5-5 4 4 3-3 4 4" /></> },
  key: { body: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M17 6l2 2M15 8l2 2" /></> },
  layoutGrid: { body: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></>, w: 2, cap: false },
  layoutList: { body: <><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></>, w: 2, join: false },
  lock: { body: <><rect x="4.5" y="10.5" width="15" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></> },
  note: { body: <><path d="M5 4h10l4 4v12H5zM14 4v5h5M8.5 13h7M8.5 16.5h5" /></> },
  plus: { body: <><path d="M12 5v14M5 12h14" /></>, w: 2.4, join: false },
  restore: { body: <><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5" /><path d="M3.5 3.5v5h5" /></> },
  search: { body: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></> },
  selectAll: { body: <><rect x="3.5" y="3.5" width="17" height="17" rx="3.5" /><path d="m8 12.2 2.8 2.8L16 9.5" /></> },
  selectCircle: { body: <><circle cx="12" cy="12" r="8.5" /><path d="m8.5 12.2 2.4 2.4 4.6-4.8" /></>, w: 2 },
  shield: { body: <><path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z" /><path d="m9 12 2 2 4-4" /></> },
  signOut: { body: <><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 16l-4-4 4-4M5 12h10" /></> },
  sortAsc: { body: <><path d="M7 4v16M4 17l3 3 3-3M13 6h4M13 11h6M13 16h8" /></> },
  sortDesc: { body: <><path d="M7 4v16M4 17l3 3 3-3M13 6h8M13 11h6M13 16h4" /></> },
  stack: { body: <><path d="M12 4 3 8.5l9 4.5 9-4.5zM3 13l9 4.5 9-4.5" /></> },
  clock: { body: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></> },
  idcard: { body: <><rect x="2.5" y="4.5" width="19" height="15" rx="2.5" /><circle cx="8.5" cy="11" r="2.3" /><path d="M5 16.5c.6-1.7 2-2.6 3.5-2.6s2.9.9 3.5 2.6M14.5 10h4M14.5 13.5h3" /></> },
  server: { body: <><rect x="3.5" y="4" width="17" height="7" rx="2" /><rect x="3.5" y="13" width="17" height="7" rx="2" /><path d="M7.5 7.5h.01M7.5 16.5h.01M11 7.5h5.5M11 16.5h5.5" /></> },
  codes: { body: <><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M7.5 8.5h3M13.5 8.5h3M7.5 12h3M13.5 12h3M7.5 15.5h3M13.5 15.5h3" /></> },
  globe: { body: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5z" /></> },
  calendar: { body: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></> },
  timer: { body: <><circle cx="12" cy="13.5" r="7.5" /><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6" /></> },
  hash: { body: <><path d="M9.5 4 8 20M16 4l-1.5 16M4.5 9h15M4 15h15" /></> },
  lines: { body: <><path d="M4 6.5h16M4 11h16M4 15.5h16M4 20h9" /></> },
  question: { body: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7M12 17h.01" /></> },
  text: { body: <><path d="M5 6.5V5h14v1.5M12 5v14M9.5 19h5" /></> },
  external: { body: <><path d="M14 4h6v6M20 4l-9 9M18 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4.5" /></> },
  terminalCopy: { body: <><path d="m5 8 3.5 3.5L5 15M10.5 15h5" /><rect x="2.5" y="4" width="19" height="16" rx="2.5" /></> },
  member: { body: <><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M6.5 15h4M6.5 11.5h7" /><circle cx="17" cy="11" r="1.8" /></> },
  api: { body: <><path d="M8 4.5c-2 0-2.5 1-2.5 3v1.5c0 1.5-.8 2.3-2 3 1.2.7 2 1.5 2 3v1.5c0 2 .5 3 2.5 3M16 4.5c2 0 2.5 1 2.5 3v1.5c0 1.5.8 2.3 2 3-1.2.7-2 1.5-2 3v1.5c0 2-.5 3-2.5 3" /></> },
  phrase: { body: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M7 8.5h2.5M11.5 8.5H17M7 12h4M13 12h4M7 15.5h2.5M11.5 15.5H15" /></> },
  phone: { body: <><path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></> },
  terminal: { body: <><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><path d="m7.5 9.5 3 2.5-3 2.5M12.5 15h4" /></> },
  trash: { body: <><path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5M14 11v5" /></> },
  unique: { body: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /><path d="M13.5 7h3a2 2 0 0 1 2 2v1M10.5 17h-3a2 2 0 0 1-2-2v-1" /></> },
  unlock: { body: <><rect x="4.5" y="10.5" width="15" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5" /></> },
  upload: { body: <><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v4h14v-4" /></> },
  user: { body: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></> },
  wand: { body: <><path d="m4 20 10-10M15 4v3M13.5 5.5h3M19 9v3M17.5 10.5h3M9 3v2M8 4h2" /></> },
  words: { body: <><path d="M4 7h7M4 12h11M4 17h5M15 17h5" /></> },
  x: { body: <><path d="M6 6l12 12M18 6 6 18" /></> },
  xSmall: { body: <><path d="M7 7l10 10M17 7 7 17" /></>, w: 2.2, join: false },
  xcircle: { body: <><circle cx="12" cy="12" r="8.5" /><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6" /></> },
} satisfies Record<string, IconSpec>;

export type IconName = keyof typeof ICONS;
