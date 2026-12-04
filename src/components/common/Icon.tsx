import type { ReactNode } from 'react';
import { ICONS, type IconName } from './icons';

export type { IconName } from './icons';

interface IconProps {
  name: IconName;
  /** stroke width override (the sidebar uses 1.8, headers 2) */
  w?: number;
  cap?: boolean;
  join?: boolean;
}

/** A decorative line icon. Buttons that only show an icon carry their own aria-label. */
export function Icon({ name, w, cap, join }: IconProps) {
  const spec: { body: ReactNode; w?: number; cap?: boolean; join?: boolean } = ICONS[name];
  const roundCaps = cap ?? spec.cap ?? true;
  const roundJoins = join ?? spec.join ?? true;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={w ?? spec.w ?? 1.9}
      strokeLinecap={roundCaps ? 'round' : undefined}
      strokeLinejoin={roundJoins ? 'round' : undefined}
      aria-hidden="true"
    >
      {spec.body}
    </svg>
  );
}
