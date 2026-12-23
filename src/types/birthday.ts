/** Shape of public/data/birthday.json after validation: every field is present and typed. */
export interface BirthdayConfig {
  recipient: {
    /** Empty string when not provided. */
    name: string;
    /** Empty string when not provided. */
    nickname: string;
  };
  birthday: {
    /** Calendar date, YYYY-MM-DD. */
    date: string;
    /** IANA time zone name, e.g. Asia/Ho_Chi_Minh. */
    timezone: string;
  };
  message: {
    title: string;
    greeting: string;
    paragraphs: string[];
    finalWish: string;
    signature: string;
  };
  countdown: {
    enabled: boolean;
    title: string;
    subtitle: string;
  };
  music: {
    enabled: boolean;
    src: string;
    /** 0 to 1. */
    volume: number;
  };
  effects: EffectsConfig;
}

export interface EffectsConfig {
  floatingFlowers: boolean;
  floatingHearts: boolean;
  sparkles: boolean;
  confetti: boolean;
  birthdayCake: boolean;
}

export type ValidationResult =
  | { ok: true; config: BirthdayConfig; warnings: string[] }
  | { ok: false; errors: string[] };
