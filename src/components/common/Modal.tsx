import type { ReactNode } from 'react';
import { useModalDialog } from '../../hooks/useModalDialog';
import { Icon } from './Icon';

interface ModalProps {
  id: string;
  titleId: string;
  /** "compact" for the narrower settings dialogs */
  compact?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** A centered dialog on desktop, a bottom sheet on phones. Shown while mounted. */
export function Modal({ id, titleId, compact = false, onClose, children }: ModalProps) {
  const ref = useModalDialog(onClose);
  return (
    <dialog ref={ref} className={compact ? 'modal compact' : 'modal'} id={id} aria-labelledby={titleId}>
      {children}
    </dialog>
  );
}

interface DialogHeaderProps {
  titleId: string;
  title: ReactNode;
  subtitle?: ReactNode;
  subtitleId?: string;
  closeId?: string;
  onClose: () => void;
}

/** Title, optional subtitle and the close button, shared by every dialog. */
export function DialogHeader({ titleId, title, subtitle, subtitleId, closeId, onClose }: DialogHeaderProps) {
  return (
    <div className="dh">
      <div className="dh-t">
        <h3 id={titleId}>{title}</h3>
        <p id={subtitleId}>{subtitle}</p>
      </div>
      <button className="icon" type="button" id={closeId} aria-label="Close" onClick={onClose}>
        <Icon name="close" w={2} join={false} />
      </button>
    </div>
  );
}
