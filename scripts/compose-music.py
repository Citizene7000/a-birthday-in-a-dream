#!/usr/bin/env python3
"""
Composes and synthesizes public/audio/birthday-piano.mp3.

"Lantern Waltz" is an original 32-bar piece written for this project, rendered
with a small additive piano synthesizer. No samples or existing melodies are used.

Requires: Python 3, numpy, ffmpeg.   Run:  python3 scripts/compose-music.py
"""
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

RATE = 44100
BEAT = 60 / 76
BAR = 3 * BEAT
rng = np.random.default_rng(15)

SEMITONE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def freq(name: str) -> float:
    pitch, octave = name[:-1], int(name[-1])
    n = SEMITONE[pitch[0]] + (-1 if pitch.endswith("b") else 1 if pitch.endswith("#") else 0)
    midi = 12 * (octave + 1) + n
    return 440 * 2 ** ((midi - 69) / 12)


# Left hand: a rolling figure for each chord (low to high).
CHORDS = {
    "F": ["F2", "C3", "A3", "C4", "A3", "C3"],
    "Fmaj7": ["F2", "C3", "A3", "E4", "A3", "C3"],
    "Am7": ["A2", "E3", "G3", "C4", "G3", "E3"],
    "Bbmaj7": ["Bb2", "F3", "A3", "D4", "A3", "F3"],
    "C": ["C3", "G3", "C4", "E4", "C4", "G3"],
    "C7": ["C3", "G3", "Bb3", "E4", "Bb3", "G3"],
    "Csus": ["C3", "G3", "Bb3", "F4", "Bb3", "G3"],
    "Dm7": ["D3", "A3", "C4", "F4", "C4", "A3"],
    "Gm7": ["G2", "D3", "Bb3", "F4", "Bb3", "D3"],
}

# (chord, right-hand notes as (pitch, beats))
OPENING = [
    ("F", [("A4", 2), ("C5", 1)]),
    ("Am7", [("E5", 2), ("D5", 1)]),
    ("Bbmaj7", [("D5", 1.5), ("C5", 0.5), ("A4", 1)]),
    ("C", [("G4", 3)]),
    ("Dm7", [("F4", 1), ("A4", 1), ("C5", 1)]),
    ("Bbmaj7", [("D5", 2), ("F5", 1)]),
    ("Gm7", [("D5", 1), ("Bb4", 1), ("D5", 1)]),
    ("C7", [("C5", 3)]),
]
ANSWER = [
    ("F", [("A4", 2), ("C5", 1)]),
    ("Am7", [("G5", 2), ("E5", 1)]),
    ("Bbmaj7", [("F5", 1.5), ("E5", 0.5), ("D5", 1)]),
    ("Am7", [("E5", 2), ("C5", 1)]),
    ("Gm7", [("Bb4", 1), ("D5", 1), ("F5", 1)]),
    ("C7", [("E5", 2), ("G4", 1)]),
    ("Fmaj7", [("A4", 1), ("E5", 1), ("C5", 1)]),
    ("F", [("F5", 3)]),
]
MIDDLE = [
    ("Bbmaj7", [("F5", 2), ("D5", 1)]),
    ("Am7", [("E5", 2), ("C5", 1)]),
    ("Gm7", [("D5", 2), ("Bb4", 1)]),
    ("C", [("C5", 2), ("E5", 1)]),
    ("Bbmaj7", [("A5", 2), ("F5", 1)]),
    ("Am7", [("G5", 2), ("E5", 1)]),
    ("Gm7", [("F5", 1), ("D5", 1), ("Bb4", 1)]),
    ("Csus", [("C5", 3)]),
]
RETURN = OPENING[:7] + [("C7", [("C5", 2), ("G4", 1)])]
PIECE = OPENING + ANSWER + MIDDLE + RETURN

LOOP = int(round(len(PIECE) * BAR * RATE))
mix = np.zeros((LOOP, 2))


