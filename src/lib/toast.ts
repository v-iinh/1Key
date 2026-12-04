import { createStore } from './createStore';

/** The short message at the bottom of the screen. */
export interface ToastState {
  message: string;
  visible: boolean;
}

export const toastStore = createStore<ToastState>({ message: '', visible: false });

const TOAST_MS = 2600;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

export function toast(message: string): void {
  toastStore.set({ message, visible: true });
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => toastStore.set(state => ({ ...state, visible: false })), TOAST_MS);
}
