import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface ChoiceRowProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'value'> {
  icon: IconName;
  label: ReactNode;
  /** muted text on the right (a count, the current folder…) */
  value?: ReactNode;
  danger?: boolean;
  /** armed for a second confirming tap */
  armed?: boolean;
}

/** One row in a settings list (item settings, folder settings, folder pickers). The whole row is the button. */
export function ChoiceRow({ icon, label, value, danger = false, armed = false, className, ...rest }: ChoiceRowProps) {
  const classes = ['fitem', danger && 'danger', armed && 'sure', className].filter(Boolean).join(' ');
  return (
    <button className={classes} type="button" {...rest}>
      <Icon name={icon} />
      <span className="fi-t">{label}</span>
      {value != null && <span className="n">{value}</span>}
    </button>
  );
}
