/**
 * Splits text into user-perceived characters, so Vietnamese diacritics, emoji
 * and surrogate pairs are never cut in half while typing.
 */
export function splitGraphemes(text: string): string[] {
  const normalized = text.normalize('NFC');
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(normalized), (part) => part.segment);
  }
  return Array.from(normalized);
}
