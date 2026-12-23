import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { splitGraphemes } from '../utils/graphemes';

export const TYPING = {
  perCharacter: 34,
  sentencePause: 230,
  clausePause: 110,
  segmentPause: 420,
  /** Long letters type faster so nobody waits longer than about this. */
  maxTotal: 18_000,
} as const;

function pauseAfter(character: string): number {
  if (/[.!?…]/.test(character)) return TYPING.sentencePause;
  if (/[,;:]/.test(character)) return TYPING.clausePause;
  return 0;
}

export interface TypewriterState {
  segments: string[][];
  /** Index of the segment being typed. Equals segments.length when finished. */
  segment: number;
  /** Characters revealed in the current segment. */
  count: number;
  done: boolean;
  /** True when the reader pressed "skip". */
  skipped: boolean;
  skip: () => void;
}

export function useTypewriter(texts: readonly string[], active: boolean): TypewriterState {
  const key = texts.join('\u0000');
  // `key` captures the content, so a fresh array with equal text does not restart typing.
  const segments = useMemo(() => key.split('\u0000').map(splitGraphemes), [key]);

  const speed = useMemo(() => {
    const total = segments.reduce(
      (sum, chars) =>
        sum + TYPING.segmentPause + chars.reduce((s, c) => s + TYPING.perCharacter + pauseAfter(c), 0),
      0,
    );
    return Math.min(1, TYPING.maxTotal / total);
  }, [segments]);

  const [position, setPosition] = useState({ segment: 0, count: 0 });
  const [skipped, setSkipped] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const done = position.segment >= segments.length;

  useEffect(() => {
    if (!active || done) return;
    const chars = segments[position.segment] ?? [];
    const atEnd = position.count >= chars.length;
    const previous = chars[position.count - 1] ?? '';
    const delay = atEnd
      ? TYPING.segmentPause
      : position.count === 0
        ? TYPING.perCharacter
        : TYPING.perCharacter + pauseAfter(previous);

    timer.current = window.setTimeout(() => {
      setPosition((current) =>
        atEnd
          ? { segment: current.segment + 1, count: 0 }
          : { segment: current.segment, count: current.count + 1 },
      );
    }, delay * speed);

    return () => window.clearTimeout(timer.current);
  }, [active, done, position, segments, speed]);

  const skip = useCallback(() => {
    window.clearTimeout(timer.current);
    setSkipped(true);
    setPosition({ segment: segments.length, count: 0 });
  }, [segments.length]);

  return { segments, segment: position.segment, count: position.count, done, skipped, skip };
}
