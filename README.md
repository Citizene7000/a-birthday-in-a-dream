# A Birthday in a Dream

*A little magical world, made just for you.*

A personalised birthday website. Before the birthday, the visitor sees a fairytale countdown. From the first moment of the birthday onwards, they open a 3D envelope, read a typed letter, blow out the candles on a cake, and reach a final wish.

It is a static website (React, TypeScript, Vite, Tailwind CSS, Framer Motion). There is no server and no database. Everything personal lives in one file: [`public/data/birthday.json`](public/data/birthday.json).

---

## 1. Before you share it: change the date

The file ships with the example date **`2027-01-15`**. That is only a placeholder. Open `public/data/birthday.json` and replace the date, the time zone and the message with your own (see [Customising](#3-customising-birthdayjson)).

> **Privacy: the letter is not hidden before the birthday.**
> The website is static, so the message is a plain file that anyone who knows the address can open (`https://your-site/data/birthday.json`). The countdown stops the recipient from *seeing the letter in the page*, not from *reading the file*. Do not put anything in it you would not be happy for them to read early, and never put passwords or private details in it.
> The page also checks the date against the **visitor's own device clock**. Someone who sets their phone clock forward can open the birthday early. For a gift this is usually fine; there is no way to prevent it without a server.

---

## 2. Run it

**You need:** Node.js 22.22 or newer (or 24.15+), and npm. Check with `node -v`.

```bash
npm install          # once
npm run dev          # development server with live reload, http://localhost:5173
npm run build        # type-checks, then builds the site into dist/
npm run preview      # serves the built site locally, http://localhost:4173
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript in strict mode, no output files |
| `npm test` | 79 unit and integration tests (Vitest and React Testing Library) |
| `npm run test:e2e` | 18 scenarios in a real Chromium browser against `dist/` (build first). One-time setup: `npx playwright install chromium`. Run one scenario with `ONLY=11 npm run test:e2e` |

### Seeing both states on your own computer

* **The birthday experience:** set `"date"` to yesterday's date, save, refresh.
* **The countdown:** set `"date"` to a date in the future.

Once the birthday has been reached, the browser remembers it for that exact date and time zone (see [How the date logic works](#4-how-the-date-logic-works)). If you want to see the countdown again with the same date, open the site in a private window or clear the site's data. Changing the date in the file starts fresh on its own.

---

## 3. Customising `birthday.json`

Edit the file, save, and refresh the browser. Nothing in `src/` needs to change. The file is checked when the page loads; if something essential is wrong, the visitor sees a gentle "the surprise isn't quite ready" screen and you (the owner) can open **"For the person who made this page"** to see exactly what to fix.

```jsonc
{
  "recipient": {
    "name": "A Special Person",   // written on the envelope ("For …"). Leave "" to leave it off.
    "nickname": "Cậu"             // shown under "HAPPY BIRTHDAY!". Leave "" to leave it off.
  },
  "birthday": {
    "date": "2027-01-15",         // REPLACE THIS. YYYY-MM-DD, must be a real date.
    "timezone": "Asia/Ho_Chi_Minh" // REPLACE IF NEEDED. See "Time zones" below.
  },
  "message": {
    "title": "Happy Birthday!",   // heading of the letter and of the celebration scene
    "greeting": "Chúc mừng sinh nhật!",   // optional
    "paragraphs": [               // required: at least one. Add as many as you like.
      "First paragraph…",
      "Second paragraph…"
    ],
    "finalWish": "May all your dreams find their way to you.",  // last line of the letter and the finale heading
    "signature": "With lots of love ♡"                          // optional
  },
  "countdown": {
    "enabled": true,              // false = never show the countdown, go straight to the envelope
    "title": "Something magical is coming...",
    "subtitle": "A special day is waiting for you."
  },
  "music": {
    "enabled": true,              // false = no music and no player on screen
    "src": "/audio/birthday-piano.mp3",
    "volume": 0.35                // 0 (silent) to 1 (full)
  },
  "effects": {
    "floatingFlowers": true,      // drifting flowers and falling petals
    "floatingHearts": true,       // rising hearts
    "sparkles": true,             // twinkling stars and floating light motes
    "confetti": true,             // golden confetti in the celebration
    "birthdayCake": true          // the cake and the candle-blowing moment
  },
  "soundEffects": {               // optional: a file without this block gets the defaults below
    "enabled": true,              // false = no sound effects and no control on screen
    "volume": 0.65,               // 0 to 1: the loudest the effects get (visitors can turn them down, never up)
    "sounds": {                   // a path inside public/, or an http(s) address. "" switches that one sound off
      "envelopeOpen": "/audio/sfx/envelope-open.mp3",
      "letterEmerge": "/audio/sfx/letter-emerge.mp3",
      "candleBlow": "/audio/sfx/candle-blow.mp3",
      "magicalChime": "/audio/sfx/magical-chime.mp3",
      "celebrationChime": "/audio/sfx/celebration-chime.mp3",
      "sceneTransition": "/audio/sfx/scene-transition.mp3",
      "buttonTap": "/audio/sfx/button-tap.mp3"
    }
  }
}
```

**What happens with mistakes**

| Problem | Result |
| --- | --- |
| File missing, not valid JSON, or not an object | Error screen |
| `birthday.date` missing, malformed, or not a real date (e.g. `2027-02-30`) | Error screen |
| `birthday.timezone` missing or not a real time-zone name | Error screen |
| `message.paragraphs` missing or empty | Error screen |
| Anything optional is missing or of the wrong type | The default is used. Nothing ever shows "undefined" or "null". Details are logged to the browser console |
| Anything wrong inside `soundEffects` (a wrong type, an unknown sound name, an address that is not a path or http(s), a file that is missing) | Never an error screen. That value falls back to its default, or that one sound stays silent, and the rest carries on |

Tips

* Write Vietnamese (or any text) directly. The file must be saved as UTF-8, which is the normal setting in every editor.
* An empty paragraph is skipped. Line breaks inside a paragraph are not kept; use a new paragraph instead.
* Long letters are fine: the typing speeds up so it never takes much longer than about 18 seconds, and the **Skip animation** button is always there.
* Words on buttons and prompts ("Tap the envelope to open.", "Replay the surprise", and so on) are in [`src/config/uiText.ts`](src/config/uiText.ts). That is the one place to translate them. If you do, also set `<html lang="…">` in `index.html`.

### Time zones

`birthday.timezone` must be a name from the IANA list, written exactly, for example:

`Asia/Ho_Chi_Minh` · `Asia/Bangkok` · `Asia/Tokyo` · `Europe/London` · `Europe/Paris` · `America/New_York` · `America/Los_Angeles` · `Australia/Sydney` · `UTC`

Full list: <https://en.wikipedia.org/wiki/List_of_tz_database_time_zones>. Pick the zone **where the recipient will be on their birthday**. Offsets such as `+07:00` are deliberately rejected, because a name stays correct through daylight-saving changes and an offset does not.

---

## 4. How the date logic works

* The birthday **starts at 00:00:00 on `birthday.date` in `birthday.timezone`**. The visitor's own time zone is never used. For `2027-01-15` in `Asia/Ho_Chi_Minh` that instant is 17:00 UTC on 14 January.
* If the daylight-saving change skips midnight in that zone, the birthday starts at the first moment that exists that day.
* Before that instant: countdown (days, hours, minutes, seconds, ticking each second). At that instant, with the page open, the countdown ends and the birthday begins by itself, with a bloom of light. No reload is needed. A phone that was asleep catches up as soon as it wakes.
* From that instant on, **it is always the birthday experience**: the next day, next month, after a refresh, after closing the browser. There is no next-year countdown and the year is never advanced automatically. Only editing the file changes the date.
* As a safeguard, the browser remembers (in `localStorage`, under `abiad:unlocked`) that this exact date and time zone has been reached. A device whose clock is later set backwards will not bring the countdown back. If you edit the date or time zone, the memory no longer matches and the new date applies. If the browser blocks storage, the page still works and simply uses the clock.
* **Replay** returns to the closed envelope and never to the countdown.

### The story, as a state machine

`CLOSED → OPENING → LETTER_EMERGING → READING → CELEBRATING → FINISHED`, and `REPLAY` from `FINISHED` back to `CLOSED`. Each state has exactly one legal way forward; any other event (a second tap, say) is ignored. See [`src/state/experienceMachine.ts`](src/state/experienceMachine.ts).

---

## 5. Music and sound effects

### Background music

The site ships with **"Lantern Waltz"**, a short piano piece (about 76 seconds, looping) composed and synthesised for this project by [`scripts/compose-music.py`](scripts/compose-music.py). It is original, so there are no licensing worries. Because it is synthesised, it sounds like a soft piano but not like a recorded performance: replace it if you have something you prefer.

**To use your own track**

1. Put the file in `public/audio/` (for example `public/audio/our-song.mp3`). MP3 is the safest format for every browser; keep it under a few MB.
2. In `birthday.json` set `"src": "/audio/our-song.mp3"`.
3. Only use music you own or are licensed to use. Popular commercial songs are not free to publish on a website, even a private one.

**How it behaves**

* Nothing plays until the recipient taps the envelope; browsers do not allow sound before a tap.
* A small player in the top right offers **pause/play** and **mute/unmute**. Their choice is remembered on that device and is kept through **Replay**. Scene changes never restart the track.
* If the file is missing or broken, the player becomes a quiet "Music unavailable" note and everything else carries on. If a browser refuses to start the sound, the player shows "Tap play to start the music".
* `"enabled": false` removes the player completely.

To regenerate or change the bundled piece: install `numpy` and `ffmpeg`, edit the notes at the top of `scripts/compose-music.py`, then run `python3 scripts/compose-music.py`.

### Sound effects

Soft effects accompany the main moments. They are separate from the music in every way: another output, another on/off switch, another saved preference. Muting one never mutes the other.

| Sound (name in the JSON) | File in `public/audio/sfx/` | Plays when |
| --- | --- | --- |
| `envelopeOpen` | `envelope-open.mp3` (2.8 s) | The envelope starts to open: it begins together with the glow, and is laid out to follow the seal dissolving and the flap swinging open |
| `letterEmerge` | `letter-emerge.mp3` (3.0 s) | The letter really starts to slide up out of the envelope (350 ms after the flap has opened, **not** at the tap). It covers the slide and the unfolding of the paper |
| `magicalChime` | `magical-chime.mp3` (2.4 s) | The letter has settled into its reading place (the sparkle for arriving). Again, with a short delay, once the **last candle** is out |
| `candleBlow` | `candle-blow.mp3` (1.6 s) | A candle flame really goes out, by swipe or by the button. A sweep or the button puts out several in a moment and gives **one** sound; a stray flame put out later gets its own. Nothing plays for candles that are already out |
| `celebrationChime` | `celebration-chime.mp3` (3.1 s) | The celebration begins |
| `sceneTransition` | `scene-transition.mp3` (1.4 s) | The final wish arrives |
| `buttonTap` | `button-tap.mp3` (0.2 s) | A quiet button is pressed (Skip, Continue, Blow out, See your final wish, Replay) and when the effects are switched on. The envelope itself has its own sound |

The first four are the ones the brief asks for; the last three are small extras. Set any of them to `""` in `soundEffects.sounds` to drop it.

**Where the files come from.** All seven are original: synthesised from scratch (additive synthesis, filtered noise and a small room reverb, no samples or recordings) by [`scripts/compose-sfx.py`](scripts/compose-sfx.py), so there is nothing to license. They were checked by measurement (levels, clipping, clean starts and ends, decoding in Chromium), but nobody has listened to them yet. **Please listen once** and replace any you do not like. To regenerate: install `numpy` and `ffmpeg`, then run `python3 -I scripts/compose-sfx.py`.

**To add or replace a sound**

1. Put your file in `public/audio/sfx/`. MP3 is safest; any format the browser can decode works. Use sounds you made or are licensed to use.
2. Point its name at the file in `birthday.json`, for example `"candleBlow": "/audio/sfx/my-blow.mp3"`.
3. If it is much louder or quieter than the others, adjust its number in `SFX_GAINS` in [`src/config/soundEffects.ts`](src/config/soundEffects.ts).
4. If you replace `envelopeOpen` or `letterEmerge`, keep roughly the same length: they are timed against the animations (glow 0.7 s, seal 0.75 s, flap 1.15 s; letter rise 1.7 s and unfold 1.25 s).

**To turn sound effects on or off**

* For everyone: `"soundEffects": { "enabled": false }`. The control disappears and nothing is downloaded.
* One sound only: set its path to `""`.
* The visitor: a small **sparkle button** beside the music player switches the effects on or off, with a **volume slider** next to it. `volume` in the JSON is the ceiling, and the slider scales it down from there. Both choices are remembered on that device (separately from the music's) and kept through **Replay**.

**How it behaves**

* No audio is created, and nothing is played, until the recipient's first tap. The files themselves download earlier, because downloading needs no permission.
* Each effect is tied to the animation step or the state of the story it belongs to, never to a timer, so a re-render cannot repeat it. The same sound never stacks on itself (repeated taps give one sound), a sound that cannot start within about 0.8 s of its moment is dropped rather than played late, and **Replay** silences anything still ringing and lets every sound play again.
* If a file is missing or damaged, only that sound is silent. If none can be loaded, or the browser has no Web Audio, the control is not shown. Visitors never see a technical message.
* If a browser refuses to start audio, the effects stay silent and the experience carries on; the next tap wakes them up again.
* While the music player is showing its wide "Tap play to start the music" prompt (or "Music unavailable"), the effects control gives up its slider, and on the narrowest phones its place, so that nothing wraps onto the letter. Everything returns as soon as the music is back to normal. The music player itself never moves.
* No microphone is used anywhere.
* **iPhone note.** Safari plays Web Audio on a channel that the ringer switch silences, while the music (an `<audio>` element) ignores it. The page asks Safari (16.4+) to treat both alike. This could not be tested on a real iPhone: please try it once with the ringer switch on and off.

---

## 6. Images, icon and link preview

The site draws everything (envelope, cake, castle, flowers, clouds) as SVG and CSS, so there are no photographs to replace and no image files that can go missing.

| What | File | Notes |
| --- | --- | --- |
| Browser-tab icon | `public/favicon.svg` | Any square SVG. Also set in `index.html` |
| Link preview (WhatsApp, Messenger, Zalo, iMessage…) | `public/images/og-image.png` | 1200 × 630 px. Replace with your own picture if you like |
| Page title and description | `index.html` | `<title>`, `description`, `og:` and `twitter:` tags |

**After you deploy**, open `index.html` and change both image addresses to full web addresses, for example `https://your-site.vercel.app/images/og-image.png`. Some apps ignore relative addresses in link previews. Note that the page asks search engines not to index it (`robots: noindex`) because it is a private gift; delete that line if you want it to appear in search results.

The colours are the ones from the brief (`#C9B6F0`, `#F6C9DF`, `#C9DDF7`, `#FFF9F2`, `#E8D5A6`, `#77628F`, `#F1ECFA`, `#554B63`), defined in `src/styles/globals.css` and `src/config/designTokens.ts`.

---

## 7. Deploy to Vercel

It is a plain static site, so Vercel needs no special setup.

**Option A: from GitHub (best, because every edit redeploys itself)**

1. Put this folder in a GitHub repository (`node_modules` and `dist` are already git-ignored).
2. On <https://vercel.com>, choose **Add New → Project** and import the repository.
3. Vercel detects Vite. Check the settings say: **Build Command** `npm run build`, **Output Directory** `dist`, **Install Command** `npm install`.
4. Click **Deploy**. You get an address like `https://your-project.vercel.app`.
5. To change the message or date later: edit `public/data/birthday.json`, commit and push. Vercel redeploys in about a minute.

**Option B: from the command line**

```bash
npm install
npx vercel          # first time: log in and answer the questions, this creates a preview
npx vercel --prod   # publishes to the real address
```

`vercel.json` tells browsers to re-check `birthday.json` every time, so an edit shows up straight after a deploy. `public/data/birthday.json` is copied into `dist/data/birthday.json` by the build.

**Other static hosts** (Netlify, GitHub Pages, Cloudflare Pages) work the same way: publish the `dist/` folder. To host in a sub-folder, set `base: '/your-folder/'` in `vite.config.ts`. The favicon, data file and music follow it automatically; only the link-preview addresses in `index.html` need changing by hand.

---

## 8. Project structure

```
public/
  data/birthday.json        all personal content
  audio/birthday-piano.mp3  the bundled piece
  audio/sfx/                the seven sound effects
  images/og-image.png       link preview
  favicon.svg
src/
  App.tsx, main.tsx
  components/   Envelope, BirthdayLetter, Typewriter, CountdownClock, BirthdayCake, MusicPlayer,
                SoundEffectsControl, FloatingPetals/Flowers/Hearts/Clouds, Sparkles, MagicalParticles, Confetti, Sky, …
  scenes/       CountdownScene, EnvelopeScene, LetterScene, CelebrationScene, FinalScene, BirthdayExperience
  hooks/        useBirthdayConfig, useBirthdayStatus, useCountdown, useReducedMotion,
                useTypewriter, useBackgroundMusic, useSoundEffects, usePageVisibility
  state/        experienceMachine.ts (the story's state machine)
  utils/        dateUtils.ts, validation.ts, loadConfig.ts, graphemes.ts, storage.ts,
                soundEffects.ts (the Web Audio engine behind the effects)
  config/       designTokens.ts, uiText.ts, soundEffects.ts (sound names, default files, loudness)
  types/        birthday.ts
  styles/       globals.css (design tokens, layout, animation)
  assets/fonts  Lato (subset to Latin and Vietnamese), heart fallback, LICENSES.md
e2e/scenarios.mjs           browser tests
scripts/                    compose-music.py, compose-sfx.py, subset-fonts.sh
```

Business logic (dates, validation, state machine) lives in `utils/`, `hooks/` and `state/`, separate from the visual components.

---

## 9. What is tested

* **152 unit and integration tests** (`npm test`): the date engine (time zones, daylight saving, the exact boundary, years later), validation (including `soundEffects`), the state machine (every illegal move is ignored), Unicode-safe typing, "once reached, always the birthday", loading and error screens. For the sound effects: the engine against a fake Web Audio (no sound before a tap, no duplicates, late sounds dropped, missing and damaged files, refused autoplay, stop and clean-up), the saved preferences and their independence from the music, the control's labels, and every trigger point in the story (once each, at the right state, again after Replay, silent for candles that are already out). A deliberately broken trigger was checked to make these fail.
* **27 browser scenarios, 713 checks** (`npm run test:e2e`), run in real Chromium against the production build. Scenarios 1 to 13 cover the brief for the site itself: countdown before; birthday at exactly 00:00 in the configured zone with the browser set to three different zones; after the birthday; refresh and a wrong device clock; the countdown reaching zero live; fifteen rapid taps on the envelope; skipping the typing; replay without reload; missing music and refused autoplay; nine kinds of bad configuration; nine screen sizes from 320 × 568 to 1440 × 900 (no sideways scrolling, every control at least 44 px, nothing on top of headings); reduced motion; hidden-tab pausing; and editing the JSON (date, time zone, message, effects). Scenarios 14a to 14i cover the sound effects: each sound at its own animation moment and once only; Replay; swiping across candles; muting effects versus muting music, both ways; the volume slider; every `soundEffects` setting, including mistakes and an old config without the block; missing and damaged files; a browser that refuses to start audio; desktop mouse and keyboard; and the layout of the new control at seven screen sizes in three music states.

The browser tests record what the page asks the audio engine to play (which file, when, how loud) and check it against the animation. They do not, and cannot, judge how the sounds *sound*.

**Not tested:** real iPhones, iPads and Android phones, and browsers other than Chromium. Phones were emulated by screen size and touch only. **No one has listened to the sound effects**, and the iPhone silent-switch behaviour is untested. Please open it once on the recipient's likely phone, with sound on, before sharing the link.

---

## 10. Good to know

* **Reduced motion.** If the visitor's device asks for reduced motion, the floating decorations hold still and are fewer, confetti is off, the envelope opens quickly, and nothing moves on to the next scene by itself; every step waits for a tap.
* **Hidden tab.** Decorative animation pauses while the tab is in the background.
* **Keyboard and screen readers.** Every control works from the keyboard with a visible focus ring. Screen readers get the whole letter at once instead of letter by letter. Text contrast is at least 4.5:1.
* **Candles.** Drag a finger or the mouse across the flames to blow them out, or press **Blow out the candles**. No microphone is used.
* **Reduced motion** calms the animation, not the sound: the effects still play (switch them off with the sparkle button if you prefer silence).
* **Fonts** are bundled (no calls to Google). Characters outside Latin and Vietnamese (for example Greek or Chinese) fall back to the visitor's system font.
* **Browsers.** Chrome and Edge 111+, Firefox 128+, Safari 16.4+ (the minimum Tailwind CSS 4 supports). Only Chromium was tested; see above.
* The heart ♡ in the sample signature is drawn from a tiny bundled fallback font, because none of the three text fonts contains it.
