import { Temporal } from 'temporal-polyfill';

/**
 * True for IANA zone names the runtime understands. Fixed offsets such as
 * "+07:00" are rejected on purpose: a zone name is the only form that stays
 * correct across daylight-saving changes.
 */
export function isSupportedTimeZone(timeZone: string): boolean {
  if (!timeZone || /^[+-]/.test(timeZone)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** True for a real calendar date written as YYYY-MM-DD (rejects 2027-02-30). */
export function isValidCalendarDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  try {
    Temporal.PlainDate.from(date, { overflow: 'reject' });
    return true;
  } catch {
    return false;
  }
}

/**
 * The instant (epoch milliseconds) the birthday begins: the first moment of
 * that calendar day in the configured zone. Where a daylight-saving jump skips
 * midnight, this is the first time that actually exists on that day.
 * The visitor's own time zone never takes part in the calculation.
 */
export function getBirthdayStart(date: string, timeZone: string): number {
  return Temporal.PlainDate.from(date, { overflow: 'reject' }).toZonedDateTime(timeZone)
    .epochMilliseconds;
}

export function hasBirthdayStarted(startMs: number, nowMs: number): boolean {
  return nowMs >= startMs;
}

/** Whole seconds left, rounded up so "0" appears only once the moment has arrived. */
export function secondsUntil(targetMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

export interface Duration {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function splitDuration(totalSeconds: number): Duration {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return {
    days: Math.floor(safe / 86_400),
    hours: Math.floor((safe % 86_400) / 3600),
    minutes: Math.floor((safe % 3600) / 60),
    seconds: safe % 60,
  };
}
