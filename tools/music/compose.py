#!/usr/bin/env python3
"""Compose the radio's songs. Everything is original and synthesised here: no samples, no recordings, no licences.
Needs numpy, scipy and ffmpeg.   python3 tools/music/compose.py [name ...]   writes assets/music/<name>.mp3"""
import subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR, OUT = 44100, Path(__file__).resolve().parents[2] / 'assets/music'
MAJ, MIN = [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]
hz = lambda n: 440 * 2 ** ((n - 69) / 12)

# bpm, root note (MIDI), scale, chords for the verse and chorus as scale degrees, lead voice, comping voice, swing, seed
SONGS = {
    'maple-mornings':     (104, 60, MAJ, [0, 5, 3, 4], [3, 4, 2, 5], 'pluck', 'keys', 0.10, 3),
    'queen-street-glide': (112, 57, MIN, [0, 5, 2, 6], [5, 6, 0, 0], 'keys', 'pad', 0.06, 11),
    'blue-line-groove':   (108, 62, MIN, [0, 3, 6, 2], [5, 3, 0, 4], 'bell', 'keys', 0.14, 23),
    'mount-royal-sunset': (92, 65, MAJ, [3, 4, 2, 5], [0, 4, 5, 3], 'keys', 'pluck', 0.12, 31),
    'prairie-gold':       (100, 55, MAJ, [0, 3, 0, 4], [5, 3, 0, 4], 'pluck', 'pluck', 0.04, 47),
    'pacific-rain':       (88, 64, MIN, [0, 5, 3, 6], [2, 6, 5, 6], 'bell', 'pad', 0.08, 59),
    'slow-snow':          (66, 62, MAJ, [0, 4, 5, 3], [3, 0, 4, 5], 'keys', 'pluck', 0, 71),
    'dance-in-old-quebec': (72, 67, MAJ, [0, 2, 3, 4], [5, 3, 0, 4], 'pluck', 'pad', 0, 83),
    'dhol-on-the-401':    (98, 57, MIN, [0, 0, 6, 0], [5, 6, 0, 0], 'tumbi', 'keys', 0.22, 97),
    'brampton-nights':    (92, 62, MIN, [0, 3, 0, 6], [3, 6, 2, 0], 'tumbi', 'pad', 0.18, 113),
}
# the rest are straight pop: a slow dance in three, or a bhangra beat with a dhol
STYLE = {'slow-snow': 'waltz', 'dance-in-old-quebec': 'waltz', 'dhol-on-the-401': 'dhol', 'brampton-nights': 'dhol'}


def low(x, f, n=2): return sosfilt(butter(n, f, 'low', fs=SR, output='sos'), x, axis=0)
def high(x, f, n=2): return sosfilt(butter(n, f, 'high', fs=SR, output='sos'), x, axis=0)


def env(n, atk, dec, rel=0.06):
    t = np.arange(n) / SR
    return np.minimum(1, t / atk) * np.exp(-t / dec) * np.minimum(1, (n / SR - t) / rel)


def keys(note, dur, rng):  # a soft electric piano
    n, f = int((dur + 0.5) * SR), hz(note); t = np.arange(n) / SR
    tine = 0.9 * np.exp(-t / 0.35) * np.sin(2 * np.pi * f * t)
    x = np.sin(2 * np.pi * f * t + tine) + 0.12 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t / 0.09)
    return x * env(n, 0.006, 0.9, 0.4) * (1 + 0.07 * np.sin(2 * np.pi * 4.6 * t))


def pluck(note, dur, rng):  # a nylon guitar: decaying harmonics, the upper ones fading first
    n, f = int((dur + 0.6) * SR), hz(note); t = np.arange(n) / SR; x = np.zeros(n)
    for k in range(1, 9):
        if k * f < 9000: x += np.sin(2 * np.pi * k * f * (1 + 0.00008 * k * k) * t + rng.random() * 6) * abs(np.sin(np.pi * k * 0.28)) / k ** 1.25 * np.exp(-t * (1.6 + k * 1.1))
    return x * env(n, 0.004, 1.6, 0.3) * 1.25


def bell(note, dur, rng):  # a felt-covered mallet
    n, f = int((dur + 0.8) * SR), hz(note); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + 0.22 * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-t / 0.3) + 0.1 * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t / 0.08)) * env(n, 0.005, 0.7, 0.5)


def pad(note, dur, rng):
    n, f = int((dur + 0.7) * SR), hz(note); t = np.arange(n) / SR; x = np.zeros(n)
    for d in (-0.05, 0.0, 0.06):
        for k in range(1, 7): x += np.sin(2 * np.pi * k * f * 2 ** (d / 12) * t + rng.random() * 6) / k ** 1.8
    return x / 3 * np.minimum(1, t / 0.35) * np.minimum(1, (n / SR - t) / 0.7)


def bass(note, dur, rng):
    n, f = int((dur + 0.05) * SR), hz(note); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.25) + 0.1 * np.sin(6 * np.pi * f * t) * np.exp(-t / 0.12)) * env(n, 0.012, 0.9, 0.05)


