import type { PointerEvent } from 'react';
import { useRef } from 'react';
import { colors } from '../config/designTokens';
import { uiText } from '../config/uiText';
import { FlowerShape } from './Artwork';

export const CANDLES = [
  { x: 156, top: 78, color: colors.lavender },
  { x: 178, top: 66, color: colors.pink },
  { x: 200, top: 56, color: colors.blue },
  { x: 222, top: 66, color: colors.pink },
  { x: 244, top: 78, color: colors.lavender },
] as const;

/** A cylinder-shaped cake layer: body, frosted top and a dripping edge. */
function Tier({
  y,
  width,
  height,
  body,
  icing,
}: {
  y: number;
  width: number;
  height: number;
  body: string;
  icing: string;
}) {
  const left = 200 - width / 2;
  const right = 200 + width / 2;
  const depth = width * 0.085;
  const drips = Math.round(width / 26);
  const step = width / drips;
  // Scalloped drips hanging from the front edge of the top.
  let edge = `M${left} ${y}V${y + 12}`;
  for (let i = 0; i < drips; i += 1) {
    const x = left + i * step;
    const sag = depth * Math.sin((Math.PI * (i + 0.5)) / drips);
    const long = [14, 24, 17, 29, 19][i % 5] ?? 18;
    edge += `C${x + step * 0.15} ${y + sag + long} ${x + step * 0.85} ${y + sag + long} ${x + step} ${
      y + depth * Math.sin((Math.PI * (i + 1)) / drips) + 9
    }`;
  }
  edge += `V${y}Z`;

  return (
    <g>
      <path d={`M${left} ${y}V${y + height}A${width / 2} ${depth} 0 0 0 ${right} ${y + height}V${y}Z`} fill={body} />
      <path d={`M${left} ${y}V${y + height}A${width / 2} ${depth} 0 0 0 ${right} ${y + height}V${y}Z`} fill="url(#cake-round)" />
      <path d={edge} fill={icing} />
      <ellipse cx="200" cy={y} rx={width / 2} ry={depth} fill={icing} />
      <ellipse cx="200" cy={y - 1} rx={width / 2 - 8} ry={depth - 3} fill="#fff" opacity="0.45" />
    </g>
  );
}

/** A string of pearls following the front curve of a layer. */
function Pearls({ y, width, color }: { y: number; width: number; color: string }) {
  const count = Math.round(width / 11);
  return (
    <g>
      {Array.from({ length: count + 1 }, (_, i) => {
        const angle = Math.PI - (Math.PI * i) / count;
        const x = 200 + (width / 2) * Math.cos(angle);
        const py = y + width * 0.085 * Math.sin(angle);
        return (
          <g key={i}>
            <circle cx={x} cy={py} r="4.200" fill={color} />
            <circle cx={x - 1.3} cy={py - 1.4} r="1.300" fill="#fff" />
          </g>
        );
      })}
    </g>
  );
}

const Bloom = ({ x, y, size, color }: { x: number; y: number; size: number; color: string }) => (
  <g transform={`translate(${x} ${y}) scale(${size / 40})`}>
    <FlowerShape color={color} />
  </g>
);

