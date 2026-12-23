/** Colours used from TypeScript (particles, artwork). CSS equivalents live in styles/globals.css. */
export const colors = {
  lavender: '#C9B6F0',
  pink: '#F6C9DF',
  blue: '#C9DDF7',
  ivory: '#FFF9F2',
  gold: '#E8D5A6',
  deepLavender: '#77628F',
  softLavender: '#F1ECFA',
  text: '#554B63',
  /** Derived shades for depth in the artwork. */
  goldDeep: '#C4A566',
  rose: '#C9789F',
  white: '#FFFFFF',
} as const;

/** Upper limits for decorative elements; phones get fewer. */
export const particleLimits = {
  petals: 14,
  flowers: 9,
  hearts: 10,
  sparkles: 34,
  motes: 22,
  clouds: 5,
  confetti: 80,
} as const;

export const ease = {
  soft: [0.45, 0, 0.15, 1],
  flap: [0.6, 0.02, 0.2, 1],
} as const;
