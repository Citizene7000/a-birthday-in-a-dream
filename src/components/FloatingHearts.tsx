import { colors, particleLimits } from '../config/designTokens';
import { Heart } from './Artwork';
import { Drifters } from './Drifters';

const tints = [colors.pink, '#EDAFCC', colors.lavender];

export function FloatingHearts() {
  return (
    <Drifters
      count={particleLimits.hearts}
      direction="rise"
      size={[9, 22]}
      seconds={[18, 32]}
      opacity={[0.4, 0.85]}
      render={(index) => <Heart color={tints[index % tints.length]} />}
    />
  );
}
