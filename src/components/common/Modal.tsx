import { useCallback, useRef, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { useModalDialog } from '../../hooks/useModalDialog';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { Icon } from './Icon';

interface ModalProps {
  id: string;
  titleId: string;
  /** "compact" for the narrower settings dialogs */
  compact?: boolean;
  onClose: () => void;
  /**
   * Forms: once you've typed in the window, a click outside it no longer closes it, so a stray click can't throw
   * away what you entered. Esc, Cancel and × still close it.
   */
  keepOnceTyped?: boolean;
  children: ReactNode;
}

/** True when a pointer event landed on the dialog's backdrop, outside its box. */
function onBackdrop(dialog: HTMLDialogElement | null, e: { target: EventTarget; clientX: number; clientY: number }): boolean {
  if (!dialog || e.target !== dialog) return false;
  const r = dialog.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
}

/** A centered dialog on desktop, a bottom sheet on phones. Shown while mounted. Click outside it to close it. */
export function Modal({ id, titleId, compact = false, onClose, keepOnceTyped = false, children }: ModalProps) {
  const ref = useModalDialog(onClose);
  const dismiss = useCallback(() => ref.current?.close(), [ref]);
  useSheetDrag(ref, dismiss, true);
  // only a press that started on the backdrop counts (not a text selection dragged out of the window)
  const pressedOutside = useRef(false);
  const typed = useRef(false);
  const onPointerDown = (e: PointerEvent<HTMLDialogElement>) => {
    pressedOutside.current = onBackdrop(ref.current, e);
  };
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    const dismissible = !(keepOnceTyped && typed.current);
    if (dismissible && pressedOutside.current && onBackdrop(ref.current, e)) ref.current?.close();
    pressedOutside.current = false;
  };
  return (
    <dialog ref={ref} className={compact ? 'modal compact' : 'modal'} id={id} aria-labelledby={titleId} onPointerDown={onPointerDown} onClick={onClick}
      onInput={() => (typed.current = true)}>
      <div className="grab" aria-hidden="true" />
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
