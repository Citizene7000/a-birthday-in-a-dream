/** Small hand-built SVG shapes shared by the decorations and scenes. */
import { colors } from '../config/designTokens';

export function Heart({ color = colors.pink, className }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 32 29" className={className} aria-hidden="true" focusable="false">
      <path
        fill={color}
        d="M16 28.5C9 22.6 1 16.6 1 9.4 1 4.6 4.6 1 9 1c3 0 5.600 1.700 7 4.300C17.400 2.700 20 1 23 1c4.400 0 8 3.600 8 8.400 0 7.200-8 13.200-15 19.100Z"
      />
    </svg>
  );
}

/** The petals and centre of a five-petal flower, drawn around (0, 0) within a 40-unit square. */
export function FlowerShape({
  color = colors.pink,
  center = colors.gold,
}: {
  color?: string;
  center?: string;
}) {
  return (
    <>
      {[0, 72, 144, 216, 288].map((angle) => (
        <path
          key={angle}
          transform={`rotate(${angle})`}
          fill={color}
          stroke={colors.white}
          strokeWidth="0.8"
          d="M0 0C-10-5-11-17-3.500-18.500Q0-16 3.500-18.500C11-17 10-5 0 0Z"
        />
      ))}
      <circle r="4.200" fill={center} />
      <circle r="1.700" fill={colors.white} opacity="0.85" />
    </>
  );
}

export function Flower({
  color = colors.pink,
  center = colors.gold,
  className,
}: {
  color?: string;
  center?: string;
  className?: string;
}) {
  return (
    <svg viewBox="-20 -20 40 40" className={className} aria-hidden="true" focusable="false">
      <FlowerShape color={color} center={center} />
    </svg>
  );
}

export function Star({ color = colors.white, className }: { color?: string; className?: string }) {
  return (
    <svg viewBox="-12 -12 24 24" className={className} aria-hidden="true" focusable="false">
      <path fill={color} d="M0-12C1.300-3.600 3.600-1.300 12 0 3.600 1.300 1.300 3.600 0 12-1.300 3.600-3.600 1.300-12 0-3.600-1.300-1.300-3.600 0-12Z" />
    </svg>
  );
}

export function Petal({ color = colors.pink, className }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 20 24" className={className} aria-hidden="true" focusable="false">
      <path fill={color} d="M10 23C2 18 0 10 3 4c2-3 5-3 7 0 2-3 5-3 7 0 3 6 1 14-7 19Z" />
      <path fill="none" stroke={colors.white} strokeWidth="0.8" opacity="0.7" d="M10 21C9 15 9 10 10 6" />
    </svg>
  );
}

/** A floral spray used on the corners of the letter paper. Drawn for the top-left corner. */
export function FloralCorner({ className }: { className?: string }) {
  const leaf = 'M0 0C6-7 16-7 22 0 16 7 6 7 0 0Z';
  const bloom = (x: number, y: number, scale: number, fill: string) => (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {[0, 72, 144, 216, 288].map((angle) => (
        <ellipse key={angle} transform={`rotate(${angle})`} cy="-8" rx="6" ry="8.500" fill={fill} stroke="#fff" strokeWidth="1" />
      ))}
      <circle r="4" fill={colors.gold} stroke={colors.goldDeep} strokeWidth="0.8" />
    </g>
  );
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" focusable="false">
      <g fill="none" stroke={colors.goldDeep} strokeWidth="1.200" strokeLinecap="round">
        <path d="M22 26C48 14 76 20 108 8" />
        <path d="M24 28C14 52 22 78 8 108" />
        <path d="M58 17c6 8 14 9 20 6M18 62c8 4 10 11 9 18" />
      </g>
      <g fill="#C9D8C4" opacity="0.9">
        <path transform="translate(44 22) rotate(22)" d={leaf} />
        <path transform="translate(66 14) rotate(-30)" d={leaf} />
        <path transform="translate(22 46) rotate(66)" d={leaf} />
        <path transform="translate(14 66) rotate(118)" d={leaf} />
      </g>
      {bloom(27, 27, 1.15, colors.lavender)}
      {bloom(52, 12, 0.62, colors.pink)}
      {bloom(12, 52, 0.62, colors.pink)}
      <g fill={colors.lavender}>
        <circle cx="90" cy="12" r="2.600" />
        <circle cx="102" cy="16" r="1.800" />
        <circle cx="12" cy="90" r="2.600" />
        <circle cx="17" cy="102" r="1.800" />
      </g>
    </svg>
  );
}
