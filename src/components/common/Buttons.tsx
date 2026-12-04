import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type NativeButton = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>;

interface ButtonProps extends NativeButton {
  /** extra classes after "btn", e.g. "ghost sm" or "danger" */
  variant?: string;
  icon?: IconName;
  iconProps?: { w?: number; cap?: boolean; join?: boolean };
  children: ReactNode;
}

/** A text button. Every text button has an icon and a label. */
export function Button({ variant = '', icon, iconProps, children, className, type = 'button', ...rest }: ButtonProps) {
  const classes = ['btn', variant, className].filter(Boolean).join(' ');
  return (
    <button className={classes} type={type} {...rest}>
      {icon && <Icon name={icon} {...iconProps} />}
      <span>{children}</span>
    </button>
  );
}

interface IconButtonProps extends NativeButton {
  icon: IconName;
  label: string;
  iconProps?: { w?: number; cap?: boolean; join?: boolean };
  /** extra classes after "icon" */
  extraClass?: string;
}

/** A square icon-only button; its label is announced and shown as a tooltip. */
export function IconButton({ icon, label, iconProps, extraClass, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button className={extraClass ? `icon ${extraClass}` : 'icon'} type={type} aria-label={label} title={label} {...rest}>
      <Icon name={icon} {...iconProps} />
    </button>
  );
}
