import type { EffectsConfig } from '../types/birthday';
import { particleLimits } from '../config/designTokens';
import { FloatingFlowers } from './FloatingFlowers';
import { FloatingHearts } from './FloatingHearts';
import { FloatingPetals } from './FloatingPetals';
import { MagicalParticles } from './MagicalParticles';
import type { Mood } from './Sky';
import { Sparkles } from './Sparkles';

/** Which decorations belong to which moment. The letter is deliberately the quietest. */
export function Decorations({ mood, effects }: { mood: Mood; effects: EffectsConfig }) {
  const quiet = mood === 'ivory';
  return (
    <div className="decorations" data-testid="decorations">
      {effects.sparkles && <Sparkles count={quiet ? 14 : particleLimits.sparkles} />}
      {!quiet && effects.sparkles && <MagicalParticles />}
      {!quiet && effects.floatingFlowers && <FloatingFlowers />}
      {mood === 'rose' && effects.floatingFlowers && <FloatingPetals />}
      {(mood === 'twilight' || mood === 'rose') && effects.floatingHearts && <FloatingHearts />}
    </div>
  );
}
