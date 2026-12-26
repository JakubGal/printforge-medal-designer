"""Makes the sound of a film: its own music, the small sounds of the fingers and of the printer, and the voice; mixed, and brought to one loudness.
film.mjs calls it; by hand:

    python -I -X utf8 scripts/film/sound.py FILM.json OUT.wav [--voice FOLDER] [--ffmpeg PATH] [--picture OUT.png] [--stems FOLDER] [--report OUT.json]

FILM.json says how long the film is (seconds, fps, beat: pictures to a beat, loop: its end runs into its beginning), when its parts begin (at: hook, drop,
looks, resin, ...), when the map appears (map), when the tile is printed (layers: from, to) and finished (done), when the end card comes (end), when
something happens (sounds: at, what, step, pan, gain, long) and when each line is spoken (voice: id, at, room). The music follows these times; a part that
is missing is simply not played. FOLDER holds the lines as voice.py writes them; without it the film gets music and small sounds. ffmpeg makes a line
that is too long a little faster, and tells how high the peaks get in the finished mp4; without it both are left out. Every sound is made here from sines
and noise: nothing is sampled or loaded, and the same film always sounds the same.
"""
import argparse, json, math, os, shutil, subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy import ndimage, signal
from scipy.io import wavfile

RATE = 48000
LOUD, PEAK, CODED = -14.0, -1.6, -1.0      # the whole film in LUFS, and its highest peak in dBTP: here, and in the finished mp4, which adds a little
VOICE, MUSIC = -14.5, -15.0                # a spoken line and the music before they are mixed, in LUFS
ABOVE = 11.5                               # how far the voice stands above the music between 300 and 4000 Hz, in dB
FASTEST = 1.15                             # a line that is too long for its place may be spoken this much faster
SWING = 0.012                              # every second sixteenth comes this many seconds late, so that the beat bounces a little
LEAD, TAIL = int(1.5 * RATE), 5 * RATE     # a track begins before the film and ends after it: see `folded`

db = lambda v: 20 * math.log10(max(float(v), 1e-9))
amp = lambda d: 10 ** (np.asarray(d) / 20)
hertz = lambda m: 440 * 2 ** ((m - 69) / 12)


# ================================================================ the music: G major, four beats to a bar, sixteen steps to a bar. Notes are MIDI numbers, 60 is the middle C
# For every chord its bass, three notes for the pad that move by a step or stay where they are, and the four strings of the ukulele.
CHORDS = {
    'G': (43, (55, 62, 71), (62, 67, 71, 74)), 'D': (38, (57, 62, 69), (62, 66, 69, 74)), 'Em': (40, (55, 62, 71), (64, 67, 71, 76)),
    'C': (36, (55, 64, 72), (64, 67, 72, 76)), 'Am': (45, (55, 64, 72), (64, 69, 72, 76)), 'Cmaj7': (36, (55, 64, 71), (64, 67, 71, 76)),
}
# The hook: from a low note a jump up to the sixth, down again by steps, and two notes that lead on. (sixteenth of the bar, note)
HOOK = {
    'G': ((0, 79), (3, 88), (6, 86), (8, 83), (12, 81), (14, 83)), 'Em': ((0, 79), (3, 88), (6, 86), (8, 83), (12, 81), (14, 83)),
    'C': ((0, 79), (3, 88), (6, 86), (8, 84), (12, 81), (14, 79)), 'Cmaj7': ((0, 79), (3, 88), (6, 86), (8, 83), (12, 81), (14, 79)),
    'D': ((0, 78), (3, 86), (6, 83), (8, 81), (12, 83), (14, 81)), 'Am': ((0, 81), (3, 88), (6, 86), (8, 84), (12, 83), (14, 81)),
}
LIFT = ((0, 79), (3, 88), (6, 86), (8, 81), (10, 90))                  # before the map it stops on the note that longs for the next one,
SUMMIT = ((0, 79), (3, 88), (6, 91), (8, 88), (12, 86), (14, 83))      # when the tile is finished it climbs higher than ever before,
STABS = ((0, 'C', 79), (3, 'C', 88), (6, 'D', 86), (8, 'G', 91))        # and at the very end it comes home
SPARK = {'G': (91, 95), 'Em': (91, 95), 'C': (91, 96), 'D': (90, 93), 'Am': (93, 96), 'Cmaj7': (91, 95)}      # two high bells in the gap of the hook
# The chords of each part by its number of bars; a longer one begins with rounds of four. C+D: half a bar each.
OPEN = {1: 'C+D', 2: 'G C+D', 3: 'G Em C+D', 4: 'G D Em C+D'}
MAIN = {1: 'G', 2: 'G C', 3: 'G Em C', 4: 'G D Em C', 5: 'G D Em C D', 6: 'G D Em C Am D'}
AIR = {1: 'Em', 2: 'Em Cmaj7', 3: 'Em Cmaj7 G', 4: 'Em Cmaj7 G D'}
BUILD = {1: 'D', 2: 'Am D', 3: 'C Am D', 4: 'Em C Am D'}
TOP = {1: 'G', 2: 'G Em', 3: 'G D Em', 4: 'G D Em G'}
# The drum machine: one sign for each sixteenth of a bar, 9 is the strongest stroke, a dot is none.
DRUMS = ('kick', 'clap', 'finger', 'hat', 'open', 'shaker')
BEATS = {
    'hook':  ('9...8...9...8...', '....8.......8...', '....6.......6...', '..6...6...6...65', '................', '3142314231423142'),
    'verse': ('8...6...8.4.6...', '................', '....8.......8...', '..5...5...5...5.', '................', '2131213121312131'),
    'lift':  ('9...8...9...8...', '....7.......7...', '....6.......6...', '4.5.4.5.6.6.6.6.', '................', '3142314241524152'),
    'drop':  ('9...9...9...9...', '....9.......9...', '....6.......6...', '4...4...4...4..4', '..7...7...7...7.', '3152315231523152'),
    'looks': ('9...9...9...9...', '4...8...4...8..5', '....5.......5...', '..6...6...6...6.', '................', '3152315231523152'),
    'full':  ('9...8...9...8.4.', '....9.......9...', '....5.......5...', '4.7.4.7.4.7.4.75', '................', '3152315231523152'),
    'air':   ('6...............', '................', '....6.......6...', '................', '................', '2.4.2.4.2.4.2.4.'),
    'build': ('8...8...8...8...', '................', '....7.......7...', '..6...6...6...6.', '................', '3.5.3.5.3.5.3.5.'),
    'top':   ('9...9...9...9.5.', '....9.......9..4', '....7.......7...', '4.3.4.3.4.3.4.34', '..9...9...9...9.', '4263426342634263'),
}
# The ukulele, written the same way: at first strummed, from the map on only short strokes between the beats.
STRUM = {'hook': '7...6.5...6.5.6.', 'verse': '6...5.4...5.4.5.', 'lift': '7...6.5.7.6.....', 'drop': '..8...8...8...86', 'full': '..7...7...7...75', 'top': '..9...9...9...97'}
# The bass: (sixteenth, how many it lasts, half steps above the root of the chord; None walks towards the next one)
BOUNCE = ((0, 2.5, 0), (3, 2.5, 0), (6, 2.8, 0), (10, 1.6, 12), (12, 1.6, 0), (14, 1.7, None))
BASS = {
    'hook': BOUNCE, 'drop': BOUNCE, 'full': BOUNCE, 'top': BOUNCE, 'verse': ((0, 5.4, 0), (6, 1.6, 0), (8, 5.4, 0), (14, 1.7, None)), 'air': ((0, 15.5, 0),),
    'lift': ((0, 2.5, 0), (3, 2.5, 0), (6, 1.6, 0), (8, 1.6, 0), (10, 1.6, 0)), 'looks': [(p, 1.6, p % 4 * 6 if p < 14 else None) for p in range(0, 16, 2)],
}
# How strong everybody else plays in each kind of bar: the hook, its lower octave, its higher octave, the sparks, the pad, the bass.
LEVEL = {
    'hook': (0.95, 0.50, 0.40, 0, 0.60, 0.92),    'verse': (0, 0.72, 0, 0, 0.66, 0.80),  'lift': (0.90, 0.50, 0.40, 0, 0.80, 0.85), 'drop': (1.0, 0.65, 0.60, 0, 0.85, 1.0),
    'looks': (0, 0, 0, 0, 0.85, 0.95),            'full': (0.92, 0.50, 0.40, 0, 0.75, 0.95), 'air': (0, 0, 0, 0, 1.0, 0.66),     'build': (0, 0, 0, 0, 0.90, 0.80),
    'top': (1.0, 0.70, 0.60, 0.75, 0.90, 1.0),
}
SCALE = (0, 2, 4, 5, 7, 9, 11)


