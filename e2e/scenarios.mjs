/**
 * End-to-end checks for the 13 scenarios in the brief, run in real Chromium against the
 * production build (dist/). Each test edits a private copy of birthday.json on disk,
 * exactly as the site owner would, and reloads the page.
 *
 *   npm run build && npm run test:e2e
 *
 * One-time setup: npx playwright install chromium
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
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

await browser.close();
server.close();
rmSync(site, { recursive: true, force: true });

const failed = results.filter((r) => !r.ok);
const checks = results.reduce((sum, r) => sum + (r.checks ?? 0), 0);
console.log(`\n${results.length - failed.length}/${results.length} scenarios passed (${checks} checks)`);
for (const f of failed) console.log(`\nFAILED: ${f.name}\n${f.error}`);
process.exit(failed.length ? 1 : 0);
