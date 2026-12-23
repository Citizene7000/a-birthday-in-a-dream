/**
 * End-to-end checks for the 13 scenarios in the brief (plus 14a–14i for the sound effects), run in real Chromium against the
 * production build (dist/). Each test edits a private copy of birthday.json on disk,
 * exactly as the site owner would, and reloads the page.
 *
 *   npm run build && npm run test:e2e
 *
 * One-time setup: npx playwright install chromium
 */
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/ not found. Run "npm run build" first.');
  process.exit(2);
}

// ── a private copy of the build, so tests can edit data/birthday.json freely ──
const site = mkdtempSync(join(tmpdir(), 'abiad-'));
cpSync(dist, site, { recursive: true });
const dataFile = join(site, 'data', 'birthday.json');
const originalJson = readFileSync(dataFile, 'utf8');
const original = JSON.parse(originalJson);
const audioFile = join(site, 'audio', 'birthday-piano.mp3');
const originalAudio = readFileSync(audioFile);
const sfxDir = join(site, 'audio', 'sfx');
const originalSfx = Object.fromEntries(readdirSync(sfxDir).map((name) => [name, readFileSync(join(sfxDir, name))]));

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png' };
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const file = join(site, path === '/' || path === '\\' ? 'index.html' : path);
  if (!file.startsWith(site) || !existsSync(file) || !require_file(file)) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  response.end(readFileSync(file));
});
function require_file(file) {
  try { readFileSync(file); return true; } catch { return false; }
}
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;

const clone = (value) => JSON.parse(JSON.stringify(value));
const setConfig = (mutate) => {
  const next = clone(original);
  mutate?.(next);
  writeFileSync(dataFile, JSON.stringify(next, null, 2));
  return next;
};
const resetFiles = () => {
  writeFileSync(dataFile, originalJson);
  mkdirSync(join(site, 'audio'), { recursive: true });
  writeFileSync(audioFile, originalAudio);
  rmSync(sfxDir, { recursive: true, force: true });
  mkdirSync(sfxDir, { recursive: true });
  for (const [name, bytes] of Object.entries(originalSfx)) writeFileSync(join(sfxDir, name), bytes);
};

const START = Date.parse('2027-01-14T17:00:00Z'); // 2027-01-15 00:00 in Asia/Ho_Chi_Minh
const browser = await chromium.launch();

