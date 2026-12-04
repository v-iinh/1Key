import type { CSSProperties } from 'react';

/** Tile colors: a background and the ink color that reads on it. */
export interface TileColors {
  bg: string;
  ink: string;
  tone: 'light' | 'dark';
}

/** Monogram fallback colours, picked from the name so a tile keeps its colour. */
const PALETTE = ['#e5484d', '#3e63dd', '#12a594', '#8e4ec6', '#e5631a', '#0b84e0', '#d6409f', '#2f9e64', '#5b5bd6', '#a1449f', '#6e56cf', '#0e7c86', '#d1344f', '#4b6bfb'];

/** The tile used when an item has an icon image but no color. */
export const NEUTRAL_COLORS: TileColors = { bg: '#2a2b30', ink: '#ffffff', tone: 'dark' };

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** One or two letters for a name: "GitHub" -> "G", "Bank of America" -> "BA". */
export function monogram(name: string): string {
  const isLetter = (ch: string) => /[\p{L}\p{N}]/u.test(ch);
  const words = name
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[\s._\-/]+/)
    .filter(w => /[\p{L}\p{N}]/u.test(w) && !/^(of|the|and|for|de|la|&)$/i.test(w));
  if (!words.length) return '#';
  const first = [...words[0]].find(isLetter) ?? '#';
  if (words.length > 1 && !/^(com|net|org|io|app|co)$/i.test(words[1])) {
    const second = [...words[1]].find(isLetter);
    if (second) return (first + second).toUpperCase();
  }
  return first.toUpperCase();
}

/** Readable ink for a background (WCAG relative luminance). */
export function colorsFor(hex: string): TileColors {
  const n = parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  const light = luminance > 0.45;
  return { bg: hex, ink: light ? '#16171a' : '#ffffff', tone: light ? 'light' : 'dark' };
}

export function monogramColors(name: string): TileColors {
  return colorsFor(PALETTE[hash(name.trim().toLowerCase()) % PALETTE.length]);
}

/** '' when empty, null when invalid, otherwise a lowercase #rrggbb. */
export function normalizeHex(value: string): string | null {
  let v = (value || '').trim();
  if (!v) return '';
  if (!v.startsWith('#')) v = `#${v}`;
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return null;
  if (v.length === 4) v = `#${[...v.slice(1)].map(c => c + c).join('')}`;
  return v.toLowerCase();
}

/** '' when empty, null when invalid, otherwise an https:// URL or a base64 data:image URL. */
export function normalizeIconUrl(value: string): string | null {
  const v = (value || '').trim();
  if (!v) return '';
  if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml|avif);base64,[a-z0-9+/=\s]+$/i.test(v)) return v.replace(/\s+/g, '');
  try {
    const url = new URL(v);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** Props that paint a tile (or anything holding an icon) in its colors. */
export function paintProps(colors: TileColors): { style: CSSProperties; 'data-tone': TileColors['tone'] } {
  return {
    style: { '--tile-bg': colors.bg, '--tile-ink': colors.ink } as CSSProperties,
    'data-tone': colors.tone,
  };
}
