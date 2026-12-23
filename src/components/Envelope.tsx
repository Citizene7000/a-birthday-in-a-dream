import { motion, useTransform, type MotionValue } from 'framer-motion';
import type { CSSProperties, Ref } from 'react';
import { useMemo } from 'react';
import { colors } from '../config/designTokens';
import { uiText } from '../config/uiText';
import { between, makeItems } from '../utils/random';
import { PaperDecor } from './PaperDecor';

function WaxSeal() {
  const heart =
    'M50 88C33 76 8 59 8 35 8 20 19 10 32 10c8 0 14 4 18 11 4-7 10-11 18-11 13 0 24 10 24 25 0 24-25 41-42 53Z';
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="wax" cx="0.35" cy="0.28" r="0.85">
          <stop offset="0" stopColor="#E9AFCB" />
          <stop offset="0.55" stopColor={colors.rose} />
          <stop offset="1" stopColor="#8F5580" />
        </radialGradient>
      </defs>
      {/* the soft lip of pressed wax around the heart */}
      <path d={heart} fill="#A8638B" stroke="#A8638B" strokeWidth="11" strokeLinejoin="round" />
      <path d={heart} fill="url(#wax)" transform="translate(50 49) scale(0.93) translate(-50 -49)" />
      <path d={heart} fill="none" stroke="#F6E7BE" strokeWidth="2.400" transform="translate(50 47) scale(0.62) translate(-50 -47)" />
      <path d="M21 33c1-7 6-11 12-11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.65" />
    </svg>
  );
}

function SealBurst() {
  const grains = useMemo(
    () =>
      makeItems(34, (index) => {
        const angle = (index / 34) * Math.PI * 2 + between(-0.2, 0.2);
        const distance = between(35, 150);
        return {
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance - between(10, 50),
          size: between(3, 9),
          delay: between(0, 0.25),
          color: [colors.gold, colors.rose, colors.pink, colors.white, colors.lavender][index % 5],
        };
      }),
    [],
  );
  return (
    <span className="seal-burst" aria-hidden="true">
      {grains.map((grain, index) => (
        <span
          key={index}
          style={
            {
              width: grain.size,
              height: grain.size,
              background: grain.color,
              animationDelay: `${grain.delay}s`,
              '--x': `${grain.x}px`,
              '--y': `${grain.y}px`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

export interface EnvelopeProps {
  // recipientName: string;
  closed: boolean;
  sealBroken: boolean;
  /** Flap angle in degrees: 0 closed, 180 fully open. */
  flapAngle: MotionValue<number>;
  letterHandedOver: boolean;
  letterRef: Ref<HTMLSpanElement>;
  buttonRef: Ref<HTMLButtonElement>;
  onOpen: () => void;
}

export function Envelope({
  // recipientName,
  closed,
  sealBroken,
  flapAngle,
  letterHandedOver,
  letterRef,
  buttonRef,
  onOpen,
}: EnvelopeProps) {
  // Past vertical the flap is behind the letter, so it must drop beneath it.
  const flapLayer = useTransform(flapAngle, (angle) => (angle > 90 ? 1 : 5));
  const flapShadow = useTransform(flapAngle, [0, 70], [1, 0]);

  return (
    <div className="env-float" data-idle={closed}>
      <div className="env-tilt" data-idle={closed}>
        <div className="env">
          <span className="env-glow" data-part="glow" />
          <span className="env-floor" />
          <span className="env-back" />

          <span
            className="env-letter paper"
            data-part="letter"
            data-testid="envelope-letter"
            ref={letterRef}
            style={{ visibility: letterHandedOver ? 'hidden' : 'visible' }}
          >
            <PaperDecor />
          </span>

          <span className="env-front">
            <svg viewBox="0 0 300 198" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="env-side" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#FCE9F2" />
                  <stop offset="1" stopColor="#F4CFE0" />
                </linearGradient>
                <linearGradient id="env-base" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#FFF2F7" />
                  <stop offset="1" stopColor="#F6D5E5" />
                </linearGradient>
              </defs>
              <path d="M0 0L152 112L0 198Z" fill="url(#env-side)" />
              <path d="M300 0L148 112L300 198Z" fill="url(#env-side)" />
              <path d="M0 198L142 101Q150 96 158 101L300 198Z" fill="#C98FB0" opacity="0.22" transform="translate(0 -3)" />
              <path d="M0 198L142 103Q150 98 158 103L300 198Z" fill="url(#env-base)" />
              <path
                d="M7 194L143 103Q150 99 157 103L293 194"
                fill="none"
                stroke={colors.goldDeep}
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                opacity="0.7"
              />
            </svg>
            {/* {recipientName && (
              <span className="env-name">
                {uiText.envelopeFor} {recipientName}
              </span>
            )} */}
          </span>

          <motion.span className="env-flap-shadow" style={{ opacity: flapShadow }}>
            <svg viewBox="0 0 300 124" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 0H300L159 118Q150 126 141 118Z" />
            </svg>
          </motion.span>

          <motion.span
            className="env-flap"
            data-testid="envelope-flap"
            style={{ rotateX: flapAngle, zIndex: flapLayer, originY: 0 }}
          >
            <span className="env-flap-face">
              <svg viewBox="0 0 300 124" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="env-flap" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#F5D1E2" />
                    <stop offset="1" stopColor="#FDEDF4" />
                  </linearGradient>
                </defs>
                <path d="M0 0H300L158 117Q150 124 142 117Z" fill="url(#env-flap)" />
                <path d="M12 3L144 112Q150 117 156 112L288 3" fill="none" stroke={colors.goldDeep} strokeWidth="1" vectorEffect="non-scaling-stroke" />
              </svg>
            </span>
            <span className="env-flap-face env-flap-inside">
              <svg viewBox="0 0 300 124" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 124H300L158 7Q150 0 142 7Z" fill="#FBE3EE" />
                <path d="M16 119H284L156 14Q150 9 144 14Z" fill="#CDBBEF" />
                <path d="M26 115H274L155 18Q150 14 145 18Z" fill="none" stroke={colors.gold} strokeWidth="1.500" vectorEffect="non-scaling-stroke" />
              </svg>
            </span>
          </motion.span>

          <span className="env-seal" data-part="seal" data-testid="wax-seal">
            <WaxSeal />
          </span>
          {sealBroken && <SealBurst />}
        </div>

        <button
          ref={buttonRef}
          type="button"
          className="env-button"
          aria-label={uiText.envelopeLabel}
          disabled={!closed}
          onClick={onOpen}
        />
      </div>
    </div>
  );
}
