#!/usr/bin/env python3
"""Builds sounds.js, every sound in the game, out of real recordings.

    npm pack game-sound-effects@0.2.6 && tar xzf game-sound-effects-0.2.6.tgz
    python3 make_sounds.py package/public/sounds            (needs numpy, scipy and ffmpeg)

The recordings are CC0 1.0 (public domain). They come from the npm package game-sound-effects, which collects them
from Kenney (kenney.nl), authors on OpenGameArt, and Freesound authors by way of the FSD50K dataset.
Two things are modelled instead, because nothing recorded fits: fibres of skin giving way, and thick bubbles.
"""
import base64, json, os, subprocess, sys, tempfile
import numpy as np
import scipy.signal as sg

R = 44100
SRC = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sounds.js')
rng = np.random.default_rng(7)
U = rng.uniform
OG, FS, KR, KI = 'opengameart/', 'freesound/', 'rpg-audio/', 'impact-sounds/'

# ---------------------------------------------------------------- tools
_c = {}
def load(n):
    if n not in _c:
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{n}.mp3', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(b, np.float32).astype(float); _c[n] = x / abs(x).max()
    return _c[n]
def fade(x, a=.0005, b=.01):
    x = x.copy(); n, m = max(1, int(a * R)), max(1, min(len(x), int(b * R)))
    x[:n] *= np.linspace(0, 1, n)[:len(x)]; x[-m:] *= .5 + .5 * np.cos(np.linspace(0, np.pi, m)); return x
def cut(n, a=0, b=None, fi=.0008, fo=.02):
    x = load(n) if isinstance(n, str) else n; return fade(x[int(a * R):None if b is None else int(b * R)], fi, fo)
def hit(n, a=0, b=None, fo=.02, th=.22): # starts right on the first strong edge
    x = load(n) if isinstance(n, str) else n; x = x[int(a * R):]; i = int(np.argmax(abs(x) > th * abs(x[:int(.4 * R)]).max())); i = max(0, i - 22)
    return fade(x[i:None if b is None else i + int(b * R)], .0004, fo)
def rate(x, r): # as if the recording were played faster or slower
    n = int(len(x) / r); p = 256; y = sg.resample(np.pad(x, p), int((len(x) + 2 * p) / r)); q = int(p / r); return y[q:q + n]
def _f(x, w, k, o=2): return sg.sosfilt(sg.butter(o, np.array(w) / (R / 2), k, output='sos'), x)
def hp(x, f, o=2): return _f(x, f, 'high', o)
def lp(x, f, o=2): return _f(x, f, 'low', o)
def bp(x, a, b, o=1): return _f(x, [a, b], 'band', o)
def bell(x, f, db, q=1.0): # one band up or down
    A, w = 10 ** (db / 40), 2 * np.pi * f / R; al = np.sin(w) / (2 * q); c = np.cos(w)
    return sg.lfilter([1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A], x) # a0 is in both, so it cancels
def dec(x, tau, hold=0): t = np.arange(len(x)) / R; return x * np.exp(-np.maximum(0, t - hold) / tau)
def swell(x, a, tau): t = np.arange(len(x)) / R; return x * np.minimum(1, t / a) ** 1.5 * np.exp(-np.maximum(0, t - a) / tau)
def mix(*L): # (sound, when, how much)
    n = max(int(t * R) + len(x) for x, t, g in L); o = np.zeros(n)
    for x, t, g in L: i = int(t * R); o[i:i + len(x)] += x / (abs(x).max() + 1e-9) * g
    return o
def weigh(x): y = hp(x, 110, 1); return y + .55 * hp(x, 1800, 1) # roughly how the ear weighs it
def loud(x, w=.05):
    y = weigh(x) ** 2; n = int(w * R); y = np.pad(y, (0, max(0, n - len(y)))); c = np.cumsum(np.concatenate([[0], y])); return np.sqrt((c[n:] - c[:-n]).max() / n)
def done(x, length=None, fo=.03, level=.22, drive=1.0):
    x = hp(x, 38); x = np.tanh(x / abs(x).max() * drive) / np.tanh(drive)
    if length: x = x[:int(length * R)]
    x = fade(x, .0003, fo); return x * min(level / loud(x), .93 / abs(x).max())

