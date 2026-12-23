import type { CSSProperties } from 'react';
import { useMemo } from 'react';
import { particleLimits } from '../config/designTokens';
import { between, makeItems, scaledCount } from '../utils/random';

export function CloudShape({ className, fill = '#fff' }: { className?: string; fill?: string }) {
  return (
    <svg viewBox="0 0 200 90" className={className} aria-hidden="true" focusable="false">
      <path
        fill={fill}
        d="M30 80C13 80 4 70 4 59c0-12 11-21 24-19 1-14 13-24 28-22C63 7 77 2 91 5c14 3 24 13 26 25 6-5 15-7 24-4 11 3 18 12 18 22 2-1 5-1 8-1 16 0 29 7 29 17s-11 16-26 16Z"
      />
    </svg>
  );
}

export function FloatingClouds() {
  const clouds = useMemo(
    () =>
      makeItems(scaledCount(particleLimits.clouds), (index) => ({
        top: 4 + ((index * 17) % 62) + between(-3, 3),
        width: between(150, 300),
        opacity: between(0.35, 0.7),
        duration: between(110, 190),
        // Negative delays spread the clouds across the sky from the first frame.
        delay: -((index + between(0.1, 0.9)) / particleLimits.clouds) * 150,
        rest: between(-5, 85),
        fill: index % 2 ? '#FBE3EF' : '#FFFFFF',
      })),
    [],
  );

  return (
    <div className="deco-layer" aria-hidden="true">
      {clouds.map((cloud, index) => (
        <span
          key={index}
          className="cloud"
          style={
            {
              top: `${cloud.top}%`,
              width: cloud.width,
              opacity: cloud.opacity,
              animationDuration: `${cloud.duration}s`,
              animationDelay: `${cloud.delay}s`,
              '--rest': `${cloud.rest}vw`,
            } as CSSProperties
          }
        >
          <CloudShape fill={cloud.fill} />
        </span>
      ))}
    </div>
  );
}
