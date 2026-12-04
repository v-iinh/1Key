import { useEffect, useState } from 'react';
import { iconStatus, loadIcon } from '../lib/iconCache';
import { colorsFor, monogram, monogramColors, NEUTRAL_COLORS, type TileColors } from '../lib/look';
import { vaultStore } from '../lib/vault/vaultStore';

export interface ItemLook {
  mode: 'img' | 'mono';
  colors: TileColors;
  initials: string;
  icon: string;
  /** call when the <img> fails to load */
  onImageError: () => void;
}

const namesUsing = (url: string) => () => [...new Set(vaultStore.get().filter(e => e.icon === url).map(e => e.subject.trim()))];

/**
 * How an item's tile looks: its icon image if it has one that loads, otherwise initials, on its color.
 * An icon not yet checked this session shows straight away (the browser's cache usually has it, so there's no
 * flash of initials after a reload) and falls back to initials if it turns out to be broken.
 */
export function useItemLook(name: string, icon: string, color: string): ItemLook {
  const [broken, setBroken] = useState(() => !!icon && iconStatus(icon) === false);

  useEffect(() => {
    if (!icon) return;
    setBroken(iconStatus(icon) === false);
    let alive = true;
    void loadIcon(icon, namesUsing(icon)).then(ok => {
      if (alive && !ok) setBroken(true);
    });
    return () => {
      alive = false;
    };
  }, [icon]);

  const showImage = !!icon && !broken;
  const base = color ? colorsFor(color) : null;
  return {
    mode: showImage ? 'img' : 'mono',
    colors: base ?? (showImage ? NEUTRAL_COLORS : monogramColors(name)),
    initials: monogram(name),
    icon,
    onImageError: () => setBroken(true),
  };
}
