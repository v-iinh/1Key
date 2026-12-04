import { useEffect } from 'react';

/** Toggles a class on <body> (the stylesheet uses `selecting` and `tool-open`). */
export function useBodyClass(name: string, on: boolean) {
  useEffect(() => {
    document.body.classList.toggle(name, on);
    return () => document.body.classList.remove(name);
  }, [name, on]);
}
