import { afterEach, describe, expect, it, vi } from 'vitest';
import { rawConfig, serve } from '../test/fixtures';
import { ConfigError, assetUrl, loadConfig } from './loadConfig';

afterEach(() => vi.unstubAllGlobals());

const failure = async () => loadConfig().then(() => null, (error: unknown) => error as ConfigError);

describe('loadConfig', () => {
  it('returns a validated config', async () => {
    serve(rawConfig());
    const config = await loadConfig();
    expect(config.birthday).toEqual({ date: '2027-01-15', timezone: 'Asia/Ho_Chi_Minh' });
    expect(config.message.paragraphs).toHaveLength(1);
  });

  it('asks for a fresh copy every time, so edits show up', async () => {
    const fetchMock = serve(rawConfig());
    await loadConfig();
    expect(fetchMock).toHaveBeenCalledWith('/data/birthday.json', expect.objectContaining({ cache: 'no-store' }));
  });

  it('reads a file saved with a byte-order mark', async () => {
    serve('\uFEFF' + JSON.stringify(rawConfig()), { raw: true });
    await expect(loadConfig()).resolves.toBeDefined();
  });

  it('reports a missing file', async () => {
    serve('Not found', { status: 404, raw: true });
    const error = await failure();
    expect(error).toBeInstanceOf(ConfigError);
    expect(error?.details.join(' ')).toMatch(/not found/i);
  });

  it('notices a host that answers a missing file with the home page', async () => {
    serve('<!doctype html><html></html>', { raw: true });
    expect((await failure())?.details.join(' ')).toMatch(/not found/i);
  });

  it('reports invalid JSON in plain words', async () => {
    serve('{ "birthday": { "date": "2027-01-15", }', { raw: true });
    expect((await failure())?.details.join(' ')).toMatch(/not valid JSON/);
  });

  it('reports a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    expect((await failure())?.details.join(' ')).toMatch(/could not be downloaded/);
  });

  it('lists every problem with the contents', async () => {
    const bad = rawConfig();
    bad.birthday.date = '2027-02-31';
    bad.birthday.timezone = 'Mars/Base';
    serve(bad);
    const error = await failure();
    expect(error?.details).toHaveLength(2);
    expect(error?.details.join(' ')).toMatch(/birthday\.date/);
    expect(error?.details.join(' ')).toMatch(/birthday\.timezone/);
  });
});

describe('assetUrl', () => {
  it('joins site paths to the deploy base', () => {
    expect(assetUrl('/audio/a.mp3', '/')).toBe('/audio/a.mp3');
    expect(assetUrl('audio/a.mp3', '/')).toBe('/audio/a.mp3');
    expect(assetUrl('/audio/a.mp3', '/gift/')).toBe('/gift/audio/a.mp3');
  });

  it('leaves full web addresses alone', () => {
    expect(assetUrl('https://cdn.example.com/song.mp3', '/gift/')).toBe('https://cdn.example.com/song.mp3');
  });
});
