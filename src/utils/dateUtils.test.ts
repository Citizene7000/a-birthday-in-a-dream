import { describe, expect, it } from 'vitest';
import {
  getBirthdayStart,
  hasBirthdayStarted,
  isSupportedTimeZone,
  isValidCalendarDate,
  secondsUntil,
  splitDuration,
} from './dateUtils';

const utc = (iso: string) => Date.parse(iso);

describe('getBirthdayStart', () => {
  it('starts at 00:00 in the configured zone, not in the visitor’s', () => {
    // Midnight 15 Jan in Ho Chi Minh City (UTC+7) is 17:00 UTC on the 14th.
    expect(getBirthdayStart('2027-01-15', 'Asia/Ho_Chi_Minh')).toBe(utc('2027-01-14T17:00:00Z'));
    expect(getBirthdayStart('2027-01-15', 'UTC')).toBe(utc('2027-01-15T00:00:00Z'));
    expect(getBirthdayStart('2027-01-15', 'America/Los_Angeles')).toBe(utc('2027-01-15T08:00:00Z'));
    expect(getBirthdayStart('2027-01-15', 'Pacific/Kiritimati')).toBe(utc('2027-01-14T10:00:00Z'));
  });

  it('follows daylight saving: the same clock midnight lands on different UTC instants', () => {
    expect(getBirthdayStart('2027-03-13', 'America/New_York')).toBe(utc('2027-03-13T05:00:00Z')); // EST
    expect(getBirthdayStart('2027-03-15', 'America/New_York')).toBe(utc('2027-03-15T04:00:00Z')); // EDT
  });

  it('uses the first moment that exists when a DST jump skips midnight', () => {
    // Beirut moves 00:00 -> 01:00 on 2027-03-28, so the day begins at 01:00 local.
    expect(getBirthdayStart('2027-03-28', 'Asia/Beirut')).toBe(utc('2027-03-27T22:00:00Z'));
  });

  it('is exactly one second long at the boundary', () => {
    const start = getBirthdayStart('2027-01-15', 'Asia/Ho_Chi_Minh');
    expect(hasBirthdayStarted(start, start - 1)).toBe(false);
    expect(hasBirthdayStarted(start, start)).toBe(true);
    expect(hasBirthdayStarted(start, start + 1)).toBe(true);
  });

  it('keeps answering "started" months later: there is no next-year rollover', () => {
    const start = getBirthdayStart('2027-01-15', 'Asia/Ho_Chi_Minh');
    for (const iso of ['2027-01-15T00:00:00Z', '2027-01-16T12:00:00Z', '2027-06-01T00:00:00Z', '2028-01-14T00:00:00Z', '2030-01-01T00:00:00Z']) {
      expect(hasBirthdayStarted(start, utc(iso))).toBe(true);
    }
  });

  it('throws for dates that do not exist', () => {
    expect(() => getBirthdayStart('2027-02-30', 'UTC')).toThrow();
  });
});

describe('validators', () => {
  it('accepts real IANA zones and rejects everything else', () => {
    expect(isSupportedTimeZone('Asia/Ho_Chi_Minh')).toBe(true);
    expect(isSupportedTimeZone('UTC')).toBe(true);
    expect(isSupportedTimeZone('Mars/Base')).toBe(false);
    expect(isSupportedTimeZone('')).toBe(false);
    expect(isSupportedTimeZone('+07:00')).toBe(false);
    expect(isSupportedTimeZone('GMT+7')).toBe(false);
  });

  it('accepts only real calendar dates written as YYYY-MM-DD', () => {
    expect(isValidCalendarDate('2027-01-15')).toBe(true);
    expect(isValidCalendarDate('2028-02-29')).toBe(true);
    expect(isValidCalendarDate('2027-02-29')).toBe(false);
    expect(isValidCalendarDate('2027-13-01')).toBe(false);
    expect(isValidCalendarDate('15/01/2027')).toBe(false);
    expect(isValidCalendarDate('2027-1-5')).toBe(false);
    expect(isValidCalendarDate('')).toBe(false);
  });
});

describe('countdown arithmetic', () => {
  it('rounds up, so zero means the moment has arrived', () => {
    expect(secondsUntil(10_000, 9_001)).toBe(1);
    expect(secondsUntil(10_000, 9_999)).toBe(1);
    expect(secondsUntil(10_000, 10_000)).toBe(0);
  });

  it('never goes negative', () => {
    expect(secondsUntil(10_000, 99_999)).toBe(0);
    expect(splitDuration(-5)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });

  it('splits into days, hours, minutes and seconds', () => {
    expect(splitDuration(24 * 86_400 + 17 * 60 + 50)).toEqual({ days: 24, hours: 0, minutes: 17, seconds: 50 });
    expect(splitDuration(86_399)).toEqual({ days: 0, hours: 23, minutes: 59, seconds: 59 });
    expect(splitDuration(0)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});