# ---------------------------------------------------------------- the two modelled parts
def fibres(n, span, lo=1500, hi=6500, grow=0): # strands of skin snapping: a few loud, many faint, each a dry tick a millisecond or two long
    o = np.zeros(int((span + .02) * R)); t = np.sort(rng.random(n) ** (1 + grow)) * span; t -= t[0]
    for u in t:
        e = min(1, .12 * (1 - rng.random()) ** (-1 / 1.6)); L = int(U(.0010, .0032) * R); g = np.zeros(L * 6); f = np.exp(U(np.log(lo), np.log(hi))); k = np.arange(L * 6) / R
        g = rng.normal(size=L * 6) * np.exp(-k / (L / R / 2.2)) + 1.4 * np.sin(2 * np.pi * f * k + U(0, 6)) * np.exp(-k * f * .55); i = int(u * R); j = min(len(o), i + len(g)); o[i:j] += g[:j - i] * e
    return bp(o, lo * .5, min(hi * 1.6, 15000))
def bubble(r, thick=4.5): # r in mm. A bubble rings at about 3/r, a little higher as it nears the surface. Thick fluid damps it within a few turns, and it bursts with a small wet click
    r /= 1000; f = 3 / r; d = (.13 / r + .0072 * r ** -1.5) * thick; t = np.arange(int(min(.05, 6 / d) * R)) / R; w = np.cumsum(rng.normal(size=len(t))) * .0006; f = f * (1 + .05 * np.minimum(d * t, 4) + w); y = np.sin(2 * np.pi * np.cumsum(f) / R + U(0, 6)) * np.exp(-d * t) * np.minimum(1, t / .0008)
    k = int(.0015 * R); y[:k] += (rng.normal(size=k) * np.exp(-np.arange(k) / k * 4) * .5)[:len(y)]; return y
def bubbles(n, span, lo=1.6, hi=5.5, thick=4.5): # small ones are common, big ones are rare and loud
    o = np.zeros(int((span + .2) * R))
    for _ in range(n):
        r = lo * (1 - rng.random() * (1 - (hi / lo) ** -1.4)) ** (-1 / 1.4); y = bubble(r * U(.95, 1.05), thick) * (r / hi) ** .9; i = int(rng.random() ** 1.25 * span * R); o[i:i + len(y)] += y[:len(o) - i]
    return o

# ---------------------------------------------------------------- textures without an end
def grains(srcs, secs, per_s, glen, rates, spread=1.2, band=None, stick=0): # tiny pieces of recordings laid round a ring, so the end meets the start
    N = int(secs * R); o = np.zeros(N); t = 0
    while t < secs:
        n, a, b = srcs[rng.integers(len(srcs))]; L = U(*glen); x = load(n); p = U(a, max(a + .001, b - L)); y = x[int(p * R):int((p + L) * R)]
        if len(y) > 40 and np.sqrt((y ** 2).mean()) > 1e-4:
            y = rate(y, np.exp(U(*np.log(rates)))); w = np.hanning(len(y) * 2)[len(y):] if rng.random() < stick else np.hanning(len(y)); y = y / np.sqrt((y ** 2).mean()) * w * np.exp(rng.normal() * .5 * spread); i = (int(t * R) + np.arange(len(y))) % N; np.add.at(o, i, y)
        t += rng.exponential(1 / per_s)
    if band: o = np.tile(o, 3); o = bp(o, *band, 1)[N:2 * N]
    return o
def even(o, w=.25, k=.6): # keeps a texture from surging
    n = int(w * R); e = np.sqrt(sg.fftconvolve(np.tile(o ** 2, 3), np.hanning(n) / np.hanning(n).sum(), 'same')[len(o):2 * len(o)] + 1e-9); o = o * (e.mean() / e) ** k; p = np.sort(abs(o))[int(.9995 * len(o))]; return np.tanh(o / p * 1.1) * .8

