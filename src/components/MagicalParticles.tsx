import { useMemo } from 'react';
import { particleLimits } from '../config/designTokens';
import { between, makeItems, scaledCount } from '../utils/random';

export function MagicalParticles() {
  const motes = useMemo(
    () =>
      makeItems(scaledCount(particleLimits.motes), () => ({
        left: between(2, 98),
        top: between(10, 95),
        size: between(3, 9),
        duration: between(7, 15),
        delay: -between(0, 15),
      })),
    [],
  );

  return (
    <div className="deco-layer" aria-hidden="true">
      {motes.map((mote, index) => (
        <span
          key={index}
          className="mote"
          style={{
            left: `${mote.left}%`,
            top: `${mote.top}%`,
            width: mote.size,
            height: mote.size,
            animationDuration: `${mote.duration}s`,
            animationDelay: `${mote.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
