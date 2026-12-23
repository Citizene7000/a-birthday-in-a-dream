import { SFX_GAINS, SFX_NAMES, type SfxName } from '../config/soundEffects';

/**
 * The interactive sound effects engine. It is deliberately separate from the background music
 * (an <audio> element in useBackgroundMusic): different output, different preferences, and neither
 * can mute, pause or restart the other.
 *
 * Built on the Web Audio API because effects need to start at an exact animation moment, overlap
 * the music without fighting it for the media session, and be stopped cleanly on replay.
 *
 * Browser rules this respects:
 *  - Nothing is created or played before `unlock()`, which the page calls inside the first tap.
 *  - A context that is still "suspended" is resumed; if the browser refuses, sounds are skipped
 *    rather than queued, because a sound that arrives seconds late is worse than none.
 *  - Files are fetched ahead of time (plain downloads, no audio context needed) and decoded once
 *    the context exists.
 */

export type SfxStatus = 'idle' | 'ready' | 'unavailable';

/** A sound that could only start later than this after it was asked for is dropped. */
export const LATE_LIMIT_MS = 800;

export interface PlayOptions {
  /** Seconds to wait, on the audio clock, before the sound starts. */
  delay?: number;
}

export interface SoundEffectsOptions {
  /** URL per sound; an empty string (or a missing key) means that sound is off. */
  sounds: Partial<Record<SfxName, string>>;
  /** From birthday.json. When false, every method is a no-op. */
  enabled: boolean;
  /** From birthday.json: the loudest the effects get (0 to 1). */
  volume: number;
  /** Called whenever the status changes. */
  onStatus?: (status: SfxStatus) => void;
  /** Test seams. */
  createContext?: () => AudioContext | null;
  fetchBytes?: (url: string) => Promise<ArrayBuffer | null>;
  now?: () => number;
}

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const clamp01 = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

function defaultCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Context =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Context ? new Context({ latencyHint: 'interactive' }) : null;
}

const hasWebAudio = () =>
  typeof window !== 'undefined' &&
  Boolean(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);

async function defaultFetchBytes(url: string): Promise<ArrayBuffer | null> {
  const response = await fetch(url);
  if (!response.ok) return null;
  // Some hosts answer a missing file with their home page and a 200.
  if (/^text\/html/i.test(response.headers.get('content-type') ?? '')) return null;
  const bytes = await response.arrayBuffer();
  return bytes.byteLength > 0 ? bytes : null;
}

/** decodeAudioData, in the callback form old Safari needs and the promise form everything else uses. */
function decodeAudio(context: BaseAudioContext, bytes: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const result = context.decodeAudioData(bytes, resolve, reject) as Promise<AudioBuffer> | undefined;
      result?.then(resolve, reject);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * iOS plays Web Audio on the "ambient" channel, which the ringer switch silences, while the music
 * (an <audio> element) is already on the "playback" channel. Asking for playback keeps them
 * consistent. Safari 16.4+ only; everywhere else this line does nothing.
 */
function preferPlaybackSession() {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
  } catch {
    // optional
  }
}

export class SoundEffects {
  private readonly urls: Partial<Record<SfxName, string>> = {};
  private readonly configEnabled: boolean;
  private readonly volume: number;
  private readonly supported: boolean;
  private readonly makeContext: () => AudioContext | null;
  private readonly fetchBytes: (url: string) => Promise<ArrayBuffer | null>;
  private readonly now: () => number;
  private readonly onStatus: ((status: SfxStatus) => void) | undefined;

  private userOn = true;
  private level = 1;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;

  private readonly bytes = new Map<SfxName, Promise<ArrayBuffer | null>>();
  private readonly fetched = new Set<SfxName>();
  private readonly decoding = new Map<SfxName, Promise<AudioBuffer | null>>();
  private readonly decoded = new Map<SfxName, AudioBuffer>();
  private readonly missing = new Set<SfxName>();

