#!/usr/bin/env python3
"""
Synthesizes the interactive sound effects in public/audio/sfx/.

Every sound is generated from scratch with additive synthesis, filtered noise and a small
room reverb. No samples or recordings are used, so there is nothing to license.

Requires: Python 3, numpy, ffmpeg.   Run:  python3 scripts/compose-sfx.py
"""
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

RATE = 44100
rng = np.random.default_rng(2027)
OUT = Path(__file__).resolve().parent.parent / "public" / "audio" / "sfx"


# ───────────── building blocks ─────────────
def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def time(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def band_noise(seconds, low, high):
    """White noise limited to [low, high] Hz with soft edges, normalised to unit RMS."""
    n = int(seconds * RATE)
    spectrum = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / RATE)
    mask = smoothstep((f - low) / (low * 0.35 + 1)) * (1 - smoothstep((f - high) / (high * 0.35 + 1)))
    y = np.fft.irfft(spectrum * mask, n)
    return y / (np.sqrt(np.mean(y**2)) + 1e-9)


def wobble(seconds, hz):
    """Slow random 0..1 curve, used to make noise flutter like paper does."""
    y = band_noise(seconds, 0.5, hz)
    y = (y - y.min()) / (y.max() - y.min())
    return y


def bell(freq, seconds, amp, decay):
    """A struck-bell tone: inharmonic partials, the upper ones dying faster."""
    t = time(seconds)
    tone = np.zeros_like(t)
    for ratio, level, speed in [(1, 1, 1), (2.0, 0.45, 1.4), (2.76, 0.3, 1.9), (5.4, 0.12, 2.7), (8.93, 0.05, 3.6)]:
        tone += level * np.sin(2 * np.pi * freq * ratio * t) * np.exp(-decay * speed * t)
    return amp * tone / 1.0 * np.minimum(1, t / 0.003)


def pad(freq, seconds, amp, rise, fall):
    t = time(seconds)
    shape = smoothstep(t / rise) * (1 - smoothstep((t - (seconds - fall)) / fall))
    return amp * np.sin(2 * np.pi * freq * t) * shape


def new_mix(seconds):
    return np.zeros((int(seconds * RATE), 2))


def add(mix, signal, at, pan=0.5):
    start = int(at * RATE)
    end = min(mix.shape[0], start + signal.size)
    if start >= mix.shape[0] or end <= start:
        return
    chunk = signal[: end - start]
    mix[start:end, 0] += chunk * np.cos(pan * np.pi / 2)
    mix[start:end, 1] += chunk * np.sin(pan * np.pi / 2)


def reverb(mix, seconds, wet):
    length = mix.shape[0]
    tail = int(seconds * RATE)
    size = 1 << (length + tail).bit_length()
    out = np.zeros((length + tail, 2))
    out[:length] += mix
    for channel in range(2):
        ir = rng.standard_normal(tail) * np.exp(-np.linspace(0, 7, tail))
        ir = np.convolve(ir, np.ones(8) / 8, mode="same")
        ir[: int(0.012 * RATE)] = 0
        ir /= np.sqrt(np.sum(ir**2))
        wetted = np.fft.irfft(np.fft.rfft(mix[:, channel], size) * np.fft.rfft(ir, size), size)[: length + tail]
        out[:, channel] += wet * wetted
    return out


def finish(mix, seconds, peak=0.7, fade_in=0.004, fade_out=0.06):
    n = int(seconds * RATE)
    mix = mix[:n] if mix.shape[0] >= n else np.vstack([mix, np.zeros((n - mix.shape[0], 2))])
    mix = mix - mix.mean(axis=0)  # no DC offset
    fi, fo = int(fade_in * RATE), int(fade_out * RATE)
    mix[:fi] *= np.linspace(0, 1, fi)[:, None]
    mix[-fo:] *= np.linspace(1, 0, fo)[:, None]
    return mix * (peak / np.max(np.abs(mix)))