B = {}
def add(name, *L): B.setdefault(name, []).extend(L)
SQ = [OG + f'squish-{i}' for i in (1, 3, 4, 5)]           # a slap, then a hollow note climbing as the gap opens
WET = [(OG + 'eat-1', .12, .40), (OG + 'eat-2', .14, .42), (OG + 'eat-3', .24, .70), (OG + 'eat-4', .12, .46), (OG + 'eat-5', .26, .64), (OG + 'squish-2', .02, .45)]
def wet(span, tau, per_s=130, rates=(.7, 1.3)): # the sticky crackle that follows anything thick
    return dec(hp(grains(WET, span, per_s, (.004, .018), rates, 1.1, None, .7), 250), tau)
GL = [(OG + 'bubbles-1', .1, 4.2), (OG + 'cooking-2', .2, 9.6), (OG + 'drink-4', .05, .3), (OG + 'drink-5', .1, .3)]
def gurgle(span, tau, r=(.8, 1.2), per_s=45): return dec(bp(grains(GL, span, per_s, (.018, .055), r, 1.2, None, .5), 170, 3200), tau) # thick stuff settling
def thump(r=1, tau=.06): return dec(rate(hit(KI + f'impactSoft_medium_00{rng.integers(0, 5)}'), r), tau)
def body(r=1, tau=.09): return dec(rate(hit(KI + f'impactPunch_{["medium", "heavy"][rng.integers(2)]}_00{rng.integers(0, 5)}'), r), tau)
def air(a, tau, r=1, lo=900, hi=9000): n = OG + f'hiss-{rng.integers(1, 5)}'; return bp(swell(rate(cut(n, .05, .75), r), a, tau), lo, hi)

# ---------------------------------------------------------------- bursts
for i in range(6): # small: a dry tick, a hollow pop, a dab of wet
    q = [2, 4, 1, 5, 2, 4][i]; add('popS', done(mix((fibres(3, .004, 2200, 7500), 0, .55), (dec(rate(hit(OG + f'pop-{q}'), U(1.25, 1.75)), .022), .0006, .75), (dec(hp(rate(hit(SQ[i % 4], 0, .09), U(1.25, 1.6)), 350), .026), .001, .85), (wet(.09, .03), .012, .16)), .13, .04, .24, 1.3))
for i in range(6): # medium: a slap of wet skin with a push of pressure behind it
    q = [3, 5, 1, 3, 5, 2][i]; add('popM', done(mix((fibres(6, .009), 0, .55), (dec(rate(hit(SQ[(i + 1) % 4], 0, .28), U(.86, 1.08)), .085, .02), .0008, 1), (dec(rate(hit(OG + f'pop-{q}'), U(.72, .95)), .045), .001, .70), (dec(hp(rate(hit(OG + 'slap-1', 0, .12), U(.95, 1.2)), 500), .028), 0, .50), (thump(U(1.1, 1.4), .05), .001, .55), (air(.004, .05, 1.1), .004, .22), (wet(.22, .07), .03, .20), (gurgle(.24, .09), .05, .17), (bubbles(5, .14), .05, .08)), .32, .09, .24, 1.5))
for i in range(5): # large: flesh giving way. Vegetables under a knife make the crunch, a body blow the weight
    q = FS + f'chop_food-{[5, 6, 4, 5, 6][i]}'; add('popL', done(mix((fibres(10, .016, 1200, 6000), 0, .50), (dec(rate(hit(q, 0, .30), U(.72, .92)), .10, .02), 0, .85), (dec(rate(hit(SQ[i % 4], 0, .30), U(.56, .70)), .16, .05), .001, 1), (body(U(.8, 1.0), .11), .001, .85), (dec(rate(hit(OG + 'pop-3'), U(.5, .62)), .07), .002, .65), (air(.006, .13, .9, 700, 8000), .006, .42), (dec(hp(rate(cut(OG + f'splash-{[5, 2][i % 2]}', .08, .5), .95), 700), .12), .02, .32), (wet(.42, .14, 110, (.55, 1.1)), .05, .20), (gurgle(.48, .17), .07, .24), (bubbles(10, .30), .07, .09)), .60, .18, .24, 1.7))