def kick(rng): n = int(0.26 * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * (48 * t + 2.4 * (1 - np.exp(-t / 0.035)))) * env(n, 0.004, 0.09)
def snare(rng): n = int(0.22 * SR); t = np.arange(n) / SR; return low(high(rng.standard_normal(n), 900), 4200) * env(n, 0.006, 0.055) * 0.5 + np.sin(2 * np.pi * 190 * t) * env(n, 0.004, 0.04) * 0.4
def shaker(rng): n = int(0.09 * SR); return low(high(rng.standard_normal(n), 4200), 8000) * env(n, 0.018, 0.022, 0.02)


def tumbi(note, dur, rng):  # one bright string, plucked close to the bridge
    n, f = int((min(dur, 0.3) + 0.35) * SR), hz(note); t = np.arange(n) / SR; x = np.zeros(n)
    for k in range(1, 12):
        if k * f < 9000: x += np.sin(2 * np.pi * k * f * (1 + 0.004 * np.exp(-t / 0.03)) * t) / k ** 0.75 * np.exp(-t * (4 + k * 1.6))
    return low(x, 4200) * env(n, 0.003, 0.35, 0.1) * 0.75


def dagga(rng): n = int(0.42 * SR); t = np.arange(n) / SR; return np.sin(2 * np.pi * (74 * t + 1.5 * (1 - np.exp(-t / 0.05)))) * env(n, 0.004, 0.15) + low(rng.standard_normal(n), 500) * env(n, 0.003, 0.03) * 0.5  # the dhol's low side
def tilli(rng): n = int(0.13 * SR); t = np.arange(n) / SR; return low(high(rng.standard_normal(n), 700), 3200) * env(n, 0.003, 0.022) * 0.5 + np.sin(2 * np.pi * 430 * t) * env(n, 0.002, 0.03) * 0.55  # and its high side


VOICE = {'keys': keys, 'pluck': pluck, 'bell': bell, 'pad': pad, 'tumbi': tumbi}


