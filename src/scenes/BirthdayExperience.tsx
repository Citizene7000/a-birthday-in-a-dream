import { AnimatePresence } from 'framer-motion';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { Mood } from '../components/Sky';
import type { BackgroundMusic } from '../hooks/useBackgroundMusic';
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
  onMoodChange,
}: {
  config: BirthdayConfig;
  music: Pick<BackgroundMusic, 'start'>;
  onMoodChange: (mood: Mood) => void;
}) {
  const [{ status, run }, send] = useReducer(experienceReducer, initialExperience);
  const [origin, setOrigin] = useState<DOMRect | null>(null);
  // Several taps can land before React re-renders; this latch lets only the first one through.
  const tapped = useRef(false);

  useEffect(() => onMoodChange(moodFor[status]), [status, onMoodChange]);

  const envelopeVisible = status === 'CLOSED' || status === 'OPENING' || status === 'LETTER_EMERGING';
  const letterVisible = (status === 'LETTER_EMERGING' && origin !== null) || status === 'READING';

  const open = () => {
    if (tapped.current || status !== 'CLOSED') return;
    tapped.current = true;
    music.start(); // inside the tap, as browsers require
    send('OPEN');
  };

  const replay = () => {
    setOrigin(null);
    tapped.current = false;
    send('REPLAY');
  };

  return (
    <div className="experience" data-testid="birthday-experience" data-status={status}>
      <AnimatePresence>
        {envelopeVisible && (
          <EnvelopeScene
            key={`envelope-${run}`}
            status={status}
            recipientName={config.recipient.name}
            focusOnMount={run > 0}
            onOpen={open}
            onFlapOpened={() => send('FLAP_OPENED')}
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
            onComplete={() => send('CELEBRATION_COMPLETE')}
          />
        )}
        {status === 'FINISHED' && <FinalScene key={`final-${run}`} message={config.message} onReplay={replay} />}
      </AnimatePresence>
    </div>
  );
}
