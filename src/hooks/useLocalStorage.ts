import { useCallback, useState } from 'react';

/** A string preference kept in localStorage (falls back to memory if storage is blocked). */
export function useLocalStorage<T extends string>(key: string, initial: T, parse: (stored: string | null) => T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return parse(localStorage.getItem(key));
    } catch {
      return initial;
    }
  });
  const update = useCallback((next: T) => {
    setValue(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      /* not persisted, still applied */
    }
  }, [key]);
  return [value, update] as const;
}