for i in range(3): # the boom under an eruption
    add('boom', done(mix((dec(rate(hit(KI + f'impactSoft_heavy_00{i}'), U(.62, .74)), .22), 0, 1), (body(.55, .20), .004, .75), (dec(lp(rate(hit(OG + f'ground_slam-{i + 1}'), .8), 1500), .20), .002, .55), (dec(lp(rate(cut(OG + 'splash-3', .4, 1.7), .8), 3200), .38, .1), .03, .34), (gurgle(.8, .3, (.5, .8)), .10, .30)), .95, .35, .22, 1.6))
for i in range(5): # skin tearing: fibres first, then the wet edges coming apart
    p, a, b = [(OG + 'paper-4', .06, .22), (OG + 'paper-5', .20, .36), (OG + 'paper-1', .15, .26), (KR + 'cloth4', .06, .20), (OG + 'paper-3', .18, .34)][i]
    add('rip', done(mix((fibres(int(U(16, 24)), .075, 1300, 6000, .4), 0, .8), (bell(lp(rate(cut(p, a, b, .001, .05), U(1.1, 1.4)), 6500), 1500, 4), .001, .65), (dec(hp(rate(cut(OG + 'squish-2', .10, .24), U(.8, 1.1)), 500), .05), .010, .60)), .13, .05, .22, 1.2))
for i in range(3): add('give', done(mix((fibres(5, .005, 2000, 9000), 0, 1), (dec(rate(hit(OG + f'ice-{i + 1}', 0, .05), 1.35), .008), 0, .7), (dec(rate(hit(FS + 'chop_food-4', .04, .05), 1.2), .010), .0005, .6)), .035, .014, .25, 1.2)) # the crack as it gives, and nothing after it

# ---------------------------------------------------------------- what comes out
for i in range(7): # a jam giving way: a splutter of thick matter with air behind it
    k = [2, 3, 4, 2, 3, 4, 5][i]; add('spit', done(mix((fibres(3, .004, 2000, 7000), 0, .4), (dec(hp(rate(hit(SQ[i % 4], 0, .16), U(1.0, 1.45)), 260), .034, .008), 0, 1), (dec(hp(rate(cut(OG + f'eat-{k}', .20 + .03 * i, .42 + .03 * i, .001), U(.8, 1.2)), 500), .045), .003, .60), (air(.003, .034, U(1.0, 1.3), 1100, 9500), .001, .55), (dec(rate(hit(OG + 'pop-5'), U(.95, 1.25)), .022), .001, .55), (wet(.12, .04), .02, .20)), .19, .07, .24, 1.5))
SP = [(OG + 'spray-2', .15, 1.7), (OG + 'spray-1', .22, .40), (OG + 'splash-2', .02, .25), (OG + 'pour-1', .02, .55)]
for i in range(3): add('mist', done(even(grains(SP, .8, 160, (.010, .035), (.7, 1.2), .8, (900, 9000), .5)), .8, .02, .16)) # spray in the air, cut up into droplets
TICK = [(OG + 'pour-1', .02, .55)]
def tick_of(r): x = load(OG + 'pour-1'); w = [.115, .285, .335, .39, .53, .80]; return dec(rate(hit(x, w[rng.integers(6)] - .02, .05), r), .010)
for i in range(6): add('splatS', done(mix((dec(hp(rate(hit(SQ[i % 4], 0, .05), U(1.7, 2.5)), 500), .010), 0, 1), (tick_of(U(.6, .9)), .0005, .35), (dec(rate(hit(OG + 'slap-1', 0, .05), 1.6), .007), 0, .4)), .055, .025, .20, 1.1)) # a drop, on skin
for i in range(6): add('splatM', done(mix((dec(rate(hit(OG + 'slap-1', 0, .10), U(.9, 1.25)), .016), 0, .75), (dec(rate(hit(SQ[(i + 2) % 4], 0, .2), U(.95, 1.35)), .045, .01), .0005, 1), (thump(U(1.5, 2), .025), 0, .40), (wet(.12, .045), .018, .22)), .18, .07, .22, 1.3))
for i in range(4): add('drip', done(mix((dec(hp(rate(hit(SQ[i], 0, .06), U(1.5, 1.9)), 400), .012), 0, .8), (bubble(U(2.0, 2.9), 3.2), .004, .30)), .09, .04, .18))
for i in range(4): # wet on glass: a slap, the pane, and what runs off it
    g = [KI + 'impactGlass_light_000', KI + 'impactGlass_light_001', KI + 'impactGlass_medium_000', KI + 'impactGlass_light_002'][i]
    add('smack', done(mix((dec(rate(hit(OG + 'slap-1', 0, .25), U(.85, 1.05)), .045, .01), 0, 1), (dec(rate(hit(SQ[i], 0, .22), U(.8, 1.0)), .06, .02), .001, .85), (dec(rate(hit(g), U(.62, .8)), .035), 0, .22), (thump(U(1.2, 1.5), .04), 0, .45), (dec(hp(rate(cut(OG + 'splash-5', .08, .4), 1.1), 1200), .08), .015, .30), (wet(.30, .10), .03, .18)), .38, .14, .24, 1.5))

