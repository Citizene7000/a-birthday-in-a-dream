import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SFX_SOUNDS } from '../config/soundEffects';
import { FakeContext, fakeFetch, settle, type FileKind } from '../test/fakeAudio';
import type { BirthdayConfig } from '../types/birthday';
import { useBackgroundMusic } from './useBackgroundMusic';
import { useSoundEffects } from './useSoundEffects';

const sfxConfig = (change: Partial<BirthdayConfig['soundEffects']> = {}): BirthdayConfig['soundEffects'] => ({
  enabled: true,
  volume: 0.65,
  sounds: { ...DEFAULT_SFX_SOUNDS },
  ...change,
});

function install(files: Record<string, FileKind> = {}, fallback: FileKind = 'ok') {
  vi.stubGlobal('AudioContext', FakeContext);
  const fetchMock = fakeFetch(files, fallback);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => FakeContext.reset());
afterEach(() => vi.unstubAllGlobals());

describe('useSoundEffects', () => {
  it('offers the control only once files have arrived', async () => {
    install();
    const { result } = renderHook(() => useSoundEffects(sfxConfig()));
    expect(result.current.available).toBe(false);
    act(() => result.current.prefetch());
    await waitFor(() => expect(result.current.available).toBe(true));
    expect(FakeContext.last).toBeNull(); // downloading needed no audio context
  });

  it('never offers the control when the config switches sound effects off', async () => {
    const fetchMock = install();
    const { result } = renderHook(() => useSoundEffects(sfxConfig({ enabled: false })));
    act(() => result.current.prefetch());
    await settle();
    expect(result.current.available).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never offers the control when no file can be loaded, and does not throw', async () => {
    install({}, 'missing');
    const { result } = renderHook(() => useSoundEffects(sfxConfig()));
    act(() => {
      result.current.prefetch();
      result.current.unlock();
    });
    await settle();
    expect(result.current.available).toBe(false);
    expect(() => result.current.play('envelopeOpen')).not.toThrow();
  });

  it('still offers the control when only some files are missing', async () => {
    install({ [DEFAULT_SFX_SOUNDS.letterEmerge]: 'missing', [DEFAULT_SFX_SOUNDS.candleBlow]: 'html' });
    const { result } = renderHook(() => useSoundEffects(sfxConfig()));
    act(() => result.current.prefetch());
    await waitFor(() => expect(result.current.available).toBe(true));
  });

  it('plays after unlock, using the configured volume scaled by the visitor level', async () => {
    install();
    const { result } = renderHook(() => useSoundEffects(sfxConfig({ volume: 0.8 })));
    act(() => {
      result.current.prefetch();
      result.current.unlock();
    });
    await settle();
    act(() => result.current.setLevel(0.5));
    act(() => result.current.play('envelopeOpen'));
    expect(FakeContext.last!.started).toHaveLength(1);
    expect(FakeContext.last!.gains[0]!.gain.value).toBeCloseTo(0.4);
  });

  it('keeps its callbacks the same across renders and state changes, so effects using them never re-run', async () => {
    install();
    const { result, rerender } = renderHook(() => useSoundEffects(sfxConfig()));
    const before = { ...result.current };
    act(() => result.current.prefetch());
    await waitFor(() => expect(result.current.available).toBe(true));
    act(() => result.current.toggle());
    act(() => result.current.setLevel(0.3));
    rerender();
    for (const name of ['unlock', 'play', 'stopAll', 'prefetch', 'toggle', 'setLevel', 'preview'] as const) {
      expect(result.current[name], name).toBe(before[name]);
    }
  });

  it('remembers the switch and volume, under its own key', async () => {
    install();
    const { result, unmount } = renderHook(() => useSoundEffects(sfxConfig()));
    act(() => result.current.prefetch());
    await waitFor(() => expect(result.current.available).toBe(true));
    act(() => result.current.toggle());
    act(() => result.current.setLevel(0.4));
    expect(result.current.on).toBe(false);
    expect(JSON.parse(window.localStorage.getItem('abiad:sfx')!)).toEqual({ on: false, level: 0.4 });
    expect(window.localStorage.getItem('abiad:music')).toBeNull();
    unmount();

    const again = renderHook(() => useSoundEffects(sfxConfig()));
    expect(again.result.current.on).toBe(false);
    expect(again.result.current.level).toBe(0.4);
  });

  it('ignores a damaged saved preference', () => {
    install();
    window.localStorage.setItem('abiad:sfx', '{ not json');
    const { result } = renderHook(() => useSoundEffects(sfxConfig()));
    expect(result.current.on).toBe(true);
    expect(result.current.level).toBe(1);
  });

  it('turning it off silences what is playing and blocks new sounds; turning it on plays a soft tick', async () => {
    install();
    const { result } = renderHook(() => useSoundEffects(sfxConfig()));
    act(() => {
      result.current.prefetch();
      result.current.unlock();
    });
    await settle();
    act(() => result.current.play('envelopeOpen'));
    const context = FakeContext.last!;
    act(() => result.current.toggle());
    expect(context.started[0]!.stop).toHaveBeenCalled();
    act(() => result.current.play('letterEmerge'));
    expect(context.started).toHaveLength(1);

    act(() => result.current.toggle());
    await settle();
    expect(context.started).toHaveLength(2); // the tick
    act(() => result.current.play('letterEmerge'));
    expect(context.started).toHaveLength(3);
  });

  it('is fully independent of the background music', async () => {
    install();
    window.localStorage.setItem('abiad:music', JSON.stringify({ muted: true, paused: false }));
    const { result } = renderHook(() => ({
      sfx: useSoundEffects(sfxConfig()),
      music: useBackgroundMusic({ enabled: true, src: '/audio/birthday-piano.mp3', volume: 0.35 }),
    }));
    act(() => result.current.sfx.prefetch());
    await waitFor(() => expect(result.current.sfx.available).toBe(true));
    expect(result.current.music.muted).toBe(true);
    expect(result.current.sfx.on).toBe(true); // a muted piano does not mute the effects

    act(() => result.current.sfx.toggle());
    expect(result.current.sfx.on).toBe(false);
    expect(result.current.music.muted).toBe(true); // and the effects' switch never unmutes the piano
    expect(JSON.parse(window.localStorage.getItem('abiad:music')!)).toEqual({ muted: true, paused: false });

    act(() => result.current.sfx.toggle());
    act(() => result.current.music.toggleMute());
    expect(result.current.music.muted).toBe(false);
    expect(result.current.sfx.on).toBe(true); // unmuting the music does not touch the effects either
    expect(JSON.parse(window.localStorage.getItem('abiad:sfx')!).on).toBe(true);
  });

  it('releases the audio context when the page goes away', async () => {
    install();
    const { result, unmount } = renderHook(() => useSoundEffects(sfxConfig()));
    act(() => {
      result.current.prefetch();
      result.current.unlock();
    });
    await settle();
    const context = FakeContext.last!;
    unmount();
    expect(context.close).toHaveBeenCalledTimes(1);
  });
});
