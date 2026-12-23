import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { START, config } from '../test/fixtures';
import { UNLOCK_KEY, useBirthdayStatus } from './useBirthdayStatus';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const at = (ms: number) => vi.setSystemTime(ms);
const phaseOf = (cfg = config()) => renderHook(() => useBirthdayStatus(cfg));

describe('useBirthdayStatus', () => {
  it('shows the countdown before the birthday', () => {
    at(START - 1000);
    expect(phaseOf().result.current.phase).toBe('countdown');
    at(START - 1);
    expect(phaseOf().result.current.phase).toBe('countdown');
  });

  it('shows the birthday at exactly 00:00 in the configured zone', () => {
    at(START);
    expect(phaseOf().result.current.phase).toBe('birthday');
  });

  it('shows the birthday one day, one month and one year later: never the countdown', () => {
    for (const later of [START + 86_400_000, START + 31 * 86_400_000, START + 366 * 86_400_000]) {
      window.localStorage.clear();
      at(later);
      expect(phaseOf().result.current.phase).toBe('birthday');
    }
  });

  it('switches by itself when the birthday arrives, without a reload', () => {
    at(START - 2500);
    const { result } = phaseOf();
    expect(result.current.phase).toBe('countdown');
    act(() => void vi.advanceTimersByTime(2000));
    expect(result.current.phase).toBe('countdown');
    act(() => void vi.advanceTimersByTime(600));
    expect(result.current.phase).toBe('birthday');
  });

  it('catches up when a sleeping device wakes after midnight', () => {
    at(START - 3_600_000);
    const { result } = phaseOf();
    // The clock jumps while timers are frozen, as on a locked phone.
    at(START + 60_000);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(result.current.phase).toBe('birthday');
  });

  it('remembers the birthday has begun, even if the device clock is later set back', () => {
    at(START + 1000);
    phaseOf();
    expect(window.localStorage.getItem(UNLOCK_KEY)).toBe('2027-01-15|Asia/Ho_Chi_Minh');

    at(START - 30 * 86_400_000); // clock now says a month before
    expect(phaseOf().result.current.phase).toBe('birthday');
  });

  it('never returns to the countdown while open, even if the clock moves back', () => {
    at(START + 1000);
    const { result } = phaseOf();
    at(START - 86_400_000);
    act(() => void window.dispatchEvent(new Event('focus')));
    act(() => void vi.advanceTimersByTime(60_000));
    expect(result.current.phase).toBe('birthday');
  });

  it('starts afresh when the owner changes the date in birthday.json', () => {
    at(START + 1000);
    phaseOf();
    const later = config();
    later.birthday.date = '2027-06-01';
    expect(phaseOf(later).result.current.phase).toBe('countdown');
    const otherZone = config();
    otherZone.birthday.timezone = 'America/Los_Angeles';
    expect(phaseOf(otherZone).result.current.phase).toBe('countdown'); // midnight in LA is later
  });

  it('skips the countdown scene when it is switched off', () => {
    at(START - 86_400_000);
    const cfg = config();
    cfg.countdown.enabled = false;
    expect(phaseOf(cfg).result.current.phase).toBe('birthday');
  });

  it('is unaffected by the visitor’s own time zone', () => {
    // The same instant gives the same answer whatever the browser thinks the local date is.
    at(Date.parse('2027-01-14T16:59:59Z'));
    expect(phaseOf().result.current.phase).toBe('countdown');
    window.localStorage.clear();
    at(Date.parse('2027-01-14T17:00:00Z'));
    expect(phaseOf().result.current.phase).toBe('birthday');
  });

  it('works when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    at(START + 5000);
    expect(phaseOf().result.current.phase).toBe('birthday');
    at(START - 5000);
    expect(phaseOf().result.current.phase).toBe('countdown');
  });

  it('cleans up its timer and listeners on unmount', () => {
    at(START - 60_000);
    const { unmount } = phaseOf();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
