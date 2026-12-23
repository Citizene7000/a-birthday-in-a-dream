import { colors, particleLimits } from '../config/designTokens';
import { Petal } from './Artwork';
import { Drifters } from './Drifters';

const tints = [colors.pink, colors.lavender, '#FBE0EC'];

export function FloatingPetals() {
  return (
    <Drifters
      count={particleLimits.petals}
      direction="fall"
      size={[10, 20]}
      seconds={[14, 26]}
      opacity={[0.55, 0.95]}
      render={(index) => <Petal color={tints[index % tints.length]} />}
    />
  );
}