export function BirthdayCake({
  lit,
  onExtinguish,
}: {
  lit: readonly boolean[];
  onExtinguish: (index: number) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);

  // A finger or pointer dragged through a flame puts it out, like a small breeze.
  const breeze = (event: PointerEvent<SVGElement>) => {
    if (event.type === 'pointermove' && event.pointerType === 'mouse' && event.buttons === 0) return;
    const element = svg.current;
    const matrix = element?.getScreenCTM?.();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    CANDLES.forEach((candle, index) => {
      if (lit[index] && Math.hypot(point.x - candle.x, point.y - (candle.top - 16)) < 22) {
        onExtinguish(index);
      }
    });
  };

  return (
    <svg ref={svg} viewBox="0 0 400 410" className="cake" role="img" aria-label={uiText.cakeLabel}>
      <defs>
        <linearGradient id="cake-round" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5E4880" stopOpacity="0.28" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#5E4880" stopOpacity="0.34" />
        </linearGradient>
        <linearGradient id="cake-gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#C4A566" />
          <stop offset="0.35" stopColor="#F9EFD1" />
          <stop offset="1" stopColor="#BD9C5C" />
        </linearGradient>
        <radialGradient id="flame" cx="0.5" cy="0.7" r="0.6">
          <stop offset="0" stopColor="#FFFDF0" />
          <stop offset="0.5" stopColor="#FFD97A" />
          <stop offset="1" stopColor="#F29A6B" />
        </radialGradient>
        <radialGradient id="halo">
          <stop offset="0" stopColor="#FFE7A8" stopOpacity="0.95" />
          <stop offset="1" stopColor="#FFE7A8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* cake stand */}
      <ellipse cx="200" cy="398" rx="96" ry="9" fill="#77628F" opacity="0.18" />
      <path d="M168 364h64c-4 16 2 24 24 31H144c22-7 28-15 24-31Z" fill="url(#cake-gold)" />
      <ellipse cx="200" cy="362" rx="178" ry="21" fill="url(#cake-gold)" />
      <ellipse cx="200" cy="357" rx="170" ry="18" fill="#FBF3DC" />

      <Tier y={272} width={288} height={70} body="#C9B6F0" icing="#FFF9F2" />
      <Pearls y={341} width={284} color={colors.gold} />
      <Tier y={204} width={214} height={64} body="#F6C9DF" icing="#FFF1F7" />
      <Pearls y={266} width={210} color="#FFF9F2" />
      <Tier y={142} width={144} height={58} body="#FFF4E8" icing="#D9CBF6" />
      <Pearls y={198} width={140} color={colors.gold} />

      <Bloom x={96} y={322} size={30} color={colors.pink} />
      <Bloom x={117} y={335} size={22} color={colors.ivory} />
      <Bloom x={200} y={338} size={36} color={colors.pink} />
      <Bloom x={304} y={322} size={30} color={colors.pink} />
      <Bloom x={283} y={335} size={22} color={colors.ivory} />
      <Bloom x={140} y={256} size={26} color={colors.lavender} />
      <Bloom x={262} y={258} size={30} color={colors.blue} />
      <Bloom x={172} y={190} size={24} color={colors.pink} />
      <Bloom x={230} y={190} size={20} color={colors.ivory} />

      <g className="candles" onPointerDown={breeze} onPointerMove={breeze}>
        {/* generous invisible area so a finger swipe registers without scrolling the page */}
        <rect x="132" y="14" width="136" height="80" fill="transparent" />
        {CANDLES.map((candle, index) => (
          <g key={candle.x} data-testid="candle" data-lit={lit[index] ? 'true' : 'false'}>
            <rect x={candle.x - 4.5} y={candle.top} width="9" height={142 - candle.top + 4} rx="2.500" fill={candle.color} />
            <path
              d={`M${candle.x - 4.5} ${candle.top + 16}l9-7M${candle.x - 4.5} ${candle.top + 34}l9-7M${candle.x - 4.5} ${candle.top + 52}l9-7`}
              stroke="#fff"
              strokeWidth="2.500"
            />
            <path d={`M${candle.x} ${candle.top}v-6`} stroke="#554B63" strokeWidth="1.600" />
            {lit[index] ? (
              <g>
                <circle className="halo" cx={candle.x} cy={candle.top - 17} r="24" fill="url(#halo)" />
                <path
                  className="flame"
                  style={{ animationDelay: `${index * -0.23}s` }}
                  d={`M${candle.x} ${candle.top - 32}c6 9 9 14 9 19a9 9 0 0 1-18 0c0-5 3-10 9-19Z`}
                  fill="url(#flame)"
                />
              </g>
            ) : (
              <path
                className="smoke"
                d={`M${candle.x} ${candle.top - 7}c-7-9 7-13 0-23s4-12 1-18`}
                fill="none"
                stroke="#A797BD"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
          </g>
        ))}
      </g>
    </svg>
  );
}
