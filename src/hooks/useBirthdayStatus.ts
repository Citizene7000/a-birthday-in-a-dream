import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BirthdayConfig } from '../types/birthday';
import { getBirthdayStart, hasBirthdayStarted } from '../utils/dateUtils';
import { readStorage, writeStorage } from '../utils/storage';

export const UNLOCK_KEY = 'abiad:unlocked';
const MAX_TIMEOUT = 2_147_483_647;

export type BirthdayPhase = 'countdown' | 'birthday';

/**
 * Decides which experience to show.
 *
 * Once the birthday has been reached, that fact is remembered for this exact
 * date + time zone, so a device clock moved backwards cannot bring the
 * countdown back. Editing either value in birthday.json starts afresh.
 */
export function useBirthdayStatus(config: BirthdayConfig): {
  phase: BirthdayPhase;
  startMs: number;
  reevaluate: () => void;
} {
  const { date, timezone } = config.birthday;
  const startMs = useMemo(() => getBirthdayStart(date, timezone), [date, timezone]);
  const unlockValue = `${date}|${timezone}`;

  const isReached = useCallback(
    () => readStorage(UNLOCK_KEY) === unlockValue || hasBirthdayStarted(startMs, Date.now()),
    [startMs, unlockValue],
  );

  const [reached, setReached] = useState(isReached);

  // A one-way switch: it can turn on, never off.
  const reevaluate = useCallback(() => {
    if (isReached()) setReached(true);
  }, [isReached]);

  useEffect(() => {
    if (reached) {
      if (hasBirthdayStarted(startMs, Date.now())) writeStorage(UNLOCK_KEY, unlockValue);
      return;
    }
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      const wait = Math.min(Math.max(startMs - Date.now(), 0) + 5, MAX_TIMEOUT);
      timer = window.setTimeout(() => {
        reevaluate();
        schedule();
      }, wait);
    };
    // Timers stall while a phone sleeps, so check again when the page returns.
    const onReturn = () => {
      reevaluate();
      schedule();
    };
    schedule();
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    window.addEventListener('pageshow', onReturn);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
      window.removeEventListener('pageshow', onReturn);
    };
  }, [reached, reevaluate, startMs, unlockValue]);

  const showBirthday = reached || !config.countdown.enabled;
  return { phase: showBirthday ? 'birthday' : 'countdown', startMs, reevaluate };
}