def ladder(chord, low):
    """All notes of a chord from `low` upwards."""
    return [m for m in range(low, 112) if m % 12 in {q % 12 for q in CHORDS[chord][2]}]


def chords(table, n):
    out = []
    while n > max(table):
        out += table[4].replace('C+D', 'C').split(); n -= 4
    return out + (table[n].split() if n else [])


def planned(total, loop, m):
    """The bars as (first beat, beats, kind, its chords, how many of its sixteenths are played). `m` holds the moments of the film in beats: map, drop, looks,
    then (what follows the looks), air, build, top, end. Every part begins a new bar, so a bar may be shorter or longer when a part is."""
    borders = [(0, 'open' if m.get('map') else 'main')] + [(m[k], part) for k, part in (
        ('map', 'main'), ('looks', 'looks'), ('then', 'main'), ('air', 'air'), ('build', 'build'), ('top', 'top'), ('end', 'last')) if k in m]
    borders = sorted(((min(total, max(0, b)), part) for b, part in borders), key=lambda q: q[0]); raw = []
    for (a, part), (b, _) in zip(borders, borders[1:] + [(total, '')]):
        n, left = divmod(b - a, 4); sizes = [4] * n
        if left == 1 and n: sizes[max(0, n - 2) if part == 'open' else -1] = 5
        elif left: sizes.insert(max(0, n - 1) if part == 'open' else 0 if part in ('build', 'last') else n, left)      # what leads to a big moment, or ends the film, keeps its whole last bar
        for k, size in enumerate(sizes):
            raw.append([a + sum(sizes[:k]), size, part, k, len(sizes)])
    out, count = [], {p: sum(q[2] in w for q in raw) for p, w in (('open', ('open',)), ('main', ('main', 'looks')), ('air', ('air',)), ('build', ('build',)), ('top', ('top',)))}
    names = {'open': chords(OPEN, count['open']), 'main': chords(MAIN, count['main']), 'air': chords(AIR, count['air']), 'build': chords(BUILD, count['build']), 'top': chords(TOP, count['top'])}
    names['looks'] = names['main']
    for at, size, part, k, n in raw:
        stop = 4 * size
        if part == 'last':
            first = (out[0][3] if out else ('G',))[0]                       # in a loop the last bar leads back to the first one
            name, kind = ('G' if first == 'C' else 'G+D' if at == m.get('top') else 'C+D', 'top') if loop else ('G', 'last' if k == n - 1 else 'top')
        else:
            name = names[part].pop(0); kind = part
            if part == 'open': kind = 'lift' if k == n - 1 else 'hook' if k == 0 else 'verse'
            if part == 'main': kind = 'drop' if at == m.get('map') else 'full'
            if part == 'build' and k == n - 1 and size > 1: stop -= 2       # half a beat of silence before the tile is finished,
            if kind == 'lift': stop = max(stop // 2, min(stop, 4 * (m['drop'] - at) if at < m.get('drop', -1) < at + size else stop - (4 if size > 2 else 2)))      # a whole one before the map
        out.append((at, size, kind, tuple(name.split('+')), stop))
    return out


def changes(bar):
    """When its chords begin: (beat, chord)."""
    at, size, kind, names, _ = bar
    return [(at + p / 4, c) for p, c, _ in STABS] if kind == 'last' and size > 2 else [(at + k * size / len(names), c) for k, c in enumerate(names)]


def harmony(plan, beat):
    """The chord at a moment."""
    every = [q for b in plan for q in changes(b)]; return next((c for at, c in reversed(every) if at <= beat + 0.01), every[0][1])


def walk(now, then):
    """The bass note before the next one: a step beside it on the side it comes from, or the same note again when the next is near."""
    if abs(then - now) <= 2:
        return now
    side = 1 if now > then else -1
    return next(m for m in (then + side, then + 2 * side) if (m - 43) % 12 in SCALE)


def compose(plan, loop):
    """All notes as (beat, player, note, strength from 0 to 1, length in beats), and the holes: from beat, to beat, where everything stops."""
    notes, pads, holes, calm = [], [], [], 0; build = [b for b in plan if b[2] == 'build'] or [(0, 1)]; since, until = build[0][0], build[-1][0] + build[-1][1]
    for i, (at, beats, kind, names, stop) in enumerate(plan):
        steps, later = 4 * beats, plan[(i + 1) % len(plan)]; name = lambda p: names[0] if p < steps / 2 else names[-1]
        def note(p, who, m, v, long=0.25):
            if p < stop: notes.append((at + p / 4, who, m, v, long))
        def strum(p, four, v, long=0.3):                             # on a beat down the strings, between two beats up
            for k, m in enumerate(four[::-1] if p % 4 == 2 else four):
                for who in ('left', 'right'): note(p + 0.07 * k, who, m, v * (1 - 0.07 * k), long)
        every = lambda table: [(q + p, *rest) for q in range(0, steps, 16) for p, *rest in table if q + p < stop]
        if stop < steps: holes.append((at + stop / 4, at + beats))
        if kind == 'last':                                           # the whole band strikes the first four notes of the hook, and the last chord rings
            stabs = STABS if beats > 2 else ((0, 'G', 91),)
            for (p, c, m), end in zip(stabs, [q[0] for q in stabs[1:]] + [steps]):
                home = end == steps; long = (end - p) / 4 - (0 if home else 0.12); pads.append((at + p / 4, (end - p) / 4, CHORDS[c][1], 0.85))
                strum(p, CHORDS[c][2], 1, long); note(p, 'bass', CHORDS[c][0], 1, long); note(p, 'kick', 0, 1); note(p, 'mallet', m, 1, long); note(p, 'mallet', m - 12, 0.7, long)
                if p: note(p, 'clap', 0, 0.95)
                if home: note(p, 'crash', 0, 0.55); [note(p + 0.35 * k, 'bell', q, 0.75 - 0.05 * k, 3) for k, q in enumerate((79, 83, 86, 91, 95))]
            continue
        tune, below, above, sparks, soft, bass = LEVEL[kind]
        # the drums. Before a big moment they grow
        for who, line in zip(DRUMS, BEATS[kind]):
            for p in range(steps):
                u = (at + p / 4 - since) / (until - since) if kind == 'build' else p / max(1, stop)
                if line[p % 16] != '.' and not (kind == 'build' and who == 'kick' and until - at - p / 4 <= 1):
                    note(p, who, p // 4 % 2, int(line[p % 16]) / 9 * (0.55 + 0.45 * u if kind == 'build' else 0.8 + 0.2 * u if kind == 'lift' and i else 1))
        if kind == 'lift' or later[2] == 'air' and kind != 'air' or loop and i == len(plan) - 1:                 # four quick strokes lead into the next part
            for k in range(4): note(max(0, stop - 4) + k, 'roll', k, 0.42 + 0.14 * k)
        if i == 0 or kind == 'drop' or kind == 'top' and plan[i - 1][2] != 'top':
            note(0, 'crash', 0, 0.5 if kind not in ('drop', 'top') else 0.9 if kind == 'drop' else 1)
            if kind in ('drop', 'top'): note(0, 'boom', 0, 0.85 if kind == 'drop' else 1)
        # the hook
        for p, m in every(LIFT if kind == 'lift' and len(names) > 1 else SUMMIT if kind == 'top' and later[2] != 'top' and len(names) == 1 else [(p, m) for c in dict.fromkeys(names) for p, m in HOOK[c] if name(p) == c]):
            v = 1 if p % 16 in (0, 3) else 0.9
            for who, octave, level in (('mallet', 0, tune), ('mallet', -12, below), ('bell', 12, above)):
                if level: note(p, who, m + octave, v * level)
        if sparks: [note(10 + k, 'bell', m, sparks * (1 - 0.15 * k)) for k, m in enumerate(SPARK[name(10)])]
        # the ukulele, and the bass under it
        for p in range(stop):
            v = STRUM.get(kind, '.' * 16)[p % 16]
            if v != '.': strum(p, CHORDS[name(p)][2], int(v) / 9)
        for p, long, up in every(BASS.get(kind, ())):
            root = CHORDS[name(p)][0]; note(p, 'bass', root + up if up is not None else walk(root, CHORDS[changes(later)[0][1]][0]) if p >= steps - 2 else root, bass * (1 if p % 16 == 0 else 0.9), long / 4)
        pads += [(at + k * beats / len(names), beats / len(names), CHORDS[c][1], soft) for k, c in enumerate(names)]
        if kind == 'looks':                                          # a chord on every beat, each one higher than the last
            for j in range(beats):
                four = ladder(name(4 * j), 60)[j:j + 4]; v = 0.8 + 0.2 * j / max(1, beats - 1)
                strum(4 * j, four, v, 0.7); strum(4 * j + 2, four, v * 0.45); strum(4 * j + 3, four, v * 0.6)
                note(4 * j, 'mallet', four[-1], v); note(4 * j, 'mallet', four[-1] - 12, v * 0.7); note(4 * j, 'bell', four[-1] + 12, v * 0.4)
        if kind == 'air':                                            # glass bells play the hook half as fast, and leave the second bar to the parts that click into place
            slow = [m for _, m in HOOK[names[0]]]
            for p, m in ((0, slow[3]),) if calm % 2 else ((0, slow[0]), (6, slow[1]), (12, slow[2])): note(p, 'glass', m, 0.9, 4)
            for p in range(0, steps, 2): note(p, 'left' if p % 4 else 'right', CHORDS[names[0]][2][(0, 1, 2, 3, 2, 1, 2, 1)[p // 2 % 8]], 0.5 if p else 0.6, 0.9)
            calm += 1
        if kind == 'build':                                          # the motors of the printer climb up the chord, and a drum roll gets faster and faster
            for p in range(stop):
                u = (at + p / 4 - since) / (until - since); three = ladder(name(p), 55 + round(32 * (at + p // 4 - since) / (until - since)))
                note(p, 'motor', three[(0, 1, 2, 1)[p % 4]], 0.55 + 0.45 * u, 0.22)
                if p % 2 == 0: note(p, 'bass', CHORDS[name(p)][0], bass * (0.7 + 0.4 * u), 0.4)
            for q in range(2 * stop):
                u, left = (at + q / 8 - since) / (until - since), until - at - q / 8
                if u >= 0.5 and q % (4 if left > max(1.5, (until - since) / 4) else 2 if left > 1 else 1) == 0: note(q / 2, 'roll', q, 0.25 + 1.2 * (u - 0.5))
        if kind == 'lift' or at + beats == until and kind == 'build':
            begin = at if kind == 'lift' else since + (until - since) // 2; notes.append((begin, 'riser', 0, 0.8 if kind == 'lift' else 1, at + stop / 4 - begin))
    # notes of the pad that stay the same are held over the bar; what they carry instead of a strength is (beat, strength) for each bar
    for k in range(3):
        held = []
        for at, long, three, v in pads:
            if held and held[-1][2] == three[k]:
                held[-1][3].append((at, v)); held[-1][4] += long
            else: held.append([at, 'pad', three[k], [(at, v)], long])
        notes += [tuple(h) for h in held]
    # a struck note rings until the same player strikes one a step beside it, or until a chord comes that it does not belong to: a finger stops it there
    notes.sort(key=lambda q: q[0]); tones = [(b, {q % 12 for q in CHORDS[c][2]}) for bar in plan for b, c in changes(bar)]
    for i, (at, who, m, v, long) in enumerate(notes):
        if who in ('mallet', 'bell', 'glass'):
            beside = next((q[0] for q in notes[i + 1:] if q[1] == who and q[0] > at + 0.01 and (q[2] - m) % 12 in (1, 2, 10, 11)), 1e9)
            strange = next((b for b, t in tones if b > at + 0.01 and m % 12 not in t), 1e9); notes[i] = (at, who, m, v, min(beside, strange, at + max(long, 2)) - at)
    return notes, holes


# ================================================================ the instruments. Each gives one note as numbers around -1 to 1; `v` from 0 to 1: a stronger stroke is brighter
def fades(x, a=0.0015, b=0.02):
    """Soft ends, so that no note begins or stops with a step."""
    n, m = min(len(x), int(a * RATE)), min(len(x), int(b * RATE)); x = x.copy()
    x[:n] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(n) / n); x[len(x) - m:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(1, m + 1) / m)
    return x


def passed(x, kind, f, order=2):
    return signal.sosfilt(signal.butter(order, f, kind, fs=RATE, output='sos'), x)


def struck(f, parts, seconds):
    """Sines that die away on their own: (times the lowest one, strength, seconds until a third is left)."""
    x = np.zeros(int(seconds * RATE))
    for k, a, d in parts:
        if f * k < 15000:
            t = np.arange(min(len(x), int(8 * d * RATE))) / RATE; x[:len(t)] += a * np.exp(-t / d) * np.sin(2 * np.pi * f * k * t)
    return x


@lru_cache(None)
def mallet(m, v):
    """A marimba bar under a mallet: its overtones lie two octaves, and three octaves and a third, higher and are gone at once. A little of a plucked
    string is in it too (times 2, 3, 5 and 7), so that small speakers can sing it."""
    f = hertz(m); d = 0.27 * (523 / f) ** 0.55; t = np.arange(int(0.012 * RATE)) / RATE
    x = struck(f, ((1, 1, d), (2, 0.24 * v, d * 0.42), (3, 0.24 * v, d * 0.28), (3.96, 0.30 * v, d * 0.30), (5, 0.13 * v, d * 0.18), (7, 0.09 * v, d * 0.12), (9.9, 0.12 * v * v, d * 0.12)), d * 6.5)
    x[:len(t)] += 0.20 * v * passed(np.random.default_rng(m).standard_normal(len(t)), 'low', 4200) * np.exp(-t / 0.0025)
    return fades(x, 0.0014, 0.05)


@lru_cache(None)
def pluck(m, v, side):
    """A soft string; the two sides are plucked at another place and tuned a hair apart, which makes one ukulele wide."""
    f = hertz(m) * 2 ** ((2.5, -2.5)[side] / 1200); d = 0.30 * (392 / f) ** 0.5
    parts = [(k * (1 + 0.0002 * k * k), abs(math.sin(math.pi * k * (0.30, 0.23)[side])) / k ** (1.35 - 0.45 * v), d / (1 + 0.34 * (k - 1))) for k in range(1, 20)]
    x = struck(f, parts, d * 6); x[:720] += 0.30 * v * passed(np.random.default_rng(m).standard_normal(720), 'band', (1500, 6500)) * np.exp(-np.arange(720) / 170)      # and the nail
    return fades(x, 0.0012, 0.05)


@lru_cache(None)
def bell(m, v):
    f = hertz(m); d = 0.62 * (1175 / f) ** 0.5
    return fades(struck(f, ((1, 1, d), (2.0, 0.12, d * 0.5), (2.76, 0.20 * v, d * 0.32), (5.4, 0.09 * v, d * 0.12)), d * 6.5), 0.002, 0.08)


@lru_cache(None)
def bass(m, long):
    """Round, with enough overtones to be heard on a telephone."""
    f, n, off = hertz(m), int(long * RATE), int(0.05 * RATE); t = np.arange(n + off) / RATE
    x = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (k - 1) * 1.8) for k, a in ((1, 1), (2, 0.58), (3, 0.42), (4, 0.27), (5, 0.17), (6, 0.11), (7, 0.07), (8, 0.04)))
    return fades(np.tanh(x * 0.95) * (0.55 * np.exp(-t / 1.8) + 0.45 * np.exp(-t / 0.25)), 0.004, 0.05)


@lru_cache(None)
def motor(m, long):
    """A stepper motor of the printer: it sings the number of its steps, buzzes a little, and runs up and down again at both ends of a move."""
    f = hertz(m); t = np.arange(int(long * RATE)) / RATE; turn = 2 * np.pi * np.cumsum(f * (1 - 0.20 * np.exp(-t / 0.010) - 0.12 * np.exp((t - long) / 0.008))) / RATE
    x = sum(a * np.sin(k * turn) / (1 + (f * k / 2800) ** 2) for k, a in ((1, 1), (2, 0.25), (3, 0.5), (5, 0.32), (7, 0.24), (9, 0.18), (11, 0.12)))
    return fades(np.tanh(1.4 * x), 0.003, 0.014)


@lru_cache(None)
def kick():
    """Deep and short, with a knock and a click on top: these two are what a telephone plays of it."""
    t = np.arange(int(0.40 * RATE)) / RATE; turn = 2 * np.pi * np.cumsum(49 + 64 * np.exp(-t / 0.030) + 260 * np.exp(-t / 0.006)) / RATE
    x = np.tanh(1.7 * np.sin(turn) * np.exp(-t / 0.12)) + 0.55 * np.sin(2 * np.pi * np.cumsum(220 + 640 * np.exp(-t / 0.011)) / RATE) * np.exp(-t / 0.030)
    return fades(x + 0.30 * passed(np.random.default_rng(30).standard_normal(len(t)), 'band', (1600, 6500)) * np.exp(-t / 0.0035), 0.0006, 0.08)


def burst(seed, parts, tone, seconds):
    """Hands: a few tiny bursts of noise that melt into one, a little pressed together. (when, strength, seconds until a third is left)"""
    rng, n = np.random.default_rng(seed), int(seconds * RATE); t = np.arange(n) / RATE; x = np.zeros(n)
    for at, a, d in parts:
        k = int(at * RATE); x[k:] += a * rng.standard_normal(n - k) * np.exp(-t[:n - k] / d)
    x = passed(x, 'band', tone); x = np.tanh(2.2 * x / np.abs(x).max()); return fades(x / np.abs(x).max(), 0.001, 0.04)


CLAP = ((0, 0.7, 0.004), (0.010, 0.8, 0.005), (0.021, 1, 0.020), (0.021, 0.45, 0.080))
clap = lru_cache(None)(lambda kind: np.array([0.8 * burst(50 + kind, CLAP, (900 + 60 * kind, 6500), 0.34) + 0.45 * burst(52 + side, CLAP, (1100, 7500), 0.34) for side in (0, 1)]))
finger = lru_cache(None)(lambda kind: burst(40 + kind, ((0, 0.55, 0.004), (0.009, 0.6, 0.005), (0.019, 1, 0.030)), (1500 + 90 * kind, 4200), 0.2))


@lru_cache(None)
def roll(kind):
    """A small snare drum."""
    t = np.arange(int(0.16 * RATE)) / RATE; x = passed(np.random.default_rng(70 + kind % 8).standard_normal(len(t)), 'band', (1100, 7500)) * np.exp(-t / 0.032)
    return fades(x / np.abs(x).max() + 0.45 * np.sin(2 * np.pi * 214 * t) * np.exp(-t / 0.022), 0.0008, 0.03)


@lru_cache(None)
def hat(kind, long):
    """Six square tones that do not fit together, and noise, from 6500 Hz up: thin metal."""
    t = np.arange(int(long * 7 * RATE)) / RATE; x = sum(signal.square(2 * np.pi * f * t + f) for f in (411, 609, 739, 1045, 1080, 1600)) / 3
    x = passed(x + np.random.default_rng(80 + kind).standard_normal(len(t)), 'band', (6500, 13000), 3) * np.exp(-t / long); return fades(x / np.abs(x).max(), 0.0008, 0.02)


@lru_cache(None)
def shaker(kind):
    t = np.arange(int(0.11 * RATE)) / RATE; x = passed(np.random.default_rng(60 + kind).standard_normal(len(t)), 'band', (4800, 10500))
    x *= np.minimum(1, t / 0.014) ** 1.5 * np.exp(-np.maximum(0, t - 0.014) / 0.022); return fades(x / np.abs(x).max(), 0.002, 0.03)


@lru_cache(None)
def crash():
    """A cymbal, not quite the same on both sides."""
    t = np.arange(int(2.0 * RATE)) / RATE; both, *own = (np.random.default_rng(90 + k).standard_normal(len(t)) for k in range(3))
    out = np.array([passed(0.8 * both + 0.6 * x, 'band', (3200, 13000)) * (0.6 * np.exp(-t / 0.10) + 0.4 * np.exp(-t / 0.55)) for x in own]); return np.array([fades(x, 0.002, 0.3) for x in out / np.abs(out).max()])


@lru_cache(None)
def boom():
    """Something heavy lands: deep, but with a part that small speakers can play."""
    t = np.arange(int(1.1 * RATE)) / RATE; turn = 2 * np.pi * np.cumsum(49 + 110 * np.exp(-t / 0.05)) / RATE
    return fades(np.tanh(1.5 * np.sin(turn) * np.exp(-t / 0.20)) + 0.7 * passed(np.random.default_rng(31).standard_normal(len(t)), 'band', (200, 1100)) * np.exp(-t / 0.08), 0.001, 0.3)


def pad(m, long, swells):
    """A warm chord: a few overtones, three times, that float a little against one another. `swells` says how strong it is: (second, strength)."""
    t = np.arange(int((long + 0.45) * RATE)) / RATE; voices = []
    for cents in (0, -6, 6):
        g = hertz(m) * 2 ** (cents / 1200); parts = [(k, k ** -1.15 / (1 + (g * k / 1700) ** 4)) for k in range(1, 15)]
        voices.append(sum(a * np.sin(2 * np.pi * g * k * t + 0.7 * k * k + cents) for k, a in parts if a > 0.014))
    out = np.array([voices[0] + 0.7 * v for v in voices[1:]])       # one in the middle, and a weaker one on each side
    level = ndimage.uniform_filter1d(np.interp(t, *zip(*swells)), int(0.35 * RATE), mode='nearest')
    return out * level * (0.5 - 0.5 * np.cos(np.pi * np.minimum(1, t / 0.12))) * (0.5 - 0.5 * np.cos(np.pi * np.clip((long + 0.45 - t) / 0.45, 0, 1)))


def wind(seconds, tone, width, level, seed):
    """Noise that moves: `tone` in Hz and `level` from 0 to 1 for a time that runs from 0 to 1. It is evened out first, so it is loudest where `level` says."""
    n = int(seconds * RATE); f, t, S = signal.stft(np.random.default_rng(seed).standard_normal(n + 4096), RATE, nperseg=1024, noverlap=768)
    middle = np.array([tone(min(1, max(0, (v - 2048 / RATE) / seconds))) for v in t])
    x = signal.istft(S * np.exp(-0.5 * (np.log2(np.maximum(f, 20)[:, None] / middle) / width) ** 2), RATE, nperseg=1024, noverlap=768)[1][2048:2048 + n]
    return x / (np.sqrt(ndimage.uniform_filter1d(x ** 2, int(0.05 * RATE), mode='nearest')) + 1e-9) * level(np.arange(n) / n) / 3


def riser(long, seed):
    """Everything goes up: a wind, and a tone that climbs an octave to the D before the G and trembles faster and faster."""
    u = np.arange(int(long * RATE)) / (long * RATE); turn = 2 * np.pi * np.cumsum(hertz(62) * 2 ** (u ** 1.5)) / RATE
    x = sum(np.sin(k * turn + k * k) / k ** 1.2 for k in range(1, 9)) * (0.6 + 0.4 * np.sin(2 * np.pi * long * (4 * u + 6 * u ** 3)))
    return fades(0.75 * wind(long, lambda v: 500 * 12 ** v, 0.8, lambda v: 0.04 + 0.96 * v ** 2, seed) + 0.22 * x * u ** 2, 0.02, 0.02)


# ================================================================ the small sounds, and how loud the loudest 50 ms of each are, beside music at -15 LUFS. With every step they grow a little
SIZE = {
    'click': -24.5, 'tap': -23.5, 'tick': -20, 'type': -32, 'pop': -20, 'drop': -14.5, 'whoosh': -22.5, 'rise': -19, 'done': -17.5, 'grow': -18.5, 'snap': -22, 'look': -18.5,
    'layers': -23, 'hit': -14.5, 'riser': -23,
}


def small(what, step, seed, chord='G', beat=0.5, long=0, sung=lambda s: 'G'):
    """One of them, and which of its samples lies on the moment of the film. `chord` is played there; `sung` gives the chord so many seconds later."""
    rng = np.random.default_rng(seed); t = np.arange(int(0.45 * RATE)) / RATE
    noise = lambda top, d: passed(rng.standard_normal(len(t)), 'low', top) * np.exp(-t / d)
    tone = lambda f, d: np.sin(2 * np.pi * f * t) * np.exp(-t / d); up = lambda low: hertz(ladder(chord, low)[max(0, min(len(ladder(chord, low)) - 1, step))])
    if what == 'click':                                              # down and up again like the button of a mouse, but of wood
        one = 0.9 * tone(1175, 0.006) + 0.55 * tone(392, 0.011) + 0.35 * noise(4200, 0.0022); k = int(0.072 * RATE)
        one[k:] += 0.34 * one[:len(t) - k]; return fades(one, 0.0006), 0
    if what == 'tap':                                                # a fingertip on glass: a soft thud, and very little of the glass itself
        return fades(0.9 * tone(523, 0.012) + 0.6 * tone(262, 0.018) + 0.45 * noise(2000, 0.005) + 0.16 * tone(2349, 0.009), 0.0009), 0
    if what == 'type':
        return fades(0.6 * noise(3400, 0.004) + 0.5 * tone(494 + 93 * rng.random(), 0.010), 0.0008), 0
    if what == 'tick':
        return fades(struck(up(84), ((1, 1, 0.045), (3.96, 0.16, 0.012)), 0.3) + 0.12 * noise(3500, 0.002)[:int(0.3 * RATE)], 0.001), 0
    if what == 'pop':                                                # a bubble: the tone jumps up while it bursts
        turn = 2 * np.pi * np.cumsum(up(72) * (1 - 0.42 * np.exp(-t / 0.012))) / RATE
        return fades(np.sin(turn) * np.exp(-t / 0.055) + 0.12 * np.sin(2 * turn) * np.exp(-t / 0.02), 0.0012), 0
    if what == 'grow':                                               # it swells past its new size and swings back, and the tone does the same
        turn = 2 * np.pi * np.cumsum(up(67) * (1 - 0.55 * np.exp(-t / 0.045) * np.cos(2 * np.pi * 7.5 * t))) / RATE
        return fades(np.sin(turn) * np.exp(-t / 0.12) + 0.30 * np.sin(2 * turn) * np.exp(-t / 0.06) + 0.10 * np.sin(3 * turn) * np.exp(-t / 0.04), 0.002, 0.05), 0
    if what == 'snap':                                               # plastic: it touches, and then it is in. The tone under it is the part itself
        one = 0.8 * noise(7000, 0.0016) + 0.55 * tone(1480, 0.007) + 0.45 * tone(2620, 0.005) + 0.30 * tone(3950, 0.0035) + 0.5 * tone(208, 0.016); k = int(0.030 * RATE)
        one += 0.42 * tone(up(74), 0.07) + 0.10 * tone(2 * up(74), 0.03); one[k:] = one[:len(t) - k]; one[:k] = 0.13 * fades(one[k:2 * k], 0.0006, 0.012); return fades(one, 0.0004), k
    if what == 'drop':                                               # something soft lands on a table
        turn = 2 * np.pi * np.cumsum(98 + 230 * np.exp(-t / 0.035)) / RATE
        return fades(np.sin(turn) * np.exp(-t / 0.075) + 0.35 * np.sin(2 * turn) * np.exp(-t / 0.035) + 0.5 * noise(1300, 0.02), 0.0012), 0
    if what == 'done':
        n, k = int(1.6 * RATE), int(0.13 * RATE); low, high = ladder(chord, 84)[:2]; x = 0.8 * bell(low, 0.8)[:n]; x[k:] += 0.95 * bell(high, 0.9)[:n - k]; return fades(x, 0.0005, 0.2), 0
    if what == 'look':                                               # a stroke of a brush, and the new colour
        k = int(0.12 * RATE); x = np.zeros(int(0.9 * RATE)); w = wind(0.27, lambda u: 2300 * 2.4 ** u, 0.6, lambda u: np.sin(np.pi * u) ** 2, seed); x[:len(w)] += 1.1 * w
        f = up(81); one = struck(f, ((1, 1, 0.16), (2, 0.35, 0.08), (3, 0.22, 0.05), (4, 0.10, 0.03)), 0.7)[:len(x) - k]; x[k:k + len(one)] += fades(one, 0.001); return fades(x), k
    if what == 'whoosh':                                             # 0.7 s long, six tenths of it before the moment
        level = lambda u: np.where(u < 0.6, (np.minimum(u, 0.6) / 0.6) ** 2.4, np.cos(np.pi / 2 * np.clip((u - 0.6) / 0.4, 0, 1)) ** 2)
        tones = lambda u: 380 * 5.2 ** math.sin(math.pi / 2 * u / 0.6) if u < 0.6 else 1976 * 0.42 ** ((u - 0.6) / 0.4)
        return fades(wind(0.7, tones, 0.7, level, seed)), int(0.42 * RATE)
    if what == 'rise':                                               # the land grows: a wind, and six notes that run up the chord
        x = np.zeros(int(1.9 * RATE)); w = wind(1.1, lambda u: 300 * 9 ** u, 0.8, lambda u: np.sin(np.pi * np.minimum(1, u * 1.15) ** 0.8).clip(0) ** 1.5, seed); x[:len(w)] += 0.45 * w
        for k, m in enumerate(ladder(chord, 74)[:6]):
            j = int((0.05 + beat / 4 * k) * RATE); b = bell(m, 0.6)[:len(x) - j]; x[j:j + len(b)] += (0.34 + 0.04 * k) * b
        return fades(x, 0.004, 0.3), 0
    if what == 'hit':                                                # the finished tile: a deep soft blow, and sparks that fly up from it
        x = np.zeros(int(1.6 * RATE)); b = boom()[:len(x)]; x[:len(b)] += b / np.abs(b).max()
        for k, m in enumerate(ladder(chord, 86)[:6]):
            j = int((0.03 + 0.045 * k) * RATE); b = bell(m, 0.7)[:len(x) - j]; x[j:j + len(b)] += 0.26 * b
        return fades(x, 0.001, 0.3), 0
    if what == 'riser':
        x = riser(max(0.3, long or 2 * beat), seed); return x, len(x)
    if what == 'layers':                                             # hours in a few seconds: tick after tick, faster and higher, over the hum of the motors
        long = long or 4 * beat; x = np.zeros(int((long + 0.1) * RATE)); n = max(1, round(long / beat)); at = 0.0; high = [m for m in range(86, 108) if m % 12 in (2, 4, 7, 9, 11)]
        while at < long - 0.02:
            u = at / long; f = hertz(high[int(len(high) * u)]); j = int(at * RATE)
            b = struck(f, ((1, 0.8, 0.013), (2.76, 0.45, 0.008)), 0.09); b[:240] += 0.5 * passed(rng.standard_normal(240), 'high', 2500) * np.exp(-np.arange(240) / 60)
            x[j:j + len(b)] += (0.7 + 0.3 * u) * fades(b, 0.0006)[:len(x) - j]; at += beat / (4, 4, 6, 8, 8, 12, 16, 16)[min(7, int(8 * u))]
        for k in range(2 * n):                                       # the head runs there and back again
            j = int(k * beat / 2 * RATE); b = motor(ladder(sung(k * beat / 2), 50 + k // 2)[k % 2], round(beat / 2 - 0.01, 3))[:max(0, len(x) - j)]; x[j:j + len(b)] += 0.22 * b
        return fades(x, 0.001, 0.05), 0
    return None, 0


# ================================================================ measuring, as broadcasters do it (ITU-R BS.1770)
def weighted(x):
    x = signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x)
    return signal.lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], x)


def loudness(x):
    """Loudness in LUFS; silence does not count."""
    x = np.atleast_2d(x); n, hop = int(0.4 * RATE), int(0.1 * RATE); x = np.pad(x, ((0, 0), (0, max(0, n - x.shape[1]))))
    p = np.cumsum(np.concatenate([[0.0], sum(weighted(c.astype(np.float64)) ** 2 for c in x)])); z = np.maximum((p[n:] - p[:-n])[::hop] / n, 1e-12)
    z = z[z > 1.17e-7]                                               # -70 LUFS
    return -0.691 + 10 * math.log10(z[z > z.mean() * 0.1].mean()) if len(z) else -70.0


def brief(x):
    """How loud a short sound seems: its loudest 50 ms, in the same dB."""
    return 10 * math.log10(ndimage.uniform_filter1d(weighted(np.pad(x, RATE // 20)) ** 2, RATE // 20).max() + 1e-12)


def peaks(x):
    """The highest value at every sample, also between the samples."""
    return np.max([np.abs(signal.resample_poly(c.astype(np.float32), 4, 1)[:4 * x.shape[1]]).reshape(-1, 4).max(axis=1) for c in x], axis=0)


def limited(x, top):
    """Turns down the few peaks above `top` (one number, or one for every sample): a little ahead of them, and slowly up again, so that it does not
    follow every swing of a deep voice. Gives the sound and how far it was turned down at every sample."""
    hop = RATE // 1000; p = np.maximum(peaks(x), 1e-9) / top; m = -(-len(p) // hop); p = np.pad(p, (0, m * hop - len(p))).reshape(m, hop).max(axis=1)
    g = ndimage.minimum_filter1d(1 / np.maximum(p, 1), 9); now = 1.0
    for i, w in enumerate(g):
        now = g[i] = min(w, now + (1 - now) * 0.014)
    for _ in range(2):
        g = ndimage.uniform_filter1d(np.repeat(g, hop)[:x.shape[1]] if len(g) < x.shape[1] else g, 2 * hop, mode='nearest')
    g = g.astype(np.float32); return x * g, g


def coded(ffmpeg, pcm):
    """The highest value at every sample after the sound was made an AAC with 192 kbit/s, as in the finished film: that rounds the wave and lifts some peaks."""
    raw = ['-ar', str(RATE), '-ac', '2']; run = lambda *a, given: subprocess.run([ffmpeg, '-loglevel', 'error', *a, '-'], input=given, capture_output=True).stdout
    back = run('-f', 'aac', '-i', '-', '-f', 'f32le', *raw, given=run('-f', 's16le', *raw, '-i', '-', '-c:a', 'aac', '-b:a', '192k', '-f', 'adts', given=pcm.tobytes()))
    return peaks(np.frombuffer(back, np.float32).reshape(-1, 2).T)[1024:1024 + len(pcm)] if len(back) >= 8 * (1024 + len(pcm)) else None         # it begins 1024 samples late


band = lambda x, a, b: signal.sosfiltfilt(signal.butter(3, (a, b), 'bandpass', fs=RATE, output='sos'), x)
power = lambda x: float(np.mean(np.square(x, dtype=np.float64)))


# ================================================================ the voice
def blunted(x):
    """The same voice with its deep partials a few thousandths of a second later. Nobody hears that, but the sharp peaks of a voice become much lower, so
    that it can be loud without being squeezed."""
    best = x
    for f in (150, 220, 320, 480):
        c = (math.tan(math.pi * f / RATE) - 1) / (math.tan(math.pi * f / RATE) + 1); y = x
        for _ in range(4):
            y = signal.lfilter([c, 1], [1, c], y); best = min(best, y, key=lambda q: np.percentile(np.abs(q), 99.9))
    return best


def evened(x):
    """One loudness for every line, and light compression: loud syllables come down a little, so the quiet ones stay clear above the music."""
    x = blunted(signal.sosfiltfilt(signal.butter(2, 85, 'highpass', fs=RATE, output='sos'), x)); x *= amp(-20 - loudness(x))
    hop = RATE // 1000; m = len(x) // hop + 1; e = np.pad(x, (0, m * hop - len(x))).reshape(m, hop)
    e = 10 * np.log10(ndimage.uniform_filter1d(np.mean(e ** 2, axis=1), 9) + 1e-9)
    g, now = -np.maximum(0, e + 28) * 0.55, 0.0
    for i, w in enumerate(g):
        now += (w - now) * (0.3 if w < now else 0.014); g[i] = now
    x *= amp(np.interp(np.arange(len(x)) / hop, np.arange(m), g))
    for _ in range(2):                                               # what is left of its peaks goes too, so that the limiter of the film has nothing to do
        x = limited((x * amp(VOICE - loudness(x)))[None], amp(VOICE + 12))[0][0]
    return x * amp(VOICE - loudness(x))


def quicker(ffmpeg, x, f):
    """The same voice, only faster: with rubberband, or with what every ffmpeg has."""
    raw = ['-f', 'f32le', '-ar', str(RATE), '-ac', '1']
    for how in (f'rubberband=tempo={f:.4f}:formant=preserved', f'atempo={f:.4f}') if ffmpeg else ():
        r = subprocess.run([ffmpeg, '-loglevel', 'error', *raw, '-i', '-', '-af', how, *raw, '-'], input=x.astype(np.float32).tobytes(), capture_output=True)
        if not r.returncode:
            return fades(np.frombuffer(r.stdout, np.float32).astype(np.float64)[:math.ceil(len(x) / f)], 0.004, 0.012)


def spoken(film, folder, ffmpeg, warn):
    """The lines as (name, first sample, samples)."""
    book, out = Path(folder or '.') / 'voice.json', []
    if not folder or not film.get('voice'):
        return out
    if not book.exists():
        warn(f'{book} is missing, so nobody speaks'); return out
    lines = json.loads(book.read_text(encoding='utf-8')).get('lines', {})
    for q in film['voice']:
        name, line = q['id'], lines.get(q['id'])
        if line and not line.get('file'):                            # only its length is known: a film without a voice
            continue
        if not line or not (book.parent / line['file']).exists() or q['at'] >= film['seconds'] - 0.1:
            warn(f'the line "{name}" is not spoken: ' + ('it comes after the end' if line and q['at'] >= film['seconds'] - 0.1 else 'its sound is missing')); continue
        rate, x = wavfile.read(book.parent / line['file']); x = x.astype(np.float64) / {'int16': 32768, 'int32': 2 ** 31}.get(x.dtype.name, 1)
        k = math.gcd(rate, RATE); x = signal.resample_poly(x.mean(axis=1) if x.ndim > 1 else x, RATE // k, rate // k)
        place = max(0.2, q.get('room', 99) - 0.08); f = len(x) / RATE / place
        if f > 1.005:
            y = quicker(ffmpeg, x, min(f, FASTEST))
            if y is None: warn(f'the line "{name}" is {len(x) / RATE - place:.2f} s too long, and it cannot be made faster without ffmpeg')
            else: x = y; print(f'  "{name}" is spoken {min(f, FASTEST):.2f} times as fast to fit its place')
            if f > FASTEST and y is not None: warn(f'the line "{name}" is still {len(x) / RATE - place:.2f} s too long: it needs fewer words or a longer shot')
        out.append((name, round(q['at'] * RATE), evened(x)))
    return out


# ================================================================ the mix. A track is two rows of numbers, left and right
blank = lambda n: np.zeros((2, LEAD + n + TAIL), np.float32)


def put(track, x, at, gain=1.0, pan=0.0):
    """Adds a sound to a track; `at` counts from the first sample of the film, `pan` from -1 (left) to 1 (right) moves it without making it louder."""
    x = np.atleast_2d(x); at += LEAD; a, b = max(0, at), min(track.shape[1], at + x.shape[1]); turn = (max(-1, min(1, pan)) + 1) * math.pi / 4
    if b > a:
        for side, g in enumerate((math.cos(turn), math.sin(turn))):
            track[side, a:b] += (gain * g * math.sqrt(2) * x[side % len(x), a - at:b - at]).astype(np.float32)


def folded(track, loop):
    """The track as long as the film. What hangs over its ends is cut off; in a loop it is heard at the other end, so that nobody hears where the film starts again."""
    n = track.shape[1] - LEAD - TAIL; out = track[:, LEAD:LEAD + n].copy()
    for part, first in ((track[:, LEAD + n:], 0), (track[:, :LEAD], -LEAD)) if loop else ():
        np.add.at(out, (slice(None), np.arange(first, first + part.shape[1]) % n), part)
    return out


def wide(work, x, loop, k=RATE):
    """Does something to a sound that needs to know what comes before and after it: in a loop that is the other end."""
    y = np.pad(x, ((0, 0), (k, k)), 'wrap' if loop else 'edge'); y = work(y)
    return tuple(q[..., k:-k] for q in y) if isinstance(y, tuple) else y[..., k:-k]


def room(x, seconds, level, seed, loop):
    """A small wooden room around it. Left and right share more than half of it, so little is lost where both come from one speaker."""
    n, wait = min(x.shape[1], int(seconds * RATE)), int(0.013 * RATE); t = np.arange(n) / RATE; rng = np.random.default_rng(seed); both = rng.standard_normal(n); out = x.copy()
    for side in (0, 1):
        ir = passed((0.8 * both + 0.6 * rng.standard_normal(n)) * np.exp(-6.9 * t / seconds), 'band', (260, 6500), 1) * np.minimum(1, t / 0.004)
        y = signal.oaconvolve(x[side], ir); wet = np.zeros(x.shape[1] + n + wait); wet[wait:wait + len(y)] = y; m = x.shape[1]
        out[side] += level / math.sqrt(np.sum(ir ** 2)) * wet[:m]
        if loop: k = min(m, len(wet) - m); out[side, :k] += level / math.sqrt(np.sum(ir ** 2)) * wet[m:m + k]
    return out


# The players: their track, how loud, how far left or right, how many seconds a stroke begins before its beat (so that it is loudest on the beat), and how a
# note is made from its number, its strength and its length in seconds. Tracks: tune (with an echo), glass (a large room), soft and low (they duck under the
# kick), hands (a small room), beat (dry).
PLAYERS = {
    'mallet': ('tune', 0.25, 0.08, 0, lambda m, v, long: mallet(m, v)),      'bell':  ('tune', 0.12, 0.32, 0, lambda m, v, long: bell(m, v)),
    'glass':  ('glass', 0.19, 0.0, 0, lambda m, v, long: bell(m, v)),        'pad':   ('soft', 0.036, 0, 0, None),
    'left':   ('soft', 0.12, -0.8, 0, lambda m, v, long: pluck(m, v, 0)),   'right': ('soft', 0.12, 0.8, 0, lambda m, v, long: pluck(m, v, 1)),
    'motor':  ('soft', 0.15, 0, 0, lambda m, v, long: motor(m, long)),      'bass':  ('low', 0.38, 0, 0, lambda m, v, long: bass(m, long)),
    'kick':   ('beat', 0.55, 0, 0, lambda m, v, long: kick()),               'boom':  ('beat', 0.24, 0, 0, lambda m, v, long: boom()),
    'clap':   ('hands', 0.52, 0.0, 0.021, lambda m, v, long: clap(m)),       'finger': ('hands', 0.34, -0.14, 0.019, lambda m, v, long: finger(m)),
    'roll':   ('hands', 0.44, 0.06, 0, lambda m, v, long: roll(m)),          'crash': ('hands', 0.34, 0, 0, lambda m, v, long: crash()),
    'hat':    ('beat', 0.24, 0.32, 0, lambda m, v, long: hat(m, 0.017)),     'open':  ('beat', 0.20, 0.32, 0, lambda m, v, long: hat(m, 0.075)),
    'shaker': ('beat', 0.26, -0.42, 0.012, lambda m, v, long: shaker(m)),    'riser': ('hands', 0.36, 0, 0, lambda m, v, long: riser(long, 11)),
}


def play(notes, holes, beat, n, loop):
    """The whole music on one track, before anybody speaks over it."""
    tracks = {k: blank(n) for k in ('tune', 'glass', 'soft', 'low', 'hands', 'beat')}; rng = np.random.default_rng(3); duck = np.ones(n, np.float32); gate = np.ones(n, np.float32)
    dip = 1 - 0.55 * np.minimum(1, np.arange(-0.006, 0, 1 / RATE) / 0.006 + 1); rise = 1 - 0.55 * (0.5 + 0.5 * np.cos(np.pi * np.minimum(1, np.arange(int(0.24 * RATE)) / (0.24 * RATE)))); dip = np.concatenate([dip, rise])
    for at, who, m, v, long in notes:
        track, level, pan, early, made = PLAYERS[who]; s, long = at * beat - early, long * beat
        if who == 'pad':
            put(tracks[track], pad(m, long, [((a - at) * beat, q) for a, q in v]), round(s * RATE), level); continue
        if round(at * 4) % 2: s += SWING
        if who in ('left', 'right', 'hat', 'shaker', 'finger') and at % 1:
            s += float(np.clip(rng.normal(0, 0.002), -0.004, 0.004))                             # nobody plays like a clock between the beats,
        x = made(m, round(max(0.2, v), 1), round(long, 3)); v *= 1 + 0.05 * float(rng.uniform(-1, 1))         # or every stroke with the same strength
        if who in ('mallet', 'left', 'right', 'bell', 'glass') and long + 0.09 < x.shape[-1] / RATE:
            x = fades(x[:int((long + 0.09) * RATE)], 0, 0.09)
        put(tracks[track], x, round(s * RATE), level * v, pan)
        if who == 'kick':
            k = round(s * RATE) - int(0.006 * RATE) + np.arange(len(dip)); k, d = (k % n, dip) if loop else (k[(k >= 0) & (k < n)], dip[(k >= 0) & (k < n)]); duck[k] = np.minimum(duck[k], 1 - (1 - d) * min(1, v))
    wait = round(0.75 * beat * RATE)
    for k, level in (('tune', 0.24), ('glass', 0.30)):                                       # the echo comes three sixteenths later, first on the left, then on the right
        x = tracks[k].copy(); tracks[k][:, wait:] += level * np.array([[1.6], [0.4]], np.float32) * x[:, :-wait]; tracks[k][:, 2 * wait:] += level ** 2 * 1.4 * np.array([[0.4], [1.6]], np.float32) * x[:, :-2 * wait]
    for a, b in holes:                                                                       # in a hole only the rooms go on sounding
        gate[max(0, round(a * beat * RATE) - 240):max(0, round(b * beat * RATE) - 48)] = 0
    gate = ndimage.uniform_filter1d(gate, int(0.012 * RATE), mode='wrap' if loop else 'nearest'); t = {k: folded(x, loop) * gate for k, x in tracks.items()}
    return room(t['tune'] + t['soft'] * duck + t['hands'], 0.95, 0.24, 7, loop) + room(t['glass'], 2.4, 0.55, 9, loop) + t['low'] * (0.35 + 0.65 * duck) + t['beat']


def above(lines, music, voice=None):
    """How far each line stands above the music while it is spoken, where words live."""
    out = []
    for _, a, x in lines:
        b = min(music.shape[1], a + len(x)); x = x[:b - a] if voice is None else voice[0, a:b]
        out.append(10 * math.log10(power(band(x, 300, 4000)) / max(1e-12, power(band(music[:, a:b], 300, 4000)))))
    return out


def ducked(music, lines, loop):
    """The music makes room for the voice: down a little before each line and slowly up after it, most of all between 1 and 4 kHz, where words
    are understood. The bass and the cymbals, which hide no word, go down only a third as far, so the beat drives on. How far depends on how loud the music is there."""
    n, ahead, after = music.shape[1], int(0.085 * RATE), int(0.30 * RATE); need = [6.0] * len(lines); cut = lambda f, kind: wide(lambda y: signal.sosfiltfilt(signal.butter(2, f, kind, fs=RATE, output='sos'), y), music, loop).astype(np.float32)
    spans = [(a + s, min(n, a + len(x)) + s, i) for s in ((-n, 0, n) if loop else (0,)) for i, (_, a, x) in enumerate(lines)]
    low, high, words = cut(200, 'low'), cut(6000, 'high'), cut((1000, 4000), 'bandpass'); rest = music - low - high - words
    for _ in range(5):
        curve = [(spans[0][0] - ahead, 0.0)]                         # (sample, dB down)
        for (a, b, i), after_ in zip(spans, spans[1:] + [None]):
            free = (after_[0] - b) / RATE if after_ else 9; stay = need[i] * (1 - min(1, max(0, free - 0.3) / 0.6))
            curve += [(a, need[i]), (b, need[i])]                    # when the next line is near, it comes back only part of the way: nothing pumps
            if free > 0.4: curve += [(b + after, stay)] + ([(after_[0] - ahead, stay)] if after_ else [])
        at, down = zip(*curve); down = np.interp(np.arange(n), np.maximum.accumulate(at), down).astype(np.float32)
        down = ndimage.uniform_filter1d(down, int(0.05 * RATE), mode='wrap' if loop else 'nearest')
        out = amp(-down) * rest + amp(-down * 0.33) * (low + high) + amp(-down - np.minimum(4, down * 0.6)) * words
        better = [min(20, max(2.0, d + ABOVE - v)) for d, v in zip(need, above(lines, out))]
        if max(abs(a - b) for a, b in zip(need, better)) < 0.3: break
        need = better
    return out.astype(np.float32)


def picture(path, film, mix, tracks, lines):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    t = np.arange(mix.shape[1])[::200] / RATE; fig, ax = plt.subplots(5, 1, figsize=(18, 13), sharex=True, height_ratios=(1, 1, 1, 1, 2.6), layout='constrained')
    for a, (name, x) in zip(ax, [('film', mix), *tracks.items()]):
        h = np.abs(x).max(axis=0); h = h[:len(h) // 200 * 200].reshape(-1, 200).max(axis=1)
        a.fill_between(t[:len(h)], -h, h, color='#3b82b0'); a.set_ylabel(name); a.set_ylim(-1, 1); a.margins(x=0)
    ax[4].specgram(mix.mean(axis=0) + 1e-9, NFFT=2048, Fs=RATE, noverlap=1024, vmin=-150, vmax=-40, cmap='magma')
    ax[4].set_yscale('symlog', linthresh=200); ax[4].set_ylim(30, 16000); ax[4].set_ylabel('Hz')
    for name, at in [*film.get('at', {}).items(), ('map', film.get('map')), ('done', film.get('done')), ('end', film.get('end'))]:
        if at is not None:
            for a in ax: a.axvline(at, color='#d8232a' if name in ('map', 'done') else '#888', lw=1)
            ax[0].text(at, 1.04, name, fontsize=9)
    for q in film.get('sounds', []): ax[3].text(q['at'], 0.8, q['what'], fontsize=6, rotation=90, va='top')
    for name, a, x in lines: ax[2].text(a / RATE, 0.8, name, fontsize=8)
    fig.savefig(path, dpi=70); plt.close(fig)


def moments(film, beat, total, warn):
    """When the parts of the music begin, in whole beats."""
    at, out = film.get('at', {}), {}; near = lambda s: max(0, min(total, round(s / beat))); first = lambda *v: next((q for q in v if q is not None), None)
    layers = film.get('layers') or [None, None]
    known = {
        'map': first(film.get('map'), at.get('rise')), 'drop': at.get('drop'), 'looks': at.get('looks'), 'air': first(at.get('resin'), at.get('glue')), 'build': first(at.get('layers'), layers[0]),
        'top': first(film.get('done'), at.get('done'), layers[1]), 'end': first(film.get('end'), at.get('end')),
    }
    for k, s in known.items():
        if s is not None:
            out[k] = near(s)
            if abs(out[k] * beat - s) > 0.012 and s <= film['seconds']: warn(f'{k} is at {s:.3f} s, which is not on a beat: the music takes the nearest one')
    out.setdefault('end', max(0, total - 4)); after = lambda k: min([near(v) for v in at.values() if near(v) > out[k]] + [v for v in out.values() if v > out[k]] + [total])
    if 'looks' in out: out['then'] = min(out['looks'] + 4, after('looks'))
    if 'build' in out and 'top' not in out: out['top'] = after('build')                       # what rises has to arrive,
    if 'air' in out and 'top' not in out: out['top'] = min(out['air'] + 8, out['end'])        # and what is calm has to end;
    if 'top' in out and 'build' not in out and out['top'] - 4 > max(out.get('air', 0), out.get('map', 0)): out['build'] = out['top'] - 4      # and a big moment needs a bar that leads to it
    if out.get('drop', -1) >= out.get('map', 0): out.pop('drop', 0)
    return out


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('film'); a.add_argument('out')
    for k in ('voice', 'ffmpeg', 'picture', 'stems', 'report'): a.add_argument('--' + k, default='')
    o = a.parse_args(); film = json.loads(Path(o.film).read_text(encoding='utf-8')); warnings = []
    warn = lambda t: (warnings.append(t), print('  ! ' + t))

    seconds, loop = film['seconds'], bool(film.get('loop')); n = round(seconds * RATE); beat = film.get('beat', 15) / film.get('fps', 30); total = max(1, round(seconds / beat))
    if loop and abs(total * beat - seconds) > 0.0005: warn(f'{seconds} s are not a whole number of beats: the loop will stumble')
    m = moments(film, beat, total, warn); plan = planned(total, loop, m); notes, holes = compose(plan, loop); music = play(notes, holes, beat, n, loop); music *= amp(MUSIC - loudness(music))

    clicks, printed = blank(n), (film.get('layers') or [0, 0])[-1]
    for i, q in enumerate(film.get('sounds', [])):
        long = q.get('long') or (max(0, printed - q['at']) if q.get('what') == 'layers' else 0)          # it ticks until the tile is printed, if nobody says how long
        x, k = small(q.get('what'), int(q.get('step', 0)), 100 + i, harmony(plan, q['at'] / beat), beat, long, lambda s, at=q['at']: harmony(plan, (at + s) / beat))
        if x is None: warn(f'no sound is called "{q.get("what")}"')
        else: put(clicks, x, round(q['at'] * RATE) - k, float(amp(SIZE[q['what']] + 0.8 * min(4, q.get('step', 0)) - brief(x))) * q.get('gain', 1), 0.7 * q.get('pan', 0))
    clicks = room(folded(clicks, loop), 0.5, 0.16, 8, loop)

    ffmpeg = next((p for p in (o.ffmpeg, os.environ.get('FFMPEG'), 'ffmpeg') if p and shutil.which(p)), None); lines = spoken(film, o.voice, ffmpeg, warn); voice = blank(n)
    for _, s, x in lines: put(voice, x, s)
    voice = folded(voice, False)
    if lines: music = ducked(music, lines, loop)
    if not loop:                                                     # everything has died away when the film is over
        k = min(n, int(0.45 * RATE)); fade = (0.5 + 0.5 * np.cos(np.pi * np.arange(1, k + 1) / k)) ** 1.5; music[:, n - k:] *= fade; clicks[:, n - k:] *= fade
    voice[:, n - 960:] *= np.linspace(1, 0, 960)

    gain, top, near = 1.0, np.full((1, n), amp(PEAK), np.float32), lambda v: ndimage.maximum_filter1d(v, RATE // 10, mode='wrap' if loop else 'nearest')
    for _ in range(8):
        for _ in range(6):
            mix, turned = wide(lambda y: limited(y[:2], y[2]), np.concatenate([(music + clicks + voice) * gain, top]), loop); now = loudness(mix)
            if abs(now - LOUD) < 0.03 or now <= -70: break
            gain *= float(amp(LOUD - now))
        pcm = (np.clip(mix, -1, 1) * 32767).round().astype(np.int16).T; high = coded(ffmpeg, pcm) if ffmpeg else None; after = None if high is None else db(high.max())
        if after is None or after <= CODED: break
        over = near(np.where(high > amp(CODED), high / amp(CODED - 0.2), 1)); top[0] = np.where(over > 1, np.minimum(top[0], near(peaks(mix)) / over), top[0])     # only where the mp4 is too high the ceiling comes down
    else: warn(f'after AAC the highest peak is {after:.1f} dBTP')
    tracks = {'music': music * gain * turned, 'voice': voice * gain * turned, 'clicks': clicks * gain * turned}; wavfile.write(o.out, RATE, pcm)

    left, right = (weighted(c.astype(np.float64)) for c in mix); one = max(1e-12, power((left + right) / 2))
    mono = max(0, 10 * math.log10(max(1e-12, (power(left) + power(right)) / 2) / one))
    over = {q[0]: round(v, 1) for q, v in zip(lines, above(lines, tracks['music'], tracks['voice']) if lines else [])}
    for k, v in over.items():
        if v < 10: warn(f'the music is close behind the line "{k}": only {v} dB below it')
    if mono > 1.5: warn(f'{mono:.1f} dB are lost where both sides come from one speaker')
    level, top, most, share = loudness(mix), db(peaks(mix).max()), abs(db(turned.min())), float(np.mean(turned < 0.944))
    report = {
        'seconds': round(n / RATE, 3), 'loop': loop, 'loudness': round(level, 2), 'peak': round(top, 2), 'peakCoded': None if after is None else round(after, 2), 'limiter': round(most, 2), 'limiterShare': round(share, 4), 'mono': round(mono, 2),
        'spoken': {k: round(len(x) / RATE, 3) for k, _, x in lines}, 'voiceAboveMusic': over, 'bars': [[b[0], b[1], b[2], '+'.join(b[3])] for b in plan], 'warnings': warnings,
    }
    then = '' if after is None else f' and {after:.1f} after AAC'
    print(f'{n / RATE:.2f} s{", a loop" if loop else ""}, {level:.1f} LUFS, highest peak {top:.1f} dBTP{then}, {mono:.1f} dB lost in mono; the limiter took at most {most:.1f} dB, and worked {100 * share:.1f} % of the time')
    print('the voice above the music: ' + ', '.join(f'{k} {v} dB' for k, v in over.items()) if over else 'no voice: music and small sounds')
    if o.stems:
        Path(o.stems).mkdir(parents=True, exist_ok=True)
        for k, x in tracks.items(): wavfile.write(Path(o.stems) / f'{k}.wav', RATE, x.T.astype(np.float32))
    if o.report: Path(o.report).write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf-8')
    if o.picture: picture(o.picture, film, mix, tracks, lines)


if __name__ == '__main__':
    main()