// ── tiny test harness ──
const results = [];
let current;
const check = (condition, message) => {
  if (!condition) throw new Error(message);
  current.checks += 1;
};
const equal = (actual, expected, label) =>
  check(JSON.stringify(actual) === JSON.stringify(expected), `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);

async function open({ now, fixed = true, viewport = { width: 390, height: 844 }, reducedMotion, timezoneId, touch = true, expectErrors = false } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion, timezoneId, hasTouch: touch && viewport.width < 800, locale: 'vi-VN' });
  if (now !== undefined) {
    if (fixed) await context.clock.setFixedTime(now);
    else await context.clock.install({ time: now });
  }
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error' && !expectErrors) problems.push(`console.error: ${message.text()}`);
  });
  await page.addInitScript(() => {
    window.__marker = 'same-page';
    window.__plays = 0;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      window.__plays += 1;
      return window.__rejectPlay ? Promise.reject(new DOMException('blocked', 'NotAllowedError')) : play.apply(this, args);
    };
  });
  // A passive recorder for everything the sound effects do, so tests can read what a listener would hear.
  await page.addInitScript(() => {
    window.__sfx = []; // start / stop / status events, in order
    window.__contexts = [];
    window.__gains = [];
    window.__audios = [];
    window.__blockAudio = false; // true: the browser refuses to start audio
    const nameOf = (url) => (url ? url.replace(/^.*\/audio\/sfx\//, '').replace(/\.mp3.*$/, '') : '?');
    const bufferUrl = new WeakMap();
    const realFetch = window.fetch;
    window.fetch = async (...args) => {
      const response = await realFetch.apply(window, args);
      const url = String(args[0] instanceof Request ? args[0].url : args[0]);
      if (url.includes('/audio/sfx/')) {
        const arrayBuffer = response.arrayBuffer.bind(response);
        response.arrayBuffer = async () => { const bytes = await arrayBuffer(); bufferUrl.set(bytes, url); return bytes; };
      }
      return response;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (data, ok, fail) {
      const url = bufferUrl.get(data);
      return decode.call(this, data).then(
        (buffer) => { buffer.__name = nameOf(url); ok?.(buffer); return buffer; },
        (error) => { fail?.(error); throw error; },
      );
    };
    const NativeContext = window.AudioContext;
    const nativeState = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state').get;
    window.AudioContext = class extends NativeContext {
      constructor(...args) {
        super(...args);
        window.__contexts.push(this);
        Object.defineProperty(this, 'state', { configurable: true, get: () => (window.__blockAudio ? 'suspended' : nativeState.call(this)) });
        const resume = this.resume.bind(this);
        this.resume = () => (window.__blockAudio ? Promise.reject(new DOMException('The AudioContext was not allowed to start.', 'NotAllowedError')) : resume());
      }
    };
    const createGain = BaseAudioContext.prototype.createGain;
    BaseAudioContext.prototype.createGain = function (...args) { const node = createGain.apply(this, args); window.__gains.push(node); return node; };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
      window.__sfx.push({ kind: 'start', name: this.buffer?.__name ?? '?', at: performance.now(), when, ctxTime: this.context.currentTime, state: this.context.state, duration: this.buffer?.duration ?? 0, status: document.querySelector('[data-testid=birthday-experience]')?.getAttribute('data-status') ?? null });
      return start.call(this, when, ...rest);
    };
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function (...args) {
      window.__sfx.push({ kind: 'stop', name: this.buffer?.__name ?? '?', at: performance.now() });
      return stop.apply(this, args);
    };
    const NativeAudio = window.Audio;
    window.Audio = function (...args) { const element = new NativeAudio(...args); window.__audios.push(element); return element; };
    window.Audio.prototype = NativeAudio.prototype;
    const note = () => {
      const status = document.querySelector('[data-testid=birthday-experience]')?.getAttribute('data-status');
      if (status && window.__lastStatus !== status) { window.__lastStatus = status; window.__sfx.push({ kind: 'status', status, at: performance.now() }); }
    };
    new MutationObserver(note).observe(document, { subtree: true, attributes: true, childList: true, attributeFilter: ['data-status'] });
  });
  await page.goto(base);
  return { page, context, problems };
}

const status = (page) => page.locator('[data-testid=birthday-experience]').getAttribute('data-status');
const waitStatus = (page, wanted, timeout = 20000) =>
  page.waitForFunction((value) => document.querySelector('[data-testid=birthday-experience]')?.getAttribute('data-status') === value, wanted, { timeout });
const openEnvelope = (page) => page.getByRole('button', { name: 'Open your birthday envelope' }).click({ force: true });
const toReading = async (page) => { await openEnvelope(page); await waitStatus(page, 'READING'); };
const skip = (page) => page.getByRole('button', { name: 'Skip animation' }).click();
const toCelebration = async (page) => { await toReading(page); await skip(page); await page.getByRole('button', { name: 'Continue to the celebration' }).click(); await page.getByTestId('celebration-scene').waitFor(); };
const toFinal = async (page) => { await toCelebration(page); await page.getByRole('button', { name: 'Blow out the candles' }).click(); await page.getByRole('button', { name: 'See your final wish' }).click(); await page.getByTestId('final-scene').waitFor(); };
// what the sound effects did, as recorded in the page
const sfxEvents = (page) => page.evaluate(() => window.__sfx.slice());
const startsOf = (events, name) => events.filter((e) => e.kind === 'start' && (name === undefined || e.name === name));
const startNames = (events) => startsOf(events).map((e) => e.name);
const waitStarts = (page, name, count = 1, timeout = 20000) =>
  page.waitForFunction(([wanted, n]) => window.__sfx.filter((e) => e.kind === 'start' && e.name === wanted).length >= n, [name, count], { timeout });
const unlit = (page) => page.waitForFunction(() => document.querySelectorAll('[data-testid=candle][data-lit=true]').length === 0, null, { timeout: 8000 });
const visibleText = (page) => page.evaluate(() => document.body.innerText);
const sidewaysScrollable = (page) => page.evaluate(() => [document.scrollingElement, ...document.querySelectorAll('.scene, .letter-scroll')].some((el) => { const before = el.scrollLeft; el.scrollLeft = 60; const moved = el.scrollLeft !== before; el.scrollLeft = before; return moved; }));

async function test(name, run) {
  if (process.env.ONLY && !name.startsWith(process.env.ONLY)) return;
  current = { name, checks: 0 };
  resetFiles();
  const started = Date.now();
  const contexts = [];
  const track = async (options) => { const opened = await open(options); contexts.push(opened); return opened; };
  try {
    await run(track);
    for (const { problems } of contexts) check(problems.length === 0, `unexpected browser errors: ${problems.join(' | ')}`);
    results.push({ name, ok: true, checks: current.checks, seconds: (Date.now() - started) / 1000 });
    console.log(`  ok   ${name}  (${current.checks} checks, ${((Date.now() - started) / 1000).toFixed(1)}s)`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    console.log(`  FAIL ${name}\n       ${String(error.message).split('\n')[0]}`);
  } finally {
    await Promise.all(contexts.map(({ context }) => context.close()));
  }
}

console.log(`Serving ${site} at ${base}\n`);

// ───────────────────────────── TEST 1 ─────────────────────────────
await test('1  Before the birthday the countdown is shown (in three different browser time zones)', async (track) => {
  for (const timezoneId of ['Asia/Ho_Chi_Minh', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
    const { page } = await track({ now: START - 1000, timezoneId });
    await page.getByTestId('countdown-scene').waitFor();
    equal(await page.getByTestId('birthday-experience').count(), 0, `${timezoneId}: no birthday scene`);
    equal(await page.getByTestId('countdown-seconds').getAttribute('data-value'), '1', `${timezoneId}: one second left`);
    equal(await page.getByRole('heading', { level: 1 }).textContent(), original.countdown.title, 'heading comes from JSON');
    check((await visibleText(page)).includes(original.countdown.subtitle), 'subtitle comes from JSON');
  }
  const { page } = await track({ now: START - (24 * 86400 + 17 * 60 + 50) * 1000 });
  await page.getByTestId('countdown-scene').waitFor();
  const values = await Promise.all(['days', 'hours', 'minutes', 'seconds'].map((u) => page.getByTestId(`countdown-${u}`).getAttribute('data-value')));
  equal(values, ['24', '0', '17', '50'], 'days, hours, minutes, seconds');
});

// ───────────────────────────── TEST 2 ─────────────────────────────
await test('2  At exactly 00:00 in the configured zone the birthday begins (whatever the browser zone)', async (track) => {
  for (const timezoneId of ['Asia/Ho_Chi_Minh', 'America/Los_Angeles', 'Pacific/Kiritimati', 'UTC']) {
    const { page } = await track({ now: START, timezoneId });
    await page.getByTestId('envelope-scene').waitFor();
    equal(await page.getByTestId('countdown-scene').count(), 0, `${timezoneId}: no countdown`);
    equal(await status(page), 'CLOSED', `${timezoneId}: envelope closed`);
  }
});

// ───────────────────────────── TEST 3 ─────────────────────────────
await test('3  After the birthday the experience is shown, never the countdown', async (track) => {
  for (const [label, offsetDays] of [['1 day later', 1], ['45 days later', 45], ['400 days later', 400], ['5 years later', 1826]]) {
    const { page } = await track({ now: START + offsetDays * 86400000 });
    await page.getByTestId('envelope-scene').waitFor();
    equal(await page.getByTestId('countdown-scene').count(), 0, `${label}: no countdown`);
    check(!(await visibleText(page)).includes(original.countdown.title), `${label}: countdown wording absent`);
  }
});

// ───────────────────────────── TEST 4 ─────────────────────────────
await test('4  Refreshing and revisiting after the birthday keeps the experience', async (track) => {
  const { page, context } = await track({ now: START + 3600_000 });
  await page.getByTestId('envelope-scene').waitFor();
  for (let i = 0; i < 3; i += 1) {
    await page.reload();
    await page.getByTestId('envelope-scene').waitFor();
    equal(await page.getByTestId('countdown-scene').count(), 0, `reload ${i + 1}`);
  }
  // A phone whose clock is wrong or reset must not bring the countdown back.
  await context.clock.setFixedTime(START - 20 * 86400000);
  await page.reload();
  await page.getByTestId('envelope-scene').waitFor();
  equal(await page.getByTestId('countdown-scene').count(), 0, 'clock set back a month');
  // A new visit later the same way.
  const again = await context.newPage();
  await again.goto(base);
  await again.getByTestId('envelope-scene').waitFor();
  // Only editing the file changes things: a later date means a fresh countdown.
  setConfig((c) => { c.birthday.date = '2027-06-01'; });
  await page.reload();
  await page.getByTestId('countdown-scene').waitFor();
  await again.close();
});

// ───────────────────────────── TEST 5 ─────────────────────────────
await test('5  The countdown reaches zero with the page open and moves on by itself', async (track) => {
  const { page, context } = await track({ now: START - 3000, fixed: false });
  await page.getByTestId('countdown-scene').waitFor();
  const seconds = Number(await page.getByTestId('countdown-seconds').getAttribute('data-value'));
  check(seconds >= 1 && seconds <= 3, `ticking, now at ${seconds}`);
  await context.clock.fastForward(1000);
  await page.waitForTimeout(300);
  check(Number(await page.getByTestId('countdown-seconds').getAttribute('data-value')) < seconds, 'seconds went down');
  await context.clock.fastForward(3000);
  await page.getByTestId('envelope-scene').waitFor({ timeout: 8000 });
  await page.getByTestId('countdown-scene').waitFor({ state: 'detached', timeout: 8000 });
  equal(await page.evaluate(() => window.__marker), 'same-page', 'no page reload happened');
  check((await page.getByTestId('bloom').count()) === 1, 'the light bloom played');
  await page.waitForTimeout(2500);
  equal(await page.getByTestId('countdown-scene').count(), 0, 'countdown stays gone');
  await context.clock.fastForward(60_000);
  equal(await page.getByTestId('countdown-scene').count(), 0, 'and stays gone a minute later');
});

// ───────────────────────────── TEST 6 ─────────────────────────────
await test('6  Tapping the envelope repeatedly runs only one opening', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await page.getByTestId('envelope-scene').waitFor();
  equal(await page.evaluate(() => window.__plays), 0, 'no audio started before any tap');
  await page.evaluate(() => {
    window.__seen = [];
    const target = document.querySelector('[data-testid=birthday-experience]');
    window.__seen.push(target.dataset.status);
    new MutationObserver(() => window.__seen.push(target.dataset.status)).observe(target, { attributes: true, attributeFilter: ['data-status'] });
    window.__bursts = 0;
    new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach((n) => { if (n.classList?.contains('seal-burst')) window.__bursts += 1; }))).observe(document.body, { childList: true, subtree: true });
  });
  // fifteen rapid taps, then more while it is opening
  await page.evaluate(() => { const b = document.querySelector('.env-button'); for (let i = 0; i < 15; i += 1) b.click(); });
  for (let i = 0; i < 5; i += 1) { await page.waitForTimeout(400); await page.locator('.env-button').click({ force: true, timeout: 500 }).catch(() => undefined); }
  await waitStatus(page, 'READING');
  equal(await page.evaluate(() => window.__seen), ['CLOSED', 'OPENING', 'LETTER_EMERGING', 'READING'], 'each state entered exactly once, in order');
  equal(await page.evaluate(() => window.__bursts), 1, 'the seal dissolved once');
  equal(await page.evaluate(() => window.__plays), 1, 'music started once');
  equal(await page.locator('.env-button').isDisabled().catch(() => true), true, 'button locked');
});

// ───────────────────────────── TEST 7 ─────────────────────────────
await test('7  Skipping the typing shows the whole letter at once (Vietnamese intact)', async (track) => {
  setConfig((c) => { c.message.paragraphs = ['Mong cậu luôn vui vẻ, hạnh phúc, bình an và đạt được tất cả những điều mà cậu mong muốn.', 'Cảm ơn cậu vì đã luôn ở bên cạnh: người bạn tuyệt vời nhất 🌸', 'Chúc cậu một tuổi mới thật nhiều niềm vui!']; });
  const { page } = await track({ now: START + 1000 });
  await toReading(page);
  // while typing, what is shown is always a clean prefix: never half a letter
  const samples = [];
  for (let i = 0; i < 14; i += 1) { samples.push(await page.locator('.typed').allTextContents()); await page.waitForTimeout(150); }
  const first = original.message.title;
  const broken = samples.flat().filter((text) => /[\u0300-\u036f\u031b]$/.test(text.normalize('NFD').slice(-1)) && !text.normalize('NFC').endsWith(text.normalize('NFC').slice(-1)));
  equal(broken, [], 'no dangling accent marks while typing');
  check(await page.locator('.type-cursor').count() === 1, 'cursor blinking while typing');
  const partial = (await page.getByTestId('letter-visible').innerText()).trim();
  check(!partial.includes('Chúc cậu một tuổi mới'), 'not yet complete before skipping');
  check(partial.startsWith(first.slice(0, 2)) || partial.length < 80, 'heading appears first');
  await skip(page);
  await page.waitForTimeout(150);
  const text = await page.getByTestId('letter-visible').innerText();
  const expected = ['Happy Birthday!', 'Chúc mừng sinh nhật!', 'Mong cậu luôn vui vẻ, hạnh phúc, bình an và đạt được tất cả những điều mà cậu mong muốn.', 'Cảm ơn cậu vì đã luôn ở bên cạnh: người bạn tuyệt vời nhất 🌸', 'Chúc cậu một tuổi mới thật nhiều niềm vui!', 'May all your dreams find their way to you.', 'With lots of love ♡'];
  for (const line of expected) check(text.normalize('NFC').includes(line.normalize('NFC')), `letter shows: ${line.slice(0, 30)}…`);
  equal(await page.locator('.type-cursor').count(), 0, 'cursor gone');
  equal(await page.getByRole('button', { name: 'Skip animation' }).count(), 0, 'skip button replaced');
  check(await page.getByRole('button', { name: 'Continue to the celebration' }).isVisible(), 'continue offered');
  equal(await status(page), 'READING', 'skipping does not jump scenes');
});

// ───────────────────────────── TEST 8 ─────────────────────────────
await test('8  Replay resets everything without reloading the page', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await toReading(page);
  // use the player: mute, so we can see the preference survive the replay
  await page.getByRole('button', { name: 'Mute music' }).click();
  await skip(page);
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await page.getByTestId('celebration-scene').waitFor();
  equal(await page.locator('[data-testid=candle][data-lit=true]').count(), 5, 'five candles lit');
  await page.getByRole('button', { name: 'Blow out the candles' }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=candle][data-lit=true]').length === 0);
  await page.getByRole('button', { name: 'See your final wish' }).click();
  await page.getByTestId('final-scene').waitFor();
  check((await visibleText(page)).includes(original.message.finalWish), 'final wish shown');
  check((await visibleText(page)).includes(original.message.signature), 'signature shown');

  await page.getByRole('button', { name: 'Replay the surprise' }).click();
  await waitStatus(page, 'CLOSED');
  await page.locator('[data-testid=envelope-scene]:not([inert])').waitFor();
  await page.getByTestId('final-scene').waitFor({ state: 'detached' });
  equal(await page.evaluate(() => window.__marker), 'same-page', 'the page did not reload');
  equal(await page.getByTestId('countdown-scene').count(), 0, 'no countdown after replay');
  check(await page.getByRole('button', { name: 'Open your birthday envelope' }).isEnabled(), 'envelope can be opened again');
  await page.waitForTimeout(1400);
  equal(await page.getByTestId('wax-seal').evaluate((el) => getComputedStyle(el).opacity), '1', 'seal restored');
  const flap = await page.getByTestId('envelope-flap').evaluate((el) => getComputedStyle(el).transform);
  check(flap === 'none' || /matrix3d?\(1, 0, 0, 0, 0, 1/.test(flap) || /matrix\(1, 0, 0, 1/.test(flap), `flap closed again (${flap})`);
  equal(await page.getByRole('button', { name: 'Unmute music' }).getAttribute('aria-pressed'), 'true', 'mute choice kept');

  // second run: everything starts from scratch
  await openEnvelope(page);
  await waitStatus(page, 'READING');
  await page.waitForTimeout(300);
  const early = await page.locator('.typed').allTextContents();
  check(early.join('').length < 25, `typing restarted from the beginning (${early.join('').length} characters)`);
  await skip(page);
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await page.getByTestId('celebration-scene').waitFor();
  equal(await page.locator('[data-testid=candle][data-lit=true]').count(), 5, 'candles lit again');
  equal(await page.getByTestId('celebration-scene').getAttribute('data-wished'), 'false', 'wish state reset');
});

// ───────────────────────────── TEST 9 ─────────────────────────────
await test('9  A missing music file does not break anything', async (track) => {
  rmSync(audioFile);
  const { page, problems } = await track({ now: START + 1000, expectErrors: true });
  await page.getByTestId('envelope-scene').waitFor();
  await toReading(page);
  await page.getByText('Music unavailable').waitFor({ timeout: 8000 });
  equal(await page.getByRole('button', { name: /music/i }).count(), 0, 'no dead controls');
  await skip(page);
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await page.getByTestId('celebration-scene').waitFor();
  check(problems.filter((p) => p.startsWith('pageerror')).length === 0, 'no script errors');
});
await test('9b A browser that refuses to autoplay shows a gentle prompt, and play works after', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await page.getByTestId('envelope-scene').waitFor();
  await page.evaluate(() => { window.__rejectPlay = true; });
  await toReading(page);
  await page.waitForFunction(() => document.querySelector('[data-testid=music-player]')?.getAttribute('data-status') === 'blocked');
  check((await visibleText(page)).includes('Tap play to start the music'), 'prompt shown');
  await page.evaluate(() => { window.__rejectPlay = false; });
  await page.getByRole('button', { name: 'Play music' }).click();
  await page.waitForFunction(() => document.querySelector('[data-testid=music-player]')?.getAttribute('data-status') === 'playing');
  await page.getByRole('button', { name: 'Pause music' }).click();
  await page.waitForFunction(() => document.querySelector('[data-testid=music-player]')?.getAttribute('data-status') === 'paused');
  await skip(page);
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await page.waitForTimeout(500);
  equal(await page.getByTestId('music-player').getAttribute('data-status'), 'paused', 'scene changes do not restart paused music');
});
await test('9c Music plays after the first tap, once, and continues through every scene', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await page.getByTestId('envelope-scene').waitFor();
  equal(await page.getByTestId('music-player').getAttribute('data-status'), 'idle', 'waiting for a tap');
  await toFinal(page);
  equal(await page.getByTestId('music-player').getAttribute('data-status'), 'playing', 'still playing at the end');
  equal(await page.evaluate(() => window.__plays), 1, 'play() called exactly once across all scenes');
  setConfig((c) => { c.music.enabled = false; });
  await page.reload();
  await page.getByTestId('envelope-scene').waitFor();
  equal(await page.getByTestId('music-player').count(), 0, 'player hidden when music.enabled is false');
});

// ───────────────────────────── TEST 10 ─────────────────────────────
await test('10 Invalid configuration shows a graceful error, never wrong birthday details', async (track) => {
  const cases = [
    ['impossible date', () => setConfig((c) => { c.birthday.date = '2027-02-30'; }), /birthday\.date/],
    ['malformed date', () => setConfig((c) => { c.birthday.date = '15/01/2027'; }), /birthday\.date/],
    ['unsupported time zone', () => setConfig((c) => { c.birthday.timezone = 'Mars/Base'; }), /birthday\.timezone/],
    ['missing paragraphs', () => setConfig((c) => { delete c.message.paragraphs; }), /paragraphs/],
    ['empty object', () => writeFileSync(dataFile, '{}'), /birthday\.date/],
    ['not an object', () => writeFileSync(dataFile, '[1,2,3]'), /JSON object/],
    ['invalid JSON', () => writeFileSync(dataFile, '{ "birthday": { "date": "2027-01-15", }'), /not valid JSON/],
    ['empty file', () => writeFileSync(dataFile, ''), /not valid JSON/],
    ['missing file', () => rmSync(dataFile), /not found/i],
  ];
  for (const [label, arrange, expected] of cases) {
    resetFiles();
    arrange();
    const { page } = await track({ now: START - 5000, expectErrors: true });
    await page.getByTestId('config-error').waitFor();
    const card = await page.getByTestId('config-error').innerText();
    check(/isn.t quite ready/.test(card), `${label}: friendly title`);
    await page.getByText('For the person who made this page').click();
    check(expected.test(await page.getByTestId('config-error').innerText()), `${label}: owner sees why (${expected})`);
    const body = await visibleText(page);
    check(!/undefined|\bnull\b|NaN|\bat \S+ \(|\.tsx?:\d+|TypeError|RangeError/.test(body), `${label}: no raw errors on screen`);
    equal((await page.getByTestId('countdown-scene').count()) + (await page.getByTestId('birthday-experience').count()), 0, `${label}: no birthday content shown`);
  }
  // the owner fixes the file; "Try again" recovers without a reload
  resetFiles();
  setConfig((c) => { c.birthday.date = '2027-02-30'; });
  const { page } = await track({ now: START + 1000, expectErrors: true });
  await page.getByTestId('config-error').waitFor();
  const marker = await page.evaluate(() => window.__marker);
  resetFiles();
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByTestId('envelope-scene').waitFor();
  equal(await page.evaluate(() => window.__marker), marker, 'recovered in place');
});
await test('10b Minor problems fall back to defaults (no error screen, no "undefined")', async (track) => {
  setConfig((c) => { delete c.countdown; delete c.effects; delete c.recipient; delete c.message.greeting; delete c.message.signature; c.music.volume = 9; c.message.title = ''; });
  const { page } = await track({ now: START - 5000 });
  await page.getByTestId('countdown-scene').waitFor();
  check((await visibleText(page)).includes('Something magical is coming...'), 'default countdown wording');
  check(!/undefined|\bnull\b/.test(await visibleText(page)), 'nothing undefined');
  setConfig((c) => { delete c.recipient; delete c.message.greeting; delete c.message.signature; c.message.title = ''; });
  const next = await track({ now: START + 1000 });
  await next.page.getByTestId('envelope-scene').waitFor();
  await toReading(next.page);
  await skip(next.page);
  const letter = await next.page.getByTestId('letter-visible').innerText();
  check(letter.includes('Happy Birthday!') && !/undefined|\bnull\b/.test(letter), 'default title, empty greeting and signature skipped');
});

// ───────────────────────────── TEST 11 ─────────────────────────────
await test('11 Narrow screens: no sideways scroll, controls reachable, nothing covering text', async (track) => {
  const sizes = [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [768, 1024], [1024, 768], [844, 390], [1440, 900]];
  for (const [width, height] of sizes) {
    const label = `${width}x${height}`;
    const audit = async (page, scene) => {
      equal(await sidewaysScrollable(page), false, `${label} ${scene}: no sideways scrolling`);
      const report = await page.evaluate(() => {
        const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && Number(s.opacity) > 0.9 && !el.closest('[inert]'); };
        const buttons = [...document.querySelectorAll('button:not(:disabled)')].filter(visible).filter((b) => !b.closest('.sr-only'));
        const small = buttons.filter((b) => { const r = b.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((b) => (b.ariaLabel || b.textContent).trim());
        const outside = buttons.filter((b) => { const r = b.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map((b) => (b.ariaLabel || b.textContent).trim());
        const covered = [...document.querySelectorAll('h1, .countdown-heading p, .celebration-heading p')].filter((el) => !el.closest('.sr-only')).filter(visible).filter((el) => { const r = el.getBoundingClientRect(); if (r.bottom > innerHeight || r.top < 0) return false; const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return hit && !el.contains(hit) && !hit.contains(el); }).map((el) => el.textContent.trim().slice(0, 30));
        return { small, outside, covered };
      });
      equal(report.small, [], `${label} ${scene}: every control is at least 44px`);
      equal(report.outside, [], `${label} ${scene}: controls inside the screen`);
      equal(report.covered, [], `${label} ${scene}: nothing sits on top of headings`);
    };
    const countdown = await track({ now: START - 90_061_000, viewport: { width, height } });
    await countdown.page.getByTestId('countdown-scene').waitFor();
    await countdown.page.waitForTimeout(700);
    await audit(countdown.page, 'countdown');
    const { page } = await track({ now: START + 1000, viewport: { width, height } });
    await page.getByTestId('envelope-scene').waitFor();
    await page.waitForTimeout(1500);
    await audit(page, 'envelope');
    // the envelope fits on screen and the tap area is big enough
    const box = await page.locator('.env-button').boundingBox();
    check(box.x >= 0 && box.x + box.width <= width + 1 && box.height >= 60, `${label}: envelope fits (${Math.round(box.width)}px wide)`);
    await toReading(page);
    await skip(page);
    await page.waitForTimeout(500);
    await audit(page, 'letter');
    const paper = await page.getByTestId('letter').boundingBox();
    check(paper.x >= 0 && paper.x + paper.width <= width + 1, `${label}: letter inside the screen`);
    const fontSize = await page.locator('.letter-paragraph').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    check(fontSize >= 16, `${label}: body text is ${fontSize}px`);
    await page.getByRole('button', { name: 'Continue to the celebration' }).click();
    await page.getByTestId('celebration-scene').waitFor();
    await page.waitForTimeout(1800);
    await audit(page, 'celebration');
    const cake = await page.locator('.cake').boundingBox();
    check(cake.x >= 0 && cake.x + cake.width <= width + 1, `${label}: cake inside the screen`);
    await page.getByRole('button', { name: 'Blow out the candles' }).click();
    await page.getByRole('button', { name: 'See your final wish' }).click();
    await page.getByTestId('final-scene').waitFor();
    await page.waitForTimeout(1900);
    await audit(page, 'final');
  }
});
await test('11b Candles can be blown out with a swipe, as well as the button', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await toCelebration(page);
  await page.waitForTimeout(1500);
  const box = await page.locator('.cake').boundingBox();
  const y = box.y + box.height * (50 / 410);
  await page.mouse.move(box.x + box.width * 0.3, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, y, { steps: 25 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=candle][data-lit=true]').length === 0, null, { timeout: 4000 });
  equal(await page.getByTestId('celebration-scene').getAttribute('data-wished'), 'true', 'wish made');
  check((await visibleText(page)).includes('Your wish is on its way.'), 'message appears');
});

// ───────────────────────────── TEST 12 ─────────────────────────────
await test('12 Reduced motion: calmer, still complete and usable', async (track) => {
  const { page } = await track({ now: START + 1000, reducedMotion: 'reduce' });
  await page.getByTestId('envelope-scene').waitFor();
  await page.waitForTimeout(800);
  const styles = await page.evaluate(() => {
    const name = (selector) => { const el = document.querySelector(selector); return el ? getComputedStyle(el).animationName : 'absent'; };
    return { drifter: name('.drifter'), cloud: name('.cloud'), float: name('.env-float'), sparkles: document.querySelectorAll('.twinkle').length, visibleDrifters: [...document.querySelectorAll('.drifter')].filter((el) => getComputedStyle(el).display !== 'none').length };
  });
  equal([styles.drifter, styles.cloud, styles.float].every((n) => n === 'none' || n === 'absent'), true, `decorations hold still (${JSON.stringify(styles)})`);
  check(styles.visibleDrifters <= 4, `fewer floating things (${styles.visibleDrifters})`);
  const openedAt = Date.now();
  await toReading(page);
  check(Date.now() - openedAt < 3500, `opening is quick (${Date.now() - openedAt}ms)`);
  // everything still reachable; nothing moves on by itself
  await skip(page);
  await page.waitForTimeout(9500);
  equal(await status(page), 'READING', 'does not hurry the reader along');
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await page.getByTestId('celebration-scene').waitFor();
  equal(await page.getByTestId('confetti').count(), 0, 'no confetti');
  await page.getByRole('button', { name: 'Blow out the candles' }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=candle][data-lit=true]').length === 0);
  await page.waitForTimeout(8000);
  equal(await status(page), 'CELEBRATING', 'celebration waits for the visitor');
  await page.getByRole('button', { name: 'See your final wish' }).click();
  await page.getByTestId('final-scene').waitFor();
  await page.getByRole('button', { name: 'Replay the surprise' }).click();
  await waitStatus(page, 'CLOSED');
  const countdown = await track({ now: START - 5 * 86400000, reducedMotion: 'reduce' });
  await countdown.page.getByTestId('countdown-scene').waitFor();
  equal(await countdown.page.locator('.watch-orbit').evaluate((el) => getComputedStyle(el).animationName), 'none', 'watch star holds still');
});
await test('12b Hidden tabs pause decorative animation', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await page.getByTestId('envelope-scene').waitFor();
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  equal(await page.locator('.cloud').first().evaluate((el) => getComputedStyle(el).animationPlayState), 'paused', 'paused while hidden');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  equal(await page.locator('.cloud').first().evaluate((el) => getComputedStyle(el).animationPlayState), 'running', 'running again when visible');
});

// ───────────────────────────── TEST 13 ─────────────────────────────
await test('13 Editing birthday.json changes the site without touching the code', async (track) => {
  setConfig((c) => {
    c.recipient.nickname = 'Linh';
    c.birthday.date = '2027-03-08'; c.birthday.timezone = 'Europe/Paris';
    c.countdown.title = 'Chỉ còn ít ngày nữa…'; c.countdown.subtitle = 'Một điều bất ngờ đang đến.';
    c.message = { title: 'Sinh nhật vui vẻ!', greeting: 'Gửi Linh yêu quý,', paragraphs: ['Đoạn một.', 'Đoạn hai: có ơ, ư, ê, ô.', 'Đoạn ba.'], finalWish: 'Chúc mọi ước mơ thành sự thật.', signature: 'Thương nhiều, A' };
    c.effects.birthdayCake = false; c.effects.confetti = false;
  });
  const parisStart = Date.parse('2027-03-07T23:00:00Z'); // midnight in Paris (UTC+1 in March, before DST)
  const before = await track({ now: parisStart - 10 * 86400000 - 30_000 });
  await before.page.getByTestId('countdown-scene').waitFor();
  equal(await before.page.getByRole('heading', { level: 1 }).textContent(), 'Chỉ còn ít ngày nữa…', 'new countdown title');
  equal(await before.page.getByTestId('countdown-days').getAttribute('data-value'), '10', 'days follow the new date');
  check((await visibleText(before.page)).includes('Một điều bất ngờ đang đến.'), 'new subtitle');

  const one = await track({ now: parisStart - 1000 });
  await one.page.getByTestId('countdown-scene').waitFor();
  const two = await track({ now: parisStart });
  await two.page.getByTestId('envelope-scene').waitFor();

  await toReading(two.page);
  await skip(two.page);
  const text = await two.page.getByTestId('letter-visible').innerText();
  for (const line of ['Sinh nhật vui vẻ!', 'Gửi Linh yêu quý,', 'Đoạn một.', 'Đoạn hai: có ơ, ư, ê, ô.', 'Đoạn ba.', 'Chúc mọi ước mơ thành sự thật.', 'Thương nhiều, A']) check(text.includes(line), `letter shows ${line}`);
  check(!text.includes('Happy Birthday!'), 'old title gone');
  await two.page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await two.page.getByTestId('celebration-scene').waitFor();
  await two.page.waitForTimeout(1500);
  equal(await two.page.locator('.cake').count(), 0, 'cake switched off');
  equal(await two.page.getByTestId('confetti').count(), 0, 'confetti switched off');
  check((await visibleText(two.page)).includes('Linh'), 'nickname under the headline');
  await two.page.getByRole('button', { name: 'See your final wish' }).click();
  await two.page.getByTestId('final-scene').waitFor();
  check((await visibleText(two.page)).includes('Chúc mọi ước mơ thành sự thật.'), 'new final wish');
});

// ───────────────────────────── TEST 14: sound effects ─────────────────────────────
await test('14a Each sound plays at its own animation moment, once, and plays again after Replay', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await page.getByTestId('envelope-scene').waitFor();
  await page.getByTestId('sfx-control').waitFor(); // the files have downloaded
  await page.waitForTimeout(1200);
  equal(await page.evaluate(() => window.__contexts.length), 0, 'no audio context before the first tap');
  equal(startNames(await sfxEvents(page)), [], 'silence before the first tap');

  // the first tap, made the way a phone makes it: a touch; then fifteen impatient ones
  await page.getByRole('button', { name: 'Open your birthday envelope' }).tap({ force: true });
  await waitStarts(page, 'envelope-open');
  await page.evaluate(() => { const b = document.querySelector('.env-button'); for (let i = 0; i < 15; i += 1) b.click(); });
  await waitStatus(page, 'READING');
  await waitStarts(page, 'magical-chime');
  await page.waitForTimeout(600);
  let events = await sfxEvents(page);
  equal(startNames(events), ['envelope-open', 'letter-emerge', 'magical-chime'], 'opening, letter, sparkle: once each, in this order');
  equal(await page.evaluate(() => window.__contexts.length), 1, 'one audio context for the whole visit');
  equal(await page.evaluate(() => window.__contexts[0].state), 'running', 'the tap unlocked audio');

  const at = (status) => events.find((e) => e.kind === 'status' && e.status === status).at;
  const [open] = startsOf(events, 'envelope-open');
  const [letter] = startsOf(events, 'letter-emerge');
  const [chime] = startsOf(events, 'magical-chime');
  check(open.status === 'OPENING' && open.at - at('OPENING') < 250, `opening sound starts with the opening (${Math.round(open.at - at('OPENING'))}ms after the state began)`);
  check(open.duration > 2 && letter.duration > 2 && chime.duration > 1, 'all three files decoded as real audio');
  check(letter.status === 'LETTER_EMERGING', 'letter sound belongs to the letter-emerging state');
  const lateBy = letter.at - at('LETTER_EMERGING');
  check(lateBy > 250 && lateBy < 800, `letter sound waits for the rise itself, which begins 350ms after the flap (${Math.round(lateBy)}ms)`);
  check(letter.at - open.at > 2500, `letter sound is not at the click (${Math.round(letter.at - open.at)}ms later)`);
  check(chime.status === 'READING' && chime.at - at('READING') < 250, `sparkle as the letter settles (${Math.round(chime.at - at('READING'))}ms after reading begins)`);
  check(Math.abs(letter.at + letter.duration * 1000 - chime.at) < 600, 'the paper sound ends as the sparkle begins');
  const gain = await page.evaluate(() => window.__gains[0].gain.value);
  check(Math.abs(gain - 0.65) < 0.001, `master volume is the configured 0.65 (${gain})`);

  await skip(page);
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await page.getByTestId('celebration-scene').waitFor();
  await waitStarts(page, 'celebration-chime');
  await page.waitForTimeout(1500);
  equal(startsOf(await sfxEvents(page), 'candle-blow').length, 0, 'no candle sound while the candles are lit');

  await page.getByRole('button', { name: 'Blow out the candles' }).click();
  await unlit(page);
  await waitStarts(page, 'magical-chime', 2);
  await page.waitForTimeout(2500);
  events = await sfxEvents(page);
  equal(startsOf(events, 'candle-blow').length, 1, 'one candle sound for the whole blow');
  const sparkle = startsOf(events, 'magical-chime')[1];
  const delay = sparkle.when - sparkle.ctxTime;
  check(delay > 0.3 && delay < 0.5, `the sparkle follows the blow by about half a second (${delay.toFixed(2)}s)`);
  const before = startNames(events).length;
  const box = await page.locator('.cake').boundingBox();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * (50 / 410));
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * (50 / 410), { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  equal(startNames(await sfxEvents(page)).length, before, 'sweeping over candles that are already out makes no sound');

  await page.getByRole('button', { name: 'See your final wish' }).click();
  await waitStarts(page, 'scene-transition');
  equal(startsOf(await sfxEvents(page), 'scene-transition')[0].status, 'FINISHED', 'arrival sound belongs to the final scene');

  // Replay while that sound is still ringing: it is cut, and nothing plays by itself afterwards
  await page.getByTestId('sfx-volume').fill('0.5'); // a visitor's choice, which Replay must keep
  const mark = (await sfxEvents(page)).length;
  await page.getByRole('button', { name: 'Replay the surprise' }).dispatchEvent('click');
  await waitStatus(page, 'CLOSED');
  await page.waitForTimeout(1800);
  events = await sfxEvents(page);
  const after = events.slice(mark);
  check(after.some((e) => e.kind === 'stop' && e.name === 'scene-transition'), 'replay stopped the sound that was still playing');
  equal(startNames(after), ['button-tap'], 'after Replay only its own soft tick is heard');
  equal(await page.evaluate(() => window.__marker), 'same-page', 'the page did not reload');
  equal(await page.getByTestId('sfx-volume').getAttribute('aria-valuetext'), '50%', "the visitor's volume survives Replay");
  equal(await page.getByTestId('sfx-toggle').getAttribute('aria-pressed'), 'true', "and so does the switch");
  check(Math.abs((await page.evaluate(() => window.__gains[0].gain.value)) - 0.325) < 0.001, 'the engine kept the level too');

  // the second run: every guard has been reset
  await page.locator('[data-testid=envelope-scene]:not([inert])').waitFor();
  await openEnvelope(page);
  await waitStatus(page, 'READING');
  await waitStarts(page, 'magical-chime', 3);
  events = await sfxEvents(page);
  equal(startsOf(events, 'envelope-open').length, 2, 'opening sound plays again');
  equal(startsOf(events, 'letter-emerge').length, 2, 'letter sound plays again');
  equal(await page.evaluate(() => window.__contexts.length), 1, 'still one audio context');
  await skip(page);
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await page.getByTestId('celebration-scene').waitFor();
  await page.getByRole('button', { name: 'Blow out the candles' }).click();
  await unlit(page);
  await waitStarts(page, 'candle-blow', 2);
  equal(startsOf(await sfxEvents(page), 'candle-blow').length, 2, 'candle sound plays again, once');
});

await test('14b A swipe across the candles gives one candle sound and one sparkle, and only for flames that were lit', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await toCelebration(page);
  await page.waitForTimeout(1500);
  const box = await page.locator('.cake').boundingBox();
  const y = box.y + box.height * (50 / 410);
  // put out some of them, wait, then the rest
  await page.mouse.move(box.x + box.width * 0.2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const lit = await page.locator('[data-testid=candle][data-lit=true]').count();
  check(lit > 0 && lit < 5, `part of the cake is dark, part is lit (${lit} lit)`);
  await waitStarts(page, 'candle-blow');
  equal(startsOf(await sfxEvents(page), 'magical-chime').length, 1, 'no sparkle until the last flame is out (only the letter one so far)');
  await page.mouse.move(box.x + box.width * 0.45, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.95, y, { steps: 15 });
  await page.mouse.up();
  await unlit(page);
  await waitStarts(page, 'magical-chime', 2);
  await page.waitForTimeout(2000);
  const events = await sfxEvents(page);
  check(startsOf(events, 'candle-blow').length >= 1 && startsOf(events, 'candle-blow').length <= 2, `a candle sound per burst of flames (${startsOf(events, 'candle-blow').length})`);
  equal(startsOf(events, 'magical-chime').length, 2, 'one sparkle for the wish');
});

await test('14c Muting the effects leaves the music playing, and muting the music leaves the effects playing', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await page.getByTestId('sfx-control').waitFor();
  await toReading(page);
  await page.waitForFunction(() => document.querySelector('[data-testid=music-player]')?.getAttribute('data-status') === 'playing');
  const music = () => page.evaluate(() => ({ paused: window.__audios[0].paused, muted: window.__audios[0].muted, volume: window.__audios[0].volume }));
  equal(await music(), { paused: false, muted: false, volume: 0.35 }, 'music plays at its own volume');

  // effects off: the music does not notice
  await page.getByTestId('sfx-toggle').click();
  equal(await page.getByTestId('sfx-toggle').getAttribute('aria-pressed'), 'false', 'the effects switch shows off');
  equal(await music(), { paused: false, muted: false, volume: 0.35 }, 'music untouched by switching effects off');
  equal(await page.getByRole('button', { name: 'Mute music' }).getAttribute('aria-pressed'), 'false', 'music player still says unmuted');
  equal(await page.evaluate(() => window.__plays), 1, 'music was not restarted');
  const quiet = startNames(await sfxEvents(page)).length;
  await skip(page);
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await page.getByTestId('celebration-scene').waitFor();
  await page.waitForTimeout(1500);
  equal(startNames(await sfxEvents(page)).length, quiet, 'not one effect while they are off, in any scene');
  equal((await music()).paused, false, 'music still playing through the scene change');

  // music muted, effects still off: muting the music does not turn the effects on
  await page.getByRole('button', { name: 'Mute music' }).click();
  equal(await page.getByTestId('sfx-toggle').getAttribute('aria-pressed'), 'false', 'muting the music left the effects switch alone');
  equal((await music()).muted, true, 'music is muted');

  // effects back on while the music is muted: they play, the music stays muted
  await page.getByTestId('sfx-toggle').click();
  equal(await page.getByRole('button', { name: 'Unmute music' }).getAttribute('aria-pressed'), 'true', 'music still muted after switching effects on');
  equal((await music()).muted, true, 'the audio element itself is still muted');
  await waitStarts(page, 'button-tap');
  await page.getByRole('button', { name: 'Blow out the candles' }).click();
  await waitStarts(page, 'candle-blow');
  const saved = await page.evaluate(() => ({ sfx: JSON.parse(localStorage.getItem('abiad:sfx')), music: JSON.parse(localStorage.getItem('abiad:music')) }));
  equal([saved.sfx.on, saved.music.muted], [true, true], 'two separate saved preferences');

  // each remembered on the next visit
  await page.getByTestId('sfx-toggle').click();
  await page.reload();
  await page.getByTestId('sfx-control').waitFor();
  equal(await page.getByTestId('sfx-toggle').getAttribute('aria-pressed'), 'false', 'effects stay off next time');
  equal(await page.getByRole('button', { name: 'Unmute music' }).count(), 1, 'music stays muted next time');
  await page.getByTestId('sfx-toggle').click();
  await page.waitForTimeout(300);
  equal(await page.getByRole('button', { name: 'Unmute music' }).count(), 1, 'switching effects on does not unmute the music');
});

await test('14d The volume slider scales the effects, previews itself, and never touches the music', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await page.getByTestId('sfx-control').waitFor();
  const slider = page.getByTestId('sfx-volume');
  equal(await slider.getAttribute('aria-valuetext'), '100%', 'starts at the configured volume');
  await openEnvelope(page);
  await waitStarts(page, 'envelope-open');
  const gain = () => page.evaluate(() => window.__gains[0].gain.value);
  check(Math.abs((await gain()) - 0.65) < 0.001, 'configured 0.65');
  await slider.fill('0.5');
  check(Math.abs((await gain()) - 0.325) < 0.001, `half the slider is half the volume (${await gain()})`);
  await slider.fill('0.1');
  check(Math.abs((await gain()) - 0.065) < 0.001, 'lowest setting is quiet but not silent');
  equal(await page.evaluate(() => window.__audios[0].volume), 0.35, 'the music volume is its own');
  equal(JSON.parse(await page.evaluate(() => localStorage.getItem('abiad:sfx'))).level, 0.1, 'remembered');

  // keyboard, with a preview tick once the key is released
  await slider.focus();
  await page.waitForFunction(() => window.__sfx.every((e) => e.name !== 'button-tap'));
  await page.keyboard.press('ArrowRight');
  await waitStarts(page, 'button-tap');
  equal(await slider.getAttribute('aria-valuetext'), '15%', 'arrow key moves one step');
  check(Math.abs((await gain()) - 0.0975) < 0.001, 'and the gain follows');
  equal(await page.getByTestId('music-player').getAttribute('data-status'), 'playing', 'music unaffected');

  // the slider can be set above the configured volume? never
  await slider.fill('1');
  check((await gain()) <= 0.65 + 1e-9, 'never louder than the configured volume');

  // the owner's volume is the ceiling, and a reload keeps the visitor's level
  setConfig((c) => { c.soundEffects.volume = 0.4; });
  await page.reload();
  await page.getByTestId('sfx-control').waitFor();
  await openEnvelope(page);
  await waitStarts(page, 'envelope-open');
  check(Math.abs((await gain()) - 0.4) < 0.001, `configured volume 0.4 is honoured (${await gain()})`);
});

await test('14e soundEffects in birthday.json: off, per-sound, custom files, mistakes, and old configs', async (track) => {
  const requests = (page) => { const urls = []; page.on('request', (r) => { if (r.url().includes('/audio/sfx/')) urls.push(r.url().split('/audio/sfx/')[1]); }); return urls; };
  const play = async (page) => { await toFinal(page); await page.waitForTimeout(600); return sfxEvents(page); };

  // switched off: no control, no download, no context, no sound — and the music is untouched
  setConfig((c) => { c.soundEffects.enabled = false; });
  let one = await track({ now: START + 1000 });
  const asked = requests(one.page);
  await one.page.reload();
  await one.page.getByTestId('envelope-scene').waitFor();
  const off = await play(one.page);
  equal(startNames(off), [], 'enabled:false is silent');
  equal(await one.page.getByTestId('sfx-control').count(), 0, 'and shows no control');
  equal(await one.page.evaluate(() => window.__contexts.length), 0, 'and creates no audio context');
  equal(asked, [], 'and downloads nothing');
  equal(await one.page.getByTestId('music-player').getAttribute('data-status'), 'playing', 'the music is unaffected');

  // one sound switched off with an empty path, one replaced by a file of the owner's own
  writeFileSync(join(sfxDir, 'my-opening.mp3'), originalSfx['envelope-open.mp3']);
  setConfig((c) => { c.soundEffects.sounds.candleBlow = ''; c.soundEffects.sounds.envelopeOpen = '/audio/sfx/my-opening.mp3'; });
  one = await track({ now: START + 1000 });
  const log = await play(one.page);
  check(startNames(log).includes('my-opening') && !startNames(log).includes('envelope-open'), 'the replaced file is the one that plays');
  check(!startNames(log).includes('candle-blow'), 'an empty path silences just that sound');
  check(startNames(log).includes('magical-chime') && startNames(log).includes('celebration-chime'), 'the others still play');

  // mistakes in the block: warnings only, defaults used, nothing broken on screen
  setConfig((c) => { c.soundEffects = { volume: 'very loud', sounds: { envelopeOpen: 12, mystery: '/x.mp3', candleBlow: 'javascript:alert(1)' } }; });
  one = await track({ now: START + 1000 });
  const mistaken = await play(one.page);
  equal(await one.page.getByTestId('config-error').count(), 0, 'no error screen for a sound-effects mistake');
  check(startNames(mistaken).includes('envelope-open'), 'default sound used where the value was wrong');
  check(!startNames(mistaken).includes('candle-blow'), 'an unsafe address is refused');
  check(!/undefined|\bnull\b|NaN/.test(await visibleText(one.page)), 'nothing technical on screen');
  check(Math.abs((await one.page.evaluate(() => window.__gains[0].gain.value)) - 0.65) < 0.001, 'default volume');

  // a config written before sound effects existed
  setConfig((c) => { delete c.soundEffects; });
  one = await track({ now: START + 1000 });
  const old = await play(one.page);
  check(startNames(old).includes('envelope-open') && startNames(old).includes('candle-blow'), 'an old birthday.json gets the default sounds');
});

await test('14f Missing or damaged sound files never break the site', async (track) => {
  const errorsOf = (problems) => problems.filter((p) => p.startsWith('pageerror'));

  // every file gone
  rmSync(sfxDir, { recursive: true, force: true });
  let one = await track({ now: START + 1000, expectErrors: true });
  await one.page.getByTestId('envelope-scene').waitFor();
  await toFinal(one.page);
  equal(startNames(await sfxEvents(one.page)), [], 'nothing plays');
  equal(await one.page.getByTestId('sfx-control').count(), 0, 'no dead control is offered');
  equal(errorsOf(one.problems), [], 'no script errors');
  equal(await one.page.getByTestId('music-player').getAttribute('data-status'), 'playing', 'the music still plays');
  check((await visibleText(one.page)).includes(original.message.finalWish), 'the journey still completes');
  check(!/undefined|\bnull\b|\bNaN\b|\bError\b|failed to|Unable to/.test(await visibleText(one.page)), 'no raw error text shown to the visitor');

  // one file gone: the rest still work
  resetFiles();
  rmSync(join(sfxDir, 'letter-emerge.mp3'));
  one = await track({ now: START + 1000, expectErrors: true });
  await one.page.getByTestId('sfx-control').waitFor();
  await toReading(one.page);
  await waitStarts(one.page, 'magical-chime');
  equal(startNames(await sfxEvents(one.page)), ['envelope-open', 'magical-chime'], 'the missing letter sound is skipped, the rest play');
  equal(errorsOf(one.problems), [], 'no script errors');

  // a file that is not audio at all (and one a host answers with a web page)
  resetFiles();
  writeFileSync(join(sfxDir, 'candle-blow.mp3'), 'this is not audio');
  writeFileSync(join(sfxDir, 'scene-transition.mp3'), '<!doctype html><html><body>Not found</body></html>');
  one = await track({ now: START + 1000, expectErrors: true });
  await one.page.getByTestId('sfx-control').waitFor();
  const damaged = await (async () => { await toFinal(one.page); await one.page.waitForTimeout(1200); return sfxEvents(one.page); })();
  check(!startNames(damaged).includes('candle-blow') && !startNames(damaged).includes('scene-transition'), 'damaged files stay silent');
  check(startNames(damaged).includes('envelope-open') && startNames(damaged).includes('celebration-chime'), 'healthy files still play');
  equal(errorsOf(one.problems), [], 'no script errors');
  equal(await one.page.getByTestId('final-scene').count(), 1, 'the journey completes');
});

await test('14g A browser that refuses to start audio is handled gracefully, and nothing arrives late', async (track) => {
  const { page } = await track({ now: START + 1000 });
  await page.getByTestId('sfx-control').waitFor();
  await page.evaluate(() => { window.__blockAudio = true; });
  await toReading(page);
  equal(startNames(await sfxEvents(page)), [], 'blocked: no sound, no error, and the animation runs on');
  equal(await page.getByTestId('music-player').getAttribute('data-status'), 'playing', 'the music is a separate thing and plays');
  await page.waitForTimeout(1200);

  await page.evaluate(() => { window.__blockAudio = false; }); // the browser now agrees
  await skip(page); // any tap wakes the audio again
  await waitStarts(page, 'button-tap');
  await page.getByRole('button', { name: 'Continue to the celebration' }).click();
  await waitStarts(page, 'celebration-chime');
  const names = startNames(await sfxEvents(page));
  check(!names.includes('envelope-open') && !names.includes('letter-emerge') && names.filter((n) => n === 'magical-chime').length === 0, `old sounds did not arrive late (${names.join(', ')})`);
  equal(await page.getByTestId('sfx-control').getAttribute('data-on'), 'true', 'the control kept showing the visitor\'s choice');
});

await test('14h Desktop: mouse and keyboard work, and the effects can be reached by keyboard', async (track) => {
  const { page } = await track({ now: START + 1000, viewport: { width: 1280, height: 720 }, touch: false });
  await page.getByTestId('sfx-control').waitFor();
  const reached = [];
  for (let i = 0; i < 12 && !reached.includes('sfx-volume'); i += 1) {
    await page.keyboard.press('Tab');
    reached.push(await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.className ?? ''));
  }
  check(reached.includes('sfx-toggle') && reached.includes('sfx-volume'), `Tab reaches the switch and the slider (${reached.join(' → ')})`);
  await page.getByTestId('sfx-toggle').focus();
  await page.keyboard.press('Space');
  equal(await page.getByTestId('sfx-toggle').getAttribute('aria-pressed'), 'false', 'Space switches the effects off');
  await page.keyboard.press('Enter');
  equal(await page.getByTestId('sfx-toggle').getAttribute('aria-pressed'), 'true', 'Enter switches them on');
  await waitStarts(page, 'button-tap');

  await page.locator('.env-button').focus();
  await page.keyboard.press('Enter');
  await waitStarts(page, 'envelope-open');
  await waitStatus(page, 'READING');
  await waitStarts(page, 'magical-chime');
  equal(startsOf(await sfxEvents(page), 'envelope-open').length, 1, 'once, by keyboard');
  const hit = await page.evaluate(() => { const r = document.querySelector('.sfx-toggle').getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el?.closest('.sfx-toggle') !== null; });
  equal(hit, true, 'nothing covers the switch');
});

await test('14i The new control fits beside the music player at every size, leaves the music player exactly where it was, and is easy to touch', async (track) => {
  // Where the original music pill sat (left, top, right, bottom) before sound effects existed, measured on the first delivery.
  const wasNormal = { 320: [206.8, 11.2, 308.8, 65.2], 360: [246.8, 11.2, 348.8, 65.2], 390: [276.8, 11.2, 378.8, 65.2], 768: [654.8, 11.2, 756.8, 65.2], 1280: [1166.8, 11.2, 1268.8, 65.2] };
  const wasBlocked = { 320: [46, 11, 309, 65], 360: [86, 11, 349, 65] };
  const wasMissing = { 320: [159.9, 11.2, 308.8, 50], 360: [199.9, 11.2, 348.8, 50], 390: [229.9, 11.2, 378.8, 50] };
  const near = (actual, expected, label) => check(expected.every((value, i) => Math.abs(actual[i] - value) <= 1.2), `${label}: music pill at ${JSON.stringify(actual.map(Math.round))}, was ${JSON.stringify(expected.map(Math.round))}`);
  const apart = (a, b) => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
  const measure = (page) => page.evaluate(() => {
    const box = (selector) => { const el = document.querySelector(selector); if (!el) return null; const r = el.getBoundingClientRect(); const shown = getComputedStyle(el).display !== 'none' && r.width > 0; return shown ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height } : null; };
    return { sfx: box('.sfx'), music: box('.music'), toggle: box('.sfx-toggle'), slider: box('.sfx-volume'), title: box('#envelope-title'), width: innerWidth };
  });
  const rect = (m) => [m.left, m.top, m.right, m.bottom];

  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024], [844, 390], [1280, 720]]) {
    for (const state of ['normal', 'blocked', 'unavailable']) {
      const label = `${width}x${height} ${state}`;
      if (state === 'unavailable') rmSync(audioFile, { force: true });
      else resetFiles();
      const { page } = await track({ now: START + 1000, viewport: { width, height }, expectErrors: state === 'unavailable' });
      await page.getByTestId('envelope-scene').waitFor();
      await page.getByTestId('sfx-control').waitFor();
      await page.waitForTimeout(1200);
      if (state === 'blocked') {
        await page.evaluate(() => { window.__rejectPlay = true; });
        await openEnvelope(page);
        await page.waitForFunction(() => document.querySelector('[data-testid=music-player]')?.getAttribute('data-status') === 'blocked');
      }
      if (state === 'unavailable') await page.getByText('Music unavailable').waitFor({ timeout: 8000 });
      await page.waitForTimeout(500);
      const m = await measure(page);

      // the music pill has not moved by a pixel
      const anchor = { normal: wasNormal, blocked: wasBlocked, unavailable: wasMissing }[state][width];
      if (anchor) near(rect(m.music), anchor, label);

      const gone = state === 'blocked' && width <= 349; // the narrowest phones, during the "tap play" prompt
      if (gone) {
        equal(m.sfx, null, `${label}: the effects pill steps aside instead of covering the page`);
      } else {
        check(m.toggle.width >= 43.5 && m.toggle.height >= 43.5, `${label}: switch is at least 44px (${Math.round(m.toggle.width)}x${Math.round(m.toggle.height)})`);
        check(m.sfx.left >= 0 && m.sfx.right <= m.width + 0.5, `${label}: effects control inside the screen`);
        check(apart(m.sfx, m.music), `${label}: the two controls do not overlap`);
        check(Math.abs(m.sfx.top - m.music.top) < 1, `${label}: one row, no wrapping (${Math.round(m.sfx.top)} vs ${Math.round(m.music.top)})`);
      }
      const compact = state !== 'normal' && width <= 600;
      if (!gone && !compact) check(m.slider && m.slider.height >= 43.5 && m.slider.width >= 60, `${label}: slider is easy to grab (${m.slider && `${Math.round(m.slider.width)}x${Math.round(m.slider.height)}`})`);
      if (!gone && compact) equal(m.slider, null, `${label}: slider waits until the music pill is back to normal`);
      check(m.music.left >= 0 && m.music.right <= m.width + 0.5, `${label}: music control inside the screen`);
      if (state === 'normal' && m.title) check(apart(m.sfx, m.title) && apart(m.music, m.title), `${label}: neither control sits on the heading`);
      equal(await sidewaysScrollable(page), false, `${label}: no sideways scrolling`);

      if (state === 'blocked' && width <= 430) {
        await waitStatus(page, 'READING');
        await page.waitForTimeout(500);
        const covered = await page.evaluate(() => {
          const pills = ['.sfx', '.music'].map((selector) => document.querySelector(selector)).filter((el) => el && getComputedStyle(el).display !== 'none').map((el) => el.getBoundingClientRect());
          const overlaps = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
          return [...document.querySelectorAll('[data-testid=letter-visible] p')].filter((p) => p.textContent.trim()).filter((p) => pills.some((pill) => overlaps(p.getBoundingClientRect(), pill))).map((p) => p.className);
        });
        equal(covered, [], `${label}: the controls do not sit on any line of the letter`);
        // answering the prompt brings everything back
        await page.evaluate(() => { window.__rejectPlay = false; });
        await page.getByRole('button', { name: 'Play music' }).click();
        await page.waitForFunction(() => document.querySelector('[data-testid=music-player]')?.getAttribute('data-status') === 'playing');
        const back = await measure(page);
        check(back.sfx && back.slider, `${label}: effects pill and slider return once the music is playing`);
      }
    }
  }
});

await browser.close();
server.close();
rmSync(site, { recursive: true, force: true });

const failed = results.filter((r) => !r.ok);
const checks = results.reduce((sum, r) => sum + (r.checks ?? 0), 0);
console.log(`\n${results.length - failed.length}/${results.length} scenarios passed (${checks} checks)`);
for (const f of failed) console.log(`\nFAILED: ${f.name}\n${f.error}`);
process.exit(failed.length ? 1 : 0);
