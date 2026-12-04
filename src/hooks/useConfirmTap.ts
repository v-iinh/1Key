import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * "Tap again to confirm" for destructive actions: the first tap arms, a second tap within the timeout runs it.
 */
export function useConfirmTap(timeoutMs = 4000) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const reset = useCallback(() => {
    clearTimeout(timer.current);
    setArmed(false);
  }, []);

  const confirm = useCallback(
    (action: () => void | Promise<void>, { autoReset = true }: { autoReset?: boolean } = {}) => {
      if (!armed) {
        setArmed(true);
        clearTimeout(timer.current);
        if (autoReset) timer.current = setTimeout(() => setArmed(false), timeoutMs);
        return;
      }
      reset();
      void action();
    },
    [armed, reset, timeoutMs],
  );

  return { armed, confirm, reset };
}
