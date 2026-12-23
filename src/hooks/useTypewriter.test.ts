import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TYPING, useTypewriter } from './useTypewriter';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const texts = ['Happy', 'Chúc mừng', 'Mong cậu vui vẻ, hạnh phúc.'];

/** Moves time forward in small steps, letting React re-render (and schedule the next key) between each. */
function tick(ms: number, step = 20) {
  for (let elapsed = 0; elapsed < ms; elapsed += step) act(() => void vi.advanceTimersByTime(step));
}

describe('useTypewriter', () => {
  it('does nothing until it is activated', () => {
    const { result } = renderHook(() => useTypewriter(texts, false));
    tick(5000);
    expect(result.current.segment).toBe(0);
    expect(result.current.count).toBe(0);
  });

  it('types the segments one after another, a character at a time', () => {
    const { result } = renderHook(() => useTypewriter(texts, true));
    tick(TYPING.perCharacter * 3 + 10);
    expect(result.current.segment).toBe(0);
    expect(result.current.count).toBeGreaterThan(0);
    expect(result.current.count).toBeLessThan(5);

    tick(TYPING.perCharacter * 5 + TYPING.segmentPause + 400);
    expect(result.current.segment).toBeGreaterThanOrEqual(1);
    expect(result.current.done).toBe(false);
  });

  it('finishes by itself and never reports more characters than exist', () => {
    const { result } = renderHook(() => useTypewriter(texts, true));
    tick(60_000);
    expect(result.current.done).toBe(true);
    expect(result.current.skipped).toBe(false);
    expect(result.current.segment).toBe(texts.length);
  });

  it('splits Vietnamese into whole letters', () => {
    const { result } = renderHook(() => useTypewriter(['cậu'], true));
    expect(result.current.segments[0]).toEqual(['c', 'ậ', 'u']);
  });

  it('skip completes everything immediately and stops the timer', () => {
    const { result } = renderHook(() => useTypewriter(texts, true));
    tick(200);
    act(() => result.current.skip());
    expect(result.current.done).toBe(true);
    expect(result.current.skipped).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps even a long letter near the time cap, and a short one comfortably quick', () => {
    const letter = (paragraphs: number, length: number) => [
      'Happy Birthday!',
      'Chúc mừng sinh nhật!',
      ...Array.from({ length: paragraphs }, () =>
        'Một đoạn văn, rất dài. '.repeat(Math.ceil(length / 23)).slice(0, length),
      ),
      'May all your dreams find their way to you.',
      'With love',
    ];
    const timeToFinish = (texts: string[]) => {
      const { result, unmount } = renderHook(() => useTypewriter(texts, true));
      let elapsed = 0;
      // 4 ms is the shortest delay a browser gives a repeating timer.
      for (; elapsed < 60_000 && !result.current.done; elapsed += 4) act(() => void vi.advanceTimersByTime(4));
      unmount();
      return elapsed;
    };

    expect(timeToFinish(letter(1, 90))).toBeLessThan(12_000); // about 180 characters
    expect(timeToFinish(letter(3, 220))).toBeLessThan(TYPING.maxTotal + 1000); // about 750
    expect(timeToFinish(letter(5, 280))).toBeLessThan(TYPING.maxTotal + 1000); // about 1,500
  });

  it('leaves no timer behind when unmounted mid-typing', () => {
    const { unmount } = renderHook(() => useTypewriter(texts, true));
    tick(300);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not restart when given a new array with the same text', () => {
    const { result, rerender } = renderHook(({ list }) => useTypewriter(list, true), { initialProps: { list: [...texts] } });
    tick(400);
    const before = { segment: result.current.segment, count: result.current.count };
    rerender({ list: [...texts] });
    expect({ segment: result.current.segment, count: result.current.count }).toEqual(before);
  });
});