  /** Sounds that are playing (or scheduled) right now: the duplicate guard. */
  private readonly voices = new Map<SfxName, Voice>();
  /** Sounds asked for while still decoding or waking: name → when they were asked for. */
  private readonly waiting = new Map<SfxName, number>();
  /** Bumped by stopAll(), so a sound that was waiting for a scene that is gone never starts. */
  private generation = 0;
  private disposed = false;
  private current: SfxStatus;

  constructor(options: SoundEffectsOptions) {
    for (const name of SFX_NAMES) {
      const url = options.sounds[name]?.trim();
      if (url) this.urls[name] = url;
    }
    this.configEnabled = options.enabled;
    this.volume = clamp01(options.volume);
    this.makeContext = options.createContext ?? defaultCreateContext;
    this.supported = options.createContext ? true : hasWebAudio();
    this.fetchBytes = options.fetchBytes ?? defaultFetchBytes;
    this.now = options.now ?? (() => performance.now());
    this.onStatus = options.onStatus;
    this.current = this.computeStatus();
  }

  get status(): SfxStatus {
    return this.current;
  }

  /** True when a sound would be allowed to play: the config and the visitor both say yes. */
  get active(): boolean {
    return !this.disposed && this.configEnabled && this.userOn;
  }

  /**
   * Start downloading the files (no audio context needed, so this is allowed before any tap).
   * Safe to call any number of times.
   */
  prefetch(): void {
    if (this.disposed || !this.supported || !this.configEnabled) return;
    for (const name of Object.keys(this.urls) as SfxName[]) {
      const url = this.urls[name];
      if (!url || this.bytes.has(name)) continue;
      const download = this.fetchBytes(url).catch(() => null);
      this.bytes.set(name, download);
      void download.then((data) => {
        if (this.disposed) return;
        if (data) this.fetched.add(name);
        else this.missing.add(name);
        this.refreshStatus();
        if (data && this.context) void this.decode(name);
      });
    }
  }

  /**
   * Create the audio context and wake it up. Call this from inside a click or tap: browsers only
   * allow audio to start from a user gesture. Calling it again later is cheap and also re-wakes a
   * context the browser put back to sleep.
   */
  unlock(): void {
    if (!this.supported || !this.active) return;
    if (!this.context) {
      try {
        this.context = this.makeContext();
      } catch {
        this.context = null;
      }
      if (!this.context) {
        for (const name of Object.keys(this.urls) as SfxName[]) this.missing.add(name);
        this.refreshStatus();
        return;
      }
      preferPlaybackSession();
      this.master = this.context.createGain();
      this.master.gain.value = this.masterGain();
      this.master.connect(this.context.destination);
    }
    void this.wake();
    this.prefetch();
    for (const name of this.bytes.keys()) void this.decode(name);
  }

  /**
   * Play a sound once. Does nothing (and never throws) when sound effects are off, the visitor has
   * not tapped yet, the file is missing, or this sound is already playing.
   */
  play(name: SfxName, { delay = 0 }: PlayOptions = {}): void {
    const context = this.context;
    if (!context || !this.active || !this.urls[name] || this.missing.has(name)) return;
    if (this.voices.has(name)) return;

    const asked = this.now();
    const alreadyWaiting = this.waiting.get(name);
    if (alreadyWaiting !== undefined && asked - alreadyWaiting < LATE_LIMIT_MS) return;

    const buffer = this.decoded.get(name);
    if (buffer && context.state === 'running') {
      this.start(name, buffer, delay);
      return;
    }

    // Not decoded yet, or the context is still waking up: start as soon as both are ready, unless
    // that would be too late to belong to the moment it was asked for.
    this.waiting.set(name, asked);
    const generation = this.generation;
    void Promise.all([this.decode(name), this.running()]).then(([ready, running]) => {
      if (this.waiting.get(name) === asked) this.waiting.delete(name);
      if (!ready || !running) return;
      if (generation !== this.generation || !this.active) return;
      if (this.now() - asked > LATE_LIMIT_MS || this.voices.has(name)) return;
      this.start(name, ready, delay);
    });
  }

