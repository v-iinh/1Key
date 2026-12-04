import { Icon, type IconName } from '../common/Icon';

interface ActionRowProps {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  titleId?: string;
  hidden?: boolean;
  sub?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** A settings row that is a button: icon, title + description, and an arrow. */
export function ActionRow({ id, icon, title, text, titleId, hidden, sub, disabled, onClick }: ActionRowProps) {
  const className = ['srow action', sub && 'sub', hidden && 'hidden'].filter(Boolean).join(' ');
  return (
    <button className={className} type="button" id={id} disabled={disabled} onClick={onClick}>
      <span className="srow-i"><Icon name={icon} /></span>
      <span className="srow-t"><b id={titleId}>{title}</b><span>{text}</span></span>
      <span className="srow-arrow" aria-hidden="true"><Icon name="arrowRight" w={2} /></span>
    </button>
  );
}
