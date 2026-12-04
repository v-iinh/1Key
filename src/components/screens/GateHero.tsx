import type { ReactNode } from 'react';
import { Brand } from '../common/Brand';
import { Icon, type IconName } from '../common/Icon';

export interface Feature {
  icon: IconName;
  title: string;
  text: string;
}

export function FeatureList({ features, id, hidden = false }: { features: Feature[]; id?: string; hidden?: boolean }) {
  return (
    <ul className={hidden ? 'feats hidden' : 'feats'} id={id}>
      {features.map(f => (
        <li key={f.title}>
          <span className="feat-i"><Icon name={f.icon} /></span>
          <span><b>{f.title}</b><span>{f.text}</span></span>
        </li>
      ))}
    </ul>
  );
}

interface GateHeroProps {
  title: ReactNode;
  text: ReactNode;
  titleId?: string;
  textId?: string;
  children: ReactNode;
}

/** The brand panel on the left of the sign-in and unlock screens (hidden on narrow screens). */
export function GateHero({ title, text, titleId, textId, children }: GateHeroProps) {
  return (
    <div className="gate-hero">
      <Brand />
      <div className="hero-t">
        <h2 id={titleId}>{title}</h2>
        <p id={textId}>{text}</p>
      </div>
      {children}
    </div>
  );
}
