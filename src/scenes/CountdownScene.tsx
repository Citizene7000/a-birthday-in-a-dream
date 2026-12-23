import { motion } from 'framer-motion';
import { CountdownClock } from '../components/CountdownClock';
import type { BirthdayConfig } from '../types/birthday';

export function CountdownScene({
  config,
  target,
  onComplete,
}: {
  config: BirthdayConfig;
  target: number;
  onComplete: () => void;
}) {
  return (
    <motion.section
      className="scene countdown-scene"
      data-testid="countdown-scene"
      aria-labelledby="countdown-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.12, pointerEvents: 'none' }}
      transition={{ duration: 1.3, ease: 'easeInOut' }}
    >
      <div className="scene-inner">
        <header className="countdown-heading">
          <h1 id="countdown-title">{config.countdown.title}</h1>
          <p>{config.countdown.subtitle}</p>
        </header>
        <CountdownClock target={target} onComplete={onComplete} />
      </div>
    </motion.section>
  );
}
