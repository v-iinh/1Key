import { useEffect, useRef } from 'react';

/**
 * Drives a native <dialog> as a modal: opens it when the component mounts, and calls `onClose` when the browser
 * closes it (Esc) or the app does. Mount the component to show the dialog; unmount it (via onClose) to hide it.
 */
export function useModalDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    if (window.matchMedia('(pointer: coarse)').matches &&
      document.activeElement === dialog.querySelector('.dh > .icon')) {
      dialog.focus({ preventScroll: true });
    }
    // 'close' arrives asynchronously. If the dialog was reopened in the meantime (React's development mode mounts
    // effects twice), the event is stale, so only a dialog that's really closed counts.
    const handleClose = () => {
      if (!dialog.open) onCloseRef.current();
    };
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) dialog.close();
    };
  }, []);

  return ref;
}