def piano(f0: float, hold: float, velocity: float) -> np.ndarray:
    """One struck note: slightly stretched partials, faster decay up high, soft felt hammer."""
    length = min(hold + 1.6, 6.0)
    t = np.arange(int(length * RATE)) / RATE
    tone = np.zeros_like(t)
    stiffness = 0.00035
    for n in range(1, 11):
        f = n * f0 * np.sqrt(1 + stiffness * n * n)
        if f > 9000:
            break
        amp = velocity ** (1 + 0.12 * n) / n**1.85
        decay = 0.55 + 0.34 * n + f0 / 620
        for detune in (0.9996, 1.0004):  # two strings per note
            phase = rng.uniform(0, 2 * np.pi)
            tone += 0.5 * amp * np.sin(2 * np.pi * f * detune * t + phase) * np.exp(-decay * t)
    tone *= np.minimum(1, t / 0.006)
    hammer = rng.standard_normal(int(0.012 * RATE))
    hammer = np.convolve(hammer, np.ones(24) / 24, mode="same") * np.linspace(1, 0, hammer.size) ** 2
    tone[: hammer.size] += 0.12 * velocity * hammer
    # damper falls when the key is released
    released = t > hold
    tone[released] *= np.exp(-(t[released] - hold) * 3.2)
    tone[-600:] *= np.linspace(1, 0, 600)
    return tone


def place(at: float, name: str, hold: float, velocity: float) -> None:
    f0 = freq(name)
    note = piano(f0, hold, velocity * rng.uniform(0.93, 1.05))
    start = int((at + rng.uniform(-0.007, 0.007)) * RATE) % LOOP
    # low notes sit left, high notes right, gently
    pan = float(np.clip((np.log2(f0) - np.log2(330)) / 6, -0.3, 0.3)) + 0.5
    index = (start + np.arange(note.size)) % LOOP  # tails wrap round, so the loop is seamless
    mix[index, 0] += note * np.cos(pan * np.pi / 2)
    mix[index, 1] += note * np.sin(pan * np.pi / 2)


for bar, (chord, melody) in enumerate(PIECE):
    start = bar * BAR
    for step, name in enumerate(CHORDS[chord]):
        velocity = 0.36 if step == 0 else 0.2
        place(start + step * BEAT / 2, name, BAR - step * BEAT / 2, velocity)
    beat = 0.0
    for name, beats in melody:
        lift = 0.06 if 16 <= bar < 24 else 0.0
        place(start + beat * BEAT + 0.012, name, beats * BEAT * 1.05, 0.55 + lift)
        beat += beats

# A soft room: circular convolution keeps the reverb tail inside the loop.
tail = int(2.4 * RATE)
wet = np.zeros_like(mix)
for channel in range(2):
    impulse = rng.standard_normal(tail) * np.exp(-np.linspace(0, 6.5, tail))
    impulse = np.convolve(impulse, np.ones(10) / 10, mode="same")
    impulse[: int(0.018 * RATE)] = 0
    impulse /= np.sqrt(np.sum(impulse**2))
    wet[:, channel] = np.fft.irfft(np.fft.rfft(mix[:, channel]) * np.fft.rfft(impulse, LOOP), LOOP)
out = mix + 0.3 * wet
out *= 10 ** (-4 / 20) / np.max(np.abs(out))

target = Path(__file__).resolve().parent.parent / "public" / "audio" / "birthday-piano.mp3"
target.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as folder:
    wav = Path(folder) / "piano.wav"
    with wave.open(str(wav), "wb") as file:
        file.setnchannels(2)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((out * 32767).astype("<i2").tobytes())
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "96k",
         "-metadata", "title=Lantern Waltz", "-metadata", "comment=Original piece for A Birthday in a Dream",
         str(target)],
        check=True,
    )
print(f"wrote {target} ({target.stat().st_size // 1024} KB, {LOOP / RATE:.1f} s)")
