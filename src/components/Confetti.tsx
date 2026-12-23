import type { CSSProperties } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { colors, particleLimits } from '../config/designTokens';
import { between, makeItems, scaledCount } from '../utils/random';

const tints = [colors.gold, colors.goldDeep, '#F3E6C4', colors.gold, colors.pink, colors.lavender];
const LIFETIME_MS = 9000;

/** One burst of mostly-gold confetti that removes itself once it has landed. */
export function Confetti({ count = particleLimits.confetti }: { count?: number }) {
  const [alive, setAlive] = useState(true);
  const pieces = useMemo(
    () =>
      makeItems(scaledCount(count), (index) => ({
        left: between(0, 100),
        width: between(5, 9),
        round: index % 4 === 0,
        color: tints[index % tints.length],
        duration: between(4.2, 7),
        delay: between(0, 1.6),
        drift: between(-12, 12),
        spin: between(360, 1080),
      })),
    [count],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => setAlive(false), LIFETIME_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!alive) return null;

  return (
    <div className="deco-layer confetti-layer" aria-hidden="true" data-testid="confetti">
      {pieces.map((piece, index) => (
        <span
          key={index}
          className="confetti"
          style={
            {
              left: `${piece.left}%`,
              width: piece.width,
              height: piece.round ? piece.width : piece.width * 1.7,
              borderRadius: piece.round ? '50%' : 2,
              background: piece.color,
              animationDuration: `${piece.duration}s`,
              animationDelay: `${piece.delay}s`,
              '--drift': `${piece.drift}vw`,
              '--spin': `${piece.spin}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
