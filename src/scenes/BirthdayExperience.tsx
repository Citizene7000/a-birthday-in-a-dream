import { AnimatePresence } from 'framer-motion';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { Mood } from '../components/Sky';
import type { BackgroundMusic } from '../hooks/useBackgroundMusic';
import type { SoundEffectsApi } from '../hooks/useSoundEffects';
import { experienceReducer, initialExperience, type ExperienceStatus } from '../state/experienceMachine';
import type { BirthdayConfig } from '../types/birthday';
import { CelebrationScene } from './CelebrationScene';
import { EnvelopeScene } from './EnvelopeScene';
import { FinalScene } from './FinalScene';
import { LetterScene } from './LetterScene';

const moodFor: Record<ExperienceStatus, Mood> = {
  CLOSED: 'dawn',
  OPENING: 'dawn',
  LETTER_EMERGING: 'ivory',
  READING: 'ivory',
  CELEBRATING: 'rose',
  FINISHED: 'finale',
};

export function BirthdayExperience({
  config,
  music,
  sfx,
  onMoodChange,
}: {
  config: BirthdayConfig;
  music: Pick<BackgroundMusic, 'start'>;
  sfx: Pick<SoundEffectsApi, 'unlock' | 'play' | 'stopAll' | 'prefetch'>;
  onMoodChange: (mood: Mood) => void;
}) {
  const [{ status, run }, send] = useReducer(experienceReducer, initialExperience);
  const [origin, setOrigin] = useState<DOMRect | null>(null);
  // Several taps can land before React re-renders; this latch lets only the first one through.
  const tapped = useRef(false);

  useEffect(() => onMoodChange(moodFor[status]), [status, onMoodChange]);

  // Sound effects. The files download now (no audio is touched before the first tap), and anything
  // still sounding is cut when this experience goes away.
  const { unlock, play, stopAll, prefetch } = sfx;
  useEffect(() => {
    prefetch();
    return () => stopAll();
  }, [prefetch, stopAll]);

  // Each sound is tied to a state of the experience, so it plays once when that state begins and
  // never on a re-render. (The letter's slide is tied to its animation step instead; see onLetterRise.)
  useEffect(() => {
    if (status === 'OPENING') play('envelopeOpen'); // the glow, the seal and the flap start together with this
    else if (status === 'READING') play('magicalChime'); // the letter has settled into its place
    else if (status === 'CELEBRATING') play('celebrationChime');
    else if (status === 'FINISHED') play('sceneTransition');
  }, [status, play]);

  const envelopeVisible = status === 'CLOSED' || status === 'OPENING' || status === 'LETTER_EMERGING';
  const letterVisible = (status === 'LETTER_EMERGING' && origin !== null) || status === 'READING';

  const open = () => {
    if (tapped.current || status !== 'CLOSED') return;
    tapped.current = true;
    music.start(); // inside the tap, as browsers require
    unlock(); // the same goes for the sound effects
    send('OPEN');
  };

  const replay = () => {
    stopAll();
    setOrigin(null);
    tapped.current = false;
    send('REPLAY');
  };

  return (
    <div
      className="experience"
      data-testid="birthday-experience"
      data-status={status}
      // Any tap re-wakes a context the browser put to sleep; the quiet buttons also get a soft tick.
      // This runs after the button's own handler, so "Replay" has already cleared the old sounds.
      onPointerDown={unlock}
      onClick={(event) => {
        unlock();
        if ((event.target as Element).closest('button.button')) play('buttonTap');
      }}
    >
      <AnimatePresence>
        {envelopeVisible && (
          <EnvelopeScene
            key={`envelope-${run}`}
            status={status}
            focusOnMount={run > 0}
            onOpen={open}
            onFlapOpened={() => send('FLAP_OPENED')}
            onLetterRise={() => play('letterEmerge')}
            onLetterOut={setOrigin}
            letterHandedOver={origin !== null}
          />
        )}
        {letterVisible && (
          <LetterScene
            key={`letter-${run}`}
            message={config.message}
            origin={origin}
            writing={status === 'READING'}
            onSettled={() => send('LETTER_SETTLED')}
            onFinished={() => send('LETTER_FINISHED')}
          />
        )}
        {status === 'CELEBRATING' && (
          <CelebrationScene
            key={`celebration-${run}`}
            config={config}
            play={play}
            onComplete={() => send('CELEBRATION_COMPLETE')}
          />
        )}
        {status === 'FINISHED' && <FinalScene key={`final-${run}`} message={config.message} onReplay={replay} />}
      </AnimatePresence>
    </div>
  );
}
