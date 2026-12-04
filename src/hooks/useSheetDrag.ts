import { useEffect, type RefObject } from 'react';

const PHONE = '(max-width:860px)';
const DISMISS_PX = 110;

/** Swipe the bottom sheet down to dismiss it (phones). */
export function useSheetDrag(ref: RefObject<HTMLDialogElement | null>, onDismiss: () => void, handleOnly = false) {
  useEffect(() => {
    const sheet = ref.current;
    if (!sheet) return;
    let startY: number | null = null;
    let offset = 0;

    const down = (e: PointerEvent) => {
      if (!matchMedia(PHONE).matches || e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement;
      const body = target.closest('.pb');
      if (body && body.scrollTop > 0) return;
      if (handleOnly && !target.closest('.grab')) return;
      if (target.closest('button,input,textarea,.val')) return;
      startY = e.clientY;
      offset = 0;
    };
    const move = (e: PointerEvent) => {
      if (startY === null) return;
      offset = Math.max(0, e.clientY - startY);
      if (offset > 6) {
        sheet.classList.add('dragging');
        sheet.style.transform = `translateY(${offset}px)`;
      }
    };
    const end = () => {
      if (startY === null) return;
      sheet.classList.remove('dragging');
      startY = null;
      if (offset > DISMISS_PX) onDismiss();
      else {
        sheet.style.transition = 'transform .2s ease';
        sheet.style.transform = '';
        setTimeout(() => (sheet.style.transition = ''), 220);
      }
    };
    sheet.addEventListener('pointerdown', down);
    sheet.addEventListener('pointermove', move);
    sheet.addEventListener('pointerup', end);
    sheet.addEventListener('pointercancel', end);
    return () => {
      sheet.removeEventListener('pointerdown', down);
      sheet.removeEventListener('pointermove', move);
      sheet.removeEventListener('pointerup', end);
      sheet.removeEventListener('pointercancel', end);
    };
  }, [ref, onDismiss, handleOnly]);
}
