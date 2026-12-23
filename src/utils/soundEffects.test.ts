import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SFX_GAINS } from '../config/soundEffects';
import { FakeContext, fileBytes, settle } from '../test/fakeAudio';
import { LATE_LIMIT_MS, SoundEffects, type SfxStatus, type SoundEffectsOptions } from './soundEffects';

const SOUNDS = { envelopeOpen: '/a.mp3', letterEmerge: '/b.mp3', candleBlow: '/c.mp3', magicalChime: '/d.mp3' };
/** Each file decodes to a buffer tagged with this number, so a test can tell which sound started. */
const TAG: Record<string, number> = { '/a.mp3': 1, '/b.mp3': 2, '/c.mp3': 3, '/d.mp3': 4 };
const ENVELOPE = '1';
const LETTER = '2';
const CANDLE = '3';
const CHIME = '4';

type Kind = 'ok' | 'missing' | 'broken' | 'offline';

function rig(options: Partial<SoundEffectsOptions> & { files?: Record<string, Kind> } = {}) {
  const { files = {}, ...rest } = options;
  const clock = { ms: 0 };
  const statuses: SfxStatus[] = [];
  const fetchBytes = vi.fn(async (url: string) => {
    const kind = files[url] ?? 'ok';
    if (kind === 'offline') throw new TypeError('Failed to fetch');
    if (kind === 'missing') return null;
    return fileBytes(kind === 'broken' ? 'broken' : 'ok', TAG[url] ?? 9);
  });
  const createContext = vi.fn(() => new FakeContext() as unknown as AudioContext);
  const sfx = new SoundEffects({
    sounds: SOUNDS,
    enabled: true,
    volume: 0.65,
    onStatus: (status) => statuses.push(status),
    createContext,
    fetchBytes,
    now: () => clock.ms,
    ...rest,
  });
  const context = () => {
    if (!FakeContext.last) throw new Error('no audio context was created');
    return FakeContext.last;
  };
  const started = () => context().started.map((source) => source.buffer?.tag);
  return { sfx, clock, statuses, fetchBytes, createContext, context, started };
}

/** The usual start: the page fetched early, then the visitor tapped. */
async function tapped(options: Parameters<typeof rig>[0] = {}) {
  const r = rig(options);
  r.sfx.prefetch();
  r.sfx.unlock();
  await settle();
  return r;
}

beforeEach(() => FakeContext.reset());

describe('SoundEffects: nothing before a tap', () => {
  it('downloads files early but creates no audio context and plays nothing', async () => {
    const r = rig();
    r.sfx.prefetch();
    r.sfx.play('envelopeOpen');
    await settle();
    expect(r.fetchBytes).toHaveBeenCalledTimes(4);
    expect(r.createContext).not.toHaveBeenCalled();
    expect(FakeContext.last).toBeNull();
  });

  it('prefetch can be repeated without downloading again', async () => {
    const r = rig();
    r.sfx.prefetch();
    r.sfx.prefetch();
    r.sfx.prefetch();
    expect(r.fetchBytes).toHaveBeenCalledTimes(4);
  });

  it('reports ready once a file has arrived', async () => {
    const r = rig();
    expect(r.sfx.status).toBe('idle');
    r.sfx.prefetch();
    await settle();
    expect(r.sfx.status).toBe('ready');
    expect(r.statuses).toEqual(['ready']);
  });
});

describe('SoundEffects: unlocking', () => {
  it('creates one context on the tap, wakes it, and keeps it for later taps', async () => {
    const r = rig();
    r.sfx.unlock();
    r.sfx.unlock();
    expect(r.createContext).toHaveBeenCalledTimes(1);
    expect(r.context().resume).toHaveBeenCalledTimes(1); // the second call finds it already running
    expect(r.context().state).toBe('running');
  });

  it('sets the master volume to the configured volume times the visitor level', async () => {
    const r = await tapped();
    const master = r.context().gains[0]!;
    expect(master.gain.value).toBeCloseTo(0.65);
    r.sfx.setLevel(0.5);
    expect(master.gain.value).toBeCloseTo(0.325);
    r.sfx.setLevel(7);
    expect(master.gain.value).toBeCloseTo(0.65); // never above the configured volume
    r.sfx.setLevel(-2);
    expect(master.gain.value).toBe(0);
  });

  it('applies a level chosen before the first tap', async () => {
    const r = rig();
    r.sfx.setLevel(0.4);
    r.sfx.unlock();
    expect(r.context().gains[0]!.gain.value).toBeCloseTo(0.26);
  });
});

