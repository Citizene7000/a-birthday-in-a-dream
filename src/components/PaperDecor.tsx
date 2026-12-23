import { Heart, FloralCorner } from './Artwork';
import { colors } from '../config/designTokens';

/**
 * Border, corners and crest of the letter paper. Sized in percentages so the
 * small letter in the envelope and the full reading letter are the same object.
 */
export function PaperDecor() {
  return (
    <span className="paper-decor" aria-hidden="true">
      <span className="paper-border" />
      <FloralCorner className="corner corner-tl" />
      <FloralCorner className="corner corner-tr" />
      <FloralCorner className="corner corner-bl" />
      <FloralCorner className="corner corner-br" />
      <Heart color={colors.goldDeep} className="paper-crest" />
    </span>
  );
}
