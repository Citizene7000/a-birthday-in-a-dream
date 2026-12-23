import { AnimatePresence, MotionConfig } from 'framer-motion';
import { useRef, useState } from 'react';
import { ConfigErrorScreen } from './components/ConfigError';
import { Decorations } from './components/Decorations';
import { MusicPlayer } from './components/MusicPlayer';
import { Sky, type Mood } from './components/Sky';
import { SoundEffectsControl } from './components/SoundEffectsControl';
import { uiText } from './config/uiText';
import { useBackgroundMusic } from './hooks/useBackgroundMusic';
import { useBirthdayConfig } from './hooks/useBirthdayConfig';
import { useBirthdayStatus } from './hooks/useBirthdayStatus';
import { usePageVisibility } from './hooks/usePageVisibility';
import { useSoundEffects } from './hooks/useSoundEffects';
import { BirthdayExperience } from './scenes/BirthdayExperience';
import { CountdownScene } from './scenes/CountdownScene';
import type { BirthdayConfig } from './types/birthday';

function Gift({ config }: { config: BirthdayConfig }) {
  const { phase, startMs, reevaluate } = useBirthdayStatus(config);
  const music = useBackgroundMusic(config.music);
  const sfx = useSoundEffects(config.soundEffects);
  const [birthdayMood, setBirthdayMood] = useState<Mood>('dawn');
  const sawCountdown = useRef(phase === 'countdown');
  const mood: Mood = phase === 'countdown' ? 'twilight' : birthdayMood;

  return (
    <main className="stage" data-phase={phase}>
      <Sky mood={mood} />
      <Decorations mood={mood} effects={config.effects} />
      <AnimatePresence>
        {phase === 'countdown' ? (
          <CountdownScene key="countdown" config={config} target={startMs} onComplete={reevaluate} />
        ) : (
          <BirthdayExperience key="birthday" config={config} music={music} sfx={sfx} onMoodChange={setBirthdayMood} />
        )}
      </AnimatePresence>
      {/* a bloom of light, only when midnight arrives while someone is watching */}
      {phase === 'birthday' && sawCountdown.current && <div className="bloom" data-testid="bloom" aria-hidden="true" />}
      {phase === 'birthday' && (
        <div className="audio-controls" data-testid="audio-controls" data-music={music.enabled ? music.status : 'off'}>
          <SoundEffectsControl sfx={sfx} />
          <MusicPlayer music={music} />
        </div>
      )}
    </main>
  );
}

export default function App() {
  const state = useBirthdayConfig();
  usePageVisibility();

  return (
    <MotionConfig reducedMotion="user">
      {state.status === 'ready' ? (
        <Gift config={state.config} />
      ) : (
        <main className="stage">
          <Sky mood="dawn" />
          {state.status === 'loading' ? (
            <p className="loading" role="status">
              {uiText.loading}
            </p>
          ) : (
            <ConfigErrorScreen details={state.details} onRetry={state.retry} />
          )}
        </main>
      )}
    </MotionConfig>
  );
}