# ───────────── the sounds ─────────────
def envelope_open():
    """glow swell → seal dissolving into sparkles → paper flap opening → a soft bell. About 2.7 s,
    laid out to match the 0.7 s glow, 0.75 s seal and 1.15 s flap of the on-screen sequence."""
    mix = new_mix(2.9)
    for i, f in enumerate([1318.5, 1661.2, 1975.5]):                      # glow: a rising glassy swell
        add(mix, pad(f, 1.5, 0.11, 0.7, 0.8), 0.0 + i * 0.05, pan=0.35 + 0.15 * i)
    add(mix, band_noise(1.2, 4000, 9000) * pad(1, 1.2, 0.035, 0.7, 0.5), 0.0)
    for _ in range(78):                                                    # seal: tiny sparkles
        at = 0.7 + 0.8 * rng.beta(2.2, 2.2)
        f = rng.choice([2093, 2349, 2637, 3136, 3520, 3951, 4699])
        t = time(rng.uniform(0.08, 0.2))
        add(mix, rng.uniform(0.03, 0.09) * np.sin(2 * np.pi * f * t) * np.exp(-t * 28), at, rng.uniform(0.15, 0.85))
    rustle = band_noise(1.2, 1200, 4800) * (0.2 + 0.8 * wobble(1.2, 45) ** 2)  # flap: paper
    t = time(1.2)
    rustle *= 0.26 * smoothstep(t / 0.35) * (1 - smoothstep((t - 0.55) / 0.65))
    add(mix, rustle, 1.4, 0.5)
    glide = time(0.14)
    add(mix, 0.1 * np.sin(2 * np.pi * np.cumsum(150 - 700 * glide) / RATE) * np.exp(-glide * 24), 1.42, 0.5)
    add(mix, bell(1174.7, 1.2, 0.1, 2.2), 1.95, 0.4)                     # a soft bell as it opens
    add(mix, bell(1760.0, 1.0, 0.06, 2.4), 2.07, 0.6)
    return finish(reverb(mix, 1.2, 0.3), 2.8)


def letter_emerge():
    """Paper sliding out of paper (the 1.7 s rise on screen), then the folded letter opening out
    while it settles (the 1.25 s unfold that follows). The sparkle for arriving in its place is the
    separate magical-chime, which the page starts the moment the letter has settled."""
    mix = new_mix(3.0)
    t = time(1.8)
    slide = smoothstep(t / 0.5) * (1 - smoothstep((t - 1.05) / 0.7))
    low = band_noise(1.8, 450, 1700) * (0.55 + 0.45 * wobble(1.8, 22))
    high = band_noise(1.8, 2600, 6500) * (0.3 + 0.7 * wobble(1.8, 60) ** 2)
    add(mix, 0.2 * low * slide, 0.0, 0.5)
    add(mix, 0.07 * high * np.roll(slide, int(0.08 * RATE)), 0.0, 0.5)
    for _ in range(6):                                                     # edges catching
        tick = band_noise(0.012, 3000, 9000) * np.exp(-time(0.012) * 450)
        add(mix, rng.uniform(0.05, 0.1) * tick, rng.uniform(0.15, 1.5), rng.uniform(0.3, 0.7))
    t = time(1.25)                                                         # unfolding: softer, airier
    unfold = smoothstep(t / 0.3) * (1 - smoothstep((t - 0.3) / 0.95))
    add(mix, 0.11 * band_noise(1.25, 800, 2800) * (0.5 + 0.5 * wobble(1.25, 30)) * unfold, 1.7, 0.5)
    add(mix, 0.04 * band_noise(1.25, 3500, 7500) * (0.3 + 0.7 * wobble(1.25, 50) ** 2) * unfold, 1.72, 0.5)
    for _ in range(4):
        tick = band_noise(0.01, 3500, 9000) * np.exp(-time(0.01) * 500)
        add(mix, rng.uniform(0.03, 0.06) * tick, rng.uniform(1.75, 2.5), rng.uniform(0.3, 0.7))
    return finish(reverb(mix, 0.6, 0.12), 3.0, fade_out=0.3)


def candle_blow():
    """A gentle breath, the flame snuffing out, and a wisp of smoke."""
    mix = new_mix(1.6)
    t = time(0.9)
    breath = band_noise(0.9, 280, 2300) * smoothstep(t / 0.05) * np.exp(-t * 6.5)
    add(mix, 0.42 * breath, 0.0, 0.5)
    t = time(0.35)
    add(mix, 0.12 * band_noise(0.35, 2600, 9500) * smoothstep(t / 0.02) * np.exp(-t * 11), 0.1, 0.5)
    for i in range(16):                                                    # smoke, getting sparser
        tick = band_noise(0.006, 5000, 11000) * np.exp(-time(0.006) * 900)
        add(mix, rng.uniform(0.02, 0.05) * tick, 0.3 + 0.9 * (rng.random() ** 1.6), rng.uniform(0.2, 0.8))
    return finish(reverb(mix, 0.7, 0.14), 1.6, fade_out=0.2)