def compose(name):
    bpm, root, scale, verse, chorus, lead, comp, swing, seed = SONGS[name]
    rng = np.random.default_rng(seed); beat = 60 / bpm; bar = 4 * beat; style = STYLE.get(name, 'pop'); T = 4 / 3  # T: one of three notes to a beat
    form = ['intro', 'verse', 'verse', 'chorus', 'verse', 'chorus', 'chorus', 'outro']  # four bars each
    if style == 'waltz': form = ['intro', 'verse', 'chorus', 'verse', 'chorus', 'outro']
    N = int((len(form) * 4 * bar + 3) * SR); bus = {k: np.zeros((N, 2)) for k in ('drums', 'bass', 'comp', 'lead')}
    deg = lambda d: root + scale[d % 7] + 12 * (d // 7)

    def put(track, t, x, vol, pan=0.0):
        a = int(max(0, t) * SR); m = min(len(x), N - a)
        if m > 0: bus[track][a:a + m] += np.stack([x[:m] * np.cos((pan + 1) * np.pi / 4), x[:m] * np.sin((pan + 1) * np.pi / 4)], 1) * vol * 1.41

    at = lambda b, s: b * bar + s * beat / 4 + (swing * beat / 4 if s % 2 else 0)  # bar and sixteenth to seconds
    # two short phrases, repeated with small changes, so the tune can be remembered
    def phrase(dense):
        steps, cur, out = [0, 3, 6, 8, 11, 14] if dense else [0, 4, 6, 10, 12], int(rng.choice([2, 4])), []
        if style == 'waltz': steps = [0, 2 * T, 3 * T, 5 * T, 6 * T, 9 * T, 11 * T] if dense else [0, 2 * T, 3 * T, 6 * T, 8 * T]
        if style == 'dhol': steps = [0, 2, 3, 4, 6, 8, 10, 11, 12, 14] if dense else [0, 2, 3, 6, 8, 10, 11]
        for s in steps:
            if rng.random() < 0.85: out.append((s, cur, 3 if dense else 4))
            cur = int(np.clip(cur + rng.choice([-2, -1, -1, 1, 1, 2]), -1, 8))
        return out
    tunes = {'verse': [phrase(False), phrase(False)], 'chorus': [phrase(True), phrase(True)]}

    for sec, part in enumerate(form):
        prog = chorus if part == 'chorus' else verse
        for i in range(4):
            b, d = sec * 4 + i, prog[i]; full = part in ('verse', 'chorus')
            tones = [d, d + 2, d + 4, d + 6]
            # keep the chord near the middle of the keyboard
            notes = sorted(((deg(x) - 52) % 12) + 52 + (12 if j == 3 else 0) for j, x in enumerate(tones))
            if comp == 'pad':
                for j, n in enumerate(notes): put('comp', at(b, 0), pad(n, bar * 0.98, rng), 0.10, (j - 1.5) * 0.35)
            hits = [0, 6, 10] if comp != 'pluck' else [0, 3, 6, 8, 11, 14]
            if style == 'waltz':
                hits = []  # a guitar picks the chord, three notes to a beat
                for k in range(12): put('comp', at(b, k * T) + rng.random() * 0.006, pluck(notes[[0, 2, 3, 1, 2, 3][k % 6]] - (12 if k % 6 == 0 else 0), beat * 0.9, rng), 0.17 if k % 3 == 0 else 0.11, -0.25)
            for k, s in enumerate(hits):
                play = notes if comp != 'pluck' else [notes[k % 4], notes[(k + 2) % 4]]
                if comp == 'pad' and k == 0: continue
                for j, n in enumerate(play): put('comp', at(b, s) + j * 0.012 + rng.random() * 0.006, (keys if comp == 'pad' else VOICE[comp])(n, beat * 0.9, rng), (0.085 if comp != 'pluck' else 0.12) * (1 if k == 0 else 0.75), (j - 1.5) * 0.25)
            if part == 'outro' and i == 3: continue
            r = ((deg(d) - 33) % 12) + 33
            for s, up, ln in [(0, 0, 1.4), (6, 0, 0.4), (8, 7, 0.9), (14, 0, 0.45)] if full else [(0, 0, 3)]: put('bass', at(b, s), bass(r + up, ln * beat, rng), 0.34)
            if full or part == 'outro':
                tune = tunes['chorus' if part == 'chorus' else 'verse'][i % 2]
                for s, step, ln in tune:
                    if part == 'outro' and s > 8: continue
                    x = d + step if i % 2 == 0 else d + step - (1 if step > 5 else 0)
                    n = deg(x); n = n - 12 * ((n - 67) // 12) if n > 84 else n
                    if s % 4 == 0: n = min((deg(t) + 12 * o for t in tones[:3] for o in (-1, 0, 1, 2)), key=lambda q: abs(q - n))  # strong beats land on the chord
                    put('lead', at(b, s) + rng.random() * 0.008, VOICE[lead](n, ln * beat / 4, rng), 0.21 * (1 if s % 8 == 0 else 0.82), 0.12)
            if full and style == 'waltz':
                for k in (0, 6): put('drums', at(b, k * T), kick(rng), 0.3)
                for k in (3, 9): put('drums', at(b, k * T), snare(rng), 0.13, -0.08)
            elif full and style == 'dhol':
                for s in ([0, 6, 12] if part == 'verse' else [0, 6, 10, 12]): put('drums', at(b, s), dagga(rng), 0.4)
                for s, v in ((2, 0.2), (4, 0.26), (6, 0.16), (8, 0.24), (10, 0.26), (11, 0.13), (12, 0.2), (14, 0.26), (15, 0.12)): put('drums', at(b, s), tilli(rng), v, 0.15)
            elif full:
                for s in ([0, 7, 8] if part == 'verse' else [0, 6, 8, 11]): put('drums', at(b, s), kick(rng), 0.42)
                for s in (4, 12): put('drums', at(b, s), snare(rng), 0.26, -0.08)
            if part != 'outro' and style == 'waltz':
                for k in range(0, 12, 1 if part == 'chorus' else 3): put('drums', at(b, k * T), shaker(rng), 0.035, 0.3)
            elif part != 'outro':
                for s in range(0, 16, 1 if part == 'chorus' else 2): put('drums', at(b, s), shaker(rng), (0.10 if s % 4 == 2 else 0.055), 0.3)

    ir_n = int(1.7 * SR); t = np.arange(ir_n) / SR
    ir = low(np.stack([rng.standard_normal(ir_n), rng.standard_normal(ir_n)], 1) * np.exp(-t / 0.42)[:, None], 3800); ir /= np.sqrt((ir ** 2).sum(0))
    wet = bus['lead'] * 0.32 + bus['comp'] * 0.26 + bus['drums'] * 0.05
    wet = np.stack([fftconvolve(wet[:, c], ir[:, c])[:N] for c in (0, 1)], 1)
    d8 = int(beat * 0.75 * SR); echo = np.zeros((N, 2)); echo[d8:] = bus['lead'][:-d8, ::-1] * 0.22; echo[2 * d8:] += bus['lead'][:-2 * d8] * 0.09
    mix = bus['drums'] + low(bus['bass'], 700) + low(bus['comp'], 3600) + bus['lead'] + low(echo, 2600) + high(wet, 180)
    mix = low(high(mix, 32), 9000)
    mix /= np.abs(mix).max(); mix = np.tanh(mix * 1.5) / np.tanh(1.5)
    end = int((len(form) * 4 * bar + 1.2) * SR); mix = mix[:end]; f = int(2.5 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5
    return (mix * 0.89 * 32767).astype('<i2')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or SONGS:
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-17:TP=-1.5:LRA=9', '-ar', '44100', '-b:a', '96k', '-map_metadata', '-1', str(OUT / f'{name}.mp3')], input=compose(name).tobytes(), check=True)
