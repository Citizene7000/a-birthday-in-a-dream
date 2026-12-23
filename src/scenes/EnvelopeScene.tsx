import { animate, motion, useAnimate, useMotionValue } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Envelope } from '../components/Envelope';
import { ease } from '../config/designTokens';
import { uiText } from '../config/uiText';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { ExperienceStatus } from '../state/experienceMachine';

interface EnvelopeSceneProps {
  status: ExperienceStatus;
  /** True after a replay, so keyboard focus returns to the envelope. */
  focusOnMount: boolean;
  onOpen: () => void;
  onFlapOpened: () => void;
  /** The letter is about to slide up out of the envelope. */
  onLetterRise: () => void;
  /** The letter is clear of the envelope; here is where it sits on screen. */
  onLetterOut: (rect: DOMRect) => void;
  /** Set once the reading letter has taken over from the small one. */
  letterHandedOver: boolean;
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export function EnvelopeScene({
  status,
  focusOnMount,
  onOpen,
  onFlapOpened,
  onLetterRise,
  onLetterOut,
  letterHandedOver,
}: EnvelopeSceneProps) {
  const opening = status !== 'CLOSED';
  const reduced = useReducedMotion();
  const flapAngle = useMotionValue(0);
  const [scope, run] = useAnimate<HTMLElement>();
  const letterRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [sealBroken, setSealBroken] = useState(false);

  // Callbacks are read through a ref so a parent re-render never restarts the sequence.
  const callbacks = useRef({ onFlapOpened, onLetterRise, onLetterOut });
  callbacks.current = { onFlapOpened, onLetterRise, onLetterOut };

  useEffect(() => {
    if (focusOnMount) buttonRef.current?.focus({ preventScroll: true });
  }, [focusOnMount]);

  // The whole opening is one ordered script, so no two steps can overlap.
  useEffect(() => {
    if (!opening) return;
    let cancelled = false;
    let flap: ReturnType<typeof animate> | undefined;

    const sequence = async () => {
      // 1. the envelope begins to glow
      await run('[data-part="glow"]', { opacity: 1, scale: 1.08 }, { duration: reduced ? 0.2 : 0.7 });
      if (cancelled) return;

      // 2. the wax seal dissolves into particles
      if (!reduced) setSealBroken(true);
      await run(
        '[data-part="seal"]',
        { opacity: 0, scale: reduced ? 1 : 1.35, filter: reduced ? 'blur(0px)' : 'blur(7px)' },
        { duration: reduced ? 0.2 : 0.75 },
      );
      if (cancelled) return;

      // 3. the flap opens in 3D, which 4. reveals the letter
      flap = animate(flapAngle, 180, { duration: reduced ? 0.01 : 1.15, ease: ease.flap });
      await flap;
      if (cancelled) return;
      callbacks.current.onFlapOpened();
      await wait(reduced ? 100 : 350);
      if (cancelled) return;

      // 5 & 6. the letter slides up and out while the envelope sinks to make room
      callbacks.current.onLetterRise();
      if (!reduced) {
        await Promise.all([
          run('[data-part="letter"]', { y: '-112%' }, { duration: 1.7, ease: ease.soft }),
          run('[data-part="stage"]', { y: '34%' }, { duration: 1.7, ease: ease.soft }),
        ]);
        if (cancelled) return;
      }

      // 7. hand over to the reading letter, which settles into place
      const rect = letterRef.current?.getBoundingClientRect();
      if (!rect) return;
      callbacks.current.onLetterOut(rect);
    };

    void sequence();
    return () => {
      cancelled = true;
      flap?.stop();
    };
  }, [opening, reduced, run, flapAngle]);

  return (
    <motion.section
      ref={scope}
      className="scene envelope-scene"
      data-testid="envelope-scene"
      aria-labelledby="envelope-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, pointerEvents: 'none' }}
      transition={{ duration: 0.9 }}
    >
      <motion.h1
        id="envelope-title"
        className="envelope-title"
        animate={{ opacity: opening ? 0 : 1, y: opening ? -16 : 0 }}
        transition={{ duration: 0.6 }}
      >
        {uiText.envelopeHeading}
      </motion.h1>

      <motion.div
        className="env-wrap"
        initial={{ y: 40, scale: 0.94 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ duration: 1.2, ease: ease.soft }}
      >
        <motion.div animate={{ opacity: letterHandedOver ? 0 : 1, y: letterHandedOver ? 90 : 0 }} transition={{ duration: 0.7 }}>
          <div data-part="stage">
            <Envelope
              closed={!opening}
              sealBroken={sealBroken}
              flapAngle={flapAngle}
              letterHandedOver={letterHandedOver}
              letterRef={letterRef}
              buttonRef={buttonRef}
              onOpen={onOpen}
            />
          </div>
        </motion.div>
      </motion.div>

      <motion.p className="envelope-hint" animate={{ opacity: opening ? 0 : 1 }} transition={{ duration: 0.4 }}>
        {uiText.envelopeHint}
      </motion.p>
    </motion.section>
  );
}