def magical_chime():
    """A short ascending sparkle: four glass bells and a dust of tiny tones."""
    mix = new_mix(2.6)
    for i, f in enumerate([1318.5, 1568.0, 1975.5, 2349.3]):
        add(mix, bell(f, 2.2, 0.2, 2.1), i * 0.09, pan=0.3 + i * 0.13)
    for _ in range(26):
        at = 0.25 + 0.8 * rng.random() ** 1.3
        t = time(0.12)
        add(mix, rng.uniform(0.02, 0.06) * np.sin(2 * np.pi * rng.choice([3136, 3520, 3951, 4699]) * t) * np.exp(-t * 30), at, rng.random())
    return finish(reverb(mix, 1.4, 0.36), 2.4, fade_out=0.4)


def celebration_chime():
    """A warmer, fuller flourish: a six-note rising arpeggio over a soft shimmering chord."""
    mix = new_mix(3.3)
    for i, f in enumerate([698.5, 880.0, 1046.5, 1396.9, 1760.0, 2093.0]):
        add(mix, bell(f, 2.6, 0.17, 1.7), i * 0.12, pan=0.2 + i * 0.12)
    for f, level in [(698.5, 0.05), (880.0, 0.04), (1046.5, 0.04)]:
        add(mix, pad(f, 2.4, level, 0.9, 1.1), 0.35, 0.5)
    t = time(1.1)
    add(mix, 0.05 * band_noise(1.1, 5000, 10000) * smoothstep(t / 0.5) * (1 - smoothstep((t - 0.5) / 0.6)), 0.2, 0.5)
    return finish(reverb(mix, 1.6, 0.4), 3.1, fade_out=0.5)


def scene_transition():
    """A quiet shimmer that rises and settles, to soften a change of scene."""
    mix = new_mix(1.5)
    t = time(1.2)
    glide = 0.07 * np.sin(2 * np.pi * np.cumsum(420 + 900 * smoothstep(t / 1.0)) / RATE) * smoothstep(t / 0.5) * (1 - smoothstep((t - 0.6) / 0.6))
    add(mix, glide, 0.0, 0.5)
    add(mix, 0.05 * band_noise(1.2, 3200, 8500) * smoothstep(t / 0.55) * (1 - smoothstep((t - 0.55) / 0.65)), 0.0, 0.5)
    add(mix, bell(1760.0, 1.0, 0.09, 2.6), 0.62, 0.55)
    return finish(reverb(mix, 0.9, 0.3), 1.4, fade_out=0.3)


def button_tap():
    """A soft glass tick."""
    mix = new_mix(0.2)
    t = time(0.18)
    add(mix, 0.5 * np.sin(2 * np.pi * 1480 * t) * np.exp(-t * 55) + 0.18 * np.sin(2 * np.pi * 2960 * t) * np.exp(-t * 90), 0.0, 0.5)
    add(mix, 0.05 * band_noise(0.004, 2500, 9000), 0.0, 0.5)
    return finish(mix, 0.18, peak=0.6, fade_out=0.04)


SOUNDS = {
    "envelope-open": envelope_open,
    "letter-emerge": letter_emerge,
    "candle-blow": candle_blow,
    "magical-chime": magical_chime,
    "celebration-chime": celebration_chime,
    "scene-transition": scene_transition,
    "button-tap": button_tap,
}


def write(name, stereo):
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / f"{name}.mp3"
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / "sound.wav"
        with wave.open(str(wav), "wb") as file:
            file.setnchannels(2)
            file.setsampwidth(2)
            file.setframerate(RATE)
            file.writeframes((stereo * 32767).astype("<i2").tobytes())
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "96k",
             "-metadata", f"title={name}", "-metadata", "comment=Original sound effect for A Birthday in a Dream", str(target)],
            check=True,
        )
    print(f"{name:18s} {stereo.shape[0] / RATE:4.2f} s  {target.stat().st_size // 1024:3d} KB")


if __name__ == "__main__":
    for name, build in SOUNDS.items():
        write(name, build())
