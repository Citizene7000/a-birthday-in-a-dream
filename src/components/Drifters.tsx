/**
 * The shared engine behind falling petals, drifting flowers and rising hearts.
 * The outer span travels, the inner span sways, so the two never fight over `transform`.
 */
import type { CSSProperties, ReactNode } from 'react';
import { useMemo } from 'react';
import { between, makeItems, scaledCount } from '../utils/random';

interface DriftersProps {
  count: number;
  direction: 'fall' | 'rise';
  size: [number, number];
  seconds: [number, number];
  opacity: [number, number];
  render: (index: number) => ReactNode;
}

export function Drifters({ count, direction, size, seconds, opacity, render }: DriftersProps) {
  const items = useMemo(
    () => {
      const total = scaledCount(count);
      return makeItems(total, (index) => {
        const duration = between(...seconds);
        // Stratified positions: random, but never all bunched on one side.
        const left = ((index + between(0, 1)) / total) * 100;
        return {
          left,
          // Where the item rests when motion is reduced: toward the edges, away from text.
          restTop: between(6, 90),
          restLeft: index % 2 ? between(1, 10) : between(88, 95),
          size: between(...size),
          opacity: between(...opacity),
          duration,
          delay: -between(0, duration),
          drift: between(-9, 9),
          spin: between(-220, 220),
          sway: between(3, 7),
        };
      });
    },
    // Positions are chosen once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [count],
  );

  return (
    <div className="deco-layer" aria-hidden="true">
      {items.map((item, index) => (
        <span
          key={index}
          className={`drifter drifter-${direction}`}
          style={
            {
              left: `${item.left}%`,
              width: item.size,
              opacity: item.opacity,
              animationDuration: `${item.duration}s`,
              animationDelay: `${item.delay}s`,
              '--drift': `${item.drift}vw`,
              '--spin': `${item.spin}deg`,
              '--rest-top': `${item.restTop}%`,
              '--rest-left': `${item.restLeft}%`,
            } as CSSProperties
          }
        >
          <span className="sway" style={{ animationDuration: `${item.sway}s` }}>
            {render(index)}
          </span>
        </span>
      ))}
    </div>
  );
}
