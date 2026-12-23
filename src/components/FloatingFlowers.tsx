import { colors, particleLimits } from '../config/designTokens';
import { Flower } from './Artwork';
import { Drifters } from './Drifters';

const tints = [colors.pink, colors.ivory, colors.lavender, colors.blue];

export function FloatingFlowers() {
  return (
    <Drifters
      count={particleLimits.flowers}
      direction="fall"
      size={[16, 34]}
      seconds={[24, 44]}
      opacity={[0.6, 0.95]}
      render={(index) => <Flower color={tints[index % tints.length]} />}
    />
  );
}
