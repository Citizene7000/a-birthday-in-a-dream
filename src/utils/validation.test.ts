import { describe, expect, it } from 'vitest';
import type { BirthdayConfig } from '../types/birthday';
import { validateConfig } from './validation';

const valid = () => ({
  recipient: { name: 'A Special Person', nickname: 'Cậu' },
  birthday: { date: '2027-01-15', timezone: 'Asia/Ho_Chi_Minh' },
  message: {
    title: 'Happy Birthday!',
    greeting: 'Chúc mừng sinh nhật!',
    paragraphs: ['Mong cậu luôn vui vẻ.'],
    finalWish: 'May all your dreams find their way to you.',
    signature: 'With lots of love ♡',
  },
  countdown: { enabled: true, title: 'Something magical is coming...', subtitle: 'A special day is waiting for you.' },
  music: { enabled: true, src: '/audio/birthday-piano.mp3', volume: 0.35 },
  effects: { floatingFlowers: true, floatingHearts: true, sparkles: true, confetti: true, birthdayCake: true },
});

const okConfig = (raw: unknown): BirthdayConfig => {
  const result = validateConfig(raw);
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result.config;
};
const errorsFor = (raw: unknown): string[] => {
  const result = validateConfig(raw);
  return result.ok ? [] : result.errors;
};

describe('validateConfig: valid input', () => {
  it('accepts the shipped template unchanged', () => {
    const result = validateConfig(valid());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warnings).toEqual([]);
  });

  it('preserves Vietnamese text and normalises it to NFC', () => {
    const decomposed = 'Chúc mừng sinh nhật!'.normalize('NFD');
    expect(decomposed).not.toBe(decomposed.normalize('NFC'));
    const raw = valid();
    raw.message.greeting = decomposed;
    const config = okConfig(raw);
    expect(config.message.greeting).toBe(decomposed.normalize('NFC'));
    expect(config.message.greeting).toContain('mừng');
    expect(config.recipient.nickname).toBe('Cậu');
  });

  it('supports several paragraphs and drops empty ones', () => {
    const raw = valid();
    raw.message.paragraphs = ['One', '  ', 'Two', 'Three'];
    const result = validateConfig(raw);
    expect(result.ok && result.config.message.paragraphs).toEqual(['One', 'Two', 'Three']);
    expect(result.ok && result.warnings.length).toBe(1);
  });
});

describe('validateConfig: defaults for optional fields', () => {
  it('fills every optional section and never leaves undefined or null', () => {
    const config = okConfig({
      birthday: { date: '2027-01-15', timezone: 'UTC' },
      message: { paragraphs: ['Hello'] },
    });
    expect(config.message.title).toBe('Happy Birthday!');
    expect(config.countdown).toEqual({
      enabled: true,
      title: 'Something magical is coming...',
      subtitle: 'A special day is waiting for you.',
    });
    expect(config.music).toEqual({ enabled: false, src: '', volume: 0.35 });
    expect(config.effects).toEqual({ floatingFlowers: true, floatingHearts: true, sparkles: true, confetti: true, birthdayCake: true });
    expect(config.recipient).toEqual({ name: '', nickname: '' });
    expect(JSON.stringify(config)).not.toMatch(/null|undefined/);
  });

  it('respects explicit effect and countdown switches', () => {
    const raw = valid();
    raw.effects.confetti = false;
    raw.effects.birthdayCake = false;
    raw.countdown.enabled = false;
    const config = okConfig(raw);
    expect(config.effects.confetti).toBe(false);
    expect(config.effects.birthdayCake).toBe(false);
    expect(config.countdown.enabled).toBe(false);
  });

  it('clamps the volume and turns music off when it cannot work', () => {
    const loud = valid();
    loud.music.volume = 7;
    expect(okConfig(loud).music.volume).toBe(1);

    const noSrc = valid();
    noSrc.music.src = '';
    expect(okConfig(noSrc).music.enabled).toBe(false);

    const odd = valid();
    odd.music.src = 'javascript:alert(1)';
    expect(okConfig(odd).music.enabled).toBe(false);
  });

  it('forgives "true"/"false" written as text, with a warning', () => {
    const raw = valid() as unknown as { effects: Record<string, unknown> };
    raw.effects.sparkles = 'false';
    const result = validateConfig(raw);
    expect(result.ok && result.config.effects.sparkles).toBe(false);
    expect(result.ok && result.warnings.length).toBe(1);
  });
});

describe('validateConfig: essential data', () => {
  it('rejects non-objects', () => {
    for (const raw of [null, undefined, 42, 'text', [], true]) {
      expect(errorsFor(raw).length).toBeGreaterThan(0);
    }
  });

  it('rejects a missing, malformed or impossible date', () => {
    for (const date of [undefined, '', '15-01-2027', '2027-02-30', '2027-13-40', 20270115]) {
      const raw = valid() as unknown as { birthday: Record<string, unknown> };
      raw.birthday.date = date;
      expect(errorsFor(raw).join(' ')).toMatch(/birthday\.date/);
    }
  });

  it('rejects a missing or unsupported time zone', () => {
    for (const timezone of [undefined, '', 'Mars/Base', '+07:00', 'Asia/Saigon-ish']) {
      const raw = valid() as unknown as { birthday: Record<string, unknown> };
      raw.birthday.timezone = timezone;
      expect(errorsFor(raw).join(' ')).toMatch(/birthday\.timezone/);
    }
  });

  it('requires at least one paragraph', () => {
    for (const paragraphs of [undefined, [], [''], ['   '], [1, null]]) {
      const raw = valid() as unknown as { message: Record<string, unknown> };
      raw.message.paragraphs = paragraphs;
      expect(errorsFor(raw).join(' ')).toMatch(/paragraphs/);
    }
  });

  it('reports every problem at once', () => {
    expect(errorsFor({ birthday: { date: 'nope', timezone: 'Mars/Base' }, message: {} })).toHaveLength(3);
  });
});