describe('SoundEffects: playing', () => {
  it('plays the requested sound at its own gain, through the master', async () => {
    const r = await tapped();
    r.sfx.play('candleBlow');
    expect(r.started()).toEqual([CANDLE]);
    const gain = r.context().gains.find((g) => g.gain.value === SFX_GAINS.candleBlow);
    expect(gain).toBeDefined();
    expect(r.context().started[0]!.connect).toHaveBeenCalledWith(gain);
  });

  it('does not stack the same sound while it is still playing', async () => {
    const r = await tapped();
    for (let i = 0; i < 10; i += 1) r.sfx.play('envelopeOpen');
    expect(r.started()).toEqual([ENVELOPE]);
  });

  it('plays it again once it has finished (and releases the nodes)', async () => {
    const r = await tapped();
    r.sfx.play('magicalChime');
    const first = r.context().started[0]!;
    first.finish();
    expect(first.disconnect).toHaveBeenCalled();
    r.sfx.play('magicalChime');
    expect(r.started()).toEqual([CHIME, CHIME]);
  });

  it('lets different sounds overlap', async () => {
    const r = await tapped();
    r.sfx.play('envelopeOpen');
    r.sfx.play('letterEmerge');
    r.sfx.play('candleBlow');
    expect(r.started()).toEqual([ENVELOPE, LETTER, CANDLE]);
  });

  it('can start a sound a moment later on the audio clock', async () => {
    const r = await tapped();
    r.context().currentTime = 10;
    r.sfx.play('magicalChime', { delay: 0.45 });
    expect(r.context().started[0]!.start).toHaveBeenCalledWith(10.45);
    r.sfx.play('letterEmerge', { delay: -3 });
    expect(r.context().started[1]!.start).toHaveBeenCalledWith(10);
  });

  it('ignores a sound that is scheduled and not yet heard', async () => {
    const r = await tapped();
    r.sfx.play('magicalChime', { delay: 1 });
    r.sfx.play('magicalChime');
    expect(r.started()).toEqual([CHIME]);
  });

  it('stays silent for sounds with no file configured', async () => {
    const r = await tapped({ sounds: { ...SOUNDS, letterEmerge: '' } });
    expect(r.fetchBytes).not.toHaveBeenCalledWith('');
    r.sfx.play('letterEmerge');
    r.sfx.play('buttonTap'); // not configured at all
    expect(r.started()).toEqual([]);
  });
});

describe('SoundEffects: the first sound, asked for while files are still decoding', () => {
  it('starts it as soon as it is ready, once, however often it was asked for', async () => {
    const r = rig();
    r.sfx.prefetch();
    r.sfx.unlock();
    r.sfx.play('envelopeOpen'); // nothing decoded yet
    r.sfx.play('envelopeOpen');
    r.sfx.play('envelopeOpen');
    expect(r.started()).toEqual([]);
    await settle();
    expect(r.started()).toEqual([ENVELOPE]);
  });

  it('drops a sound that would arrive too late to belong to its moment', async () => {
    const files: Record<string, () => void> = {};
    const r = rig({
      fetchBytes: (url) => new Promise((resolve) => (files[url] = () => resolve(fileBytes('ok', TAG[url] ?? 9)))),
    });
    r.sfx.unlock();
    r.sfx.play('envelopeOpen');
    r.sfx.play('letterEmerge');
    r.clock.ms = LATE_LIMIT_MS - 100;
    files['/a.mp3']!(); // arrives in time
    await settle();
    expect(r.started()).toEqual([ENVELOPE]);
    r.clock.ms = LATE_LIMIT_MS + 100;
    files['/b.mp3']!(); // arrives too late
    await settle();
    expect(r.started()).toEqual([ENVELOPE]);
  });

  it('does not let a stalled wait block the same sound for ever', async () => {
    const r = await tapped();
    r.context().state = 'suspended';
    r.context().resumeBehaviour = 'hangs';
    r.sfx.play('magicalChime'); // the browser never answers
    await settle();
    expect(r.started()).toEqual([]);
    r.clock.ms = LATE_LIMIT_MS + 1;
    r.context().state = 'running';
    r.sfx.play('magicalChime');
    expect(r.started()).toEqual([CHIME]);
  });
});

