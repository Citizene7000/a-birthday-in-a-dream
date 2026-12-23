import { DEFAULT_SFX_SOUNDS, DEFAULT_SFX_VOLUME, SFX_NAMES } from '../config/soundEffects';
import type { BirthdayConfig, ValidationResult } from '../types/birthday';
import { isSupportedTimeZone, isValidCalendarDate } from './dateUtils';

export const DEFAULTS = {
  title: 'Happy Birthday!',
  countdownTitle: 'Something magical is coming...',
  countdownSubtitle: 'A special day is waiting for you.',
  volume: 0.35,
} as const;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Validates the raw JSON. Missing essentials (date, time zone, message text)
 * are errors. Anything optional falls back to a default and records a warning,
 * so the page never renders "undefined" or "null".
 */
export function validateConfig(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isObject(raw)) {
    return { ok: false, errors: ['birthday.json must contain a JSON object.'] };
  }

  const section = (key: string): Json => {
    const value = raw[key];
    if (isObject(value)) return value;
    if (value !== undefined) warnings.push(`"${key}" should be an object; it was ignored.`);
    return {};
  };

  const text = (source: Json, key: string, path: string, fallback = ''): string => {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim().normalize('NFC');
    if (value !== undefined && typeof value !== 'string') {
      warnings.push(`"${path}" should be text; it was ignored.`);
    }
    return fallback;
  };

  const flag = (source: Json, key: string, path: string, fallback: boolean): boolean => {
    const value = source[key];
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === 'false') {
      warnings.push(`"${path}" should be true or false without quotes.`);
      return value === 'true';
    }
    if (value !== undefined) warnings.push(`"${path}" should be true or false.`);
    return fallback;
  };

  const recipient = section('recipient');
  const birthday = section('birthday');
  const message = section('message');
  const countdown = section('countdown');
  const music = section('music');
  const effects = section('effects');
  const soundEffects = section('soundEffects');

  const date = text(birthday, 'date', 'birthday.date');
  if (!date) errors.push('"birthday.date" is missing. Use the format YYYY-MM-DD.');
  else if (!isValidCalendarDate(date)) {
    errors.push(`"birthday.date" is not a real date in YYYY-MM-DD format: "${date}".`);
  }

  const timezone = text(birthday, 'timezone', 'birthday.timezone');
  if (!timezone) errors.push('"birthday.timezone" is missing, for example "Asia/Ho_Chi_Minh".');
  else if (!isSupportedTimeZone(timezone)) {
    errors.push(`"birthday.timezone" is not a supported time zone name: "${timezone}".`);
  }

  let rawParagraphs: unknown = message.paragraphs;
  if (typeof rawParagraphs === 'string') {
    warnings.push('"message.paragraphs" should be a list; the single text was accepted.');
    rawParagraphs = [rawParagraphs];
  }
  const paragraphs = Array.isArray(rawParagraphs)
    ? rawParagraphs
        .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
        .map((item) => item.trim().normalize('NFC'))
    : [];
  if (Array.isArray(rawParagraphs) && paragraphs.length !== rawParagraphs.length) {
    warnings.push('Empty or non-text entries in "message.paragraphs" were skipped.');
  }
  if (paragraphs.length === 0) {
    errors.push('"message.paragraphs" must contain at least one paragraph of text.');
  }

  let volume: number = DEFAULTS.volume;
  if (typeof music.volume === 'number' && Number.isFinite(music.volume)) {
    volume = Math.min(1, Math.max(0, music.volume));
    if (volume !== music.volume) warnings.push('"music.volume" was limited to the 0–1 range.');
  } else if (music.volume !== undefined) {
    warnings.push('"music.volume" should be a number between 0 and 1.');
  }

  const src = text(music, 'src', 'music.src');
  let musicEnabled = flag(music, 'enabled', 'music.enabled', Boolean(src));
  if (musicEnabled && !src) {
    warnings.push('"music.enabled" is true but "music.src" is empty; music is off.');
    musicEnabled = false;
  }
  if (src && /^[a-z][a-z0-9+.-]*:/i.test(src) && !/^https?:/i.test(src)) {
    warnings.push('"music.src" must be a site path or an http(s) address; music is off.');
    musicEnabled = false;
  }

  // Sound effects are optional: a config written before they existed gets the shipped defaults.
  let sfxVolume: number = DEFAULT_SFX_VOLUME;
  if (typeof soundEffects.volume === 'number' && Number.isFinite(soundEffects.volume)) {
    sfxVolume = Math.min(1, Math.max(0, soundEffects.volume));
    if (sfxVolume !== soundEffects.volume) warnings.push('"soundEffects.volume" was limited to the 0–1 range.');
  } else if (soundEffects.volume !== undefined) {
    warnings.push('"soundEffects.volume" should be a number between 0 and 1.');
  }

  let rawSounds: Json = {};
  if (isObject(soundEffects.sounds)) rawSounds = soundEffects.sounds;
  else if (soundEffects.sounds !== undefined) {
    warnings.push('"soundEffects.sounds" should be an object; the default sounds are used.');
  }
  const sounds = { ...DEFAULT_SFX_SOUNDS };
  for (const name of SFX_NAMES) {
    const value = rawSounds[name];
    if (value === undefined) continue;
    if (typeof value !== 'string') {
      warnings.push(`"soundEffects.sounds.${name}" should be text; the default sound is used.`);
      continue;
    }
    const path = value.trim();
    if (path && /^[a-z][a-z0-9+.-]*:/i.test(path) && !/^https?:/i.test(path)) {
      warnings.push(`"soundEffects.sounds.${name}" must be a site path or an http(s) address; that sound is off.`);
      sounds[name] = '';
    } else {
      sounds[name] = path; // an empty string is a deliberate "no sound here"
    }
  }
  for (const key of Object.keys(rawSounds)) {
    if (!(SFX_NAMES as readonly string[]).includes(key)) {
      warnings.push(`"soundEffects.sounds.${key}" is not a known sound and was ignored.`);
    }
  }
  let sfxEnabled = flag(soundEffects, 'enabled', 'soundEffects.enabled', true);
  if (sfxEnabled && SFX_NAMES.every((name) => !sounds[name])) {
    warnings.push('"soundEffects.enabled" is true but no sound file is set; sound effects are off.');
    sfxEnabled = false;
  }

  if (errors.length > 0) return { ok: false, errors };

  const config: BirthdayConfig = {
    recipient: {
      name: text(recipient, 'name', 'recipient.name'),
      nickname: text(recipient, 'nickname', 'recipient.nickname'),
    },
    birthday: { date, timezone },
    message: {
      title: text(message, 'title', 'message.title', DEFAULTS.title),
      greeting: text(message, 'greeting', 'message.greeting'),
      paragraphs,
      finalWish: text(message, 'finalWish', 'message.finalWish'),
      signature: text(message, 'signature', 'message.signature'),
    },
    countdown: {
      enabled: flag(countdown, 'enabled', 'countdown.enabled', true),
      title: text(countdown, 'title', 'countdown.title', DEFAULTS.countdownTitle),
      subtitle: text(countdown, 'subtitle', 'countdown.subtitle', DEFAULTS.countdownSubtitle),
    },
    music: { enabled: musicEnabled, src, volume },
    effects: {
      floatingFlowers: flag(effects, 'floatingFlowers', 'effects.floatingFlowers', true),
      floatingHearts: flag(effects, 'floatingHearts', 'effects.floatingHearts', true),
      sparkles: flag(effects, 'sparkles', 'effects.sparkles', true),
      confetti: flag(effects, 'confetti', 'effects.confetti', true),
      birthdayCake: flag(effects, 'birthdayCake', 'effects.birthdayCake', true),
    },
    soundEffects: { enabled: sfxEnabled, volume: sfxVolume, sounds },
  };

  return { ok: true, config, warnings };
}