# ---------------------------------------------------------------- under the fingers
LE = [(KR + 'handleSmallLeather2', .06, .16), (KR + 'handleSmallLeather', .07, .16), (KR + 'cloth2', .05, .12), (KR + 'cloth4', .07, .14), (KR + 'dropLeather', .10, .18), (KR + 'handleSmallLeather2', .10, .18), (KR + 'cloth2', .15, .24), (KR + 'cloth1', .10, .16)]
for i, (n, a, b) in enumerate(LE): add('creak', done(mix((swell(bell(hp(rate(cut(n, a, b, .002, .02), U(.95, 1.3)), 180), 900, 5, .9), .006, .020), 0, 1), (swell(hp(grains(WET, .06, 200, (.003, .008), (.8, 1.2), 1, None, .8), 700), .008, .016), 0, .30)), .075, .035, .20)) # skin dragging and catching under a fingertip
for i in range(4): n, a, b = LE[[0, 1, 4, 6][i]]; add('groan', done(mix((swell(lp(rate(cut(n, a, b, .002, .02), U(.36, .5)), 1400), .03, .07), 0, 1), (swell(lp(rate(cut(OG + 'drink-5', .10, .28), .62), 1200), .03, .06), .01, .5)), .24, .10, .18)) # something big, stretching
GU = [(OG + 'drink-4', .15, .30, .74), (OG + 'drink-5', .10, .28, .70), (OG + 'drink-2', .03, .14, .85), (OG + 'bubbles-2', .05, .30, .66), (OG + 'bubbles-3', .03, .19, .60)]
for n, a, b, r in GU: add('slosh', done(mix((lp(hp(rate(cut(n, a, b, .008, .05), r), 90), 1500), 0, 1), (lp(gurgle(.26, .12, (.55, .8)), 1300), .02, .40), (lp(wet(.2, .09, 80, (.5, .8)), 1600), .02, .14)), .32, .10, .18)) # thick fluid moving, heard through skin
for i in range(4): add('press', done(mix((thump(U(1.3, 1.7), .035), 0, .9), (swell(lp(rate(cut(KR + f'cloth{i + 1}', .04, .20), 1.1), 2200), .012, .04), 0, .55), (swell(lp(rate(cut(SQ[i], .02, .2), .8), 1800), .015, .04), .008, .35)), .15, .06, .18)) # fingers sinking in

