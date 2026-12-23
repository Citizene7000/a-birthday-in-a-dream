import { motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BirthdayCake, CANDLES } from '../components/BirthdayCake';
import { Confetti } from '../components/Confetti';
import { uiText } from '../config/uiText';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { SoundEffectsApi } from '../hooks/useSoundEffects';
import type { BirthdayConfig } from '../types/birthday';
import { splitGraphemes } from '../utils/graphemes';
import { between, makeItems } from '../utils/random';

export const AFTER_WISH_MS = 7000;
export const WITHOUT_CAKE_MS = 9000;

/** The headline rises letter by letter, keeping each word unbroken. */
function Headline({ text }: { text: string }) {
  let index = 0;
  return (
    <h1 className="headline" aria-label={text} tabIndex={-1}>
      {text.split(/\s+/).map((word, wordIndex) => (
        <span key={wordIndex} aria-hidden="true">
          {wordIndex > 0 && ' '}
          <span className="headline-word">
            {splitGraphemes(word).map((character) => (
              <span key={index} className="headline-letter" style={{ animationDelay: `${0.25 + index++ * 0.06}s` }}>
                {character}
              </span>
            ))}
          </span>
        </span>
      ))}
    </h1>
  );
}

function WishLights() {
  const [lights] = useState(() =>
    makeItems(26, () => ({ x: between(20, 80), delay: between(0, 1.4), size: between(4, 10) })),
  );
  return (
    <span className="wish-lights" aria-hidden="true">
      {lights.map((light, i) => (
        <span key={i} style={{ left: `${light.x}%`, width: light.size, height: light.size, animationDelay: `${light.delay}s` }} />
      ))}
    </span>
  );
}

export function CelebrationScene({
  config,
  play,
  onComplete,
}: {
  config: BirthdayConfig;
  play: SoundEffectsApi['play'];
  onComplete: () => void;
}) {
  const { effects, message, recipient } = config;
  const reduced = useReducedMotion();
  const [lit, setLit] = useState<boolean[]>(() => CANDLES.map(() => true));
  const blowTimers = useRef<number[]>([]);
  const scene = useRef<HTMLElement>(null);
  const finalButton = useRef<HTMLButtonElement>(null);

  const wished = effects.birthdayCake && lit.every((flame) => !flame);
  const canContinue = wished || !effects.birthdayCake;

  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  const extinguish = useCallback((index: number) => {
    setLit((current) => (current[index] ? current.map((flame, i) => (i === index ? false : flame)) : current));
  }, []);

  const blowAll = () => {
    if (blowTimers.current.length > 0) return;
    blowTimers.current = CANDLES.map((_, index) => window.setTimeout(() => extinguish(index), index * 170));
  };

  useEffect(() => () => blowTimers.current.forEach(window.clearTimeout), []);

  // Sound follows the candles' actual state, not the click: it plays only when a flame really goes
  // out (so a second click, a re-render or a swipe over dark candles stays silent), and the sparkle
  // follows once the last one is out. A swipe or the button puts several flames out within a
  // moment; the sound engine lets one "blow" ring out rather than stacking five.
  const litCount = lit.filter(Boolean).length;
  const previousLit = useRef(litCount);
  useEffect(() => {
    const before = previousLit.current;
    previousLit.current = litCount;
    if (litCount >= before) return;
    play('candleBlow');
    if (litCount === 0) play('magicalChime', { delay: 0.45 });
  }, [litCount, play]);

  useEffect(() => {
    scene.current?.querySelector<HTMLElement>('.headline')?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (wished) finalButton.current?.focus({ preventScroll: true });
    if (!canContinue || reduced) return;
    const timer = window.setTimeout(() => completeRef.current(), wished ? AFTER_WISH_MS : WITHOUT_CAKE_MS);
    return () => window.clearTimeout(timer);
  }, [canContinue, wished, reduced]);

  return (
    <motion.section
      ref={scene}
      className="scene celebration-scene"
      data-testid="celebration-scene"
      data-wished={wished}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, pointerEvents: 'none' }}
      transition={{ duration: 1.1 }}
    >
      <div className="celebration-glow" aria-hidden="true" />
      {effects.confetti && !reduced && <Confetti />}
      {effects.confetti && !reduced && wished && <Confetti key="after-wish" count={45} />}

      <div className="scene-inner">
        <header className="celebration-heading">
          <Headline text={message.title} />
          {recipient.nickname && <p>{recipient.nickname}</p>}
        </header>

        {effects.birthdayCake && (
          <motion.div
            className="cake-wrap"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 1 }}
          >
            <BirthdayCake lit={lit} onExtinguish={extinguish} />
            {wished && <WishLights />}
          </motion.div>
        )}

        <div className="celebration-actions" aria-live="polite">
          {effects.birthdayCake && !wished && (
            <>
              <button type="button" className="button button-primary" onClick={blowAll}>
                {uiText.blowCandles}
              </button>
              <p>{uiText.blowHint}</p>
            </>
          )}
          {canContinue && (
            <>
              {wished && <p className="wish-made">{uiText.wishMade}</p>}
              <button ref={finalButton} type="button" className="button button-quiet" onClick={onComplete}>
                {uiText.toFinale}
              </button>
            </>
          )}
        </div>
      </div>
    </motion.section>
  );
}
