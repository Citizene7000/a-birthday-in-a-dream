import { useEffect, useRef, useState } from 'react';
import { secondsUntil, splitDuration, type Duration } from '../utils/dateUtils';

/**
 * Time left until `targetMs`. Each tick is measured against the real clock
 * (never by subtracting one), so it cannot drift.
 */
export function useCountdown(targetMs: number, onComplete: () => void): Duration {
  const [total, setTotal] = useState(() => secondsUntil(targetMs, Date.now()));
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  useEffect(() => {
    let timer = 0;
    const tick = () => {
      window.clearTimeout(timer);
      const remaining = targetMs - Date.now();
      setTotal(secondsUntil(targetMs, Date.now()));
      if (remaining <= 0) {
        completeRef.current();
        return;
      }
      // Wake just after the next whole second boundary of the remaining time.
      timer = window.setTimeout(tick, (remaining % 1000 || 1000) + 5);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [targetMs]);

  return splitDuration(total);
}
