import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoundEffectsApi } from '../hooks/useSoundEffects';
import { config } from '../test/fixtures';
import { BirthdayExperience } from './BirthdayExperience';
import { CelebrationScene } from './CelebrationScene';

type Sfx = Pick<SoundEffectsApi, 'unlock' | 'play' | 'stopAll' | 'prefetch'>;

interface Played {
  name: string;
  options: { delay?: number } | undefined;
  /** The experience's state at the moment the sound was asked for. */
  status: string;
}

beforeEach(() => vi.useFakeTimers());
afterEach(async () => {
  // framer-motion keeps one global frame scheduler. Unmount, then let its last pending frame run on
  // this test's clock, or the next test's clock would never wake it and its animations would stall.
  cleanup();
  await act(async () => void (await vi.advanceTimersByTimeAsync(200)));
  vi.unstubAllGlobals();
});

/** Steps the clock in small pieces: React only runs one chained timer per act(), and the scenes chain many. */
async function advance(ms: number) {
  for (let elapsed = 0; elapsed < ms; elapsed += 100) {
    await act(async () => void (await vi.advanceTimersByTimeAsync(Math.min(100, ms - elapsed))));
  }
}
const click = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));

function setup(change: Partial<ReturnType<typeof config>> = {}) {
  const played: Played[] = [];
  const statusNow = () => screen.getByTestId('birthday-experience').getAttribute('data-status') ?? '';
  const sfx = {
    unlock: vi.fn(),
    prefetch: vi.fn(),
    stopAll: vi.fn(),
    play: vi.fn((name: string, options?: { delay?: number }) => void played.push({ name, options, status: statusNow() })),
  } satisfies Record<keyof Sfx, unknown>;
  const props = { config: { ...config(), ...change }, music: { start: vi.fn() }, onMoodChange: () => undefined };
  const view = render(<BirthdayExperience {...props} sfx={sfx as unknown as Sfx} />);
  const names = () => played.map((p) => p.name);
  return { sfx, played, names, view, props };
}

describe('sound effects: the envelope and the letter', () => {
  it('stays silent, and touches no audio, until the envelope is tapped', async () => {
    const { sfx, names } = setup();
    await advance(3000);
    expect(names()).toEqual([]);
    expect(sfx.unlock).not.toHaveBeenCalled();
    expect(sfx.prefetch).toHaveBeenCalled(); // files may download early; nothing plays
  });

  it('unlocks inside the tap and plays the opening sound once, however often it is tapped', async () => {
    const { sfx, played, names } = setup();
    const envelope = screen.getByRole('button', { name: /open your birthday envelope/i });
    fireEvent.click(envelope);
    fireEvent.click(envelope);
    fireEvent.click(envelope);
    await advance(100);
    expect(names()).toEqual(['envelopeOpen']);
    expect(played[0]!.status).toBe('OPENING');
    expect(Math.min(...sfx.unlock.mock.invocationCallOrder)).toBeLessThan(sfx.play.mock.invocationCallOrder[0]!);
    await advance(300);
    expect(names()).toEqual(['envelopeOpen']); // no button tick for the envelope itself
  });

  it('plays the letter sound when the letter really starts to rise, not when the envelope is tapped', async () => {
    const { played, names } = setup();
    click(/open your birthday envelope/i);
    await advance(2800); // the flap has opened, the letter has not moved yet
    expect(screen.getByTestId('birthday-experience')).toHaveAttribute('data-status', 'LETTER_EMERGING');
    expect(names()).toEqual(['envelopeOpen']);
    await advance(400); // the rise begins 350 ms after the flap
    expect(names()).toEqual(['envelopeOpen', 'letterEmerge']);
    expect(played[1]!.status).toBe('LETTER_EMERGING');
  });

  it('plays the sparkle when the letter has settled into its place, and never again while reading', async () => {
    const { played, names } = setup();
    click(/open your birthday envelope/i);
    await advance(5000);
    expect(screen.getByTestId('birthday-experience')).toHaveAttribute('data-status', 'LETTER_EMERGING');
    expect(names()).toEqual(['envelopeOpen', 'letterEmerge']);
    await advance(1500);
    expect(screen.getByTestId('birthday-experience')).toHaveAttribute('data-status', 'READING');
    expect(names()).toEqual(['envelopeOpen', 'letterEmerge', 'magicalChime']);
    expect(played[2]!.status).toBe('READING');
    await advance(6000); // typing, re-renders, the reading pause
    expect(names()).toEqual(['envelopeOpen', 'letterEmerge', 'magicalChime']);
  });

  it('does not play anything again when the parent re-renders, even with a new sfx object', async () => {
    const { view, props, sfx, names } = setup();
    click(/open your birthday envelope/i);
    await advance(7000);
    const before = names();
    expect(before).toEqual(['envelopeOpen', 'letterEmerge', 'magicalChime']);
    for (let i = 0; i < 3; i += 1) {
      view.rerender(<BirthdayExperience {...props} sfx={{ ...sfx } as unknown as Sfx} />);
      await advance(200);
    }
    expect(names()).toEqual(before);
  });

  it('still plays the letter sound, once, with reduced motion (the slide is skipped, the sound is not)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const { names } = setup();
    click(/open your birthday envelope/i);
    await advance(4000);
    expect(names().filter((n) => n === 'envelopeOpen')).toHaveLength(1);
    expect(names().filter((n) => n === 'letterEmerge')).toHaveLength(1);
  });
});

