import { vi } from 'vitest';

/** Just enough of the Web Audio API for the sound-effects engine, with switches for each browser behaviour. */
export class FakeParam {
  value = 1;
  cancelScheduledValues = vi.fn();
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
}

export class FakeNode {
  connect = vi.fn();
  disconnect = vi.fn();
}

export class FakeGain extends FakeNode {
  gain = new FakeParam();
}

export class FakeSource extends FakeNode {
  buffer: { tag: string; duration: number } | null = null;
  onended: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
  /** What a real source does when its sound runs out. */
  finish() {
    this.onended?.();
  }
}

export type ResumeBehaviour = 'works' | 'refused' | 'hangs';

export class FakeContext {
  static last: FakeContext | null = null;
  static all: FakeContext[] = [];

  state: AudioContextState = 'suspended';
  currentTime = 0;
  destination = new FakeNode();
  sources: FakeSource[] = [];
  gains: FakeGain[] = [];
  /** How the "browser" answers resume(): fine, with a refusal, or never. */
  resumeBehaviour: ResumeBehaviour = 'works';
  /** Where in time the context wakes up, in microtasks; 0 = by the time resume() resolves. */
  resume = vi.fn((): Promise<void> => {
    if (this.resumeBehaviour === 'hangs') return new Promise<void>(() => undefined);
    if (this.resumeBehaviour === 'refused') {
      return Promise.reject(new DOMException('The AudioContext was not allowed to start.', 'NotAllowedError'));
    }
    this.state = 'running';
    return Promise.resolve();
  });
  close = vi.fn((): Promise<void> => {
    this.state = 'closed';
    return Promise.resolve();
  });

  constructor() {
    FakeContext.last = this;
    FakeContext.all.push(this);
  }

  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }

  createBufferSource(): FakeSource {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }

  /** Bytes starting with 0 are "not audio"; anything else decodes to a buffer tagged with its first byte. */
  decodeAudioData(bytes: ArrayBuffer): Promise<{ tag: string; duration: number }> {
    const first = new Uint8Array(bytes)[0];
    if (first === 0) return Promise.reject(new DOMException('Unable to decode audio data', 'EncodingError'));
    return Promise.resolve({ tag: String(first), duration: 1 });
  }

  /** Sources that were told to start, in order. */
  get started(): FakeSource[] {
    return this.sources.filter((source) => source.start.mock.calls.length > 0);
  }

  static reset() {
    FakeContext.last = null;
    FakeContext.all = [];
  }
}

/** Per-URL behaviour for fetchBytes / fetch: a normal file, a 404, a page of HTML, damaged audio, or a network failure. */
export type FileKind = 'ok' | 'missing' | 'html' | 'broken' | 'offline';

export function fileBytes(kind: 'ok' | 'broken', id = 1): ArrayBuffer {
  return new Uint8Array([kind === 'ok' ? id : 0, 1, 2, 3]).buffer;
}

/** Answers like the real fetch would for each kind of file. */
export function fakeFetch(files: Record<string, FileKind>, fallback: FileKind = 'ok') {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const kind = files[url] ?? fallback;
    if (kind === 'offline') throw new TypeError('Failed to fetch');
    if (kind === 'missing') return new Response('Not found', { status: 404 });
    if (kind === 'html') return new Response('<!doctype html><html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response(fileBytes(kind), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
  });
}

/** Lets pending promises (downloads, decoding) settle. */
export const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