describe('SoundEffects: missing and broken files', () => {
  it('plays the sounds that exist and skips the one that does not, without errors', async () => {
    const r = await tapped({ files: { '/b.mp3': 'missing' } });
    r.sfx.play('letterEmerge');
    r.sfx.play('envelopeOpen');
    expect(r.started()).toEqual([ENVELOPE]);
    expect(r.sfx.status).toBe('ready');
  });

  it('treats a network failure like a missing file', async () => {
    const r = await tapped({ files: { '/c.mp3': 'offline' } });
    expect(() => r.sfx.play('candleBlow')).not.toThrow();
    expect(r.started()).toEqual([]);
  });

  it('treats a file that downloads but is not audio as missing', async () => {
    const r = await tapped({ files: { '/d.mp3': 'broken' } });
    r.sfx.play('magicalChime');
    expect(r.started()).toEqual([]);
    expect(r.sfx.status).toBe('ready'); // the other three still work
  });

  it('reports unavailable when every file is missing', async () => {
    const r = await tapped({ files: { '/a.mp3': 'missing', '/b.mp3': 'offline', '/c.mp3': 'missing', '/d.mp3': 'missing' } });
    expect(r.sfx.status).toBe('unavailable');
    expect(r.statuses.at(-1)).toBe('unavailable');
    expect(() => r.sfx.play('envelopeOpen')).not.toThrow();
  });

  it('reports unavailable when every file is damaged', async () => {
    const r = await tapped({ files: { '/a.mp3': 'broken', '/b.mp3': 'broken', '/c.mp3': 'broken', '/d.mp3': 'broken' } });
    expect(r.sfx.status).toBe('unavailable');
  });

  it('survives a browser that cannot create an audio context', async () => {
    const r = rig({
      createContext: () => {
        throw new Error('too many contexts');
      },
    });
    r.sfx.prefetch();
    expect(() => r.sfx.unlock()).not.toThrow();
    expect(() => r.sfx.play('envelopeOpen')).not.toThrow();
    expect(r.sfx.status).toBe('unavailable');
  });
});

describe('SoundEffects: browser playback restrictions', () => {
  it('stays silent, without errors, while the browser refuses to start audio', async () => {
    const r = rig();
    r.sfx.prefetch();
    r.sfx.unlock();
    r.context().state = 'suspended';
    r.context().resumeBehaviour = 'refused';
    await settle();
    expect(() => r.sfx.play('envelopeOpen')).not.toThrow();
    await settle();
    expect(r.started()).toEqual([]);
  });

  it('works again as soon as a later tap gets the context running', async () => {
    const r = rig();
    r.sfx.prefetch();
    r.sfx.unlock();
    r.context().state = 'suspended';
    r.context().resumeBehaviour = 'refused';
    await settle();
    r.sfx.play('envelopeOpen');
    await settle();
    expect(r.started()).toEqual([]);

    r.context().resumeBehaviour = 'works'; // the visitor taps something; the browser now agrees
    r.sfx.unlock();
    await settle();
    r.sfx.play('letterEmerge');
    expect(r.started()).toEqual([LETTER]);
  });

  it('starts a sound that was asked for while the context was still waking up', async () => {
    const r = await tapped();
    r.context().state = 'suspended'; // e.g. the browser slept it
    r.sfx.play('candleBlow');
    expect(r.started()).toEqual([]);
    await settle();
    expect(r.started()).toEqual([CANDLE]);
  });
});