describe('sound effects: the celebration, the candles and the end', () => {
  async function toCelebration() {
    const run = setup();
    click(/open your birthday envelope/i);
    await advance(7000);
    click('Skip animation');
    click('Continue to the celebration');
    await advance(1500);
    expect(screen.getByTestId('celebration-scene')).toBeInTheDocument();
    return run;
  }

  it('plays a soft tick for the quiet buttons and a chime when the celebration begins', async () => {
    const { played, names } = await toCelebration();
    expect(names()).toEqual(['envelopeOpen', 'letterEmerge', 'magicalChime', 'buttonTap', 'buttonTap', 'celebrationChime']);
    expect(played.find((p) => p.name === 'celebrationChime')!.status).toBe('CELEBRATING');
  });

  it('plays the candle sound only when a flame really goes out, and the sparkle after the last one', async () => {
    const { played, names } = await toCelebration();
    await advance(5000); // time passing on the lit cake changes nothing
    expect(names().filter((n) => n === 'candleBlow')).toHaveLength(0);
    expect(names().filter((n) => n === 'magicalChime')).toHaveLength(1); // the one from the letter

    click('Blow out the candles');
    click('Blow out the candles'); // an impatient second tap during the stagger
    await advance(2000);
    expect(screen.getByTestId('celebration-scene')).toHaveAttribute('data-wished', 'true');
    // one request per flame that actually went out (the engine lets a single "blow" ring through them all)
    expect(names().filter((n) => n === 'candleBlow')).toHaveLength(5);
    const chimes = played.filter((p) => p.name === 'magicalChime');
    expect(chimes).toHaveLength(2);
    expect(chimes[1]!.options).toEqual({ delay: 0.45 });
    expect(names().lastIndexOf('candleBlow')).toBeLessThan(names().lastIndexOf('magicalChime'));
  });

  it('stays silent when more is asked of candles that are already out', async () => {
    const { names, view, props, sfx } = await toCelebration();
    click('Blow out the candles');
    await advance(2000);
    const settled = names();
    expect(screen.queryByRole('button', { name: 'Blow out the candles' })).not.toBeInTheDocument(); // nothing left to click
    view.rerender(<BirthdayExperience {...props} sfx={{ ...sfx } as unknown as Sfx} />);
    await advance(3000);
    expect(names()).toEqual(settled);
  });

  it('plays the arrival sound for the final scene; Replay clears the old sounds first and everything can play again', async () => {
    const { sfx, played, names } = await toCelebration();
    click('Blow out the candles');
    await advance(2000);
    click('See your final wish');
    await advance(1500);
    expect(screen.getByTestId('birthday-experience')).toHaveAttribute('data-status', 'FINISHED');
    expect(played.filter((p) => p.name === 'sceneTransition')).toHaveLength(1);
    expect(played.find((p) => p.name === 'sceneTransition')!.status).toBe('FINISHED');

    const stopsBefore = sfx.stopAll.mock.calls.length;
    const replayedAt = played.length;
    click('Replay the surprise');
    await advance(2000);
    expect(sfx.stopAll.mock.calls.length).toBeGreaterThan(stopsBefore);
    // Replay's own tick comes after the old sounds were cleared, so it is not cut off
    const replayTap = played.findIndex((p, i) => i >= replayedAt && p.name === 'buttonTap');
    expect(Math.max(...sfx.stopAll.mock.invocationCallOrder)).toBeLessThan(sfx.play.mock.invocationCallOrder[replayTap]!);

    // the second run: every sound is allowed again, once each
    const secondRun = played.length;
    click(/open your birthday envelope/i);
    await advance(7000);
    expect(names().slice(secondRun)).toEqual(['envelopeOpen', 'letterEmerge', 'magicalChime']);
    click('Skip animation');
    click('Continue to the celebration');
    await advance(1500);
    click('Blow out the candles');
    await advance(2000);
    expect(names().filter((n) => n === 'celebrationChime')).toHaveLength(2);
    expect(names().filter((n) => n === 'candleBlow')).toHaveLength(10);
  });

  it('cuts any sound still playing when the experience is removed', async () => {
    const { sfx, view } = setup();
    expect(sfx.stopAll).not.toHaveBeenCalled();
    view.unmount();
    expect(sfx.stopAll).toHaveBeenCalled();
  });
});

describe('sound effects: a celebration without a cake', () => {
  it('has no candle sound at all', async () => {
    const play = vi.fn();
    const base = config();
    render(<CelebrationScene config={{ ...base, effects: { ...base.effects, birthdayCake: false } }} play={play} onComplete={() => undefined} />);
    await advance(10000);
    expect(play).not.toHaveBeenCalled();
  });
});
