import { describe, expect, it } from 'vitest';
import { splitGraphemes } from './graphemes';

describe('splitGraphemes', () => {
  it('keeps each Vietnamese letter with its tone marks', () => {
    const text = 'Chúc mừng sinh nhật! Mong cậu luôn vui vẻ, hạnh phúc.';
    const parts = splitGraphemes(text);
    expect(parts.join('')).toBe(text);
    expect(parts).toContain('ậ');
    expect(parts).toContain('ừ');
    expect(parts.every((part) => part.length === 1)).toBe(true);
  });

  it('turns decomposed (NFD) input into whole letters', () => {
    const parts = splitGraphemes('nhật'.normalize('NFD'));
    expect(parts).toEqual(['n', 'h', 'ậ', 't']);
    expect(parts[2]).toBe('ậ'.normalize('NFC'));
  });

  it('never splits surrogate pairs or joined emoji', () => {
    expect(splitGraphemes('a😀b')).toEqual(['a', '😀', 'b']);
    expect(splitGraphemes('👩‍❤️‍👨!')).toEqual(['👩‍❤️‍👨', '!']);
    for (const part of splitGraphemes('♡ 🌸 𝒜 ♥')) expect(part).not.toMatch(/^[\uD800-\uDBFF]$|^[\uDC00-\uDFFF]$/);
  });

  it('handles empty text', () => {
    expect(splitGraphemes('')).toEqual([]);
  });
});
