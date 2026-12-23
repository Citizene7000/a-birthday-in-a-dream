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

describe('validateConfig: soundEffects', () => {
  const withSfx = (soundEffects: unknown) => ({ ...valid(), soundEffects });
  const sfxOf = (raw: unknown) => okConfig(raw).soundEffects;
  const warningsFor = (raw: unknown) => {
    const result = validateConfig(raw);
    return result.ok ? result.warnings : [];
  };

  it('gives an existing config, written before sound effects existed, working defaults and no warning', () => {
    const result = validateConfig(valid());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings).toEqual([]);
    expect(result.config.soundEffects.enabled).toBe(true);
    expect(result.config.soundEffects.volume).toBe(0.65);
    expect(result.config.soundEffects.sounds.envelopeOpen).toBe('/audio/sfx/envelope-open.mp3');
    expect(Object.values(result.config.soundEffects.sounds).every((path) => path.startsWith('/audio/sfx/'))).toBe(true);
  });

  it('reads the block from the brief exactly as written', () => {
    const sfx = sfxOf(
      withSfx({
        enabled: true,
        volume: 0.4,
        sounds: {
          envelopeOpen: '/audio/sfx/a.mp3',
          letterEmerge: '/audio/sfx/b.mp3',
          candleBlow: '/audio/sfx/c.mp3',
          magicalChime: '/audio/sfx/d.mp3',
        },
      }),
    );
    expect(sfx.volume).toBe(0.4);
    expect(sfx.sounds.letterEmerge).toBe('/audio/sfx/b.mp3');
    expect(sfx.sounds.magicalChime).toBe('/audio/sfx/d.mp3');
    expect(sfx.sounds.celebrationChime).toBe('/audio/sfx/celebration-chime.mp3'); // not listed: default
  });

  it('can be switched off without touching the music', () => {
    const config = okConfig(withSfx({ enabled: false }));
    expect(config.soundEffects.enabled).toBe(false);
    expect(config.music.enabled).toBe(true);
    const music = okConfig({ ...valid(), music: { enabled: false, src: '' }, soundEffects: { enabled: true } });
    expect(music.music.enabled).toBe(false);
    expect(music.soundEffects.enabled).toBe(true);
  });

  it('limits the volume to 0–1 and falls back when it is not a number', () => {
    expect(sfxOf(withSfx({ volume: 4 })).volume).toBe(1);
    expect(sfxOf(withSfx({ volume: -1 })).volume).toBe(0);
    expect(sfxOf(withSfx({ volume: 'loud' })).volume).toBe(0.65);
    expect(warningsFor(withSfx({ volume: 4 })).join(' ')).toMatch(/soundEffects\.volume/);
    expect(warningsFor(withSfx({ volume: 'loud' })).join(' ')).toMatch(/soundEffects\.volume/);
  });

  it('lets one sound be switched off with an empty path', () => {
    const sfx = sfxOf(withSfx({ sounds: { candleBlow: '', magicalChime: '   ' } }));
    expect(sfx.sounds.candleBlow).toBe('');
    expect(sfx.sounds.magicalChime).toBe('');
    expect(sfx.sounds.envelopeOpen).not.toBe('');
    expect(warningsFor(withSfx({ sounds: { candleBlow: '' } }))).toEqual([]);
  });

  it('accepts site paths and http(s) addresses, and refuses other schemes', () => {
    const sfx = sfxOf(
      withSfx({
        sounds: {
          envelopeOpen: 'audio/x.mp3',
          letterEmerge: 'https://cdn.example.com/y.mp3',
          candleBlow: 'javascript:alert(1)',
          magicalChime: 'data:audio/mp3;base64,AAAA',
        },
      }),
    );
    expect(sfx.sounds.envelopeOpen).toBe('audio/x.mp3');
    expect(sfx.sounds.letterEmerge).toBe('https://cdn.example.com/y.mp3');
    expect(sfx.sounds.candleBlow).toBe('');
    expect(sfx.sounds.magicalChime).toBe('');
    expect(warningsFor(withSfx({ sounds: { candleBlow: 'javascript:alert(1)' } })).join(' ')).toMatch(/candleBlow/);
  });

  it('never rejects the whole config for a sound-effects mistake: it warns and uses defaults', () => {
    for (const bad of ['loud', 7, null, [], { sounds: 'nope' }, { sounds: { candleBlow: 5, mystery: '/x.mp3' } }, { enabled: 'sometimes' }]) {
      const result = validateConfig(withSfx(bad));
      expect(result.ok, JSON.stringify(bad)).toBe(true);
      if (result.ok) {
        expect(Object.values(result.config.soundEffects.sounds).every((path) => typeof path === 'string')).toBe(true);
        expect(JSON.stringify(result.config)).not.toMatch(/undefined|null|NaN/);
      }
    }
    expect(warningsFor(withSfx({ sounds: { mystery: '/x.mp3' } })).join(' ')).toMatch(/mystery/);
    expect(sfxOf(withSfx({ sounds: { candleBlow: 5 } })).sounds.candleBlow).toBe('/audio/sfx/candle-blow.mp3');
  });

  it('turns itself off, with a warning, when it is on but every sound is blank', () => {
    const blank = Object.fromEntries(
      ['envelopeOpen', 'letterEmerge', 'candleBlow', 'magicalChime', 'celebrationChime', 'sceneTransition', 'buttonTap'].map((n) => [n, '']),
    );
    const result = validateConfig(withSfx({ enabled: true, sounds: blank }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.soundEffects.enabled).toBe(false);
      expect(result.warnings.join(' ')).toMatch(/no sound file/);
    }
  });

  it('the shipped template validates cleanly and points at files that exist', async () => {
    const { readFileSync, existsSync } = await import('node:fs');
    const raw = JSON.parse(readFileSync('public/data/birthday.json', 'utf8')) as unknown;
    const result = validateConfig(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings).toEqual([]);
    for (const path of Object.values(result.config.soundEffects.sounds)) {
      expect(existsSync(`public${path}`), path).toBe(true);
    }
  });
});
