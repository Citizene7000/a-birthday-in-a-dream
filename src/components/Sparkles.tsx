import { useMemo } from 'react';
import { colors, particleLimits } from '../config/designTokens';
import { between, makeItems, scaledCount } from '../utils/random';
import { Star } from './Artwork';

export function Sparkles({ count = particleLimits.sparkles }: { count?: number }) {
  const stars = useMemo(
    () =>
      makeItems(scaledCount(count), (index) => ({
        left: between(2, 98),
        top: between(2, 78),
        size: index % 6 === 0 ? between(13, 20) : between(5, 11),
        duration: between(2.6, 6),
        delay: -between(0, 6),
        color: index % 5 === 0 ? colors.gold : colors.white,
      })),
    [count],
  );

  return (
    <div className="deco-layer" aria-hidden="true">
      {stars.map((star, index) => (
        <span
          key={index}
          className="twinkle"
          style={{
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: star.size,
            animationDuration: `${star.duration}s`,
            animationDelay: `${star.delay}s`,
          }}
        >
          <Star color={star.color} />
        </span>
      ))}
    </div>
  );
}