describe('SoundEffects: switches', () => {
  it('does nothing at all when the config turns sound effects off', async () => {
    const r = rig({ enabled: false });
    r.sfx.prefetch();
    r.sfx.unlock();
    r.sfx.play('envelopeOpen');
    await settle();
    expect(r.fetchBytes).not.toHaveBeenCalled();
    expect(r.createContext).not.toHaveBeenCalled();
    expect(r.sfx.status).toBe('unavailable');
  });

  it('does nothing when there is no sound at all configured', async () => {
    const r = rig({ sounds: {} });
    expect(r.sfx.status).toBe('unavailable');
    r.sfx.unlock();
    r.sfx.play('envelopeOpen');
    expect(r.started()).toEqual([]);
  });

  it('is simply unavailable in a browser without Web Audio', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const sfx = new SoundEffects({ sounds: SOUNDS, enabled: true, volume: 1 }); // no test seams: the real detection
    sfx.prefetch();
    sfx.unlock();
    expect(() => sfx.play('envelopeOpen')).not.toThrow();
    expect(sfx.status).toBe('unavailable');
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("the visitor's switch silences what is playing and blocks new sounds until it is turned back on", async () => {
    const r = await tapped();
    r.sfx.play('envelopeOpen');
    r.sfx.setEnabled(false);
    expect(r.context().started[0]!.stop).toHaveBeenCalled();
    r.sfx.play('letterEmerge');
    expect(r.started()).toEqual([ENVELOPE]); // nothing new
    r.sfx.setEnabled(true);
    r.sfx.play('letterEmerge');
    expect(r.started()).toEqual([ENVELOPE, LETTER]);
  });

  it('does not wake the audio when the visitor has switched it off', async () => {
    const r = rig();
    r.sfx.setEnabled(false);
    r.sfx.unlock();
    expect(r.createContext).not.toHaveBeenCalled();
  });
});

describe('SoundEffects: stopping and cleaning up', () => {
  it('stopAll fades everything out, frees the sounds to play again, and cancels sounds still waiting', async () => {
    const r = rig();
    r.sfx.prefetch();
    r.sfx.unlock();
    r.sfx.play('envelopeOpen'); // still decoding: waiting
    r.sfx.stopAll(); // the scene it belonged to is gone
    await settle();
    expect(r.started()).toEqual([]);

    r.sfx.play('letterEmerge');
    r.sfx.play('candleBlow');
    const [letter, candle] = r.context().started;
    r.context().currentTime = 2;
    r.sfx.stopAll();
    for (const source of [letter!, candle!]) expect(source.stop).toHaveBeenCalledWith(2.06);
    expect(r.context().gains.some((g) => g.gain.linearRampToValueAtTime.mock.calls.some(([v, t]) => v === 0 && t === 2.05))).toBe(true);

    r.sfx.play('letterEmerge'); // a replay can play it again straight away
    expect(r.started()).toEqual([LETTER, CANDLE, LETTER]);
  });

  it('a sound that was stopped never calls back into a newer one with the same name', async () => {
    const r = await tapped();
    r.sfx.play('letterEmerge');
    const old = r.context().started[0]!;
    r.sfx.stopAll();
    r.sfx.play('letterEmerge');
    old.finish(); // the old one finally reports that it ended
    r.sfx.play('letterEmerge'); // the new one is still playing, so this is ignored
    expect(r.started()).toEqual([LETTER, LETTER]);
  });

  it('dispose stops everything, closes the context, and is final', async () => {
    const r = await tapped();
    r.sfx.play('envelopeOpen');
    const context = r.context();
    r.sfx.dispose();
    expect(context.started[0]!.stop).toHaveBeenCalled();
    expect(context.close).toHaveBeenCalledTimes(1);
    r.sfx.play('letterEmerge');
    r.sfx.unlock();
    r.sfx.dispose();
    expect(context.close).toHaveBeenCalledTimes(1);
    expect(r.started()).toEqual([ENVELOPE]);
    expect(FakeContext.all).toHaveLength(1);
  });

  it('a download that finishes after dispose changes nothing', async () => {
    let finish: (bytes: ArrayBuffer) => void = () => undefined;
    const r = rig({ fetchBytes: () => new Promise((resolve) => (finish = resolve)) });
    r.sfx.prefetch();
    r.sfx.dispose();
    finish(fileBytes('ok'));
    await settle();
    expect(r.statuses).toEqual([]);
  });
});
