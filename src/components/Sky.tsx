/**
 * The one world every scene lives in. Scenes never swap backgrounds: the light
 * changes (stacked gradients cross-fade) while clouds, hills and castle stay put.
 */
import { colors } from '../config/designTokens';
import { CloudShape, FloatingClouds } from './FloatingClouds';

export type Mood = 'twilight' | 'dawn' | 'ivory' | 'rose' | 'finale';

const moods: Mood[] = ['twilight', 'dawn', 'ivory', 'rose', 'finale'];

function Moon() {
  return (
    <svg viewBox="0 0 100 100" className="moon" aria-hidden="true" focusable="false">
      <path fill={colors.ivory} d="M63 8a44 44 0 1 0 29 61 36 36 0 0 1-29-61Z" />
      <g fill={colors.gold} opacity="0.55">
        <circle cx="30" cy="42" r="6" />
        <circle cx="42" cy="70" r="4" />
        <circle cx="24" cy="63" r="2.500" />
      </g>
    </svg>
  );
}

function Castle() {
  const tower = (x: number, y: number, w: number, roof: number) => (
    <g>
      <rect x={x} y={y} width={w} height={170 - y} />
      <path className="castle-roof" d={`M${x - 3} ${y + 1}L${x + w / 2} ${y - roof}L${x + w + 3} ${y + 1}Z`} />
      <path stroke={colors.goldDeep} strokeWidth="1" d={`M${x + w / 2} ${y - roof}v-9`} />
      <path fill={colors.pink} d={`M${x + w / 2} ${y - roof - 9}l10 3-10 3Z`} />
    </g>
  );
  const window = (x: number, y: number) => (
    <path className="castle-window" d={`M${x} ${y + 9}v-5a3 3 0 0 1 6 0v5Z`} />
  );
  return (
    <svg viewBox="0 0 160 190" className="castle" aria-hidden="true" focusable="false">
      <g className="castle-stone">
        {tower(28, 100, 16, 30)}
        {tower(116, 92, 16, 34)}
        {tower(68, 62, 24, 46)}
        {tower(52, 94, 12, 24)}
        {tower(96, 108, 12, 22)}
        <path d="M22 170v-42h8v7h8v-7h8v7h8v-7h8v7h8v-7h12v7h8v-7h8v7h8v-7h8v7h8v-7h8v42Z" />
      </g>
      {window(77, 72)}
      {window(77, 94)}
      {window(33, 110)}
      {window(121, 104)}
      {window(55, 104)}
      <path className="castle-window" d="M71 170v-18a9 9 0 0 1 18 0v18Z" />
      <path className="castle-hill" d="M0 190c18-24 48-30 80-28s60 8 80 28Z" />
    </svg>
  );
}

export function Sky({ mood }: { mood: Mood }) {
  return (
    <div className="sky" data-mood={mood} aria-hidden="true">
      {moods.map((name) => (
        <div key={name} className={`sky-wash sky-${name}`} data-active={name === mood} />
      ))}
      <div className="sky-light" />
      <Moon />
      <FloatingClouds />
      <div className="horizon">
        <Castle />
        <svg viewBox="0 0 1440 200" preserveAspectRatio="none" className="hills">
          <path fill="#D9C9F2" d="M0 120C180 60 330 70 500 110s300 40 480-20 320-50 460 10v100H0Z" />
          <path fill="#E9D5F0" d="M0 160c200-50 360-40 540-8s340 22 500-18 280-24 400 4v62H0Z" />
        </svg>
        <div className="cloud-bank">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <CloudShape key={index} fill={index % 2 ? '#FBEAF3' : colors.ivory} />
          ))}
        </div>
      </div>
    </div>
  );
}
