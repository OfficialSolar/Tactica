import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Two-tap inline confirmation guard for destructive actions (e.g. Resign, Reset, Clear History).
 * First tap arms confirmation for `timeoutMs`; second tap executes `onConfirm`.
 */
export function useConfirmAction(onConfirm: () => void, timeoutMs = 3000) {
  const [armed, setArmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  const disarm = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setArmed(false);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const trigger = useCallback(() => {
    if (armed) {
      disarm();
      onConfirm();
      return;
    }
    setArmed(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setArmed(false);
    }, timeoutMs);
  }, [armed, disarm, onConfirm, timeoutMs]);

  return { armed, trigger, disarm };
}
