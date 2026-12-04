import { useLayoutEffect } from 'react';

const DESKTOP = '(min-width:861px)';
/** The panel sits 8px below its button (see .filterpop) and keeps the page's 24px bottom margin. */
const GAP_BELOW_BUTTON = 8;
const BOTTOM_MARGIN = 24;
const MIN_HEIGHT = 320;

/**
 * On desktop, stretches a dropdown panel from under its button to the bottom of the window.
 * Measured from the button, which doesn't move while the panel animates in.
 */
export function useFitToWindow(open: boolean, panelId: string, buttonId: string) {
  useLayoutEffect(() => {
    const panel = document.getElementById(panelId);
    const button = document.getElementById(buttonId);
    if (!panel || !button) return;
    const fit = () => {
      if (!open || !matchMedia(DESKTOP).matches) {
        panel.style.height = '';
        panel.style.maxHeight = '';
        return;
      }
      const top = button.getBoundingClientRect().bottom + GAP_BELOW_BUTTON;
      panel.style.maxHeight = 'none';
      panel.style.height = `${Math.max(MIN_HEIGHT, innerHeight - top - BOTTOM_MARGIN)}px`;
    };
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [open, panelId, buttonId]);
}
