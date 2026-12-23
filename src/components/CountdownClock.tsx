import { AnimatePresence, motion } from 'framer-motion';
import { memo } from 'react';
import { colors } from '../config/designTokens';
import { uiText } from '../config/uiText';
import { useCountdown } from '../hooks/useCountdown';
import { Star } from './Artwork';

const Unit = memo(function Unit({
  unit,
  value,
  max,
}: {
  unit: 'days' | 'hours' | 'minutes' | 'seconds';
  value: number;
  max?: number;
}) {
  const text = String(value).padStart(2, '0');
  return (
    <div className={`dial dial-${unit}`} data-testid={`countdown-${unit}`} data-value={value}>
      {max !== undefined && (
        <svg viewBox="0 0 100 100" className="dial-ring">
          <circle cx="50" cy="50" r="47" className="dial-track" />
          <circle
            cx="50"
            cy="50"
            r="47"
            className="dial-progress"
            pathLength={max}
            strokeDasharray={`${value} ${max}`}
          />
        </svg>
      )}
      <span className="dial-number">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={text}
            initial={{ y: '55%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            exit={{ y: '-55%', opacity: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
          >
            {text}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className="dial-label">{uiText.countdownUnits[unit]}</span>
    </div>
  );
});

function Case() {
  return (
    <svg viewBox="0 0 400 460" className="watch-case" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="watch-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F8EDCB" />
          <stop offset="0.45" stopColor={colors.goldDeep} />
          <stop offset="0.7" stopColor="#F3E4BB" />
          <stop offset="1" stopColor="#B8975A" />
        </linearGradient>
        <radialGradient id="watch-face" cx="0.42" cy="0.34" r="0.72">
          <stop offset="0" stopColor="#FFFDFA" />
          <stop offset="0.62" stopColor={colors.softLavender} />
          <stop offset="1" stopColor="#DCCDF5" />
        </radialGradient>
      </defs>
      {/* bow and crown */}
      <circle cx="200" cy="24" r="19" fill="none" stroke="url(#watch-gold)" strokeWidth="7" />
      <rect x="183" y="38" width="34" height="22" rx="5" fill="url(#watch-gold)" />
      <path stroke="#B8975A" strokeWidth="1" d="M190 41v16M196 41v16M204 41v16M210 41v16" />
      <g transform="translate(0 60)">
        <circle cx="200" cy="200" r="195" fill="url(#watch-gold)" />
        <circle cx="200" cy="200" r="184" fill="#FBF5E6" />
        <circle cx="200" cy="200" r="178" fill="url(#watch-face)" stroke="url(#watch-gold)" strokeWidth="2" />
        {Array.from({ length: 60 }, (_, i) => (
          <line
            key={i}
            x1="200"
            y1="29"
            x2="200"
            y2={i % 5 === 0 ? 40 : 34}
            stroke={i % 5 === 0 ? colors.goldDeep : colors.lavender}
            strokeWidth={i % 5 === 0 ? 2.5 : 1.5}
            strokeLinecap="round"
            transform={`rotate(${i * 6} 200 200)`}
          />
        ))}
        <circle cx="200" cy="200" r="154" fill="none" stroke={colors.goldDeep} strokeWidth="0.8" strokeDasharray="1 7" />
      </g>
    </svg>
  );
}

export function CountdownClock({ target, onComplete }: { target: number; onComplete: () => void }) {
  const { days, hours, minutes, seconds } = useCountdown(target, onComplete);
  return (
    <div
      className="watch"
      role="timer"
      aria-label={`${days} days, ${hours} hours and ${minutes} minutes to go`}
    >
      <Case />
      <div className="watch-face" aria-hidden="true">
        <div className="watch-orbit">
          <Star color={colors.goldDeep} />
        </div>
        <Unit unit="days" value={days} />
        <Unit unit="hours" value={hours} max={24} />
        <Unit unit="minutes" value={minutes} max={60} />
        <Unit unit="seconds" value={seconds} max={60} />
      </div>
    </div>
  );
}