# ---------------------------------------------------------------- let go, pulled out
for i in range(4): x = [OG + 'squish-3', OG + 'squish-1', OG + 'squish-4', OG + 'squish-5'][i]; add('suck', done(mix((swell(rate(cut(x, .075, .25, .01, .03), U(.80, 1.05)), .05, .05), 0, 1), (swell(hp(wet(.16, .2), 500), .06, .04), 0, .28), (dec(rate(hit(OG + 'pop-5'), 1.1), .02), .115, .40)), .21, .06, .20, 1.2)) # drawn back in
for i in range(3): x = [OG + 'squish-3', OG + 'squish-4', OG + 'squish-1'][i]; add('slurp', done(mix((swell(rate(cut(x, .08, .26, .01, .03), U(.60, .75)), .11, .06), 0, 1), (swell(wet(.24, .3, 150), .10, .06), 0, .35), (dec(rate(hit(OG + 'pop-1'), .9), .03), .15, .6), (gurgle(.26, .10), .15, .30), (bubbles(6, .16), .15, .10)), .42, .12, .21, 1.3))
for i in range(4): # a breath in, then the thup of something wide leaving something tight, 55 ms later
    s = SQ[i]; v = .055; add('core', done(mix((swell(rate(cut(s, .09, .20, .004, .008), 1.5)[:int(.055 * R)], .05, .004), 0, .40), (dec(rate(hit(OG + f'pop-{[3, 5, 1, 3][i]}'), U(.42, .52)), .10), v, 1), (body(U(.65, .8), .13), v, .80), (dec(rate(hit(s, 0, .3), U(.52, .64)), .17, .05), v, .95), (dec(hp(rate(hit(OG + 'slap-1', 0, .1), .8), 300), .03), v, .42), (wet(.40, .13, 110, (.6, 1.1)), v + .04, .20), (gurgle(.50, .17, (.7, 1.05)), v + .05, .28), (bubbles(10, .30), v + .06, .09)), .72, .22, .24, 1.6))
for i in range(4): s = SQ[(i + 1) % 4]; add('freed', done(mix((dec(rate(hit(s, 0, .3), U(.50, .62)), .15, .06), 0, 1), (dec(rate(hit(OG + f'pop-{[5, 3, 1, 2][i]}'), U(.5, .62)), .07), 0, .8), (thump(U(.8, 1), .10), 0, .7), (wet(.36, .12, 110, (.6, 1.1)), .03, .22), (gurgle(.46, .16, (.75, 1.1)), .05, .30), (bubbles(9, .28), .06, .09)), .58, .20, .23, 1.5)) # the last of it slides out
for i in range(4): add('snap', done(mix((dec(rate(hit(OG + f'eat-{i + 2}', .15, .05), U(1.1, 1.5)), .007), 0, 1), (dec(rate(hit(OG + 'pop-4'), U(2, 2.6)), .008), .0005, .55), (fibres(2, .003, 2500, 7000), 0, .4)), .05, .02, .20, 1.2)) # a sticky thread parting

# ---------------------------------------------------------------- tools
for i in range(6): n = KR + ['knifeSlice', 'knifeSlice2'][i % 2]; a = [.10, .22, .13, .24, .16, .26][i]; add('slice', done(mix((swell(bp(rate(cut(n, a, a + .07, .004, .02), U(.75, 1.0)), 1200, 9000), .010, .025), 0, 1), (fibres(6, .035, 1500, 5000), .002, .30), (swell(hp(rate(cut(OG + 'squish-2', .06 + .02 * i, .14 + .02 * i), 1.1), 600), .010, .02), .002, .45)), .06, .025, .18)) # a blade going through
for i in range(3): add('part', done(mix((dec(bp(rate(cut(KR + ['knifeSlice', 'knifeSlice2', 'knifeSlice'][i], [.09, .20, .12][i], .30), .8), 900, 8000), .05), 0, .5), (fibres(14, .06, 1300, 5500), 0, .45), (dec(rate(hit(SQ[i], 0, .28), .72), .11, .05), .012, 1), (wet(.2, .07), .03, .25), (thump(1.1, .05), .012, .4)), .36, .12, .21, 1.3)) # the cut falls open
for i in range(3): add('steel', done(dec(bp(rate(hit(KR + ['metalClick', 'beltHandle2', 'beltHandle1'][i], 0, .16), U(.95, 1.1)), 1500, 12000), .030), .14, .06, .12))
for i in range(3): add('tock', done(hp(mix((dec(rate(hit(KI + f'impactPlate_light_00{i}', 0, .08), U(1.9, 2.4)), .010), 0, 1), (dec(rate(hit(FS + 'drip-4', .0, .03), 1.2), .006), 0, .25), (dec(rate(hit(OG + 'chop_food-1', 0, .06), 1.8), .010), 0, .5)), 850), .06, .03, .18)) # a small hard bead
SK = [(KR + 'creak1', .33, .46), (KR + 'creak3', .06, .16), (KR + 'creak2', .54, .64), (KR + 'creak1', .12, .19)]
for n, a, b in SK: add('squeak', done(swell(hp(rate(cut(n, a, b, .01, .03), U(1.05, 1.35)), 700), .02, .03), .11, .05, .14)) # cotton on wet glass
add('glass', done(dec(rate(hit(KI + 'impactGlass_medium_000'), 1), .16), .5, .2, .16)) # three of these when a patch is clear
add('click', done(dec(rate(hit(OG + 'pop-4'), 1.5), .012), .05, .03, .16))

