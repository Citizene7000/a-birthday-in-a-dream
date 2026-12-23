/**
 * The interactive sound effects: their names, where the shipped files live, and how loud each one
 * is relative to the others. Which files are actually used is decided by `soundEffects.sounds` in
 * public/data/birthday.json; this file only supplies the defaults.
 */
export const SFX_NAMES = [
  'envelopeOpen', // the envelope begins to open (glow, seal, flap)
  'letterEmerge', // the letter slides out and unfolds
  'candleBlow', // a flame goes out
  'magicalChime', // sparkle: the letter has settled / the last candle is out
  'celebrationChime', // the celebration begins
  'sceneTransition', // the final scene arrives
  'buttonTap', // the quiet buttons
] as const;

export type SfxName = (typeof SFX_NAMES)[number];

export const DEFAULT_SFX_VOLUME = 0.65;

export const DEFAULT_SFX_SOUNDS: Record<SfxName, string> = {
  envelopeOpen: '/audio/sfx/envelope-open.mp3',
  letterEmerge: '/audio/sfx/letter-emerge.mp3',
  candleBlow: '/audio/sfx/candle-blow.mp3',
  magicalChime: '/audio/sfx/magical-chime.mp3',
  celebrationChime: '/audio/sfx/celebration-chime.mp3',
  sceneTransition: '/audio/sfx/scene-transition.mp3',
  buttonTap: '/audio/sfx/button-tap.mp3',
};

/**
 * Per-sound loudness (0 to 1), applied on top of `soundEffects.volume`. The shipped files are all
 * normalised to roughly the same peak, so these keep the effects a few dB above the piano without
 * ever overpowering it, and keep the small button tick well below the big moments. If you replace
 * a file with a louder or quieter one, adjust its number here.
 */
export const SFX_GAINS: Record<SfxName, number> = {
  envelopeOpen: 0.55,
  letterEmerge: 0.55,
  candleBlow: 0.6,
  magicalChime: 0.5,
  celebrationChime: 0.5,
  sceneTransition: 0.4,
  buttonTap: 0.35,
};
