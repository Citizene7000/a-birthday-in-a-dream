import { vi } from 'vitest';
import { DEFAULT_SFX_SOUNDS } from '../config/soundEffects';
import type { BirthdayConfig } from '../types/birthday';

export const rawConfig = () => ({
  recipient: { name: 'A Special Person', nickname: 'Cậu' },
  birthday: { date: '2027-01-15', timezone: 'Asia/Ho_Chi_Minh' },
  message: {
    title: 'Happy Birthday!',
    greeting: 'Chúc mừng sinh nhật!',
    paragraphs: ['Mong cậu luôn vui vẻ, hạnh phúc, bình an và đạt được tất cả những điều mà cậu mong muốn.'],
    finalWish: 'May all your dreams find their way to you.',
    signature: 'With lots of love ♡',
  },
  countdown: { enabled: true, title: 'Something magical is coming...', subtitle: 'A special day is waiting for you.' },
  music: { enabled: false, src: '', volume: 0.35 },
  effects: { floatingFlowers: true, floatingHearts: true, sparkles: true, confetti: true, birthdayCake: true },
});

export const config = (): BirthdayConfig => ({
  ...rawConfig(),
  music: { enabled: false, src: '', volume: 0.35 },
  soundEffects: { enabled: true, volume: 0.65, sounds: { ...DEFAULT_SFX_SOUNDS } },
});

/** The birthday start for the template config: 2027-01-15 00:00 in Ho Chi Minh City. */
export const START = Date.parse('2027-01-14T17:00:00Z');

/** Makes fetch return the given body for birthday.json. */
export function serve(body: unknown, init: { status?: number; raw?: boolean } = {}) {
  const text = init.raw ? String(body) : JSON.stringify(body);
  const fetchMock = vi.fn(async () => new Response(text, { status: init.status ?? 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