# ---------------------------------------------------------------- endless ones
L = {}
L['thick'] = even(hp(grains(WET + [(OG + 'drink-3', .05, .45), (OG + 'squish-3', .09, .22), (OG + 'squish-1', .10, .2)], 4.2, 85, (.008, .045), (.55, 1.0), 1.1, (160, 5200), .5), 120))
L['runny'] = even(grains([(OG + 'bubbles-1', .1, 4.2), (OG + 'cooking-2', .2, 9.6), (OG + 'pour-2', .4, 3.2), (OG + 'swim-1', .05, .95), (OG + 'squish-2', .02, .45)], 4.2, 75, (.020, .075), (.7, 1.25), 1.0, (180, 6000), .35))
L['gush'] = even(grains([(OG + 'water_flow-1', .1, 3.4), (OG + 'splash-2', .02, .3), (OG + 'splash-3', .4, 1.6), (OG + 'spray-2', .2, 1.7), (OG + 'eat-3', .24, .7), (OG + 'splash-5', .06, .3)], 3.4, 190, (.012, .050), (.7, 1.1), 1.0, (220, 7500), .4), .12, .7)
L['wipe'] = even(grains([(KR + 'cloth4', .02, .36), (KR + 'cloth1', .30, .48), (KR + 'cloth2', .03, .34), (OG + 'paper-5', .06, .5), (OG + 'plastic-2', .06, .3)], 3.4, 170, (.012, .050), (.7, 1.1), .7, (350, 5200), .2), .15, .8)

# ---------------------------------------------------------------- one strip, a click at the front to find its place by, and where everything lies on it
GAP, PAD = .055, .05; strip = [np.zeros(int(.2 * R))]; strip[0][int(.1 * R)] = .95; at = .2; M, LM = {}, {}
for k, V in B.items():
    for x in V: M.setdefault(k, []).append([round(at - .1, 5), round(len(x) / R, 4)]); g = np.zeros(int(round((at + len(x) / R + GAP) * R)) - int(round(at * R)) - len(x)); strip += [x, g]; at += (len(x) + len(g)) / R
for k, x in L.items():
    x = x * .16 / loud(x, .4); p = int(PAD * R); y = np.concatenate([x[-p:], x, x[:p]]); LM[k] = [round(at + PAD - .1, 5), round(len(x) / R, 5)]; strip += [y, np.zeros(int(GAP * R))]; at += (len(y) + int(GAP * R)) / R
S = np.concatenate(strip)
with tempfile.TemporaryDirectory() as T:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', T + '/s.mp3'], input=S.astype(np.float32).tobytes(), check=True); mp3 = open(T + '/s.mp3', 'rb').read()
head = '/* Every sound in the game, made by make_sounds.py out of CC0 (public domain) recordings by Kenney, OpenGameArt authors and Freesound authors. */\n'
open(OUT, 'w').write(head + 'self.SOUNDS=' + json.dumps({'one': M, 'loop': LM, 'mp3': base64.b64encode(mp3).decode()}, separators=(',', ':')) + ';\nself.onSounds&&onSounds();\n')
if os.environ.get('WAV'):
    import scipy.io.wavfile as wf; wf.write(os.environ['WAV'], R, S.astype(np.float32)); json.dump({'one': M, 'loop': LM}, open(os.environ['WAV'] + '.json', 'w'))
print(f'{sum(map(len, B.values()))} takes of {len(B)} sounds, {len(L)} endless, {len(S) / R:.1f} s, mp3 {len(mp3) // 1024} KB')