  /** Silence everything that is playing or about to, with a very short fade so nothing clicks. */
  stopAll(): void {
    this.generation += 1;
    this.waiting.clear();
    const context = this.context;
    for (const voice of [...this.voices.values()]) {
      try {
        if (context) {
          const at = context.currentTime;
          voice.gain.gain.cancelScheduledValues(at);
          voice.gain.gain.setValueAtTime(voice.gain.gain.value, at);
          voice.gain.gain.linearRampToValueAtTime(0, at + 0.05);
          voice.source.stop(at + 0.06);
        } else {
          voice.source.stop();
        }
      } catch {
        this.disconnect(voice);
      }
    }
    this.voices.clear();
  }

  /** The visitor's switch. Turning it off silences whatever is playing. */
  setEnabled(on: boolean): void {
    this.userOn = on;
    if (!on) this.stopAll();
  }

  /** The visitor's volume slider, 0 to 1, applied on top of the configured volume. */
  setLevel(level: number): void {
    this.level = clamp01(level);
    if (this.master) this.master.gain.value = this.masterGain();
  }

  /** Stop everything and release the audio context. The instance cannot be used afterwards. */
  dispose(): void {
    if (this.disposed) return;
    this.stopAll();
    this.disposed = true;
    const context = this.context;
    this.context = null;
    this.master = null;
    this.bytes.clear();
    this.decoded.clear();
    this.decoding.clear();
    try {
      void context?.close().catch(() => undefined);
    } catch {
      // already closed
    }
  }

  // ───────────── internals ─────────────

  private masterGain(): number {
    return this.volume * this.level;
  }

  private computeStatus(): SfxStatus {
    const names = Object.keys(this.urls) as SfxName[];
    if (!this.supported || !this.configEnabled || names.length === 0) return 'unavailable';
    if (names.every((name) => this.missing.has(name))) return 'unavailable';
    if (names.some((name) => this.fetched.has(name))) return 'ready';
    return 'idle';
  }

  private refreshStatus(): void {
    const next = this.computeStatus();
    if (next === this.current || this.disposed) return;
    this.current = next;
    this.onStatus?.(next);
  }

  private decode(name: SfxName): Promise<AudioBuffer | null> {
    const existing = this.decoding.get(name);
    if (existing) return existing;
    const context = this.context;
    const download = this.bytes.get(name);
    if (!context || !download) return Promise.resolve(null);
    const job = download.then(async (data) => {
      if (!data || this.disposed) return null;
      try {
        const buffer = await decodeAudio(context, data);
        if (this.disposed) return null;
        this.decoded.set(name, buffer);
        return buffer;
      } catch {
        // A file that downloads but is not audio (or is damaged) counts as missing.
        this.fetched.delete(name);
        this.missing.add(name);
        this.refreshStatus();
        return null;
      }
    });
    this.decoding.set(name, job);
    return job;
  }

  /** Ask the browser to start the context. Never rejects; resolves when it answers (or never, if the browser stalls). */
  private wake(): Promise<void> {
    const context = this.context;
    if (!context || context.state === 'running') return Promise.resolve();
    try {
      return Promise.resolve(context.resume()).catch(() => undefined);
    } catch {
      return Promise.resolve();
    }
  }

  private running(): Promise<boolean> {
    const context = this.context;
    if (!context) return Promise.resolve(false);
    if (context.state === 'running') return Promise.resolve(true);
    return this.wake().then(() => context.state === 'running');
  }

  private start(name: SfxName, buffer: AudioBuffer, delay: number): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    try {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = SFX_GAINS[name];
      source.connect(gain);
      gain.connect(master);
      const voice: Voice = { source, gain };
      source.onended = () => {
        if (this.voices.get(name) === voice) this.voices.delete(name);
        this.disconnect(voice);
      };
      this.voices.set(name, voice);
      source.start(context.currentTime + Math.max(0, delay));
    } catch {
      this.voices.delete(name);
    }
  }

  private disconnect(voice: Voice): void {
    try {
      voice.source.disconnect();
      voice.gain.disconnect();
    } catch {
      // already disconnected
    }
  }
}
