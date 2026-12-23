import { motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Heart } from '../components/Artwork';
import { colors } from '../config/designTokens';
import { uiText } from '../config/uiText';
import type { BirthdayConfig } from '../types/birthday';

export function FinalScene({
  message,
  onReplay,
}: {
  message: BirthdayConfig['message'];
  onReplay: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <motion.section
      className="scene final-scene"
      data-testid="final-scene"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, pointerEvents: 'none' }}
      transition={{ duration: 1.6 }}
    >
      <div className="scene-inner">
        <div className="final-card">
          <Heart color={colors.rose} className="final-heart" />
          <h1 ref={heading} tabIndex={-1}>
            {message.finalWish || message.title}
          </h1>
          {message.signature && <p>{message.signature}</p>}
        </div>
        <button type="button" className="button button-quiet" onClick={onReplay}>
          <RotateCcw size={18} aria-hidden="true" />
          <span>{uiText.replay}</span>
        </button>
      </div>
    </motion.section>
  );
}
