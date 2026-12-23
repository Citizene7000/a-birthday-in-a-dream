import { animate, motion } from 'framer-motion';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BirthdayLetter, useLetterParts } from '../components/BirthdayLetter';
import { ease } from '../config/designTokens';
import { uiText } from '../config/uiText';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useTypewriter } from '../hooks/useTypewriter';
import type { BirthdayConfig } from '../types/birthday';

export const READING_PAUSE_MS = 8000;

interface LetterSceneProps {
  message: BirthdayConfig['message'];
  /** Where the small letter was when it left the envelope. */
  origin: DOMRect | null;
  /** True once the paper has settled; typing starts then. */
  writing: boolean;
  onSettled: () => void;
  onFinished: () => void;
}

export function LetterScene({ message, origin, writing, onSettled, onFinished }: LetterSceneProps) {
  const reduced = useReducedMotion();
  const parts = useLetterParts(message);
  const typing = useTypewriter(
    parts.map((part) => part.text),
    writing,
  );
  const scroller = useRef<HTMLElement>(null);
  const paper = useRef<HTMLElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const [touched, setTouched] = useState(false);

  const settledRef = useRef(onSettled);
  settledRef.current = onSettled;
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  // Step 7: the paper grows from where it left the envelope into its reading place.
  useLayoutEffect(() => {
    const element = paper.current;
    if (!element) return;
    let cancelled = false;
    // Measure the resting place, not wherever an earlier run left the paper.
    element.style.transform = '';
    element.style.clipPath = '';
    const target = element.getBoundingClientRect();
    const from = { opacity: 0, x: 0, y: 40, scale: 0.96, unfolded: 1 };
    if (origin && !reduced && target.width > 0 && origin.width > 0) {
      const scale = origin.width / target.width;
      from.opacity = 1;
      from.x = origin.left + origin.width / 2 - (target.left + target.width / 2);
      from.y = origin.top - target.top;
      from.scale = scale;
      // Only as much paper shows as the folded letter had; the rest unfolds.
      from.unfolded = Math.min(1, origin.height / (target.height * scale));
    }
    const draw = (t: number) => {
      const mix = (a: number, b: number) => a + (b - a) * t;
      element.style.transformOrigin = '50% 0';
      element.style.opacity = String(mix(from.opacity, 1));
      element.style.transform = `translate(${mix(from.x, 0)}px, ${mix(from.y, 0)}px) scale(${mix(from.scale, 1)})`;
      const hidden = (1 - mix(from.unfolded, 1)) * 100;
      // Negative insets keep the drop shadow from being clipped away.
      element.style.clipPath = t < 1 ? `inset(-12% -12% ${hidden > 0.1 ? `${hidden}%` : '-12%'} -12%)` : '';
    };
    draw(0);
    const controls = animate(0, 1, {
      duration: reduced ? 0.25 : 1.25,
      ease: ease.soft,
      onUpdate: draw,
      onComplete: () => {
        if (cancelled) return;
        draw(1);
        element.style.transform = '';
        settledRef.current();
      },
    });
    return () => {
      cancelled = true;
      controls.stop();
    };
  }, [origin, reduced]);

  // Keep the pen in view on small screens, unless the reader has taken over.
  useEffect(() => {
    if (!writing || typing.done || touched) return;
    const container = scroller.current;
    const cursor = container?.querySelector('.type-cursor');
    if (!container || !cursor) return;
    const overflow = cursor.getBoundingClientRect().bottom - (window.innerHeight - 130);
    if (overflow > 0) container.scrollBy?.({ top: overflow + 40, behavior: reduced ? 'auto' : 'smooth' });
  }, [writing, typing.done, typing.segment, typing.count, touched, reduced]);

  // Move on by itself only if the letter was typed out and left alone.
  const autoContinue = typing.done && !typing.skipped && !touched && !reduced;
  useEffect(() => {
    if (!autoContinue) return;
    const timer = window.setTimeout(() => finishedRef.current(), READING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [autoContinue]);

  // The skip button disappears when used; keep keyboard focus on its replacement.
  useEffect(() => {
    if (typing.done) continueButton.current?.focus({ preventScroll: true });
  }, [typing.done]);

  const takeOver = useCallback(() => setTouched(true), []);

  return (
    <motion.section
      className="scene letter-scene"
      data-testid="letter-scene"
      aria-label={message.title}
      exit={{ opacity: 0, y: -30, pointerEvents: 'none' }}
      transition={{ duration: 0.9 }}
    >
      <section
        ref={scroller}
        className="letter-scroll"
        tabIndex={0}
        aria-label={message.title}
        onWheel={takeOver}
        onTouchStart={takeOver}
        onPointerDown={takeOver}
        onKeyDown={takeOver}
      >
        <div className="letter-center">
          <BirthdayLetter parts={parts} typing={typing} writing={writing} paperRef={paper} />
        </div>
      </section>

      <motion.div
        className="action-bar"
        initial={{ opacity: 0 }}
        animate={{ opacity: writing ? 1 : 0 }}
        style={{ pointerEvents: writing ? 'auto' : 'none' }}
      >
        {typing.done ? (
          <button ref={continueButton} type="button" className="button button-primary" onClick={onFinished}>
            {autoContinue && (
              <span className="button-timer" style={{ animationDuration: `${READING_PAUSE_MS}ms` }} />
            )}
            <span>{uiText.toCelebration}</span>
          </button>
        ) : (
          <button type="button" className="button button-quiet" onClick={typing.skip} disabled={!writing}>
            {uiText.skipTyping}
          </button>
        )}
      </motion.div>
    </motion.section>
  );
}
