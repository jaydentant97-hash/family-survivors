'use strict';
{
/* ------------------------------------------------------------------ helpers */
const $ = id => document.getElementById(id);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const W = 1080, H = 2000, TAU = Math.PI * 2, MM = 0.1;      // 1 world unit is about 0.1 mm of skin
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const hyp = (a, b) => Math.sqrt(a * a + b * b), dev = location.hash === '#dev';
let seed = (Date.now() ^ 0x5bd1e995) >>> 0;
const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();
const pick = a => a[Math.floor(rnd() * a.length)];
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('pore-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('pore-' + k, JSON.stringify(v)); } catch { } } };

/* ------------------------------------------------------------------ sound and touch */
/* Every sound is a real recording, cut and layered into takes by make_sounds.py. They arrive in sounds.js as one strip. */
const sfx = (() => {
  let ac, main, out, seats, nearS, flow, wiper, where = 0, close = 0, bank, base = 0, loops, count = 0, wob = 0, on = store.get('sound', true), nextGrain = 0, nextGroan = 0, nextSq = 0, deep = 0;
  const vr = (a, b) => a + (b - a) * Math.random(), last = {};
  // unpacked before the first touch, so the first squeeze already sounds
  const unpack = () => {
    const C = self.OfflineAudioContext || self.webkitOfflineAudioContext; if (!C || !self.SOUNDS || bank) return; const s = atob(SOUNDS.mp3), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); SOUNDS.mp3 = '';
    const got = b => { const d = b.getChannelData(0), n = b.sampleRate * .18 | 0; let m = 0, k = 0; for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); if (v > m) { m = v; k = i; } } base = k / b.sampleRate; bank = b; rig(); }; // each decoder puts the strip a little early or late: the click at its head says where it is
    try { const p = new C(1, 1, 44100).decodeAudioData(u.buffer, got, () => { }); if (p && p.catch) p.catch(() => { }); } catch { }
  };
  if (self.SOUNDS) unpack(); else self.onSounds = unpack;
  function start() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => { }); return; }
    const C = self.AudioContext || self.webkitAudioContext; if (!C) return;
    ac = new C(); ac.resume().catch(() => { });
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    main = ac.createGain(); main.gain.value = on ? .73 : 0; main.connect(comp); out = ac.createGain(); out.connect(main);
    const lim = ac.createWaveShaper(), crv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x) * 1.5; crv[i] = Math.sign(x) * (a < .7 ? a : .7 + .28 * Math.tanh((a - .7) / .28)); } // nothing clips, however big the blast
    lim.curve = crv; const pre = ac.createGain(); pre.gain.value = 1 / 1.5; comp.connect(pre); pre.connect(lim); lim.connect(ac.destination);
    // a small tiled bathroom: the mirror answers first, then the walls, then a short soft tail
    const sr = ac.sampleRate, ir = ac.createBuffer(2, sr * .26 | 0, sr), hits = [[.0021, .62], [.0047, .40], [.0083, .46], [.0119, .30], [.0171, .27], [.0236, .20], [.0322, .15]];
    for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); let y = 0; for (let i = 0; i < b.length; i++) { const t = i / sr; y += ((Math.random() * 2 - 1) * Math.exp(-t / .045) * Math.min(1, t / .012) * .30 - y) * (.62 - 1.4 * t); b[i] = y; } hits.forEach(([t, g], k) => { const i = Math.round((t * (1 + (c ? .11 : 0) * (k & 1 ? 1 : -1))) * sr); for (let j = 0; j < 5; j++) b[i + j] += g * [.3, .8, .6, .25, .1][j] * (k & 1 && c ? -1 : 1); }); }
    const cv = ac.createConvolver(), cg = ac.createGain(); cv.buffer = ir; cg.gain.value = .26; out.connect(cv); cv.connect(cg); cg.connect(main);
    const warm = ac.createBiquadFilter(); warm.type = 'lowshelf'; warm.frequency.value = 240; warm.gain.value = 3; warm.connect(main); // right by your ear there is no room round it, and more body
    seats = Array.from({ length: 9 }, (_, i) => ears(i / 4 - 1, out)); nearS = Array.from({ length: 5 }, (_, i) => ears(i / 2 - 1, warm)); flow = ears(0, out); wiper = ears(0, out); rig();
  }
  function rig() { // the endless ones run all the time, unheard until something flows
    if (!ac || !bank || loops) return; const L = SOUNDS.loop;
    const loop = (n, to, f) => { const [at, len] = L[n], s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = bank; s.loop = true; s.loopStart = base + at; s.loopEnd = base + at + len; fl.type = 'lowpass'; fl.frequency.value = f; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(to.i); s.start(0, base + at + Math.random() * len * .9); return { s: s.playbackRate, f: fl.frequency, g: g.gain }; };
    loops = { thick: loop('thick', flow, 3000), runny: loop('runny', flow, 4000), gush: loop('gush', flow, 5000), deep: loop('runny', flow, 500), wipe: loop('wipe', wiper, 4000) };
  }
  /* Where a sound sits. From one side it reaches the far ear a touch later, softer and duller, as it does round a head. -1 is hard left, 1 hard right. */
  function ears(at, to) {
    const i = ac.createGain(), m = ac.createChannelMerger(2), V = [], hear = (k, p) => { const q = k ? p : -p, f = Math.max(0, -q), n = Math.max(0, q); return [.00062 * f, 1.5 * n - 14 * f, 1 + .16 * n - .5 * f]; };
    for (const k of [0, 1]) { const d = ac.createDelay(.01), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'highshelf'; f.frequency.value = 2200; i.connect(d); d.connect(f); f.connect(g); g.connect(m, 0, k); V.push([d.delayTime, f.gain, g.gain]); hear(k, at).forEach((v, n) => { V[k][n].value = v; }); }
    m.connect(to); return { i, m, was: at, ease(p) { if (Math.abs(p - this.was) < .01) return; this.was = p; const t = ac.currentTime; V.forEach((L, k) => hear(k, p).forEach((v, n) => L[n].setTargetAtTime(v, t, .04))); }, sweep(p, t, len) { V.forEach((L, k) => hear(k, p).forEach((v, n) => { L[n].setValueAtTime(L[n].value, t); L[n].linearRampToValueAtTime(v, t + len); })); } };
  }
  const seat = () => close ? nearS[Math.round((where + 1) * 2)].i : seats[Math.round((where + 1) * 4)].i, about = (d, f) => { const w = where; where = clamp(w + d * (Math.random() * 2 - 1), -1, 1); f(); where = w; }; // about: somewhere near there
  const ok = () => ac && on && bank && ac.state === 'running';
  // One take, never the same twice running. g: how loud, r: how fast, dt: how much later, f: dulled above this many Hz.
  // In slow motion everything plays at half speed. What is deep (low) slows less, or a phone's speaker would lose it.
  function play(n, g, r = 1, dt = 0, f = 0, low = 0, to) {
    const V = SOUNDS.one[n]; if (g < .004 || count > 44 && g < .2) return; let i = Math.random() * (V.length - (last[n] === undefined || V.length < 2 ? 0 : 1)) | 0; if (V.length > 1 && i >= last[n]) i++; last[n] = i;
    const [at, len] = V[i], t = ac.currentTime + dt * (deep ? 2 : 1), s = ac.createBufferSource(), a = ac.createGain(); s.buffer = bank; s.playbackRate.value = r * (n === 'glass' ? 1 : vr(.94, 1.06)) * (deep ? low ? .74 : .5 : 1); a.gain.value = g * vr(.88, 1.1);
    if (f && f < 15000) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.Q.value = .5; q.frequency.value = f; s.connect(q); q.connect(a); } else s.connect(a); a.connect(to || seat()); count++; s.onended = () => { count--; a.disconnect(); }; s.start(t, base + at, len); return s;
  }
  const api = {
    start, get on() { return on; }, get ready() { return !!bank; }, get where() { return where; }, get close() { return close; }, at(x, c = 0) { where = clamp(x || 0, -1, 1); close = c; return api; }, slow(v) { deep = v; },
    toggle() { on = !on; store.set('sound', on); start(); if (main) main.gain.setTargetAtTime(on ? .73 : 0, ac.currentTime, .02); if (ok()) play('click', .24, 1, .03); return on; },
    give(k) { if (ok()) play('give', .62 + .42 * k); }, // the crack as it gives, with nothing after it
    creak(p, tn, big = 0) { // skin dragging and catching under a fingertip. It catches faster and tighter as it stretches
      if (!ok() || p < .22) return; const t = ac.currentTime; if (t < nextGrain) return;
      const k = clamp(p * .45 + tn * .75, 0, 1.2); nextGrain = t + lerp(.17, .036, clamp(k)) * vr(.6, 1.5); play('creak', .035 + .24 * k * k, lerp(.78, 1.42, clamp(k)), 0, lerp(2600, 9000, clamp(k)));
      if (big > .3 && tn > .35 && t > nextGroan) { nextGroan = t + vr(.16, .42); play('groan', .42 * big * tn, .85 + .4 * tn, 0, 0, 1); } // the groan of a big one
    },
    thud(k) { if (ok()) play('press', .15 + .25 * k, lerp(1.2, .84, k), 0, 0, 1); }, // fingers bearing down
    spit(s) { if (!ok()) return; play('spit', .32 + .70 * s, lerp(1.32, .86, s), 0, lerp(5200, 15000, s)); if (s > .5) play('splatM', .34 * s, .8, .006); }, // a jam giving way
    pop(s, big = 0, up = 1) { // up: higher and higher along a chain. big: the weight of a big one going
      if (!ok()) return; const w = clamp((s - .34) / .36), u = lerp(1, 1.5, clamp((up - 1) / 1.4));
      play('popS', (.62 + .62 * s) * (1 - .55 * w), lerp(1.18, .84, s) * u); if (w) play('popM', (.55 + .75 * s) * w, lerp(1.16, .88, s) * u); if (big > 0) { play('popL', .62 + .75 * big, lerp(1.12, .84, big), .001, 0, 1); play('boom', .55 * big, lerp(1.35, 1.1, big), .001, 420, 1); }
    },
    quake(k) { // the boom under an eruption, then it rains back down
      if (!ok()) return; play('boom', .85 + .55 * k, lerp(1.12, .86, k), .003, 0, 1); for (let i = 0; i < 5 + 9 * k; i++) about(1.3, () => play(Math.random() < .4 ? 'splatM' : 'splatS', vr(.05, .22), vr(.7, 1.3), .16 + Math.random() * .62));
    },
    rip(s) { if (ok()) play('rip', .30 + .62 * s, lerp(1.28, .88, s)); }, // wet skin parting
    fly(d, k) { // spray going past, from the opening out to one side
      if (!ok()) return; const t = ac.currentTime + .004, L = vr(.15, .22) * (deep ? 2 : 1), e = ears(where, out), [at, len] = SOUNDS.one.mist[Math.random() * SOUNDS.one.mist.length | 0], s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), hi = vr(7000, 10000) * (deep ? .55 : 1); s.buffer = bank; s.playbackRate.value = vr(.85, 1.2) * (deep ? .5 : 1); f.type = 'lowpass'; f.Q.value = .6;
      f.frequency.setValueAtTime(hi, t); f.frequency.exponentialRampToValueAtTime(hi * .16, t + L); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.45 + .95 * clamp(k), t + L * .3); g.gain.exponentialRampToValueAtTime(.0004, t + L); e.sweep(clamp(where + d, -1, 1), t, L * .8);
      s.connect(f); f.connect(g); g.connect(e.i); s.onended = () => e.m.disconnect(); s.start(t, base + at + Math.random() * (len - .4), .36); s.stop(t + L + .02);
    },
    slosh(v) { if (ok()) play('slosh', .10 + .30 * v, vr(.84, 1.14), 0, 0, 1); }, // what is under the skin sliding over
    suck(s) { if (ok()) play('suck', .24 + .42 * s, lerp(1.18, .84, s)); }, // drawn back in
    snapThread() { if (ok()) play('snap', .30, vr(.85, 1.2)); },
    core(s) { if (ok()) play('core', .80 + .70 * s, lerp(1.08, .92, clamp(s)), 0, 0, 1); }, // a breath in, then the thup of something wide leaving something tight
    smack() { if (!ok()) return; play('smack', 1.1, vr(.88, 1.08)); for (let i = 0; i < 5; i++) about(.5, () => play('splatS', vr(.08, .22), vr(.8, 1.3), .03 + Math.random() * .14)); }, // wet slap on glass
    squeak(v) { if (!ok()) return; const t = ac.currentTime; if (t < nextSq) return; nextSq = t + vr(.08, .19); play('squeak', clamp(v / 40) * .17, vr(.9, 1.2)); },
    slurp() { if (ok()) play('slurp', .66, 1, 0, 0, 1); },
    splat(r) { if (!ok()) return; const k = clamp(r / 11); if (r < 3.4) play('splatS', .03 + .16 * k, vr(.85, 1.35), Math.random() * .008, 7000); else play('splatM', .04 + .30 * k * k, lerp(1.5, .78, k), Math.random() * .008, lerp(4200, 8000, k)); },
    ooze(f, wet, dt) { // thick matter crackles and sticks, runny matter gurgles
      if (!loops) return; const t = ac.currentTime, k = clamp(f), g = on ? .40 * k * (.72 + .28 * Math.sin((wob += dt) * 9 + 3 * Math.sin(wob * 3.7))) : 0, { thick, runny } = loops;
      thick.g.setTargetAtTime(g * lerp(1.5, .55, wet), t, .03); runny.g.setTargetAtTime(g * lerp(.45, 1.35, wet), t, .03); thick.s.setTargetAtTime(lerp(.72, 1.22, k), t, .06); runny.s.setTargetAtTime(lerp(.78, 1.25, k), t, .06); thick.f.setTargetAtTime(lerp(1700, 6500, k), t, .05); runny.f.setTargetAtTime(lerp(1500, 6000, k), t, .05);
    },
    wipe(v, x = 0) { if (!loops) return; const t = ac.currentTime, k = clamp(v), w = loops.wipe; wiper.ease(x); w.g.setTargetAtTime(on ? k * .36 : 0, t, .035); w.s.setTargetAtTime(lerp(.7, 1.3, k), t, .05); w.f.setTargetAtTime(lerp(1600, 7000, k), t, .05); },
    freed(s) { if (ok()) play('freed', .82 + .72 * s, lerp(1.16, .86, clamp(s)), .001, 0, 1); }, // the last of it slides out
    tick(p = 1) { if (ok()) play('click', .18, p); },
    steel() { if (ok()) play('steel', .22); },
    gush(k, dt, x = 0) { // the roar of a stream, breaking up as it dies
      if (!loops) return; const t = ac.currentTime, q = clamp(k), { gush, deep: d } = loops; flow.ease(clamp(x, -1, 1)); wob += dt; const g = on ? .62 * q * (.80 + .20 * Math.sin(wob * 31)) : 0; gush.g.setTargetAtTime(g * 1.15, t, .016); gush.s.setTargetAtTime((deep ? .5 : 1) * lerp(.72, 1.12, q), t, .03); gush.f.setTargetAtTime((deep ? .5 : 1) * lerp(1500, 9500, q), t, .02);
      d.g.setTargetAtTime(g * 1.5, t, .02); d.s.setTargetAtTime(.55, t, .05);
    },
    slice(v) { if (!ok()) return; const t = ac.currentTime; if (t < nextSq) return; nextSq = t + vr(.034, .052); play('slice', .08 + .26 * clamp(v), lerp(.85, 1.2, clamp(v))); }, // a blade through skin
    part(k) { if (ok()) play('part', .52 + .34 * k, lerp(1.1, .88, k)); }, // the cut falls open
    tock(v) { if (ok()) play('tock', .12 + .52 * v, vr(.95, 1.08)); }, // a small hard bead
    drip() { if (ok()) play('drip', .13, vr(.85, 1.2)); },
    done() { if (ok()) [.75, .944, 1.123].forEach((r, i) => play('glass', .32, r, i * .10)); }
  };
  for (const n of ['creak', 'thud', 'give', 'spit', 'pop', 'quake', 'rip', 'fly', 'slosh', 'suck', 'snapThread', 'core', 'smack', 'squeak', 'slurp', 'splat', 'freed', 'tick', 'steel', 'slice', 'part', 'tock', 'drip', 'done']) { const f = api[n]; api[n] = (...a) => { f(...a); where = close = 0; }; } // a place holds for one sound
  return api;
})();
const HUSH = .92;                                         // the held breath just before a spot gives
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* Haptics. Android plays vibration patterns. iPhones have no vibration API: the one haptic a page can reach is the tick
   of a native switch, and since iOS 26.5 a script can no longer flip one. iOS still ticks whenever a finger held on a
   switch crosses its middle, though. So an invisible switch lies under the finger for the whole press, and each wanted
   tick slides it half its width, which makes the finger's next small movement cross.
   (The approach comes from the MIT-licensed libraries "vibration" and "ios-haptics".) */
const feel = (() => {
  const host = $('feel'), sw = host.firstElementChild, tap = $('hap'), WIDE = 4000, LAG = 250, REST = 'top:0;left:0;width:100%;height:100%;pointer-events:auto';
  const mode = IOS ? 'ios' : navigator.vibrate ? 'vibrate' : 'none', clock = () => performance.now();
  let on = store.get('feel', true), busy = 0, grainAt = 0, dragAt = 0, felt = 0, oozeAt = 0, due = [], d = null, rest = 0, scripted = false;
  if (mode === 'ios') { // before iOS 26.5 a scripted tap on a switch's label still counts
    host.hidden = false; sw.style.cssText = REST; const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; l.append(i); i.addEventListener('click', e => { scripted = e.isTrusted; e.preventDefault(); }); l.click();
    const o = { capture: true, passive: true }, mine = (l, id) => { for (const t of l) if (t.identifier === id) return t; };
    const place = () => { sw.style.cssText = `top:0;left:${d.x - WIDE * (d.side ? .75 : .25)}px;width:${WIDE}px;height:8px;pointer-events:none`; void sw.offsetWidth; };
    host.addEventListener('touchstart', e => { if (d || e.target !== sw || e.targetTouches.length !== 1) return; const t = e.changedTouches[0]; clearTimeout(rest); late(1 / 0); d = { id: t.identifier, x: t.clientX, side: 0, t0: clock() }; place(); }, o);
    host.addEventListener('touchmove', e => { const t = d && mine(e.changedTouches, d.id); if (!t) return; d.x = t.clientX; const n = clock(); late(n); let q; if (n - d.t0 >= LAG && due.length && due[0].at <= n) { q = due.shift(); d.side ^= 1; } place(); if (q && q.go) q.go(); }, o);
    const end = e => { if (!d || mine(e.touches, d.id)) return; const wait = Math.max(0, d.t0 + LAG + 50 - clock()); d = null; late(1 / 0); sw.style.display = 'none'; void host.offsetWidth; clearTimeout(rest); rest = setTimeout(() => { sw.style.cssText = REST; }, wait); };
    host.addEventListener('touchend', end, o); host.addEventListener('touchcancel', end, o);
  }
  const late = n => { const L = due; due = L.filter(q => q.till > n); for (const q of L) if (q.till <= n && q.go) q.go(); }; // nothing waits for a tick that cannot come
  const shake = p => { try { navigator.vibrate(p); } catch { } };
  // a: on/off times for Android. t: when each iPhone tick lands. Both in ms.
  function play(a, t) {
    if (!on) return; const n = clock();
    if (mode === 'vibrate') { shake(a); busy = n + a.reduce((s, v) => s + v, 0); }
    else if (mode === 'ios') { late(1 / 0); due = t.map((v, i) => ({ at: n + v, till: n + v + (i ? 200 : 300) })); busy = n + t[t.length - 1] + 40; }
  }
  function grain(k) { // one small catch of the skin, k is how hard
    const n = clock(); if (!on || n < busy) return;
    if (mode === 'vibrate') shake(Math.round(lerp(7, 40, clamp(k)))); else if (mode === 'ios' && !due.length) due.push({ at: n, till: n + 500 }); // it waits for the finger to stir
  }
  return {
    mode, get on() { return on; }, get mute() { return mode === 'ios' && on && !scripted; }, set(v) { on = v; store.set('feel', v); late(1 / 0); if (!v && mode === 'vibrate') shake(0); },
    hit: IOS ? host : cvs(),
    frame() { if (mode !== 'ios' || !due.length) return; const n = clock(); late(n); if (scripted && due.length && n - due[0].at > 34) { const q = due.shift(); try { tap.click(); } catch { } if (q.go) q.go(); } },
    // The closer it is to going, the faster and the longer the pulses, until they run together into one hard buzz.
    build(tn) { const n = clock(), k = clamp(tn); felt = n; if (n < grainAt) return; grainAt = n + (mode === 'ios' ? lerp(240, 15, Math.pow(k, .75)) : lerp(200, 30, Math.pow(k, .8))) * lerp(rr(.8, 1.2), 1, k); grain(.10 + .90 * Math.pow(k, 1.4), k); },
    idle(k) { if (clock() - felt > 60) { const f = felt; feel.build(k); felt = f; } }, // a squeeze that is not getting anywhere can still be felt
    ooze(f) { const n = clock(); if (f < .05) return; felt = n; if (n < oozeAt) return; oozeAt = n + lerp(180, 62, clamp(f)) * rr(.7, 1.35) * (mode === 'ios' ? 1.25 : 1); grain(.18 + .45 * clamp(f)); },
    // Every tick is equally strong on an iPhone, so force comes from packing them: as fast as the phone will take them, then dead silence.
    pop(w, more) { // more: spits follow, and bring their own
      if (w < .2) return play([18], [0, 9]); const a = [Math.round(Math.min(150, 45 + 38 * w))], k = w > 3.7 ? 16 : w > 1.2 ? 9 : w > .75 ? 6 : 4, t = Array.from({ length: k }, (_, i) => i * 9);
      if (w > 3.7) return play([150, 12, 130, 12, 90, 16, 60], t);
      if (!more && w > .9) { a.push(34, 40, 30, 22); t.push(130, 139, 148, 205, 214); } play(a, t);
    },
    spit(w, go) { // go: what you see and hear. It is let off on the very tick you feel
      const n = clock(), k = clamp(w); if (!on || mode !== 'ios' || !d) { go(); if (on && mode === 'vibrate') { const v = Math.round(lerp(16, 46, k)); shake(k > .6 ? [v, 12, Math.round(v * .5)] : [v]); busy = n + v; } return; }
      late(1 / 0); const wait = Math.max(0, d.t0 + LAG - n), m = k > .75 ? 5 : k > .4 ? 4 : k > .2 ? 3 : 2; if (wait > 130) { go(); go = null; } // the first quarter second of a touch cannot tick
      due = Array.from({ length: m }, (_, i) => ({ at: n + i * 8, till: n + wait + 48 + i * 20, go: i ? null : go })); busy = n + wait + 20 * m;
    },
    give(ms) { play([Math.round(ms * .55)], [0, 8, 16, 24]); }, // one hard knock, then stillness until it goes
    slip() { play([9, 26, 13], [0, 40]); }, core(w) { play([12, 30, Math.round(80 + 50 * w), 26, 34, 34, 18], [0, 45, 54, 63, 72, 81, 90, 99, 170, 179, 188]); },
    pull(t) { const n = clock(); felt = n; if (n >= grainAt) { grainAt = n + lerp(150, 26, t) * rr(.75, 1.2); grain(.15 + .85 * t); } }, // fibres giving, faster and harder the closer it is to snapping
    snap() { play([50, 16, 24], [0, 9, 18, 27, 90, 99]); },
    cut(v) { const n = clock(); if (n < dragAt) return; dragAt = n + 55; grain(.2 + .5 * clamp(v)); }, blip() { play([26], [0, 9]); },
    fizzle() { play([16, 55, 8], [0, 75]); },
    freed(w, mini) { if (mini) return play([20, 34, 9], [0, 50]); play([Math.round(70 + 50 * clamp(w)), 34, 30, 40, 14], [0, 9, 18, 27, 36, 45, 120, 129, 138]); },
    press(k) { play([Math.round(9 + 9 * k)], [0]); }
  };
})();
function cvs() { return $('skin'); }

/* ------------------------------------------------------------------ WebGL */
const cv = $('skin'), ov = $('over'), cx = ov.getContext('2d');
const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const floatOK = gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
if (!gl || !floatOK) { $('fail').hidden = false; throw new Error('WebGL2 with float targets is needed'); }
const src = id => $(id).textContent;
const UNIT = { tDet: 0, tBase: 1, tP: 2, tW: 3, tFilm: 4, tNz: 5, tG0: 6, tG1: 7, tS: 8, tM: 9, tB: 10, tD: 11, tL: 12 }; // every texture keeps its own place, so nothing is bound twice
function prog(vs, fs, def) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, src(vs)], [gl.FRAGMENT_SHADER, src(fs)]]) {
    const o = gl.createShader(t); gl.shaderSource(o, s[0] === '#' ? s : `#version 300 es\n#define ${def}\n` + s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(vs + '/' + fs + ': ' + gl.getShaderInfoLog(o)); gl.attachShader(p, o);
  }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); }
  gl.useProgram(p); for (const k in UNIT) if (u[k]) gl.uniform1i(u[k], UNIT[k]);
  return { p, u };
}
gl.activeTexture(gl.TEXTURE15); // new textures are made here, out of the way of the rest
function target(w, h, float, mip) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  const lv = mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
  gl.texStorage2D(gl.TEXTURE_2D, lv, float ? gl.RGBA16F : gl.RGBA8, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const wr = mip ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f, w, h };
}
const drop = o => { if (o) { gl.deleteTexture(o.t); if (o.t2) gl.deleteTexture(o.t2); gl.deleteFramebuffer(o.f); } };
function pair(w, h) { // two pictures drawn at once: shape and flush in one, the rest in the other
  const a = target(w, h, true), b = target(w, h); gl.deleteFramebuffer(b.f); gl.bindFramebuffer(gl.FRAMEBUFFER, a.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b.t, 0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); a.t2 = b.t; return a;
}
function bind(k, t) { gl.activeTexture(gl.TEXTURE0 + UNIT[k]); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE15); }
const PM = [0, 1].map(k => prog('vsFull', 'fsMain', 'MUCK ' + k)), PS = prog('vsFull', 'fsSkin'), PX = prog('vsFull', 'fsDim'), PH = prog('vsFull', 'fsHalf'), PL = prog('vsFull', 'fsMirror'), PZ = prog('vsFull', 'fsGlint'), PG = [0, 1].map(k => prog('vsFull', 'fsShow', 'GLASS ' + k)), PP = prog('vsSprite', 'fsPaste'), PW = prog('vsSprite', 'fsWet'), PF = prog('vsSprite', 'fsFilm'), PD = prog('vsFull', 'fsDetail'), PB = prog('vsFull', 'fsBase'), PC = prog('vsFull', 'fsFlat');
const mix32 = (a, i, n, k) => { for (n += i; i < n; i++) k = Math.imul(k ^ a[i], 0x01000193) + (k >>> 15) | 0; return k; }; // a fingerprint, to tell whether anything has changed
class Batch {
  constructor(max) {
    this.max = max; this.a = new Float32Array(max * 12); this.i = new Int32Array(this.a.buffer); this.n = 0; this.b = gl.createBuffer(); this.v = gl.createVertexArray();
    gl.bindVertexArray(this.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.a.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
  }
  add(x, y, r, h, asp, ang, c, d, e, f, g, k) { if (this.n >= this.max) return; const a = this.a, o = this.n++ * 12; a[o] = x; a[o + 1] = y; a[o + 2] = r; a[o + 3] = h; a[o + 4] = asp; a[o + 5] = ang; a[o + 6] = c; a[o + 7] = d; a[o + 8] = e; a[o + 9] = f; a[o + 10] = g; a[o + 11] = k; }
  sum(k) { return mix32(this.i, 0, this.n * 12, k ^ this.n); }
  draw(pr, uv) {
    if (!this.n) return; gl.useProgram(pr.p); gl.uniform4fv(pr.u.uV, uv); gl.bindVertexArray(this.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.b);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.a, 0, this.n * 12); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); gl.bindVertexArray(null);
  }
}
const bP = new Batch(5200), bW = new Batch(900), bFa = new Batch(1400), bFs = new Batch(900), bG = new Batch(2800);
const FS = 1.5, tFilm = target(W * FS, H * FS), tBase = target(W, H);
const DS = 1024, tDet = target(DS, DS, false, true);
gl.bindFramebuffer(gl.FRAMEBUFFER, tDet.f); gl.viewport(0, 0, DS, DS); gl.useProgram(PD.p); gl.uniform1f(PD.u.uSize, DS); gl.drawArrays(gl.TRIANGLES, 0, 3);
gl.bindTexture(gl.TEXTURE_2D, tDet.t); gl.generateMipmap(gl.TEXTURE_2D);
{ // the noise the shaders look up
  const N = 64, a = new Uint8Array(N * N * 2), fr = x => x - Math.floor(x), h1 = (x, y) => { let a = fr(x * .1031), b = fr(y * .1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { a[(y * N + x) * 2] = h1(x, y) * 255; a[(y * N + x) * 2 + 1] = h1(x + 150, y + 90) * 255; }
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, N, N); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RG, gl.UNSIGNED_BYTE, a); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); bind('tNz', t); bind('tFilm', tFilm.t); bind('tBase', tBase.t); bind('tDet', tDet.t);
}
/* The skin is drawn off screen in two steps: its shape and flush at half size, for they are smooth, then the fine detail over that.
   Only the parts that changed are drawn again. How finely it is drawn follows what the phone can keep up with. */
let tP, tW, tG, tS, tM, tB, tD, tL, vw = 1, vh = 1, dpr = 1, rs = 1, rw = 1, rh = 1, sc0 = 1, stale = true;
let FS3 = [], FM = [0, 0, 1 / W, 1 / H]; // small copies of the film for replays, and where the film lies on the skin
let quality = clamp(store.get('sharp', 2), .9, clamp(devicePixelRatio || 1, 1, 2));
function resize() {
  const w0 = vw, h0 = vh; vw = Math.max(1, innerWidth); vh = Math.max(1, innerHeight); if (resize.on) for (const g of [...glass, ...shots]) { g.x *= vw / w0; g.y *= vh / h0; } dpr = clamp(devicePixelRatio || 1, 1, 2);
  const w = cv.width = ov.width = Math.round(vw * dpr), h = cv.height = ov.height = Math.round(vh * dpr), w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2);
  for (const t of [tP, tW, tG, tS, tM, tB, tD, tL]) drop(t); tD = target(w2, h2); tL = target(w, h); tP = target(w, h, true); tM = target(w, h, true); tS = target(w, h); tW = target(w2, h2, true); tG = pair(w2, h2); tB = target(Math.ceil(w / 4), Math.ceil(h / 4));
  bind('tP', tP.t); bind('tM', tM.t); bind('tS', tS.t); bind('tW', tW.t); bind('tG0', tG.t); bind('tG1', tG.t2); bind('tB', tB.t); bind('tD', tD.t); bind('tL', tL.t); stale = true;
  if (vw !== w0 || vh !== h0 || !FS3.length) { if (resize.on) endTapes(); const a = 640, c = Math.round(Math.min(1400, a * Math.max(vw, vh) / Math.min(vw, vh))); for (const f of FS3) drop(f); FS3 = [0, 1, 2].map(() => vw > vh ? target(c, a) : target(a, c)); }
  sc0 = Math.max(vw / W, vh / H, Math.min(vw / 390, vh / 800, 1.7), .8);
}
resize(); addEventListener('resize', () => { resize.on = 1; resize(); clampCam(); }); for (const k of ['visibilitychange', 'pageshow']) addEventListener(k, () => { stale = true; });

/* ------------------------------------------------------------------ world state */
const TONES = [[.17, .29], [.36, .27], [.66, .28], [1.08, .31], [1.65, .36], [2.25, .40]];
const PLACES = ['Shoulder', 'Upper back', 'Jawline', 'Cheek', 'Chest', 'Forehead', 'Lower back', 'Temple'];
let B = [], waves = [], body = [], strands = [], links = [], drops = [], tone = TONES[1], place = '', patch = 0, over = false;
let T = 0, shake = 0, tool = 'fingers';
const CELL = 20, GX = W / CELL, GY = H / CELL; let mess = new Float32Array(GX * GY);
let stat, best = store.get('best', { strand: 0, patch: 0 });
const cam = { x: W / 2, y: H / 2, z: 1, tx: W / 2, ty: H / 2, tz: 1, vx: 0, vy: 0, kick: 0 };
const scale = () => sc0 * cam.z;
function clampCam() { const s = sc0 * cam.tz, hx = vw / s / 2, hy = vh / s / 2, m = 70 / s; cam.tx = hx * 2 >= W ? W / 2 : clamp(cam.tx, hx, W - hx); cam.ty = hy * 2 >= H + m * 3 ? H / 2 : clamp(cam.ty, hy - m, H - hy + m * 1.6); }
const toWorld = (sx, sy) => ({ x: cam.x + (sx - vw / 2) / scale(), y: cam.y + (sy - vh / 2) / scale() });

/* Spot recipes. Contents come out in order: cream, paste, then a firm core with a root if it runs deep. */
const cream = v => ({ k: 'cream', v }), paste = (v, r, t0, t1, brk = 0) => ({ k: 'paste', v, r, t0, t1, brk, len: v }), core = (r, root) => ({ k: 'core', v: 1, r, root, e: 0, ve: 0, grip: 0, left: 0, sq: -1, load: 0, grown: 0, th: 4, go: 0, u: 0 });
const GROUP = { mini: 'spots', white: 'spots', double: 'spots', pressure: 'big', boil: 'big', monster: 'big', giant: 'big', titan: 'big', cyst: 'cysts', lump: 'cysts', pearl: 'cysts' }, isMini = b => b.type === 'mini' || b.type === 'pearl';
/* A sac is a core without a root: the lining of a cyst, which has to come out whole. */
const sac = r => Object.assign(core(r, 20), { sac: 1 });
function spot(type, x, y) {
  const b = { type, x, y, px: x, py: y, ux: 0, uy: 0, tug: 0, ang: rr(-.9, .9), asp: 1.22, seed: rnd(), P: 0, fat: 0, hk: 1, hv: 0, tight: 0, base: 0, grp: GROUP[type], big: !['mini', 'white', 'double', 'pearl'].includes(type), tough: type === 'lump' || type === 'pearl', pale: 0, ripe: 0, rip: 0, auto: 0, self: 0, drain: 0, total: 0, done: false, purple: 0, false: 0, sq: 0, qs: 0, qt: 0, pus: lake(), pk: null, after: { clear: 4.6, blood: 4.2 }, seep: 0, heads: [], cal: 0, hollow: 0, hol: 0, holv: 0 };
  const hd = (o) => { const h = Object.assign({ x: 0, y: 0, r: 7, white: 1, open: 0, ot: 0, tn: 0, str: .7, burst: 1, mir: 9, q: [], strand: null, jit: 0, depth: 0, em: 0, load: 0, grown: 0, wx: 0, wy: 0, ta: 0, weak: 0, tl: 0, tw: 0, L: 0, W: 0, rt: 9, rips: 0, sag: 0, jet: null, gush: null, cut: 0, sl: null, spat: -9, lk: 0, lt: .3, sj: 0, sd: rnd() }, o); b.total += h.q.reduce((s, p) => s + vol(p), 0); b.heads.push(h); return h; };
  // small ones go in a single good squeeze
  if (type === 'mini') { b.R = rr(14.5, 18.5); b.H = rr(7, 9); b.red = .95; b.asp = 1.1; hd({ r: rr(4.6, 5.8), str: .26, burst: .62, q: [paste(rr(24, 38), rr(2.7, 3.4), .14, .40)] }); b.after = { clear: 1.4, blood: 1 }; b.ripe = rr(0, .7); b.rip = rr(55, 100); }
  if (type === 'white') { b.R = rr(27, 32); b.H = 15; b.red = 1.25; hd({ r: 7.8, str: .72, burst: 1.05, q: [cream(9), paste(rr(120, 165), 4.9, .18, .42)] }); }
  if (type === 'double') { b.R = 35; b.H = 17; b.red = 1.35; b.asp = 1.36; const c = Math.cos(b.ang) * 11.5, s = Math.sin(b.ang) * 11.5; hd({ x: -c, y: -s, r: 6.2, str: .6, burst: .9, q: [paste(100, 4.4, .25, .45)] }); hd({ x: c, y: s, r: 6.9, str: .95, burst: 1.3, q: [cream(9), paste(125, 4.7, .4, .52, .5)] }); }
  // these are under pressure: taut, shiny, throbbing, and they go off like it
  if (type === 'pressure') { b.R = rr(43, 48); b.H = 28; b.red = 1.55; b.false = 1; b.base = .26; hd({ r: 11, str: 2, burst: 2.05, mir: .935, q: [cream(24), paste(rr(210, 260), 7, .08, .34), core(9.8, rr(78, 92))] }); b.after = { clear: 7, blood: 6 }; }
  if (type === 'boil') { b.R = rr(59, 65); b.H = 39; b.red = 1.65; b.false = 1; b.base = .34; b.asp = 1.12; hd({ r: 14, str: 2.8, burst: 2.7, mir: .95, q: [cream(38), paste(rr(280, 330), 8.8, .06, .36), cream(8), core(12.8, rr(112, 132))] }); b.after = { clear: 10, blood: 9 }; }
  if (type === 'cyst') { b.R = 58; b.H = 25; b.red = 1.05; b.purple = .75; b.asp = 1.16; b.deep = true; b.false = 2; b.base = .1; hd({ r: 10, white: .04, str: 2.4, burst: 1.9, mir: 1.03, depth: 1, q: [cream(16), paste(rr(270, 330), 8.6, .30, .62, .12), cream(5), core(11.4, rr(104, 122))] }); b.after = { clear: 9, blood: 9 }; }
  // skin too thick to burst: these need the knife
  if (type === 'lump') { b.R = rr(52, 62); b.H = 29; b.red = .16; b.pale = 1; b.asp = 1.07; b.base = .16; hd({ r: 12, white: 0, str: 1.3, burst: 2.15, q: [cream(8), paste(rr(230, 280), 10.6, .02, .30), sac(rr(15.5, 17.5))] }); b.after = { clear: 6, blood: 10 }; }
  if (type === 'pearl') { b.R = rr(11.5, 14); b.H = 8.5; b.red = .05; b.pale = 1.5; b.asp = 1.04; b.base = .3; hd({ r: 5.6, white: .5, str: .3, burst: .5, q: [{ k: 'pearl', v: 1, r: rr(5.6, 7) }] }); b.after = { clear: .8, blood: 1.6 }; }
  if (type === 'monster') { // three heads on one mound: each goes off harder than the last
    b.R = 82; b.H = 46; b.red = 1.6; b.purple = .22; b.base = .36; b.asp = 1.12; const a = rnd() * TAU, at = (i, d) => ({ x: Math.cos(a + i * TAU / 3) * d, y: Math.sin(a + i * TAU / 3) * d * .9 });
    hd({ ...at(0, 34), r: 10.5, str: 1.2, burst: 1.35, q: [cream(16), paste(rr(130, 165), 6.6, .12, .36)] }); hd({ ...at(1, 34), r: 12, str: 1.6, burst: 1.95, q: [cream(22), paste(rr(150, 190), 7.6, .2, .5, .1)] });
    hd({ ...at(2, 24), r: 15.5, str: 2.7, burst: 3.1, mir: .95, q: [cream(42), paste(rr(260, 310), 9.4, .06, .40), cream(10), core(15, rr(140, 165))] }); b.after = { clear: 14, blood: 12 };
  }
  // massive ones, too wide to get your fingers round: you work them a head at a time (g is how wide your grip is there)
  if (type === 'giant') { // a few small heads bunched against a big one, off centre
    b.R = rr(112, 124); b.H = 60; b.red = 1.6; b.purple = .16; b.base = .38; b.asp = 1.16; b.huge = 1; const a = rnd() * TAU, mx = Math.cos(a) * 24, my = Math.sin(a) * 24, n = rnd() < .5 ? 2 : 3;
    for (let i = 0; i < n; i++) { const t = a + Math.PI + (i - (n - 1) / 2) * rr(.95, 1.25), d = rr(48, 62); hd({ g: 44, x: mx + Math.cos(t) * d, y: my + Math.sin(t) * d, r: rr(9, 13.5), str: rr(.7, 1), burst: rr(1.2, 1.6), q: [cream(8), paste(rr(36, 54), rr(5, 6.6), .10, .40)] }); }
    hd({ main: 1, g: 66, x: mx, y: my, r: 23, str: 3.4, burst: 3.7, mir: .95, q: [cream(64), paste(rr(320, 370), 12, .06, .38), cream(12), core(17.5, rr(135, 155))] }); b.after = { clear: 18, blood: 14 };
  }
  if (type === 'titan') { // a ring of heads round one crater. The ring goes first, the crater last
    b.R = rr(170, 180); b.H = 88; b.red = 1.55; b.purple = .24; b.base = .40; b.asp = 1.07; b.huge = 2; const a = rnd() * TAU, n = 5;
    for (let i = 0; i < n; i++) { const t = a + (i + rr(-.24, .24)) * TAU / n, d = rr(76, 108); hd({ g: 46, x: Math.cos(t) * d, y: Math.sin(t) * d, r: rr(13, 17), str: rr(.8, 1.15), burst: rr(1.3, 1.75), q: [cream(10), paste(rr(46, 66), rr(6, 7.4), .10, .40)] }); }
    hd({ main: 1, g: 72, x: Math.cos(a) * 12, y: Math.sin(a) * 12, r: 30, str: 4.6, burst: 4.6, mir: .95, q: [cream(100), paste(rr(400, 450), 14.5, .05, .36), cream(18), core(21.5, rr(160, 185))] }); b.after = { clear: 26, blood: 20 };
  }
  { const d = rr(-.14, .26); for (const h of b.heads) for (const p of h.q) if (p.k === 'paste') { p.t0 = Math.max(.01, p.t0 + d); p.t1 = Math.max(.05, p.t1 + d); } }
  if (b.huge) { b.at = b.heads[0]; let q = 1; for (let i = 0; i < 24; i++) q = away(q, b.R) < 3.5 ? q + .1 : q; b.reach = b.R * 1.06 * (q + .05) + 12; } else b.reach = b.R * 3.6 + 12;
  return b;
}
const lake = () => ({ x: 0, y: 0, vx: 0, vy: 0, w: 0, r: 1, h: 0, t: 0, set: false }); // where it lies from the middle of the spot, how much of it shows, how wide it is and how high it lifts the skin
/* A second pocket: one part is walled off from the rest, and is still full when the rest has gone. */
function pocket(b) {
  const h = b.heads.reduce((m, o) => o.main || o.r > m.r ? o : m), d = b.R * (b.huge ? .54 : .62), R = b.huge ? b.R * .36 : Math.max(25, b.R * .52); let a = 0, top = -1e9;
  for (let i = 0; i < 24; i++) { const t = rnd() * TAU, x = b.x + Math.cos(t) * b.R * 2, y = b.y + Math.sin(t) * b.R * 2, room = Math.min(x, W - x, y - 60, H - 90 - y, 40), q = room + Math.min(R, ...b.heads.filter(o => o !== h).map(o => hyp(b.x + o.x - b.x - Math.cos(t) * d, o.y - Math.sin(t) * d))) + rnd() * 12; if (q > top) { top = q; a = t; } } // on the skin, and clear of the other heads
  const v = b.R * (b.huge ? 1.5 : 2.6), q = [cream(b.huge ? 56 : 22), paste(rr(v, v * 1.2), clamp(b.R * .13, 6, 12), .30, .58)];
  b.pk = { a, x: Math.cos(a) * d, y: Math.sin(a) * d, d, R, H: b.H * (b.huge ? .78 : .80), h, q, all: q.reduce((s, p) => s + vol(p), 0), full: 1, on: false, used: false, tn: 0, load: 0, grown: 0, str: h.str * .8, burst: h.burst * 1.3, good: 1, slide: 0, tight: 0, jit: 0, t: 0, pus: lake() }; return b;
}
const away = (r, R) => { const k = Math.max(0, R - 82) / 70, x = Math.max(0, r - .85); return r + k * x * x / (x + .35); }; // the flush round a massive one fades sooner for its size (the shader does the same)
const grip = b => b.pk && b.pk.on && b.pk.held ? { x: b.x + b.pk.x, y: b.y + b.pk.y, R: b.pk.R } : b.huge ? { x: b.x + b.at.x, y: b.y + b.at.y, R: b.at.g } : b; // where the fingers go, and how wide
const fitZ = b => b.huge ? clamp(Math.min(vw, vh * .62) / (b.R * 2.2 * sc0), .8, 1.3) : clamp(330 / (b.R * 3.4 * sc0) * Math.min(1, vw / 420), 1, 1.5);
function headFor(b, p) { // the head you mean on a massive one: the nearest with something in it, and the crater only once the ring is open
  const ring = b.heads.some(h => !h.ot && !h.main), L = b.heads.filter(h => h.ot ? h.q.length : !(h.main && ring)); let m = b.at, bd = 1e9; for (const h of L) { const d = hyp(b.x + h.x - p.x, b.y + h.y - p.y) - (h.main ? 14 : 0); if (d < bd) { bd = d; m = h; } } b.at = m;
}
const RATE = b => b.huge ? 160 : b.big ? 128 : isMini(b) ? 165 : 104; // how fast paste runs
const vol = p => p.k === 'cream' ? p.v * 4 : p.k === 'paste' ? p.v * p.r / 5 : 45;

const KINDS = ['spots', 'big', 'cysts'], ROOM = { mini: 20, white: 46, double: 54, pressure: 76, boil: 104, cyst: 90, lump: 86, pearl: 16, monster: 146, giant: 174, titan: 250 }; // clear skin each one wants around it
function newPatch(n, mix) { // mix: a reset, so the numbers and the spot in the middle change too
  patch = n; over = false; B = []; waves = []; body = []; strands = []; links = []; drops = []; mess.fill(0); glass = []; shots = []; gleam = focus = focal = 0; chain.L = []; chain.n = 0; chain.next = 0; knife.on = false; twz.on = false; twz.s = null; twz.ten = 0; hand.b = null; hand.on = false; hand.s = 0; T = 0;
  stat = { long: 0, spots: 0, pads: 1, q: 0, qt: 0, jet: 0, cores: 0, mirror: 0, gush: 0, chain: 0, bead: 0, pockets: 0 };
  pad.fresh();
  tone = n === 1 && !mix ? TONES[1] : pick(TONES); place = n === 1 && !mix ? 'Shoulder' : pick(PLACES);
  // a handful of spots, whichever turn up, wherever there is room
  const POOL = { mini: 1.2, white: 2.6, double: 2, pressure: 3, boil: 2.4, monster: 1.1, giant: 1.2, titan: .8, cyst: 2, lump: 1.8 }, MOST = { mini: 2, monster: 1, giant: 1, titan: 1 }, got = {}, want = [];
  const draw1 = f => { const L = Object.keys(POOL).filter(k => (!f || f(k)) && (got[k] || 0) < (MOST[k] || 3) && !((k === 'titan' || k === 'giant') && (got.titan || 0) + (got.giant || 0) > 0)); let w = L.reduce((s, k) => s + POOL[k] / (1 + (got[k] || 0)), 0) * rnd(), t = L[L.length - 1]; for (const k of L) if ((w -= POOL[k] / (1 + (got[k] || 0))) <= 0) { t = k; break; } got[t] = (got[t] || 0) + 1; want.push(t); };
  for (const g of KINDS) draw1(k => GROUP[k] === g && k !== 'mini'); const count = 7 + Math.min(n - 1, 2) + Math.floor(rnd() * 3); while (want.length < count) draw1();
  if (rnd() < .4) want.push(rnd() < .6 ? 'crop' : 'beads'); // now and then a small crop that ripens together, or a few little cysts
  const gone = [], EDGE = { titan: 205, giant: 145, monster: 128 }, room = t => t === 'crop' || t === 'beads' ? 60 : ROOM[t], order = want.map(t => [room(t) + rnd() * 60, t]).sort((a, b) => b[0] - a[0]).map(o => o[1]); sites = [];
  for (const t of order) { const R = room(t), m = EDGE[t] || Math.max(92, Math.min(130, R + 30)); let best = null, bd = -1e9; // the widest gap of a few random tries, so no two sets are laid out alike
    for (let i = 0; i < 26; i++) { const x = rr(m, W - m), y = rr(m + 40, H - m - 70); let q = 260; for (const p of gone) q = Math.min(q, hyp(p[0] - x, p[1] - y) - R - p[2]); if (q > bd) { bd = q; best = [x, y]; } if (q >= 260) break; }
    if (bd < 8) continue; const [x, y] = best, L = []; gone.push([x, y, R]);
    if (t === 'crop' || t === 'beads') { const k = 3 + Math.floor(rnd() * 2), a = rnd() * TAU, u = t === 'crop' ? 'mini' : 'pearl', at = rr(.4, .95), z = rr(55, 90); for (let i = 0; i < k; i++) { const b = spot(u, x + Math.cos(a + i * TAU / k) * rr(26, 38), y + Math.sin(a + i * TAU / k) * rr(26, 38)); if (u === 'mini') { b.ripe = at + rr(0, .08); b.rip = z; } L.push(b); } } else L.push(spot(t, x, y));
    B.push(...L); sites.push({ x, y, L }); }
  { const easy = sites.filter(q => ['white', 'pressure', 'boil', 'double'].includes(q.L[0].type)), L = sites.slice(), first = n === 1 && !mix && easy.length ? pick(easy) : pick(L); sites = [first]; L.splice(L.indexOf(first), 1); while (L.length) { const c = sites[sites.length - 1]; L.sort((a, b) => hyp(a.x - c.x, a.y - c.y) - hyp(b.x - c.x, b.y - c.y)); sites.push(L.shift()); } here = first; }
  { const L = B.filter(b => b.big && b.type !== 'lump').map(b => [rnd(), b]).sort((a, b) => a[0] - b[0]); for (const [, b] of L.slice(0, Math.round(L.length / 3 + rnd() * .5))) pocket(b); } // about one big one in three is hiding something
  gl.bindFramebuffer(gl.FRAMEBUFFER, tBase.f); gl.viewport(0, 0, W, H); gl.useProgram(PB.p); gl.uniform1f(PB.u.uSeed, rr(1, 60)); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, tFilm.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); stale = true; filmHot = 0; held = null; endTapes();
  cam.x = cam.tx = here.x; cam.y = cam.ty = here.y; cam.z = cam.tz = here.L[0].huge ? fitZ(here.L[0]) : 1; clampCam(); cam.x = here.cx = cam.tx; cam.y = here.cy = cam.ty;
  setTool('fingers'); drawGoals(true); $('end').hidden = true; sayT = 0; $('coach').classList.add('off');
}
/* A burst throws a ripple through the skin, and everything it passes wobbles. */
function wave(x, y, pw, sets) { if (pw < .45) return; waves.push({ x, y, r: 8, a: Math.min(7.5, 1.6 + 2 * pw), far: 110 + 125 * Math.min(pw, 4.4), sets }); if (waves.length > 6) waves.shift(); }
const chain = { L: [], n: 0, next: 0, last: -9 };
function stepWaves(dt) {
  for (const q of waves) { const r0 = q.r; q.r += 920 * dt; for (const b of B) { const d = hyp(b.x - q.x, b.y - q.y); if (d <= r0 || d > q.r || d <= 8) continue; const k = q.a * (1 - d / q.far); b.hv += k * .95; if (q.sets && k > 1.9 && b.ripe >= 1 && !b.fuse && !b.done && !b.heads[0].ot && hand.b !== b) { b.fuse = 1; chain.L.push(b); } } }
  waves = waves.filter(q => q.r < q.far);
  // ripe ones it reaches go off one after another, faster and higher as the chain grows
  if (chain.L.length && T >= chain.next) { const b = chain.L.shift(), h = b.heads[0]; if (!h.ot) { chain.n++; stat.chain = Math.max(stat.chain, chain.n); h.load = .95; h.grown = 1; h.sl = null; b.auto = .9; breach(b, h, 'auto'); } chain.last = T; chain.next = T + lerp(.11, .055, clamp(chain.n / 12)) * rr(.8, 1.2); }
  if (chain.n && !chain.L.length && T - chain.last > .7) { if (chain.n > 2) say(chain.n > 9 ? `${chain.n} in one go. The whole neighbourhood.` : `Chain reaction. ${chain.n} in a row.`); chain.n = 0; }
}

/* ------------------------------------------------------------------ squeezing */
const hand = { on: false, b: null, ax: 1, ay: 0, w: 40, raw: 0, s: 0, v: 0, t: 0, q: 0, mode: 'hold', off: 0, fx: 0, fy: 0, last: -9, gap: 0, combo: 0, ox: 0, oy: 0, up: 0, warned: 0, trav: 0, work: 0, rub: 0, red: 0 };
const loop = { on: false, x: 0, y: 0, a: 0, p: 0, show: 0, tgt: null };
function press(b, mode) {
  if (hand.b !== b) { hand.s = 0; hand.v = 0; hand.combo = 0; hand.red = 0; }
  hand.work = 0; hand.still = 0;
  hand.b = b; hand.on = true; hand.mode = mode; hand.kept = 0; hand.t = 0; hand.up = 0; b.sq++; b.dry = 0; b.sqFlow = 0;
  const gap = T - hand.last; hand.last = T;
  if (gap > .42 && gap < 2.1 && (hand.combo === 0 || Math.abs(gap - hand.gap) < .42 * hand.gap)) { hand.combo = Math.min(5, hand.combo + 1); if (hand.combo === 3 && !b.done && !b.heads.some(h => h.ot && h.rt < .9)) say('Lovely rhythm. It flows faster now.'); }
  else hand.combo = 0; hand.gap = gap;
  const k = clamp(b.R / 60); feel.press(b.done ? .2 : k); if (!b.done) { sfx.at(ear(grip(b).x), 1).thud(k); if (!RM) cam.kick = Math.max(cam.kick, .008 + .014 * k); }
  if (isMini(b)) { cam.tz = 1.25; const s = scale(), x = (b.x - cam.x) * s / vw, y = (b.y - cam.y) * s / vh; if (Math.abs(x) > .27 || Math.abs(y) > .22) { cam.tx = b.x; cam.ty = b.y; } else { cam.tx = cam.x; cam.ty = cam.y; } clampCam(); } // hold still, so you can go from one to the next
  else { const g = grip(b); cam.tz = fitZ(b); cam.tx = lerp(b.x, g.x, .35); cam.ty = lerp(b.y, g.y, .35) + 22 / sc0; clampCam(); if (b.huge && !b.told) { b.told = 1; say(b.huge > 1 ? 'This one is massive. Pop the small heads first, then the crater.' : 'A giant. Pop the small heads, then lean on the big one.'); } }
}
function release() { if (hand.on) { hand.on = false; hand.raw = 0; const b = hand.b; if (b) { b.lastUp = T; b.taps = hand.t < .38 && !b.done ? (b.taps || 0) + 1 : 0; if (b.taps === 3) say('Press and hold a little longer.'); } } }
function technique(b) { // 0..1 for angle, depth and centring
  const pk = b.pk && b.pk.on;
  const across = Math.abs(-Math.sin(b.ang) * hand.ax + Math.cos(b.ang) * hand.ay), an = pk ? 1 : isMini(b) || b.huge ? lerp(.8, 1, ss(.25, .86, across)) : lerp(.35, 1, ss(.25, .86, across));
  const want = b.deep && !pk ? 2.35 : 1.75, w = hand.w / Math.max(grip(b).R, 20), de = isMini(b) ? .96 : Math.exp(-Math.pow((w - want) / (w < want ? .55 : .85), 2)), ce = Math.exp(-Math.pow(hand.off / (grip(b).R * .9 + 6), 2));
  return { an, de: lerp(.25, 1, de), ce: lerp(.3, 1, ce), q: an * lerp(.25, 1, de) * lerp(.3, 1, ce), wide: w > want };
}
function creak(b, P, tn) { const G = grip(b), d = hand.b === b ? hand.ax * hand.w * (Math.random() < .5 ? 1 : -1) : 0; sfx.at(ear(G.x + d), 1).creak(P, tn, clamp(b.R / 70)); } // under one fingertip or the other
function solidsLeft(b) { return b.heads.some(h => h.q.length); }
const ear = x => clamp((x - cam.x) * scale() / (vw / 2), -1, 1), earS = x => clamp(x / vw * 2 - 1, -1, 1); // which side of you that is, for something on the skin or on the glass
const poreOf = (b, h) => ({ x: b.x + h.x + b.ux, y: b.y + h.y + b.uy });

function stepSqueeze(dt) {
  const b = hand.b; if (!b) return;
  if (hand.on) { hand.gT = T; hand.t += dt; hand.work *= Math.exp(-dt * .9); if (hand.mode === 'hold') hand.raw = Math.min(.92, .38 + hand.t * 2.4) + hand.push + .22 * hand.work; }
  const tgt = hand.on ? clamp(hand.raw, 0, 1.25) : 0, k = hand.on ? 250 : 420, d = hand.on ? 26 : 13;
  hand.v += (k * (tgt - hand.s) - d * hand.v) * dt; hand.s += hand.v * dt;
  if (hand.on && hand.s > .45 && (hand.rub += dt) > .3) { hand.rub = 0; const G = grip(b), R = Math.min(G.R, 80), k = Math.min(.07, .34 - (hand.red || 0)); if (k > .004) { hand.red += k; for (const g of [-1, 1]) { const w = hand.w * .98; film(G.x + hand.ox + hand.ax * w * g, G.y + hand.oy + hand.ay * w * g, Math.max(R * .62, 15), 0, 0, 0, k * hand.s * 1.6, 0, Math.atan2(hand.ay, hand.ax), 1.5); } } }
  if (!hand.on) { hand.up += dt; if (hand.up > 1.6 && Math.abs(hand.s) < .004) { hand.b = null; } }
}
const SOON = IOS ? .2 : .14; // a finger must be down a quarter second before an iPhone can tick, so nothing gives way sooner
function stepSpot(b, dt) {
  const act = hand.b === b, s = act ? Math.max(0, hand.s) : 0, te = act ? technique(b) : { q: 0 };
  const lp = loop.on && loop.tgt && loop.tgt.b === b ? loop.p * loop.tgt.acc : 0;
  const boost = act ? 1 + .09 * hand.combo : 1;
  let tgt = s * (.30 + .70 * te.q) * (1 - .78 * b.fat) * boost; tgt = Math.max(tgt, lp * 1.05, b.auto > 0 ? .95 : 0, b.self); // pressure of its own, after a cut or in a chain
  const roar = b.heads.some(h => h.gush && !h.gush.idle); if (b.auto > 0) b.auto -= dt; b.self = Math.max(0, b.self - dt * (roar ? .24 : .42));
  if (b.rip && !b.done && b.ripe < 1) { b.ripe += dt / b.rip; b.base = .5 * b.ripe * b.ripe; }
  b.P += (tgt - b.P) * (1 - Math.exp(-dt * 11));
  if (s > .4 && hand.on) b.fat = clamp(b.fat + dt * (b.deep ? .42 : .58) * (roar ? .12 : 1)); else b.fat = clamp(b.fat - dt * 2.3);
  if (act && s > .4) { stat.q += te.q * dt; stat.qt += dt; b.qs += te.q * dt; b.qt += dt; }
  // height spring
  b.hv += ((1 + b.tug * .42 - b.hk) * (b.huge ? 120 : 210) - b.hv * (b.huge ? 6.5 : 11)) * dt; b.hk += b.hv * dt;
  { const g = twz.on && twz.s && twz.s.on && twz.s.b === b ? twz : null, k = g ? g.ten * 5.5 : 0, e = 1 - Math.exp(-dt * 26); b.tug += ((g ? g.ten : 0) - b.tug) * e; b.ux += ((g ? g.dx * k : 0) - b.ux) * e; b.uy += ((g ? g.dy * k : 0) - b.uy) * e; }
  const bear = act && hand.on && hand.t > SOON + .06 || lp > .15 || b.auto > 0; // it only ever gives way under your fingers
  let tight = 0, flow = 0, wet = .4;
  for (const h of b.heads) {
    h.open += (h.ot - h.open) * (1 - Math.exp(-dt * 22)); if (h.jet) runJet(b, h, dt); if (h.ot) tearOn(b, h, dt); else if (!h.weak && !b.tough && h.tn > .5) weaken(b, h);
    if (!h.ot) {
      // tension builds first; the biggest spots hold out longest
      const lead = b.huge ? b.at === h : b.heads.find(o => !o.ot) === h, over1 = b.P - .24;
      if (over1 > 0 && lead && (act || lp > .1)) {
        const g = dt * over1 / .76 / (h.tn > HUSH && !isMini(b) ? Math.max(1.4, h.str) : h.str); h.tn += g; h.load += b.P * g; h.grown += g;
        if (h.depth > 0) { h.depth = Math.max(0, h.depth - dt * over1 * .20); h.white = lerp(1, .04, h.depth); }
        if (b.tough && h.tn > .91) { h.tn = .91; if (!b.hint && hand.t > .3) { b.hint = 1; nudge('knife'); say(b.type === 'pearl' ? 'Too firm to burst. Nick it with the knife.' : 'The skin is too thick to burst. Now cut it with the knife.'); } }
        if (b.false > 0 && h.tn > (b.false === 2 ? .46 : .68)) falseStart(b, h);
        if (hand.on || loop.on) feel.build(h.tn);
        if (b.grp === 'big' && h.weak && h.tn < HUSH && bear && b.P > .45 && (h.lk += dt) > h.lt) { // too much pressure for the roof: it spits through the weak spot
          const k = (h.tn - .5) / (HUSH - .5), R = h.r * 1.42; h.lk = 0; h.lt = rr(.16, .42) * lerp(1.2, .55, k); spit(b, h, lerp(.12, .42, k) * rr(.8, 1.2), h.ta + (rnd() < .5 ? Math.PI : 0) + rr(-.7, .7), h.wx * R, h.wy * R);
        }
        if (b.heads[0] !== h) clearTop(b, h, h.r * 1.5 + 5, dt * .55); // what the last head left slides off the next
      } else if (b.P < .2 && T - (b.lastUp || 0) > 1.2) h.tn = Math.max(0, h.tn - dt * .04);
      tight = Math.max(tight, h.tn * .75 + clamp(b.P) * .35);
      h.jit = h.tn > .45 ? ss(.45, 1, h.tn) * clamp(b.P * 1.4) : 0;
      if (h.tn < HUSH) creak(b, b.P, h.tn);
      if (h.tn >= 1) { h.tn = 1; if (bear) breach(b, h); }
    } else if (h.q.length && h.q[0].k === 'core') { const q = h.q[0]; if (act && h.sj !== b.sq && b.P > .55 && hand.t > SOON && !q.go && b.grp === 'big') { h.sj = b.sq; spurt(b, h, .26 * h.burst * clamp(b.P)); } if (h.gush) stepGush(b, h, dt); stepCore(b, h, q, dt, lp, bear); // it spits past the core too
       flow += q.pull ? 0 : q.go ? .8 : Math.max(0, q.ve) * .16; wet = .9; tight = Math.max(tight, q.go ? .1 : .25 + .75 * q.e * clamp(b.P * 1.6));
    } else if (h.gush && h.q.length && stepGush(b, h, dt)) { h.jit = 0; flow += .7; wet = 1; tight = Math.max(tight, .25 + .3 * clamp(b.P));
    } else if (h.q.length) {
      const f = Math.max(0, b.P - .17) * (b.huge && b.at !== h ? .3 : 1); h.jit = 0;
      const last = h.q.length === 1 && h.q[0].v < (h.q[0].k === 'paste' ? 5 : 1.5); // the last of it waits for a proper press
      if (act && h.sj !== b.sq && b.P > .55 && hand.t > SOON && h.rt > .3 && !h.gush) { h.sj = b.sq; if (!isMini(b)) spurt(b, h, (b.huge && b.at !== h ? .3 : .52) * h.burst * lerp(.55, 1, 1 - b.drain) * clamp(b.P)); } // every new squeeze starts with a spurt
      const surge = act ? 1 + .9 * Math.exp(-4 * Math.max(0, hand.t - .1)) : 1;
      if (f > 0 && (bear || !last)) { flow += f; wet = h.q[0].k === 'cream' ? 1 : .3; push(b, h, f * surge, dt, lp); }
      tight = Math.max(tight, clamp(b.P) * .30);
    }
  }
  if (b.pk && !b.done) { tight = Math.max(tight, .3 * stepPocket(b, dt, act, bear)); } if (b.big) stepPus(b, dt, act);
  if (b.done) stepAfter(b, dt);
  if (b.hollow) { b.holv += ((1 - .8 * clamp(b.cal * 2) - b.hol) * 170 - b.holv * 10) * dt; b.hol += b.holv * dt; }
  b.tight += (clamp(Math.max(tight, b.base * (1 - b.drain))) - b.tight) * (1 - Math.exp(-dt * 14));
  let left = 0; for (const h of b.heads) for (const p of h.q) left += vol(p); b.drain += (1 - left / b.total * (b.pk && b.pk.used ? .3 : 1) - b.drain) * (1 - Math.exp(-dt * 7));
  // redness settles once a spot is empty
  if (b.done) b.cal = Math.min(1, b.cal + dt / 38 * (b.P < .1 ? 1 : 0));
  // blemish shudders as it is about to go
  const j = Math.max(...b.heads.map(h => h.jit)); const am = RM ? 0 : j * (Math.min(b.R, 90) / 26) * 1.15;
  b.px = b.x + b.ux + Math.sin(T * 171 + b.seed * 9) * am; b.py = b.y + b.uy + Math.sin(T * 143 + b.seed * 30) * am;
  if (act || lp || b.self || b.auto > 0) { b.flow = flow; const o = b.heads.find(h => h.gush) || b.heads.find(h => h.ot && h.q.length) || b.heads[0]; flowAt = ear(b.x + o.x) + (o.gush ? Math.cos(o.gush.a) * .4 : 0); oozeNow = Math.max(oozeNow, flow * (b.done ? .5 : 1)); oozeWet = wet; b.sqFlow += flow * dt; }
}
let oozeNow = 0, oozeWet = 0, gushNow = 0, flowAt = 0;

/* What is inside moves. Press one side and it slides away to the other, then crowds in under the weak spot as the pressure climbs. */
function drift(q, x, y, w, r, h, dt) {
  if (!q.set) { q.set = true; q.x = x; q.y = y; q.w = w; q.r = r; q.h = h; return; } // it starts at rest
  const c = RM ? 20 : 8.2; q.vx += ((x - q.x) * 96 - q.vx * c) * dt; q.vy += ((y - q.y) * 96 - q.vy * c) * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (Math.abs(q.vx) + Math.abs(q.vy) < .2 && hyp(x - q.x, y - q.y) < .05) { q.x = x; q.y = y; q.vx = q.vy = 0; }
  const e = 1 - Math.exp(-dt * 9); q.w += (w - q.w) * e; q.r += (r - q.r) * e; q.h += (h - q.h) * e; q.t -= dt;
}
function stepPus(b, dt, act) {
  const q = b.pus, G = grip(b), k = b.pk, P = act ? clamp(hand.s) : 0, size = b.huge ? lerp(b.at.g, b.R, .3) : b.R, fill = 1 - b.drain;
  if (k && k.on) { // the pocket is giving: it comes through the wall and gathers behind the old opening
    const u = ss(.42, .97, k.tn); drift(q, lerp(k.x, k.h.x, .3 + .7 * u), lerp(k.y, k.h.y, .3 + .7 * u), .95 * u, Math.max(k.R * .55, k.h.r * 1.5), b.H * (b.huge ? .16 : .30) * u, dt); return;
  }
  const h = b.huge ? b.at : b.heads.find(o => !o.ot) || b.heads.find(o => o.q.length) || b.heads[0], hide = k && !k.used ? .34 : 0, gx = b.huge ? b.at.x : 0, gy = b.huge ? b.at.y : 0, crowd = b.done ? 0 : h.ot ? clamp(P * 1.5) : ss(.32, .92, h.tn), R1 = h.r * 1.42;
  let fx = 0, fy = 0; if (act) { if (hand.fx || hand.fy) { fx = -hand.fx; fy = -hand.fy; } else { const s = b.seed < .5 ? -1 : 1; fx = -hand.ay * s; fy = hand.ax * s; } }
  const x = lerp(gx + (k ? k.x * hide : 0) + fx * size * .56 * P, h.x + h.wx * R1, crowd), y = lerp(gy + size * .08 + (k ? k.y * hide : 0) + fy * size * .56 * P, h.y + h.wy * R1, crowd);
  drift(q, x, y, b.done ? 0 : clamp(.24 + .42 * P + .5 * crowd) * ss(0, .5, fill) * (1 - .7 * h.depth) * (b.tough && !h.ot ? .5 : 1), size * lerp(.62, .40, crowd) * lerp(.6, 1, fill), b.done ? 0 : b.H * (.05 + .20 * P + .20 * crowd) * ss(0, .5, fill) * (b.huge ? .6 : 1), dt);
  const v = hyp(q.vx, q.vy); if (act && q.w > .2 && v > 1.5 * size && q.t <= 0) { q.t = .28; sfx.at(ear(b.x + q.x), 1).slosh(clamp(v / size / 5)); }
}
/* The hidden pocket. It waits as a firm lump, and only goes when it is pressed from its far side, back towards the opening. */
function foundPocket(b, h, was) {
  const k = b.pk; k.on = true; k.t = 0; endStrand(h, was.k !== 'cream'); h.gush = null; b.hollow = 0; b.hv -= was.k === 'core' ? 8 : 6; sfx.at(ear(b.x + h.x)).freed(.1); feel.slip(); if (hand.b === b) release();
  k.swap = tool !== 'fingers'; say(stat.pockets ? pick(['Another one with more to give. Press the lump from its far side.', 'Still a lump there. Press it from the far side.']) : 'It is not empty. Press that firm lump from its far side.');
}
function stepPocket(b, dt, act, bear) {
  const k = b.pk, h = k.h, over1 = b.P - .24, mine = k.on && k.held && act; k.t += dt; let left = 0; if (k.used) { for (const o of b.heads) for (const p of o.q) left += vol(p); left = clamp(left / k.all); } else left = 1; k.full += (left - k.full) * (1 - Math.exp(-dt * 8));
  if (k.on && k.t < 1.1) clearTop(b, { x: k.x, y: k.y, ta: k.a + Math.PI / 2 }, k.R * 1.15 * Math.min(1, k.t * 2.5), dt); // as the rest sinks it is left standing, and what lay on it slides off
  if (k.on && k.swap && !twz.on && k.t > .35) { k.swap = false; setTool('fingers'); }
  if (mine && over1 > 0) {
    const g = dt * over1 / .76 * lerp(.16, 1, k.good) / (k.tn > HUSH ? Math.max(1.4, k.str) : k.str); k.tn += g; k.load += b.P * g; k.grown += g; feel.build(k.tn); if (k.tn < HUSH) creak(b, b.P, k.tn);
    if (k.good < .4 && hand.t > .6 && !k.hint) { k.hint = 1; say('It slides away from you. Press from the far side of the lump.'); }
    if (k.tn > .5 && k.tn < HUSH && b.P > .45 && (h.lk += dt) > h.lt) { const u = (k.tn - .5) / (HUSH - .5); h.lk = 0; h.lt = rr(.16, .42) * lerp(1.2, .55, u); spit(b, h, lerp(.12, .42, u) * rr(.8, 1.2), Math.atan2(h.y - k.y, h.x - k.x) + rr(-.5, .5)); } // it starts to leak through
    if (k.tn >= 1) { k.tn = 1; if (bear) breach(b, h, 'pocket'); }
  } else if (k.on && b.P < .2 && T - (b.lastUp || 0) > 1.2) k.tn = Math.max(0, k.tn - dt * .04);
  k.jit = k.on && k.tn > .45 ? ss(.45, 1, k.tn) * clamp(b.P * 1.4) : 0; k.tight += ((k.on ? .35 + .65 * k.tn : 0) - k.tight) * (1 - Math.exp(-dt * 12));
  const P = mine ? clamp(hand.s) : 0, C = Math.cos(k.a), S = Math.sin(k.a), u = ss(.35, 1, k.tn); k.slide += (P * lerp(.30, -.16, k.good) * k.R - .26 * k.d * (k.used ? 1 : u) - k.slide) * (1 - Math.exp(-dt * 11));
  const z = P * lerp(.5, -.42, k.good) * (1 - u) - .55 * u; drift(k.pus, C * k.R * z, S * k.R * z, k.on ? clamp(.42 + .3 * P + .4 * u) : .25 * k.full, k.R * lerp(.72, .50, u), k.H * (.10 + .22 * u) * k.full, dt);
  const v = hyp(k.pus.vx, k.pus.vy); if (mine && v > 1.5 * k.R && k.pus.t <= 0) { k.pus.t = .28; sfx.at(ear(b.x + k.x), 1).slosh(clamp(v / k.R / 5)); }
  return k.on ? k.tn : 0;
}
function falseStart(b, h) {
  b.false--; h.tn *= .48; b.hv -= 5; if (b.deep) { h.depth = Math.min(h.depth, b.false ? .62 : .22); h.white = lerp(1, .04, h.depth); } sfx.at(ear(b.x + h.x)).pop(.12); feel.fizzle();
  const p = poreOf(b, h), a = rr(.3, 2.6); drops.push({ id: nid(1), x: p.x + Math.cos(a) * h.r * 1.05, y: p.y + Math.abs(Math.sin(a)) * h.r * 1.05, v: rr(2.2, 2.8), bl: b.deep ? .7 : .1, h: null, b, stay: false, vy: 3, seed: rnd() * 99, trail: 0, t: T });
  if (!b.deep) for (let i = 0; i < 3; i++) crumb(b, p.x, p.y, rr(1.3, 2.2), .3, 60);
  say(b.deep ? (b.false ? 'False start. It runs deep, so keep working it.' : 'It is coming to a head now.') : 'Not yet. Let go, then squeeze again.');
}
/* Where the roof is thinnest, and which way it will split: across the squeeze, where the skin is stretched most. */
function weaken(b, h) {
  h.weak = 1; const a = rnd() * TAU, q = rr(.08, .30); h.wx = Math.cos(a) * q; h.wy = Math.sin(a) * q;
  h.ta = (hand.b === b ? Math.atan2(hand.ay, hand.ax) : loop.a) + Math.PI / 2 + rr(-.42, .42);
}
const RH = h => h.r * lerp(1.42, 1.06, h.sag);                // the head's radius once it has torn
/* 0..1.4: how much pressure was built, on average, while the skin tightened. */
const built = h => lerp(.12, 1.4, ss(.54, .78 + .10 * Math.min(h.str, 2.7), h.load / Math.max(h.grown, 1e-4)));
const holds = pw => pw < .9 ? 0 : lerp(.8, 3, clamp((pw - .9) / 2.3)); // seconds of stream behind a burst
/* The instant a big one gives, everything stops dead: the skin at full stretch, the split just showing. The more pressure behind it, the longer. */
let held = null;
function hold(b, h, how, pw) {
  held = { b, h, how, t: 0, len: lerp(.05, .10, clamp((pw - .8) / 2.8)), k: clamp(pw / 3.6) }; h.sl = null; if (!RM) { const p = poreOf(b, h), z = 1 + .06 * held.k; cam.x = p.x - (p.x - cam.x) / z; cam.y = p.y - (p.y - cam.y) / z; cam.z *= z; } sfx.at(ear(b.x + h.x), 1).give(held.k); feel.give(held.len * 1000);
  if (b.huge && h.main) { if (!tape || tape.h !== h || tape.at !== null) startTape(b, h, how === 'pocket' ? b.pk : h); tape.at = tape.t; tape.len = held.len; tape.pw = pw; }
}
function breach(b, h, how, now) { // how: undefined under your fingers, 'cut' by the knife, 'auto' in a chain
  const mini = isMini(b), cut = how === 'cut', auto = how === 'auto', pk = how === 'pocket' ? b.pk : null, q = built(pk || h), own = b.type === 'mini' ? .85 : b.base > .2 ? .5 : .24;
  const m = cut ? lerp(own, 1.25 * lerp(.72, 1.1, clamp(q / 1.2)), h.tn * h.tn) : mini ? Math.max(.85, q) : q; // squeezed tight first, a cut lets it all go at once
  const main = b.huge && h.main, pw = pk ? Math.min(main ? 5.8 : 4.4, Math.max(pk.burst * m, h.pw * 1.15)) : Math.min(main ? 5 : 3.6, h.burst * m * (1 + .4 * clamp(b.ripe))), big = clamp((pw - 1.2) / 1.6), k = clamp(pw / 2.6), p = poreOf(b, h);
  if (!now && !held && b.big && !auto && pw > .8) return hold(b, h, how, pw);
  h.ot = 1; h.tn = 1; h.pw = pw; h.sj = b.sq; b.hv -= 13 * Math.min(pw, 2); b.fat *= .4;
  if (cut) { h.cut = 1; h.sl = null; h.depth = 0; h.weak = 1; b.false = 0; h.W = deepIn(b) ? lerp(.36, .50, k) : lerp(.22, .42, k); sfx.at(ear(p.x), 1).part(k); b.self = pw > .9 ? .95 : b.tough ? .66 : .5; if (mini) b.auto = 1.2; } // small ones empty themselves
  else if (pk) { pk.on = false; pk.used = true; stat.pockets++; h.q = pk.q; h.em = 0; h.strand = null; h.re = 1; h.sag = .3; h.L = Math.min(1.8, Math.max(h.L * 1.12, lerp(.46, 1.42, k))); h.W = Math.max(h.W * 1.15, .40); sfx.at(ear(p.x)).rip(clamp(pw / 2)); } // it comes out of the same opening, and tears it wider
  else { if (!h.weak) weaken(b, h); h.L = lerp(.46, 1.42, k) * rr(.92, 1.08); h.W = lerp(.15, .44, k); sfx.at(ear(p.x)).rip(clamp(pw / 2) * (auto ? .4 : 1)); }
  h.rt = 0; h.rips = 0; if (!cut || pw > .36) sfx.at(ear(p.x)).pop(auto ? .42 : clamp(.10 + pw / 1.9), auto ? 0 : big, auto ? Math.min(2.4, 1 + .07 * chain.n) : 1); if (auto) feel.blip(); else feel.pop(Math.max(.3, pw), !mini && holds(pw) > 0); wave(p.x, p.y, pw, auto || !mini && pw > 1.2); if (main && pw > 1.2) erupt(b, h, pw);
  if (!RM) { shake = Math.max(shake, Math.min(main ? 34 : 20, pw * 7.5)); cam.kick = Math.max(cam.kick, Math.min(main ? .22 : .15, .052 * pw)); }
  if (pw > .36) {
    // the harder it was loaded, the more of the contents leave in one go
    const c = h.q.find(q => q.k === 'cream'); if (c) c.v = Math.max(2, Math.round(c.v * (1 - .42 * clamp(pw / 1.6))));
    const dir = pk ? Math.atan2(h.y - pk.y, h.x - pk.x) + rr(-.2, .2) : h.ta + (rnd() < .5 ? Math.PI : 0); if (pw > .6) { sfx.at(ear(p.x)).fly(Math.cos(dir) * 1.8 || .1, clamp(pw / 2.5)); if (pw > 1.4) sfx.at(ear(p.x)).fly(-Math.cos(dir) * 1.5, .5); }
    jetOf(h, pw, dir, (9 + 15 * pw) * (auto ? .55 : 1), .016 + .012 * pw, 95 + 95 * pw);
    const e = mini ? 0 : holds(pw) * (main ? b.huge > 1 ? 1.9 : 1.5 : b.huge ? .5 : 1); if (e) h.gush = { e, e0: e, a: h.jet.dir, pw, t: 0, c: 0, thr: rr(.09, .13), idle: 0 };
    film(p.x, p.y, 15 * Math.min(pw, main ? 4.4 : 2.4), 0, .05, .6, .16);
    for (let i = 0; i < 9 * pw * (auto ? .5 : 1); i++) { const o = crumb(b, p.x, p.y, rr(.7, 1.6), rr(0, .2), rr(240, 560) * (.55 + .25 * pw)); o.wet = 1; o.lump = .1; o.g = 2300; o.vz = rr(150, 300); } // a fine spray all round
    const best = !pk && h.load / h.grown > h.mir && b.sq > 1; if ((!b.huge || main) && (best || pk || b.big && !auto && rnd() < clamp((pw - .75) / 1.3) * .88)) { shootMirror(b, h, pw, best, 0, main ? 1.5 : 1); if (main && pw > 2) for (let i = 1; i <= b.huge; i++) shootMirror(b, h, pw, 0, i, rr(1.05, 1.35)); } // a strong one usually reaches the glass
  } else { drops.push({ id: nid(1), x: p.x + rr(-3, 3), y: p.y + h.r * 1.75, v: rr(1.5, 2.1), bl: b.deep || cut ? .5 : .12, h: null, b, stay: false, vy: 3, seed: rnd() * 99, trail: 0, t: T }); for (let i = 0; i < 3; i++) crumb(b, p.x, p.y, rr(1.4, 2.4), .15, 34); }
  if (pk) return say(pick(['There it is. A whole second pocket.', 'Second pocket. Even bigger than the first.', 'That was hiding in there all along.']));
  if (main) return say(pw > 3 ? pick(['ABSOLUTELY MASSIVE.', 'It went off like a volcano.', 'Everything, everywhere, all at once.']) : 'The crater is open. Build it up longer next time and it erupts.');
  if (auto || shots.length) return;
  if (cut) say(mini ? b.type === 'pearl' && !stat.bead++ ? 'One nick and the bead pops out.' : '' : m > .95 ? pick(['Squeezed tight, then one clean cut. Perfect.', 'It was waiting for that.']) : 'Open. Now press beside it to squeeze it out.');
  else if (mini) { if (!stat.mini) { stat.mini = 1; say('Pop. The small ones go in one squeeze.'); } }
  else if (h.gush && !stat.told2) { stat.told2 = 1; say('Keep squeezing. It spits until it runs dry.'); }
  else if (b.huge) say(b.heads.some(o => !o.ot && !o.main) ? pick(['One down. Work round the ring.', 'Next head.', 'It is loosening up.']) : 'The ring is open. Now the crater. Really lean on it.');
  else say(m > 1.12 ? b.type === 'monster' && b.heads.some(o => !o.ot) ? pick(['One head down. The next is angrier.', 'There goes another. Keep the pressure on.']) : pick(['What a burst. You built that up perfectly.', 'All that pressure in one go.', 'Huge. That is what patience does.']) : m < .3 ? 'Only a dribble. Steady pulses build a bigger burst.' : m > .62 ? 'There it goes.' : 'A small one. Steady pulses build a bigger burst.');
}
/* A massive one does not squirt, it erupts: a crown thrown out all round, and a column straight up that rains back down. */
function erupt(b, h, pw) {
  const p = poreOf(b, h), k = clamp((pw - 1.2) / 3), n = Math.round(lerp(18, 74, k) * (b.huge > 1 ? 1.15 : .85)), a0 = rnd() * TAU; sfx.at(ear(p.x)).quake(k); for (let i = 0; i < 4; i++) sfx.at(ear(p.x)).fly((i & 1 ? 1 : -1) * rr(.7, 1.6), k);
  const m = 7 + Math.round(4 * k), jets = Array.from({ length: m }, (_, i) => ({ a: a0 + (i + rr(-.38, .38)) * TAU / m, far: rr(.35, 1.1), at: rr(0, .13), w: rr(.05, .24) })); // ragged: some reach far, some barely clear the lip
  for (let i = 0; i < n; i++) { const J = jets[i % m], a = J.a + (rnd() + rnd() - 1) * J.w, u = Math.sqrt(rnd()), D = 30 + lerp(150, 330, k) * J.far * u, o = blob(b, p.x + Math.cos(a) * h.r * .5, p.y + Math.sin(a) * h.r * .5, lerp(9.5, 2.4, u * .5 + rnd() * .5), rr(0, .22), 1); fling(o, a, D, rr(18, 60), (.11 + D * .0005) * rr(.8, 1.35) + J.at, p); if (rnd() < .5) o.gu = 0; if (i >= m && rnd() < .08) links.push({ a: body[body.length - 1 - m], b: o, r: rr(1.6, 2.8), len: 9, max: rr(50, 110), tone: .1, wet: 1 }); }
  for (let i = 0; i < 6 + 14 * k; i++) { const o = blob(b, p.x, p.y, rr(4, 8), rr(0, .2), 1); fling(o, rnd() * TAU, rr(20, 130), rr(130, 260), rr(.38, .75), p); }
}
/* Droplets leave together and fast. far: how many units the best of them travel. */
function jetOf(h, pw, dir, n, len, far, ox = 0, oy = 0) { h.jet = { n: Math.round(n), i: 0, t: 0, len, dir, pw, far, ox, oy, prev: [] }; }
/* Thick matter does not run, it jams: pressure climbs behind the plug until that slips, spits, and jams again.
   The longer it was stuck, the harder it spits. Sight, sound and touch all go off on the same instant. */
function spit(b, h, w, a, ox, oy) {
  feel.spit(w, () => {
    if (!B.includes(b)) return; jetOf(h, w, a, 4 + 9 * w, .012 + .016 * w, 50 + 185 * w, ox, oy); h.spat = T; b.hv -= 1 + 5.5 * w; const p = poreOf(b, h); sfx.at(ear(p.x)).spit(clamp(w)); if (w > .3) sfx.at(ear(p.x)).fly(Math.cos(a) * 1.5, w * .7);
    if (w > .8) wave(p.x, p.y, w * .6); if (!RM) { shake = Math.max(shake, 1 + 7 * w); cam.kick = Math.max(cam.kick, .018 * w); } film(p.x + Math.cos(a) * 14, p.y + Math.sin(a) * 14, 9 + 8 * w, 0, .03, .4, 0);
    if (w > .7 && b.big && (!b.huge || h.main) && rnd() < .26 * w) fleck(b, h, a, w);
  });
}
/* Hold on after it bursts and it goes on spluttering: harder pressure throws it further, turning your fingers steers it. */
function stepGush(b, h, dt) {
  const g = h.gush, mine = hand.b === b && hand.on, dr = Math.max(mine ? b.P : 0, b.self);
  g.idle = dr < .3 ? 1 : 0; if (g.idle) { g.e -= dt * (g.small ? 3 : .3); if (g.e <= 0) h.gush = null; return 0; }
  const left = clamp(g.e / g.e0), dy = ss(.5, 0, left), c = h.q[0]; g.e -= dt * (.62 + .45 * Math.min(dr, 1.2)); g.t += dt;
  if (!g.small) {
    if (c.k === 'cream') { if (!g.c0) g.c0 = c.v; c.v = Math.max(1, Math.min(c.v, g.c0 * left)); }
    const ps = h.q.find(q => q.k === 'paste'); if (ps) { if (!g.v0) g.v0 = ps.v; ps.v = Math.min(ps.v, g.v0 * lerp(.78, 1, left)); } // the splutter carries off some of what lies behind it
  }
  if (mine) { const a = Math.atan2(hand.ay, hand.ax); if (g.ha !== undefined) { let d = a - g.ha; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 1.2) g.a += d * 1.7; } g.ha = a; } else g.ha = undefined;
  gushNow = Math.max(gushNow, (g.c < .05 ? .75 : .28) * lerp(1, .4, dy) * clamp(g.pw / 2, .3, 1)); g.c += dt;
  if (g.c > g.thr) { // it slips
    const w = clamp(g.pw * .46, .22, b.huge ? 1.7 : 1.25) * lerp(.66, 1.2, clamp((g.thr - .05) / .2)) * lerp(1, .45, dy) * lerp(.55, 1.05, clamp(dr)); spit(b, h, w, g.a + rr(-.16, .16)); g.c = 0; g.thr = (rnd() < .58 ? rr(.055, .10) : rr(.14, .26)) * (1 + .7 * dy);
  } else if (g.c < .06 && rnd() < dt * 60) { const p = poreOf(b, h), a = g.a + rr(-.3, .3), o = blob(b, p.x, p.y, rr(1.4, 2.4), rr(0, .18), 1); fling(o, a, rr(20, 70), rr(8, 22), .16, p); } // and dribbles in between
  if (g.e <= 0) { h.gush = null; if (!g.small && g.t > 1.7 && mine) say(pick(['That just kept coming.', 'Held to the last drop.', 'Empty at last. Nearly.'])); }
  if (!g.small) stat.gush = Math.max(stat.gush, g.t); return g.small ? 0 : 1;
}
/* Throw a droplet so that it lands dist away after tm seconds, peak units up. */
function fling(o, a, dist, peak, tm, p) { o.air = true; o.gu = 1; o.z = 2; o.vx = Math.cos(a) * dist / tm; o.vy = Math.sin(a) * dist / tm; o.vz = 4 * peak / tm; o.g = 8 * peak / (tm * tm); o.jx = p.x; o.jy = p.y; }
/* What is still under pressure behind an open head spits out in a volley every time you bear down again. */
function spurt(b, h, w) {
  if (w < .14) return; const e = .26 + .34 * Math.min(w, 1.3), a = h.ta + (rnd() < .5 ? Math.PI : 0) + rr(-.3, .3);
  if (h.q.length) h.gush = { e, e0: e, a, pw: Math.min(2.7, w * 2.2), t: 0, c: 1, thr: 0, idle: 0, small: 1 }; else spit(b, h, Math.min(w, 1.3), a);
}
/* The slit runs in jerks, and the contents leave in spurts that weaken. */
function tearOn(b, h, dt) {
  h.sag += (1 - h.sag) * (1 - Math.exp(-dt * 4.5));
  {
    h.rt += dt; const st = h.cut || h.re ? 1 : h.rt < .022 ? .40 : h.rt < .055 ? .74 : 1, k = st < .5 ? 1 : st < 1 ? 2 : 3; if (k > h.rips) { h.rips = k; if (k > 1 && h.pw > .5) b.hv -= 1.5; }
    const push = h.q.length ? clamp(b.P) : 0, co = h.q.length && h.q[0].k === 'core' ? h.q[0] : null, hug = co ? coreSee(co) / RH(h) : 0; // what comes through spreads the lips
    h.tl += (Math.max(h.L * st * (co && !co.go ? .86 : 1), hug * 1.36) - h.tl) * (1 - Math.exp(-dt * 95));
    h.tw += ((co ? hug * 1.02 : h.W * st * ((h.q.length ? .62 : .36) + .60 * push + .55 * Math.exp(-h.rt * 7) + .7 * Math.exp((h.spat - T) * 26))) - h.tw) * (1 - Math.exp(-dt * 60)); h.white += (.10 - h.white) * (1 - Math.exp(-dt * 7));
  }
}
function runJet(b, h, dt) {
  const J = h.jet; J.t += dt; const p = poreOf(b, h), pw = J.pw; p.x += J.ox; p.y += J.oy;
  while (J.i < J.n && J.t >= J.len * J.i / J.n) {
    const t = J.i / J.n, q = rnd(), side = pw > 1 && q < .26 ? 1 : 0, up = pw > .8 && q > .88; // it also escapes from the other end, and straight up at you
    const a = J.dir + side * Math.PI + (rnd() - .5) * (.20 + .42 * t) + (rnd() < .12 ? rr(-1.4, 1.4) : 0), D = J.far * lerp(1, .22, Math.pow(t, .7)) * rr(.72, 1.1) * (side ? .75 : 1);
    const z = (rnd() < .2 ? rr(3.4, 5.4) : lerp(1.3, 3.2, rnd())) * (.80 + .17 * Math.min(pw, 3)) * (h.r > 18 ? 1.4 : 1), at = rr(-.6, .6) * h.tl * RH(h), x = p.x + Math.cos(h.ta) * at + Math.cos(a) * 2, y = p.y + Math.sin(h.ta) * at + Math.sin(a) * 2;
    const o = blob(b, x, y, z, rr(0, .22), 1); if (up) fling(o, a, D * .3, rr(90, 150), .30, p); else fling(o, a, D, 12 + D * .13 * rr(.7, 1.2), .09 + D * .00046, p); if (J.far > 180 && rnd() < .4) o.gu = 0;
    const pr = J.prev[side]; if (!up) { if (pr && rnd() < .16) links.push({ a: pr, b: o, r: Math.min(pr.r, o.r) * .6, len: 6, max: rr(12, 30), tone: .1, wet: 1 }); J.prev[side] = o; } J.i++;
  }
  if (J.i >= J.n) h.jet = null;
}
/* Move contents out of an open head. */
const coreSee = p => p.go ? p.vis || p.r : p.r * lerp(.56, .98, p.e); // how much of the core shows
function push(b, h, f, dt, lp) {
  const p = h.q[0], at = poreOf(b, h);
  if (p.k === 'cream') {
    const L = Math.min(p.v, f * dt * (h.r > 18 ? 34 : 27)); p.v -= L; let s = h.strand; if (!s || !s.on || !s.soft) { if (s && s.on) endStrand(h, false); s = h.strand = newStrand(b, h, p); } s.feed += L * s.seg; s.drive = f;
    while (s.feed >= s.seg) { s.feed -= s.seg; addNode(s, at, s.r, rr(.0, .12)); }
    if (p.v <= .01) nextPhase(b, h);
  } else if (p.k === 'paste') {
    const L = Math.min(p.v, f * dt * RATE(b)); p.v -= L;
    let s = h.strand; if (s && s.on && s.soft) { endStrand(h, false); s = null; } if (!s || !s.on) s = h.strand = newStrand(b, h, p); s.feed += L; s.len += L; s.drive = f;
    const t = 1 - p.v / p.len, seg = s.seg;
    while (s.feed >= seg) { s.feed -= seg; const tn = lerp(p.t0, p.t1, t); addNode(s, at, p.r, clamp(tn + rr(-.05, .05)));
      if (p.brk && twz.s !== s && s.n.length > 6 && rnd() < p.brk * .13) { s.on = false; h.strand = null; s.free = T; break; } }
    if (p.v <= .01) nextPhase(b, h);
  } else if (p.k === 'pearl' && (h.em += f * dt * 3.4) >= 1) { // a hard little bead shoots out and bounces
    p.v = 0; const a = h.ta + (rnd() < .5 ? Math.PI : 0) + rr(-.4, .4), v = rr(80, 140), o = blob(b, at.x, at.y, p.r, -1.95, .55); Object.assign(o, { air: true, ball: 1, z: 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rr(200, 265), lump: .03, flat: 1 }); sfx.at(ear(at.x), 1).tock(1); sfx.at(ear(at.x)).pop(.22); feel.pop(.3); wave(at.x, at.y, .5); nextPhase(b, h);
  }
}
/* The core: a firm body with a root, too wide for the split. Each squeeze works it up and stretches the lips a little
   further, and each time you let go it is drawn back in. When the split can take no more, one good push frees it. */
function stepCore(b, h, p, dt, lp, bear) {
  if (p.pull) { // half out and hanging: fingers or loop push out the rest
    if (twz.s === p.s || !(bear && b.P > .45 || lp > .2)) return; p.pull = 0; const n = p.s.n, o = n[Math.max(0, n.length - 8)], c = poreOf(b, h); p.a = Math.atan2(o.y - c.y, o.x - c.x);
  }
  if (p.go) return slideCore(b, h, p, dt);
  const f = Math.max(0, b.P - .17), on = f > .03, lim = lerp(.42, .90, p.grip); h.wx *= Math.exp(-dt * 3); h.wy *= Math.exp(-dt * 3);
  if (!p.told) { p.told = 1; p.L0 = h.L; nudge('tweeze'); say(p.sac ? 'There is the sac. Pull it out slowly with the tweezers.' : 'The core is stuck. Pull it slowly with the tweezers, or keep squeezing.'); }
  if (p.sq !== b.sq) { p.sq = b.sq; p.left = .30; } if (lp > .2) p.left = .30; // one squeeze only stretches it so far
  const tgt = on ? Math.min(lim, .16 + f * 1.35) : .06 + .16 * p.grip; p.ve += ((tgt - p.e) * (on ? 150 : 210) - p.ve * (on ? 17 : 15)) * dt; p.e = clamp(p.e + p.ve * dt, 0, 1);
  if (on && p.e > lim * .72 && p.left > 0) {
    const g = Math.min(p.left, dt * f * (lp > .2 ? .55 : 1.25)); p.grip += g; p.left -= g; p.load += b.P * g; p.grown += g; h.L = p.L0 * lerp(1, 1.22, clamp(p.grip));
    if (p.grip < HUSH) { creak(b, b.P, .35 + .6 * p.grip); feel.build(.35 + .6 * p.grip); }
    if (p.th > 0 && p.grip > 1 - p.th * .22) { p.th--; sfx.at(ear(b.x + h.x), 1).snapThread(); } // a thread holding it lets go
  } else if (on && p.left <= 0 && !p.hint && hand.t > .9) { p.hint = 1; say('Let go so it slips back, then push again.'); }
  if (on) p.up = 1; else if (p.up && p.e > .2) { p.up = 0; sfx.at(ear(b.x + h.x), 1).suck(p.e); feel.slip(); b.hv -= 2.5 * p.e; }
  clearTop(b, h, coreSee(p) * 1.15 + 8 + 9 * Math.max(p.e, p.grip), dt * (on ? 1 : .35));
  h.jit = ss(.5, 1, p.grip) * clamp(b.P * 1.3) * .8;
  if (p.grip >= 1) { p.grip = 1; if (bear) freeCore(b, h, p); }
}
/* As it rises, what lies over and around the core slides off the swelling, so it stands on clear skin. */
const muckOf = b => { const L = []; for (const o of body) if (o.own === b && !o.air) L.push(o); for (const t of strands) if (t.b === b && !t.on) for (const o of t.n) L.push(o); return L; };
function clearTop(b, h, R, dt) {
  const c = poreOf(b, h), nx = -Math.sin(h.ta), ny = Math.cos(h.ta), k0 = ny < 0 ? -1 : 1;
  for (const o of muckOf(b)) { const dx = o.x - c.x, dy = o.y - c.y, l = hyp(dx, dy) || .1, m = R + o.r * .85; if (l >= m) continue; const w = 1 - l / m, k = Math.min(m - l, dt * (70 + 130 * w)), ux = dx / l + nx * k0 * w * .9, uy = dy / l + ny * k0 * w * .9 + .15, q = hyp(ux, uy) || 1; o.x += ux / q * k; o.y += uy / q * k; if (o.st) { o.ox += ux / q * k; o.oy += uy / q * k; o.st.calm = 0; } }
}
function clearWay(b, h, far) { // the direction along the split with least in the way, downhill if there is nothing in it
  const c = poreOf(b, h), L = muckOf(b); let best = 0, bs = 1e9; for (let i = 0; i < 10; i++) { const a = h.ta + (i & 1 ? Math.PI : 0) + ((i >> 1) - 2) * .34, x = Math.cos(a), y = Math.sin(a); let q = -y * 3 + Math.abs((i >> 1) - 2) * .8; for (const o of L) { const dx = o.x - c.x, dy = o.y - c.y, u = dx * x + dy * y; if (u > 4 && u < far && Math.abs(dx * y - dy * x) < 11 + o.r) q += 1; } if (q < bs) { bs = q; best = a; } } return best;
}
const coreR = (p, u) => { const R = p.r; if (u < R) return Math.max(1.2, R * Math.sqrt(1 - Math.pow((R - u) / R, 2))); const t = (u - R) / (R * 1.9); return lerp(lerp(R, 2.5, ss(0, 1, t)), 1, clamp((u - R * 2.9) / p.root)) * (1 + .16 * Math.sin(u * .9 + b0(u)) * clamp(t)); }, b0 = u => 2 * Math.sin(u * .23);
const coreTone = (p, u) => p.sac ? -1.9 + rr(-.08, .08) : lerp(-.95, -.35, ss(p.r * 1.4, p.r * 3.2, u)) + rr(-.08, .08);
function freeCore(b, h, p) {
  const m = lerp(.12, 1.4, ss(.55, 1.1, p.load / Math.max(p.grown, 1e-4))), c = poreOf(b, h), w = clamp(.35 + .65 * m, .4, 1.25); p.m = m; p.w = w; p.go = 1; h.jit = 0;
  p.whole = m > .5 && !p.brk; p.end = p.sac && !p.whole ? p.r * 1.7 : p.r * 2.9 + p.root * (p.whole ? 1 : rr(.22, .4));
  const a = clearWay(b, h, 60 + p.r * 4), seg = 1.35, s = p.s = { b, h, n: [], r: 2.4, seg, feed: 0, len: 0, on: true, free: 0, a, w: rnd() * 99, calm: 0, gap: Math.ceil(p.r * 2.4 / seg), drive: 0 };
  p.a = a; const n = Math.round(p.r / seg); for (let i = 0; i <= n; i++) { p.u = i * seg; const x = c.x + Math.cos(a) * (n - i) * seg, y = c.y + Math.sin(a) * (n - i) * seg; s.n.push({ x, y, ox: x, oy: y, r: coreR(p, p.u), tone: coreTone(p, p.u), wet: .9, seed: rnd(), kx: 0, ky: 0, own: b, st: s }); }
  strands.push(s); h.strand = s; wave(c.x, c.y, w * lerp(.9, 1.6, clamp((p.r - 8) / 7))); b.hv -= 9 * w; b.fat *= .4; if (hand.b === b) hand.v -= 6 * w;
  sfx.at(ear(c.x)).core(w); feel.core(w); if (!RM) { cam.kick = .08 * w; shake = Math.max(shake, 10 * w); } b.ring = 0; film(c.x, c.y, 15 * w, 0, .10, .6, .22);
  for (let i = 0; i < Math.round(3 + 4 * w); i++) { const o = crumb(b, c.x, c.y, lerp(.6, 2.6, rnd() * rnd()), rr(0, .2), rr(35, 95) * w); o.wet = 1; o.lump = .2; }
}
/* The root is drawn out behind it, thinning to nothing. */
function slideCore(b, h, p, dt) {
  const s = p.s, k = clamp((p.u - p.r) / (p.end - p.r)), v = lerp(230, 150, k) * (.8 + .2 * p.w), c = poreOf(b, h); p.a += Math.sin(T * 4 + s.w) * dt * 2.2; const dx = Math.cos(p.a) * v * dt, dy = Math.sin(p.a) * v * dt;
  for (let i = 0; i < s.n.length - 1; i++) { const o = s.n[i], q = 1.04 - .04 * i / s.n.length; o.x += dx * q; o.ox += dx * q; o.y += dy * q; o.oy += dy * q; }
  s.feed += v * dt; while (s.feed >= s.seg && p.u < p.end) { s.feed -= s.seg; p.u += s.seg; addNode(s, c, coreR(p, p.u), coreTone(p, p.u)); }
  p.vis = coreR(p, p.u); p.v = 1 - k; if (p.u >= p.end) nextPhase(b, h);
}
function nextPhase(b, h) {
  const was = h.q.shift(); h.em = 0; if (was.k === 'core') { b.hollow = 1; stat.cores += was.whole ? 1 : 0; h.jet = null; h.rt = Math.max(h.rt, .2); spurt(b, h, .16 + was.r * .055 * was.w); } // what was dammed up behind it follows
  if (h.q.length && h.q[0].k === 'core') { endStrand(h, false); return; }
  if (!h.q.length) { if (!solidsLeft(b)) b.pk && !b.pk.used ? foundPocket(b, h, was) : freed(b, h, was); else { endStrand(h, true); b.hv -= 3; sfx.at(ear(b.x + h.x)).freed(.1); feel.fizzle(); } }
}
function endStrand(h, thread) {
  const s = h.strand; if (!s) return; s.on = false; s.free = T; h.strand = null; stat.long = Math.max(stat.long, s.len);
  const n = s.n[s.n.length - 1]; if (!n) return;
  if (thread) { const c = poreOf(s.b, h), m = s.n[Math.max(0, s.n.length - 5)]; let dx = m.x - c.x, dy = m.y - c.y; const l = hyp(dx, dy) || 1; dx /= l; dy /= l; const kick = 10 + s.r * 1.9; s.n.forEach((q, i) => { const w = .45 + .55 * i / s.n.length; q.x += dx * .8 * w; q.y += dy * .8 * w; q.kx = dx * kick * w; q.ky = dy * kick * w; });
    links.push({ a: n, pore: { b: s.b, h }, r: s.r * .42, len: 4, max: 15 + s.r * 3, tone: n.tone, wet: 1, hold: .05 }); }
}
/* The last of it comes free: time stretches, the skin sinks and springs back, or drops into the hollow a core leaves. */
function freed(b, h, was) {
  const co = was.k === 'core', mini = isMini(b); b.done = true; b.doneT = T; const big = clamp(b.R / 45, .15, 1.25);
  endStrand(h, was.k !== 'cream');
  if (co) { b.hv -= 8; sfx.at(ear(b.x + h.x)).slurp(); }
  else { b.hv -= 13 + 7 * big; if (hand.b === b) hand.v -= 7; if (b.auto > 0) sfx.at(ear(b.x)).drip(); else { sfx.at(ear(b.x + h.x)).freed(mini ? .1 : clamp(big)); feel.freed(big, mini); } if (!mini && !RM) { cam.kick = .06 * big; shake = Math.max(shake, 6 * big); } b.ring = 0; }
  h.gush = null; b.seep = mini ? .3 : .55; stat.spots++;
  if (!mini) { const q = b.qt ? b.qs / b.qt : .8; say(b.huge > 1 ? 'Titan down. You could lose a thumb in that crater.' : b.huge ? 'Giant emptied. Look at the size of that hole.' : b.type === 'monster' ? 'You beat the big one. Look at the size of that hole.' : co && was.sac ? was.whole ? 'The sac, out in one piece. It will not come back.' : 'The sac tore. Go slower to get it out in one piece.' : co ? was.whole ? 'Core and root, out whole.' : 'The root snapped. Go slower to get it out whole.' : q > .8 ? 'Clean release. Textbook technique.' : 'Out it comes.'); }
  drawGoals();
}
/* Empty spots still answer: clear fluid, then a bead of blood, then nothing. */
function stepAfter(b, dt) {
  const h = b.heads[b.heads.length - 1], A = b.after;
  if (b.seep > 0) { b.seep -= dt; const t = .55 - b.seep; if (t > .16) give(b, h, dt * 3.2, t < .38 ? 'clear' : 'blood'); }
  const f = Math.max(0, b.P - .3);
  if (f > 0 && T - b.doneT > .5) {
    if (A.clear > 0) give(b, h, f * dt * 8, 'clear'); else if (A.blood > 0) give(b, h, f * dt * 6, 'blood');
    else { if (!b.empty) { b.empty = 1; say('That one is empty. Wipe it and leave it be.'); } give(b, h, f * dt * .16, 'blood', 1); }
    b.sore = clamp((b.sore || 0) + dt * f * .10);
  }
}
function give(b, h, v, k, free) { if (!free) { if (b.after[k] <= 0) return; b.after[k] -= v; } addDrop(b, h, v, k === 'blood' ? 1 : .06); }

/* ------------------------------------------------------------------ paste */
let uid = 0; const nid = n => uid = uid > 9e5 ? n : uid + n; // names, so a replay can follow each blob between frames
function blob(b, x, y, r, tn, wet) { const o = { id: nid(1), x, y, vx: 0, vy: 0, z: 0, vz: 0, r, asp: 1, ang: 0, flat: .92, tone: tn, wet, seed: rnd(), own: b, air: false, age: 0, lump: .13, sz: 1 }; body.push(o); return o; }
function crumb(b, x, y, r, tn, sp) { const o = blob(b, x, y, r, tn, .5), a = rnd() * TAU; o.air = true; o.vx = Math.cos(a) * sp * rr(.5, 1.2); o.vy = Math.sin(a) * sp * rr(.5, 1.2); o.vz = rr(60, 120); o.lump = .6; return o; }
function newStrand(b, h, p) { const c = poreOf(b, h), r = p.k === 'cream' ? creamR(b, h) : p.r, s = { b, h, n: [], r, seg: r * .46, feed: 0, len: 0, on: true, free: 0, a: rnd() * TAU, w: rnd() * 99, calm: 0, soft: p.k === 'cream' ? 1 : 0 }; strands.push(s); addNode(s, c, r * .8, p.t0 || .02); return s; }
const creamR = (b, h) => h.r > 18 ? 9.5 : b.R > 38 ? 6.4 : 5; // how thick the runny part comes
function addNode(s, c, r, tn) {
  const N = s.n, p = N[N.length - 1]; const o = { id: nid(1), x: c.x, y: c.y, z: 0, ox: c.x, oy: c.y, oz: 0, sl: 0, r: r * (1 + (s.soft ? .13 : .09) * Math.sin(s.w + (s.k = (s.k || 0) + 1) * .47) + .06 * Math.sin(s.w * 3 + s.k * 1.31) + rr(-.025, .025)), tone: tn, wet: .85, seed: rnd(), kx: 0, ky: 0, own: s.b, st: s };
  if (p) { let dx = p.x - c.x, dy = p.y - c.y, l = hyp(dx, dy); if (l < .3) { dx = Math.cos(s.a); dy = Math.sin(s.a); l = 1; } if (s.gap) { p.x = c.x + dx / l * s.seg; p.y = c.y + dy / l * s.seg; p.ox = p.x; p.oy = p.y; } } N.push(o);
}
/* A rope of thick matter with weight. It is pushed straight up out of the opening, leans, topples, and lies down in coils that pile on one another. z is how far its underside is off the skin. */
function stepStrand(s, dt) {
  const N = s.n, n = N.length; if (!n) return; const live = s.on, core = s.gap; // a core slides out along the skin, it does not coil
  const P = s.pin && n > 1 ? s.pin : null; if (!live && s.calm > .8 && !P) return; const seg = s.seg * (P && P.str || 1);
  const c = live ? poreOf(s.b, s.h) : null, B0 = s.b, slope = !core && (live || T - s.free < 1) && !B0.done ? 210 * clamp(B0.H * B0.hk / B0.R, 0, 1) * (B0.huge ? .5 : 1) : 0, f0 = Math.exp(-dt * (live ? 16 : 9)), f1 = Math.exp(-dt * (live ? 21 : 13)); let mv = 0;
  s.a += (Math.sin(T * 1.3 + s.w) + Math.sin(T * 2.9 + s.w * 3)) * dt * (core ? 1.6 : 2.6);
  for (let i = 0; i < n; i++) {
    const o = N[i], down = !(o.z > .3), fr = down ? f1 : f0; let vx = (o.x - o.ox) * fr, vy = (o.y - o.oy) * fr, vz = ((o.z || 0) - (o.oz || 0)) * f0; o.ox = o.x; o.oy = o.y; o.oz = o.z = o.z || 0;
    if (o.kx || o.ky) { vx += o.kx * dt; vy += o.ky * dt; const k = Math.exp(-dt * 11); o.kx *= k; o.ky *= k; if (Math.abs(o.kx) + Math.abs(o.ky) < 1) o.kx = o.ky = 0; }
    if (slope) { const dx = o.x - B0.x, dy = o.y - B0.y, l = hyp(dx, dy) || 1, k = l < B0.R * 1.05 ? slope * Math.min(1, l / B0.R * 1.6) * dt * dt / l : 0; vx += dx * k; vy += dy * k; } // it stands on a dome, so it slides to the foot of it
    o.x += vx; o.y += vy + (live ? 9 : 2) * dt * dt * o.r; if (!core) { o.z += vz - 560 * dt * dt; if (o.z < 0) { o.z = 0; if (s.soft) o.sl = Math.min(1, o.sl + dt * .55); } } keep(o); mv = Math.max(mv, Math.abs(vx) + Math.abs(vy) + (o.z > .3 ? .02 : 0)); o.wet = Math.max(.42, o.wet - dt * .010);
  }
  s.calm = mv < .012 ? s.calm + dt : 0;
  const lx = Math.cos(s.a) * .42, ly = Math.sin(s.a) * .42 + .10, lz = Math.sqrt(Math.max(.2, 1 - lx * lx - ly * ly)); // which way it leans as it comes
  if (live) { const b1 = N[n - 1]; b1.x = b1.ox = c.x; b1.y = b1.oy = c.y; b1.z = b1.oz = 0;
    if (core) { if (n > 2) { const q = N[n - 2], a = s.a, k = Math.min(1, s.drive || 0) * 26 * dt; q.x += Math.cos(a) * k; q.y += Math.sin(a) * k; } }
    else if (!P) for (let i = n - 2, d = s.feed; i >= 0 && d < s.r * 2.6; i--, d += s.seg) { const q = N[i], k = .34 * (1 - d / (s.r * 2.9)); q.x += (c.x + lx * d - q.x) * k; q.y += (c.y + ly * d - q.y) * k; q.z += (lz * d - q.z) * k; } } // the opening holds it upright
  for (let it = 0; it < 6; it++) {
    for (let i = n - 2; i >= 0; i--) { const a = N[i], b = N[i + 1], first = live && i === n - 2, rest = first ? Math.max(s.feed, s.seg * .15) : seg, dx = a.x - b.x, dy = a.y - b.y, dz = (a.z || 0) - (b.z || 0), l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3, k = (l - rest) / l * (first ? 1 : .5); a.x -= dx * k; a.y -= dy * k; a.z = Math.max(0, a.z - dz * k); if (!first) { b.x += dx * k; b.y += dy * k; b.z = Math.max(0, b.z + dz * k); } }
    // resist sharp bends, so it coils instead of crumpling
    for (const g of [2, 5]) for (let i = 0; i + g < n; i++) { const a = N[i], b = N[i + g], m = seg * g * (g === 2 ? .965 : s.soft ? .74 : .83), dx = a.x - b.x, dy = a.y - b.y, dz = (a.z || 0) - (b.z || 0), q = dx * dx + dy * dy + dz * dz; if (q < m * m) { const l = Math.sqrt(q) || 1e-3, k = (l - m) / l * (g === 2 ? .42 : s.soft ? .14 : .22), fb = live && i + g === n - 1, w = fb ? 1 : .5; a.x -= dx * k * w; a.y -= dy * k * w; a.z = Math.max(0, a.z - dz * k * w); if (!fb) { b.x += dx * k * .5; b.y += dy * k * .5; b.z = Math.max(0, b.z + dz * k * .5); } } }
    if (P) { const o = N[P.i]; o.x = P.x; o.y = P.y; }
  }
  if (P) {
    const m = n - 1 - P.i, o = N[P.i], e = N[n - 1]; if (live && m > 1 && P.tight > 0) for (let i = P.i + 1; i < n - 1; i++) { const t = (i - P.i) / m, q = N[i], k = P.tight * .7, X = lerp(o.x, e.x, t), Y = lerp(o.y, e.y, t) + Math.sin(t * Math.PI) * 3 * (1 - P.tight); q.x += (X - q.x) * k; q.y += (Y - q.y) * k; }
    if (s.core) { const q = N[Math.min(n - 1, P.i + 5)]; let dx = o.x - q.x, dy = o.y - q.y; const l = hyp(dx, dy); if (l > 1) { P.dx = dx / l; P.dy = dy / l; } for (let i = P.i - 1; i >= 0; i--) { N[i].x = N[i + 1].x + P.dx * s.seg; N[i].y = N[i + 1].y + P.dy * s.seg; } }
  }
  // one turn lies on another, and what is still falling rides over what has landed
  const gap = s.gap || Math.ceil(2.3 * s.r / s.seg), part = (a, b, ka, kb, m) => { const dx = a.x - b.x; if (dx > m || dx < -m) return 0; const dy = a.y - b.y; if (dy > m || dy < -m) return 0; let dz = (a.z || 0) - (b.z || 0); if (dz > m || dz < -m) return 0; const q = dx * dx + dy * dy; if (!core && Math.abs(dz) < m * .3 && q < m * m * .5) dz += (dz < 0 ? -1 : 1) * m * .12; const l = Math.sqrt(q + dz * dz) || 1e-3; if (l >= m) return 0; const k = (m - l) / l; a.x += dx * k * ka; a.y += dy * k * ka; b.x -= dx * k * kb; b.y -= dy * k * kb; if (!core) { a.z = Math.max(0, a.z + dz * k * ka); if (kb) b.z = Math.max(0, (b.z || 0) - dz * k * kb); } return 1; };
  for (let i = 0; i < n; i++) for (let j = i + gap; j < n; j++) { const pin = live && j === n - 1; part(N[j], N[i], pin ? 0 : .30, pin ? .48 : .30, (N[i].r + N[j].r) * .80); }
  if (live) for (const o of body) { if (o.own !== s.b || o.air) continue; shove(N, o); }
  if (live) for (const t of strands) if (t !== s && t.b === s.b) for (const o of t.n) for (let i = N.length - 2; i >= 0; i--) if (part(N[i], o, .42, t.gap ? .1 : .12, (N[i].r + o.r) * .74)) t.calm = Math.min(t.calm, .5);
}
function shove(N, o) { let hit = false; for (let i = N.length - 1; i >= 0; i -= 2) { const a = N[i]; if (a.z > a.r) continue; const dx = o.x - a.x, dy = o.y - a.y, m = (a.r + o.r) * .50; if (Math.abs(dx) > m || Math.abs(dy) > m) continue; const l = hyp(dx, dy) || .01; if (l < m) { const k = (m - l) / l * .24; o.x += dx * k; o.y += dy * k; hit = true; } } return hit; }
const keep = o => { o.x = clamp(o.x, 14, W - 14); o.y = clamp(o.y, 14, H - 14); };
/* Settled paste pools together, so a massive one can make a mess without slowing the rest: anything out of sight, and in view only what is buried. */
let poolT = 0;
function pool(dt) {
  if ((poolT -= dt) > 0 || body.length < 900) return; poolT = .2; const C = 26, G = new Map(), held = new Set(), hx = vw / scale() / 2 + 60, hy = vh / scale() / 2 + 60; let seen = 14;
  for (const k of links) { held.add(k.a); if (k.b) held.add(k.b); }
  const L = body.filter(o => !o.air && !o.ball && !o.hot && !o.dead && o.age > 5 && !held.has(o)).sort((a, b) => b.r - a.r);
  for (const o of L) { // largest first, so small ones always go into big ones
    const cx = Math.floor(o.x / C), cy = Math.floor(o.y / C), out = Math.abs(o.x - cam.x) > hx || Math.abs(o.y - cam.y) > hy; let m = null;
    if (out || seen > 0) for (let i = -1; i <= 1 && !m; i++) for (let j = -1; j <= 1 && !m; j++) for (const q of G.get((cx + i) * 4096 + cy + j) || []) if (q.r < 13 && hyp(q.x - o.x, q.y - o.y) < (out ? (q.r + o.r) * .8 : q.r * .8 - o.r * .25)) { m = q; break; }
    if (m) { m.r = Math.min(13, Math.cbrt(m.r ** 3 + o.r ** 3 * (out ? .8 : .4))); m.lump = Math.max(m.lump, .3); o.dead = 1; if (!out) seen--; } else { const k = cx * 4096 + cy; G.has(k) ? G.get(k).push(o) : G.set(k, [o]); }
  }
}
const near_ = [], headOf = new Int32Array((Math.ceil(W / 14) + 2) * (Math.ceil(H / 14) + 3)); let nextOf = new Int32Array(512);
function stepBody(dt) {
  pool(dt);
  for (const o of body) {
    o.age += dt; keep(o);
    if (o.air) {
      o.vz -= (o.g || 900) * dt; o.z += o.vz * dt; o.x += o.vx * dt; o.y += o.vy * dt; const v = hyp(o.vx, o.vy); o.ang = Math.atan2(o.vy, o.vx); o.asp += (1 + clamp(v / 300) * .35 + clamp((v - 400) / 900) * .8 - o.asp) * .45;
      if (o.ball) { o.asp = 1; if (o.z <= 0) { const v = -o.vz; sfx.at(ear(o.x)).tock(clamp(v / 300)); o.z = 0; if (v > 70) { o.vz = v * .46; o.vx *= .62; o.vy *= .62; } else o.air = false; } continue; }
      if (o.z <= 0) { // splat
        if (o.jx !== undefined) stat.jet = Math.max(stat.jet, hyp(o.x - o.jx, o.y - o.jy));
        if (o.gu) { let m = null; for (const q of body) if (q !== o && q.own === o.own && !q.air && !q.ball && q.r < 10 && hyp(q.x - o.x, q.y - o.y) < q.r * 1.25) { m = q; break; } if (m) { const r0 = m.r; m.r = Math.min(11, Math.cbrt(r0 ** 3 + o.r ** 3 * .8)); m.flat = Math.max(.42, m.flat * .985); m.wet = 1; m.age = Math.min(m.age, 3); m.vx += o.vx * .05; m.vy += o.vy * .05; o.dead = 1; for (const k of links) { if (k.a === o) k.a = m; if (k.b === o) k.b = m; } sfx.at(ear(o.x)).splat(o.r * .6); continue; } } // a stream pools where it lands
        o.z = 0; o.air = false; o.puddle = .35; const v2 = hyp(o.vx, o.vy); const hit = clamp((v2 + Math.abs(o.vz)) / 420) * clamp(o.wet); o.asp = 1 + clamp(v2 / 300) * .75; o.tp = clamp(v2 / 260) * rr(.2, .95); o.flat = Math.min(lerp(.98, .66, hit), clamp(6 / o.r, .55, .98)); o.r *= 1.04 + .06 * hit; o.lump = Math.max(o.lump, o.wet > .8 ? .20 : .32); if (o.gu) { o.asp = 1 + (o.asp - 1) * .5; o.tp *= .5; }
        o.vx *= .13; o.vy *= .13; sfx.at(ear(o.x)).splat(o.r); film(o.x, o.y, o.r * 1.7, .05, 0, .45 * o.wet, 0);
        if (o.r > 3 && rnd() < (o.gu ? .22 : .3 + .5 * hit)) for (let i = 0; i < 1 + (rnd() < hit); i++) { const a = o.ang + rr(-.55, .55), d = o.r * o.asp * rr(1.3, 2.6), q = blob(o.own, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, rr(.8, 1.7), o.tone, 1); q.flat = .7; q.asp = 1.35; q.ang = a; }
      }
      continue;
    }
    if (o.age > 6 && o.r < 2.3 && !o.hot) { o.r -= dt * .22; if (o.r < .6) o.dead = 1; } // fine specks dry up by themselves
    if (o.age > 24 && !o.hot) continue;
    if (o.puddle > 0) { const k = Math.min(o.puddle, dt * .9); o.puddle -= k; o.r *= 1 + .50 * k; o.flat -= .46 * k; }
    const g = o.wet > .5 ? (o.r - 2.2) * 2.6 * ss(.5, 1, o.wet) : 0, k = Math.exp(-dt * 9); o.vx *= k; o.vy = o.vy * k + g * dt * 4; o.x += o.vx * dt; o.y += o.vy * dt; o.wet = Math.max(.40, o.wet - dt * .022);
  }
  if (over) { for (const o of body) if ((o.r -= dt * 6) < .6) o.dead = 1; for (const t of strands) t.n = t.n.filter(o => (o.r -= dt * 6) > .6); } // the last few bits go with the final wipe
  { let any = false; for (const o of body) if (o.dead) { any = true; break; } if (any) { body = body.filter(o => !o.dead); links = links.filter(k => !k.a.dead && !(k.b && k.b.dead)); } }
  // fresh cream crowds itself outward and settles into one mass
  const L = near_; let n = 0, big = 0; for (const o of body) if (!o.air && o.age < 7) { L[n++] = o; if (o.r > big) big = o.r; }
  if (n > 1) { // each is dropped into a square and meets only those already in the squares round it
    const C = Math.max(14, big * 1.05), w = Math.ceil(W / C) + 2; if (nextOf.length < n) nextOf = new Int32Array(n * 2); headOf.fill(-1);
    for (let i = 0; i < n; i++) {
      const a = L[i], c = (a.y / C | 0) * w + (a.x / C | 0) + w + 1;
      for (let v = c - w; v <= c + w; v += w) for (let u = v - 1; u <= v + 1; u++) for (let j = headOf[u]; j >= 0; j = nextOf[j]) { const b = L[j], m = (a.r + b.r) * .52, dx = a.x - b.x; if (dx > m || dx < -m) continue; const dy = a.y - b.y; if (dy > m || dy < -m || a.own !== b.own) continue; const l = hyp(dx, dy) || .01; if (l < m) { const k = (m - l) / l * .16; a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k; } }
      nextOf[i] = headOf[c]; headOf[c] = i;
    }
  }
  // sticky strings
  for (let i = links.length - 1; i >= 0; i--) {
    const k = links[i], a = k.a, b = k.pore ? poreOf(k.pore.b, k.pore.h) : k.b; const dx = b.x - a.x, dy = b.y - a.y, l = hyp(dx, dy); k.l = l;
    if (k.hold > 0) k.hold -= dt; else if (l > k.max || (k.age = k.goo ? 0 : k.pore || !(k.a.air || k.b.air) ? (k.age || 0) + dt : 0) > (k.pore ? .62 : k.a.air || k.b.air ? 3 : .9)) { if (l > k.len * 1.4 && !k.goo) { const n = 3; for (let j = 1; j <= n; j++) { const t = j / (n + 1), o = blob(k.pore ? k.pore.b : a.own, a.x + dx * t, a.y + dy * t, Math.min(1.4, k.r * .5), k.tone, 1); o.flat = .5; } if (k.pore) sfx.at(ear(a.x)).drip(); } links.splice(i, 1); continue; }
    if (!k.pore && l > k.len) { const f = (l - k.len) * 5 * dt; const ux = dx / l, uy = dy / l; if (a.air) { a.vx += ux * f * 12; a.vy += uy * f * 12; } if (b.air) { b.vx -= ux * f * 12; b.vy -= uy * f * 12; } }
  }
}
/* ------------------------------------------------------------------ the mirror */
/* You are looking into a mirror. A spot loaded almost perfectly shoots far enough to hit it. Muck on the glass is kept in
   screen pixels, so it stays put while the skin moves behind it. */
let glass = [], shots = [], gleam = 0, focus = 0, focal = 0; // focal: 0 the skin is sharp, 1 the glass is
function shootMirror(b, h, pw, best, nth = 0, size = 1) { // nth: more of the same burst, each to another part of the glass
  const p = poreOf(b, h), s = scale(), x0 = (p.x - cam.x) * s + vw / 2, y0 = (p.y - cam.y) * s + vh / 2, R = clamp(Math.min(vw, vh) * .078, 26, 44) * lerp(.85, 1.1, clamp(pw / 2)) * size, top = 78 + R, bot = vh - 150 - R, far = (R * 2.6 + Math.min(b.R, 80) * s * .5) * (nth ? 1.25 : 1), late = nth * rr(.05, .09);
  let x = x0, y = y0, bd = -1e9; for (let i = 0; i < 14; i++) { const a = rnd() * TAU, d = far * rr(.9, 1.25), u = clamp(x0 + Math.cos(a) * d, R * 2.3, vw - R * 2.3), v = clamp(y0 + Math.sin(a) * d, top, Math.max(top, bot)), q = Math.min(hyp(u - x0, v - y0), far) - (v > y0 ? far * .25 : 0) + rnd() * 6 - (nth || size > 1 ? shots.reduce((m, o) => o.main ? Math.max(m, 260 - hyp(o.x - u, o.y - v)) : m, 0) : 0); if (q > bd) { bd = q; x = u; y = v; } }
  const S = (dx, dy, r, wait) => x + dx > 8 && x + dx < vw - 8 && y + dy > 66 && y + dy < vh - 110 && shots.push({ id: nid(3), b, x0, y0, x: x + dx, y: y + dy, r, t: -wait - late, seed: rnd(), best, main: !wait, nth }), dir = Math.atan2(y - y0, x - x0);
  // it comes as a spray, not a lump: heavy in the middle, a rattle of drops fanning out past it
  S(0, 0, R, 0); for (let i = 0; i < 5; i++) { const a = dir + rr(-1.5, 1.5), d = R * rr(.9, 2.1); S(Math.cos(a) * d, Math.sin(a) * d, R * rr(.28, .50), rr(.01, .07)); }
  for (let i = 0; i < 46; i++) { const a = dir + rr(-1, 1) * (rnd() < .5 ? 1 : 3.1), d = R * lerp(1.1, 8, rnd() * lerp(.35, 1, rnd())); S(Math.cos(a) * d, Math.sin(a) * d, R * lerp(.21, .06, clamp(d / R / 6)) * rr(.7, 1.35), rr(.005, .13)); }
}
function fleck(b, h, dir, w) { // a hard spit leaves a few spots on the glass
  const p = poreOf(b, h), s = scale(), x0 = (p.x - cam.x) * s + vw / 2, y0 = (p.y - cam.y) * s + vh / 2; for (let i = 0; i < 2 + 4 * w; i++) { const a = dir + rr(-.5, .5), d = rr(40, 150) * s; shots.push({ id: nid(3), b, x0, y0, x: clamp(x0 + Math.cos(a) * d, 8, vw - 8), y: clamp(y0 + Math.sin(a) * d, 66, vh - 110), r: i ? rr(2, 5.5) : rr(6, 10), t: -rr(0, .05), seed: rnd() }); }
}
const FLY = .08; // seconds from skin to glass
function stepGlass(dt) {
  gleam *= Math.exp(-dt * 2.2); focus = Math.max(0, focus - dt / .8); const want = clamp(focus * 2.2); focal += (want - focal) * (1 - Math.exp(-dt * (want > focal ? 30 : 9))); if (focal < .004) focal = 0;
  for (let i = shots.length - 1; i >= 0; i--) { const q = shots[i]; q.t += dt; if (q.t >= FLY) { shots.splice(i, 1); smack(q); } }
  for (let i = glass.length - 1; i >= 0; i--) {
    const g = glass[i]; g.age += dt; if (g.age < .12) g.k = lerp(.55, 1, ss(0, .12, g.age)); else g.k = 1;
    if (!g.run) continue; const grip = .30 + .70 * ss(-.3, .7, Math.sin(g.y * .11 + g.seed * 40) + .5 * Math.sin(g.y * .31 + g.seed * 90)), want = g.age < g.wait ? 0 : Math.max(0, g.r - g.stop) * g.run * grip; g.vy += (want - g.vy) * (1 - Math.exp(-dt * 5)); const d = g.vy * dt; g.y += d; g.x += Math.sin(g.y * .07 + g.seed * 60) * d * .16; g.tr += d;
    if (g.tr > g.r * .5 + .8) { g.r -= g.tr * g.lose; g.tr = 0; const w = gob(g.b, g.x, g.y - g.r * .7, g.r * .86, rr(.85, 1.15), 2.6, Math.PI / 2, 0); w.soft = 1; w.age = 1; glass.push(w); } // a thin wet track
    if (g.age > 26) g.run = 0;
  }
  glass = glass.filter(g => g.x > 6 && g.x < vw - 6 && g.y > 62 && g.y < vh - 96); // nothing is left where the bars would stop you wiping it
}
const onGlass = () => { let n = 0; for (const g of glass) if (g.r > 2.4) n++; return n; };
function gob(b, x, y, r, h, asp, ang, lump) { return { id: nid(1), b, x, y, r, h, asp, ang, lump, seed: rnd(), tone: rr(.02, .16), age: 0, k: 1, run: 0, vy: 0, tr: 0, wait: 0, stop: 0, lose: 0, soft: 0 }; }
function thin(max) { // a mirror that is already plastered gives up its oldest specks, so there is always room for the next hit
  for (const least of [3, 6, 12]) { let cut = glass.length - max; if (cut <= 0) return; glass = glass.filter(g => cut <= 0 || g.r > least || g.age < .5 || (cut--, false)); }
}
function smack(q) { if (q.main && glass.length > 1500) thin(1250); // it flattens, is thrown on in the direction it came from, and then the heavy part starts to slide
  const { b, x, y, r } = q, big = q.main, dir = Math.atan2(q.y - q.y0, q.x - q.x0), at = (a, d, w, h, asp, ang, l) => { const g = gob(b, x + Math.cos(a) * d, y + Math.sin(a) * d, w, h, asp, ang, l); glass.push(g); return g; };
  if (!big) { const m = at(0, 0, r, clamp(1.4 + r * .22, 1.4, 5), rr(1, 1.3) + 1.3 * clamp((hyp(x - q.x0, y - q.y0) - 60) / 220) * clamp((9 - r) / 5), dir, .3); if (r > 7) { m.run = .5; m.wait = rr(.25, .5); m.stop = r * .88; m.lose = .02; } }
  else {
    at(0, 0, r * 1.12, 2.2, rr(1.02, 1.2), dir + rr(-.6, .6), .55).soft = .8; // a thin skirt, then the thick of it on top, off centre
    for (let i = 0; i < 6; i++) { const a = dir + rr(-2.6, 2.6), d = r * rr(.12, .62), m = at(a, d, r * lerp(.60, .30, d / r), lerp(8.5, 4, d / r) * rr(.8, 1.1), rr(1, 1.45), a + rr(-.6, .6), .22); m.soft = .75; m.r *= 1.22; m.run = .32; m.wait = rr(.3, .7); m.stop = m.r * .88; m.lose = .018; }
  }
  const n = big ? 17 : r > 9 ? 3 : 0; for (let i = 0; i < n; i++) { // threads thrown out, beaded at the tip, longest the way it was going
    const u = rnd(), a = dir + (u < .7 ? rr(-1.15, 1.15) : rr(1.2, 5)), on = Math.max(0, Math.cos(a - dir)), len = r * lerp(.3, 2, rnd() * rnd()) * (.4 + 1.1 * on), w = r * rr(.05, .13) + .5, m = Math.max(2, Math.ceil(len / (w * 1.5)));
    for (let k = 0; k <= m; k++) { const t = k / m; at(a + Math.sin(t * 3 + i) * .06, r * .72 + len * t, w * lerp(1.7, .55, t), lerp(3.2, 1.3, t), 1.6, a, .2); } at(a, r * .74 + len, w * rr(1, 1.7), rr(1.8, 3.4), 1.2, a, .15);
    if (rnd() < .55) at(a + rr(-.1, .1), r * .8 + len + w * rr(3, 9), w * rr(.45, 1), rr(1.2, 2.4), rr(1.1, 1.9), a, .1);
  }
  if (big) {
    for (let i = 0; i < 34; i++) { const a = dir + rr(-1.2, 1.2) * (rnd() < .8 ? 1 : 2.4), d = r * rr(1.2, 5); at(a, d, lerp(.8, 3.4, rnd() * rnd()), rr(1, 2.2), rr(1.1, 2.6), a, .1); } // a mist of specks
    let u = rr(-.7, -.3); for (let i = 0; i < 4; i++) { const d = gob(b, x + r * u, y + r * rr(.45, .75), r * rr(.13, .24), 4.6, 1.25, Math.PI / 2, .06); u += rr(.3, .65); d.run = rr(8, 16); d.wait = rr(.08, .8); d.stop = 1.9; d.lose = rr(.016, .030); d.tone = .06; glass.push(d); }
    gleam = .8; focus = .55; sfx.at(earS(x)).smack(); if (!RM) shake = Math.max(shake, 9); if (q.nth) return; stat.mirror++; if (!b.huge) say(q.best ? pick(['Perfect pressure. All over the mirror.', 'A perfect build, straight onto the glass.']) : pick(['Right on the mirror.', 'All over the glass.', 'Splat. The mirror got it.']));
  } else if (r > 5) sfx.at(earS(x)).splat(r * .5);
}
function buildGlass() { // both layers in screen pixels
  bG.n = 0; for (const g of glass) bG.add(g.x, g.y, g.r * (.4 + .6 * g.k), g.h, g.asp, g.ang, g.tone, .9, g.seed, g.lump, g.soft, g.id);
  for (const q of shots) { if (q.t <= 0) continue; const t = clamp(q.t / FLY), z = .10 + .90 * Math.pow(t, 2.4), k = Math.pow(t, 1.35), x = lerp(q.x0, q.x, k), y = lerp(q.y0, q.y, k), a = Math.atan2(q.y - q.y0, q.x - q.x0), r = q.r * z * .82; for (let i = 0; i < 3; i++) { const u = i * .055 * (1 - t * .7), kk = Math.pow(Math.max(0, t - u), 1.35), f = 1 - i * .26; bG.add(lerp(q.x0, q.x, kk), lerp(q.y0, q.y, kk), r * f, clamp(r * .5 * f, 1.5, 11), 1.12, a, .08, 1, q.seed + i * .1, .22, 0, q.id - i); } }
}
function wipeGlass(x, y, dx, dy, l, eff) { // pad position and stroke in world units
  if (!glass.length) return 0; const s = scale(), R = pad.R * s, X = (x - cam.x) * s + vw / 2, Y = (y - cam.y) * s + vh / 2, L = l * s; let got = 0;
  for (let i = glass.length - 1; i >= 0; i--) { const g = glass[i], d = hyp(g.x - X, g.y - Y); if (d > R + g.r * .35) continue; g.run = 0; g.x += dx * s * .62; g.y += dy * s * .62; const r0 = g.r; g.r -= L * eff * (.12 + g.r * .0075); g.h = Math.max(.9, g.h - L * .012); got += (r0 - Math.max(0, g.r)) * Math.min(r0, 16); if (rnd() < .10) pad.stain(toWorld(g.x, g.y).x, toWorld(g.x, g.y).y, Math.min(r0 / s, 12), 'pus', .30); if (g.r < 1.4) glass.splice(i, 1); }
  if (got) { sfx.at(earS(X)).squeak(L); if (!onGlass()) glass = []; } return got;
}
/* ------------------------------------------------------------------ fluid */
function addDrop(b, h, v, bl) {
  let d = drops.find(o => o.h === h && o.stay); if (!d) { d = { id: nid(1), x: b.x + h.x, y: b.y + h.y, v: 0, bl, h, b, stay: true, vy: 0, seed: rnd() * 99, trail: 0 }; drops.push(d); }
  d.bl = (d.bl * d.v + bl * v) / (d.v + v || 1); d.v += v; d.t = T;
}
function stepDrops(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i]; d.r = 3.1 * Math.sqrt(d.v);
    if (d.stay && d.r > 5.4) { d.stay = false; d.h = null; d.vy = 2; sfx.at(ear(d.x)).drip(); }
    if (!d.stay) {
      const want = d.r > 3.0 ? (d.r - 2.6) * 7.5 * (.35 + .65 * ss(-.4, .6, Math.sin(d.y * .19 + d.seed) + .4 * Math.sin(d.y * .47))) : 0; d.vy += (want - d.vy) * (1 - Math.exp(-dt * 6));
      const st = d.vy * dt; d.y += st; d.x += (Math.sin(d.y * .11 + d.seed) + .6 * Math.sin(d.y * .29 + d.seed * 2)) * st * .30; d.trail += st;
      if (d.trail > 1.6) { d.trail = 0; film(d.x, d.y - d.r * .5, d.r * .78, 0, d.bl * .10, .34, 0); d.v *= .984; }
      if (d.r < 1.1) { drops.splice(i, 1); }
    }
    if (d.y > H + 20) drops.splice(i, 1);
  }
}
/* ------------------------------------------------------------------ film left on the skin */
function film(x, y, r, grease, blood, wet, sore, streak, ang, asp) {
  bFa.add(x, y, r, grease, asp || 1, ang || 0, blood, wet, rnd() * 9, streak ? 1 : 0, sore, 0);
  if (grease || blood) grid(x, y, r * (asp || 1), (grease + blood) * .8, 1);
}
function grid(x, y, r, v, s) { const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL); for (let j = Math.max(0, y0); j <= Math.min(GY - 1, y1); j++) for (let i = Math.max(0, x0); i <= Math.min(GX - 1, x1); i++) { const d = hyp((i + .5) * CELL - x, (j + .5) * CELL - y); const k = j * GX + i; if (s < 0) mess[k] = Math.max(0, mess[k] - v * ss(1, .25, d / r)); else if (d < r + CELL * .5) mess[k] = Math.min(1, mess[k] + v); } }
const messy = () => { let s = 0; for (const v of mess) if (v > .13) s++; return s; };
const debris = () => body.reduce((s, o) => s + (o.r > 2.3), 0) + strands.reduce((s, t) => s + t.n.length, 0);

/* ------------------------------------------------------------------ cotton pad */
const pad = {
  on: false, x: 0, y: 0, lx: 0, ly: 0, show: 0, load: 0, R: 88, a: 0, v: 0, told: 0, wetIn: 0,
  c: document.createElement('canvas'), st: document.createElement('canvas'),
  init() {
    const S = 256; this.c.width = this.c.height = this.st.width = this.st.height = S; const g = this.c.getContext('2d'), R = 116;
    const gr = g.createRadialGradient(104, 98, 10, 128, 128, R); gr.addColorStop(0, '#fff'); gr.addColorStop(.72, '#f4f2ee'); gr.addColorStop(.9, '#dfdbd5'); gr.addColorStop(1, '#c4beb7');
    g.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU, r = R + rr(-1.6, 1.6); g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.closePath(); g.fillStyle = gr; g.fill(); g.save(); g.clip();
    for (let i = 0; i < 2600; i++) { const x = rnd() * S, y = rnd() * S, a = rnd() * TAU, l = rr(3, 11); g.strokeStyle = rnd() < .5 ? 'rgba(255,255,255,.55)' : 'rgba(150,140,130,.10)'; g.lineWidth = rr(.4, 1.1); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rr(-4, 4), y + rr(-4, 4), x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    for (let y = 24; y < S; y += 17) for (let x = 24 + (y / 17 & 1) * 8; x < S; x += 17) { g.fillStyle = 'rgba(120,108,98,.13)'; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(x + 1, y + 1.2, 1.7, 0, TAU); g.fill(); }
    g.restore(); g.strokeStyle = 'rgba(140,128,118,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(128, 128, R - 9, 0, TAU); g.stroke();
  },
  edge() { const g = this.st.getContext('2d'); g.beginPath(); g.arc(128, 128, 113, 0, TAU); g.clip(); },
  fresh() { this.load = 0; this.told = 0; this.st.getContext('2d').clearRect(0, 0, 256, 256); dirt(); },
  stain(wx, wy, r, kind, amt) { // world position on the pad
    const g = this.st.getContext('2d'), k = 116 / this.R, c = Math.cos(-this.a), s = Math.sin(-this.a), dx = (wx - this.x) * k, dy = (wy - this.y) * k; let x = 128 + dx * c - dy * s, y = 128 + dx * s + dy * c; const d = hyp(x - 128, y - 128); if (d > 98) { x = 128 + (x - 128) / d * 98; y = 128 + (y - 128) / d * 98; }
    const col = kind === 'blood' ? '176,26,24' : kind === 'dark' ? '92,66,40' : kind === 'clear' ? '226,198,140' : '222,190,96', q = r * k * rr(1.1, 1.8);
    for (let i = 0; i < 3; i++) { const u = x + rr(-.5, .5) * q, w = y + rr(-.5, .5) * q, z = q * rr(.6, 1.2), gr = g.createRadialGradient(u, w, 0, u, w, z); gr.addColorStop(0, `rgba(${col},${amt})`); gr.addColorStop(.6, `rgba(${col},${amt * .7})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.beginPath(); g.arc(u, w, z, 0, TAU); g.fill(); }
  }
};
function dirt() { $('dirt').style.transform = `scale(${pad.load > .05 ? .45 + .75 * clamp(pad.load) : 0})`; $('dirt').style.background = pad.load > 1 ? '#c8372d' : '#e0bf62'; }
function wipe(x, y) {
  pad.x = x; pad.y = y; const dx = x - pad.lx, dy = y - pad.ly, l = hyp(dx, dy); if (l < 1.2) return; pad.lx = x; pad.ly = y; pad.v = Math.min(2, pad.v + l * .05);
  const a = Math.atan2(dy, dx), R = pad.R, soaked = pad.load > 1, eff = soaked ? .10 : 1 - .45 * pad.load; let got = 0, gotB = 0;
  const hit = (o) => {
    const d = hyp(o.x - x, o.y - y); if (d > R + o.r * .3) return false;
    o.hot = 1; o.age = Math.min(o.age, 5); o.wet = Math.max(o.wet, .5); o.x += dx * .5 + rr(-.3, .3); o.y += dy * .5 + rr(-.3, .3); o.ox = o.x; o.oy = o.y; const r0 = o.r; o.r -= l * .60 * (soaked ? .10 : 1) * (1 + 2.6 / o.r); if (o.flat) o.flat = Math.max(.4, o.flat - l * .01);
    got += (r0 - Math.max(0, o.r)) * r0; if (rnd() < .5) pad.stain(o.x, o.y, r0 * .8, o.tone > .7 ? 'dark' : 'pus', .30); return o.r < 1.1;
  };
  for (let i = body.length - 1; i >= 0; i--) if (!body[i].air && hit(body[i])) { const o = body[i]; o.dead = 1; body.splice(i, 1); }
  for (let i = strands.length - 1; i >= 0; i--) { const s = strands[i]; if (s.on) continue; let any = 0; for (let j = s.n.length - 1; j >= 0; j--) if (hit(s.n[j])) { s.n[j].dead = 1; // split where it is wiped away
      const rest = s.n.splice(j); rest.shift(); any = 1; if (rest.length) strands.push({ ...s, n: rest, calm: 0 }); } if (any) s.calm = 0; if (!s.n.length) strands.splice(i, 1); }
  links = links.filter(k => !k.a.dead && !(k.b && k.b.dead));
  for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; if (hyp(d.x - x, d.y - y) < R) { pad.stain(d.x, d.y, 5 + 5 * Math.sqrt(d.v), d.bl > .4 ? 'blood' : 'clear', .55); gotB += d.v * d.bl; pad.load += d.v * .005; drops.splice(i, 1); } }
  // lift what is already smeared, then leave a little behind if fresh muck was just picked up
  const i = clamp(Math.floor(y / CELL), 0, GY - 1) * GX + clamp(Math.floor(x / CELL), 0, GX - 1), m = mess[i]; const n = l * .105 * eff;
  bFs.add(x, y, R, n * .95, 1, a, n * .85, n * 1.6, rnd() * 9, 0, 0, 0); grid(x, y, R, n * .9, -1);
  if (m > .1) { pad.load += l * m * .0002; if (rnd() < .3) pad.stain(x + rr(-16, 16), y + rr(-16, 16), 7, m > .3 && rnd() < .3 ? 'blood' : 'pus', .13); }
  pad.load += got * .000026 + gotB * .0022; film(x, y, R * .8, 0, 0, 0, .006 * l * .3);
  if (got > .3 || soaked && m > .05) { const g = clamp(got * .004 + (soaked ? .05 : 0), .008, soaked ? .20 : .07); film(x + dx * .4, y + dy * .4, R * .74, g, 0, .10, 0, 1, a, 1.15); }
  pad.load += wipeGlass(x, y, dx, dy, l, eff) * .00003;
  if (gotB > .2) film(x + dx, y + dy, R * .7, 0, clamp(gotB * .10, .05, .24), .2, 0, 1, a, 1.2);
  dirt(); if (pad.load > 1 && !pad.told) { pad.told = 1; say('This pad is soaked and only smears. Tap Pad for a fresh one.'); }
}

/* ------------------------------------------------------------------ tweezers */
/* What will not squeeze out can be gripped and drawn out. It is on an elastic: pull and it stretches, creeps, and slides.
   ten is how close that is to snapping. The wide part of a core holds hardest, the root behind it runs. */
const twz = { on: false, x: 0, y: 0, a: .92, p: 0, show: 0, ox: 0, oy: 0, trav: 0, s: null, i: 0, ten: 0, dx: 0, dy: 1, at: 0 };
function gripAt(p) { // the nearest solid thing to the tips
  let bd = 24 / scale(), g = null; for (const s of strands) if (!s.soft) s.n.forEach((o, i) => { const d = hyp(o.x - p.x, o.y - p.y) - o.r - (s.on ? 5 : 0); if (d < bd) { bd = d; g = { s, i, x: o.x, y: o.y, d }; } });
  for (const b of B) for (const h of b.heads) { const q = h.q[0]; if (!h.ot || !q || q.k !== 'paste' && q.k !== 'core' || h.strand && h.strand.on) continue; const c = poreOf(b, h), d = hyp(c.x - p.x, c.y - p.y) - RH(h) - 6; if (d < bd) { bd = d; g = { b, h, q, x: c.x, y: c.y, d }; } } return g;
}
function seize(p, touch) {
  const L = touch ? 58 / scale() : 0, tip = { x: p.x, y: p.y - L }, a = gripAt(tip), c = touch ? gripAt(p) : null, g = a && c ? a.d < c.d ? a : c : a || c;
  if (!g) { const b = nearSpot(tip, 1.1) || nearSpot(p, 1.1); if (b) { const o = b.heads.find(h => h.ot && h.q.length); if (b.done) say('That one is empty.'); else if (b.pk && b.pk.on) { nudge('fingers'); say('The lump has to be squeezed. Use your fingers.'); } else if (o && o.q[0].k === 'cream') { nudge('fingers'); say('Too runny to grip. Squeeze that out first.'); } else if (b.tough) { nudge('knife'); say('Still sealed. Cut it open first.'); } else { nudge('fingers'); say('Nothing to grip yet. Burst it first.'); } } return false; }
  let s = g.s, i = g.i; Object.assign(twz, { on: true, x: g.x, y: g.y, ox: g.x - p.x, oy: g.y - p.y, L, trav: 0, ten: 0, px: p.x, py: p.y });
  if (!s && g.q.k === 'paste') { s = g.h.strand = newStrand(g.b, g.h, g.q); i = 0; }
  if (!s) { // take hold of the top of the core
    const { b, h, q } = g, seg = 1.35; s = { b, h, n: [], r: 2.4, seg, feed: 0, len: 0, on: true, free: 0, a: Math.PI / 2, w: rnd() * 99, calm: 0, gap: Math.ceil(q.r * 2.4 / seg), drive: 0, core: q }; i = Math.round(q.r * .5 / seg);
    q.m = lerp(.8, 1.3, clamp(q.grip)); q.w = clamp(.55 + .5 * clamp(q.grip) + q.r * .012, .5, 1.25); q.whole = !q.brk; q.end = q.r * 2.9 + q.root; q.pull = q.go = 1; q.s = s; q.u = 0; q.pop = 0; if (!q.L0) q.L0 = h.L; b.ring = undefined;
    for (let j = 0; j <= i + 1; j++) { q.u = j * seg; s.n.push({ x: g.x, y: g.y + j * .1, ox: g.x, oy: g.y, r: coreR(q, q.u), tone: coreTone(q, q.u), wet: .9, seed: rnd(), kx: 0, ky: 0, own: b, st: s }); } q.vis = coreR(q, q.u); strands.push(s); h.strand = s;
  }
  twz.s = s; twz.i = i; s.calm = 0; s.pin = { i, x: twz.x, y: twz.y, str: 1, tight: 0, dx: 0, dy: -1 }; sfx.steel(); feel.press(.6); return true;
}
function drawOut(p) { // the finger moved
  twz.trav += hyp(p.x - twz.px, p.y - twz.py); twz.px = p.x; twz.py = p.y; const k = clamp(twz.trav * scale() / 120); twz.x = clamp(p.x + lerp(twz.ox, 0, k), 14, W - 14); twz.y = clamp(p.y + lerp(twz.oy, -twz.L, k), 14, H - 14);
}
function tug(dt) {
  const s = twz.s, P = s && s.pin; if (!twz.on || !P) { twz.ten = 0; return; } P.x = twz.x; P.y = twz.y; s.calm = 0; if (!s.on || s.h.strand !== s) { twz.ten *= Math.exp(-dt * 14); P.str = 1; P.tight = 0; return; }
  const b = s.b, h = s.h, q = h.q[0], c = poreOf(b, h), core = q && q.k === 'core', n = s.n.length, L = Math.max(0, n - 1 - P.i) * s.seg + s.feed, D = hyp(twz.x - c.x, twz.y - c.y), K = (core ? b.huge ? 60 : 46 : 40) / scale(), t = clamp((D - L) / K, 0, 1), big = clamp(b.R / 70);
  twz.ten = t; if (D > 1) { twz.dx = (twz.x - c.x) / D; twz.dy = (twz.y - c.y) / D; } P.str = clamp(D / Math.max(L, 1), 1, 1.7); P.tight = ss(.86, 1, D / Math.max(L, 1)); h.jit = ss(.45, 1, t) * .7;
  if (!q || !core && q.k !== 'paste') { if (t > .5) { endStrand(h, true); sfx.at(ear(c.x), 1).snapThread(); } return; }
  if (t >= 1) return snapOff(b, h, q, s);
  const wide = core ? 1 - ss(.95, 1.8, q.u / q.r) : 0, v = t < .06 ? 0 : t * (core ? lerp(100, 25, wide) * (1 + .8 * clamp(q.grip)) * (b.huge ? 1.3 : 1) : 105);
  if (t > .12) { sfx.at(ear(twz.x), 1).creak(.5 + .5 * t, t * lerp(.7, 1, wide), big); feel.pull(t); } if (v < .5) return; oozeNow = Math.max(oozeNow, clamp(v / 110)); oozeWet = core ? .9 : .4;
  if (!core) return push(b, h, v / RATE(b), dt, 0);
  s.feed += v * dt; while (s.feed >= s.seg && q.u < q.end) { s.feed -= s.seg; q.u += s.seg; addNode(s, c, coreR(q, q.u), coreTone(q, q.u)); } q.vis = coreR(q, q.u); q.v = 1 - clamp(q.u / q.end); s.len = q.u;
  if (!q.pop && q.u > q.r * 1.25) { // the wide part is through
    q.pop = 1; sfx.at(ear(c.x)).core(q.w); feel.core(q.w); b.hv -= 8 * q.w; b.ring = 0; wave(c.x, c.y, q.w * 1.2); film(c.x, c.y, 15 * q.w, 0, .14, .6, .22); if (!RM) { cam.kick = .05 * q.w; shake = Math.max(shake, 7 * q.w); }
    if (!q.sac) jetOf(h, .5, h.ta + (rnd() < .5 ? Math.PI : 0), 9, .02, 110);
    for (let i = 0; i < 6; i++) { const o = crumb(b, c.x, c.y, lerp(.6, 2.4, rnd() * rnd()), rr(0, .2), rr(60, 170) * q.w); o.wet = 1; o.lump = .2; }
  }
  if (q.u >= q.end) { h.jit = 0; nextPhase(b, h); }
}
function snapOff(b, h, q, s) { // yanked: it parts at the opening
  const c = poreOf(b, h); h.jit = 0; b.hv -= 7; if (!RM) shake = Math.max(shake, 8); feel.snap(); sfx.at(ear(c.x), 1).snapThread(); sfx.at(ear(c.x)).spit(.45); stat.snaps = (stat.snaps || 0) + 1; twz.ten = 0; if (h.gush) h.gush = null;
  if (q.k === 'paste') { endStrand(h, true); say('It snapped. Grab the end again and pull slower.'); return; }
  const f = q.u / q.end; if (q.u < q.r * .9) { slip(b, h, q, s); twz.s = null; for (let i = 0; i < 4; i++) crumb(b, c.x, c.y, rr(1, 2.2), .1, 50); say('It slipped. Grab it again and pull slower.'); return; }
  q.brk = (q.brk || 0) + 1; q.whole = false; if (f > .7) return nextPhase(b, h);
  endStrand(h, true); q.r = Math.max(7, q.r * lerp(.95, .72, f)); q.root *= 1 - f * .8; q.go = q.pull = 0; q.s = null; q.u = 0; q.vis = 0; q.e = .05; q.ve = 0; film(c.x, c.y, 13, 0, .2, .5, .2); say('It snapped. Grab what is left and pull slower.');
}
function slip(b, h, q, s) { strands = strands.filter(o => o !== s); h.strand = null; q.go = q.pull = 0; q.s = null; q.u = 0; q.vis = 0; h.jit = 0; } // back in it goes
function letGo() {
  const s = twz.s; if (!twz.on) return; twz.on = false; twz.s = null; twz.ten = 0; if (!s) return; s.pin = null; s.calm = 0; for (const o of s.n) { o.ox = o.x; o.oy = o.y; } if (!s.on) { sfx.at(ear(twz.x)).splat(6); return; } s.h.jit = 0;
  const q = s.core; if (q && q.pull && q.u < q.r * .9) { slip(s.b, s.h, q, s); sfx.at(ear(s.b.x), 1).suck(.5); feel.slip(); }
}
function drawTweezers() {
  const o = twz.s && twz.s.n[twz.i], g = lerp(8.5, o ? clamp(o.r * .42, 1.2, 4.5) : 1, twz.p), arm = k => { cx.beginPath(); cx.moveTo(-1.5, k * g); cx.lineTo(.5, k * (g + 1.7)); cx.bezierCurveTo(36, k * (g * .6 + 5), 84, k * 17, 136, k * 16.5); cx.bezierCurveTo(192, k * 16, 236, k * 10, 266, k * 7); cx.lineTo(268, 0); cx.lineTo(250, k * 1.5); cx.bezierCurveTo(226, k * 5, 186, k * 9, 136, k * 9.5); cx.bezierCurveTo(84, k * 10, 36, k * (g * .6 + 1), -1.5, k * g); cx.closePath(); };
  const sh = RM ? 0 : ss(.5, 1, twz.ten) * .8, up = 7 * (1 - twz.p) + 2; cx.save(); cx.globalAlpha = twz.show; cx.translate(twz.x + Math.sin(T * 190) * sh, twz.y + Math.sin(T * 157) * sh);
  for (const [k, o] of [[1, .10], [.6, .14]]) { cx.save(); cx.translate(1 + up + 3 * k, 1.5 + up + 4 * k); cx.rotate(twz.a + .04); cx.fillStyle = `rgba(60,16,8,${o})`; for (const q of [-1, 1]) { arm(q); cx.fill(); } cx.restore(); }
  cx.rotate(twz.a); for (const k of [1, -1]) {
    const c = cx.createLinearGradient(0, k * 4, 0, k * 18); c.addColorStop(0, k > 0 ? '#7d8b92' : '#aab7bd'); c.addColorStop(.45, k > 0 ? '#c3ced3' : '#f6fafb'); c.addColorStop(1, k > 0 ? '#8e9ca3' : '#c2cdd2'); cx.fillStyle = c; arm(k); cx.fill(); cx.lineWidth = .8; cx.strokeStyle = '#4d585ecc'; cx.stroke();
    cx.strokeStyle = '#66747bcc'; cx.lineWidth = 1.7; for (let i = 0; i < 9; i++) { cx.beginPath(); cx.moveTo(112 + i * 6, k * 11); cx.lineTo(112 + i * 6, k * 15.200); cx.stroke(); }
  }
  cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 1.3; cx.beginPath(); cx.moveTo(4, -g - 1.2); cx.bezierCurveTo(38, -(g * .6 + 4.2), 84, -16, 136, -15.4); cx.bezierCurveTo(190, -15, 232, -9.4, 260, -6.4); cx.stroke(); cx.restore(); cx.globalAlpha = 1;
}
function drawTension(s) { // white is fine, amber is close, red is about to snap
  const t = twz.ten; if (!guides || !twz.on || t < .04) return; const c = t < .55 ? '255,255,255' : t < .8 ? '255,206,92' : '255,92,70', r = 21 / s; cx.lineWidth = 5.5 / s; cx.strokeStyle = 'rgba(40,10,6,.30)'; cx.beginPath(); cx.arc(twz.x, twz.y, r, 0, TAU); cx.stroke(); cx.lineWidth = 3.6 / s; cx.strokeStyle = `rgba(${c},.95)`; cx.beginPath(); cx.arc(twz.x, twz.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * t); cx.stroke();
}

/* ------------------------------------------------------------------ knife */
/* The blade opens whatever head it is drawn across, along the line you draw. */
const knife = { on: false, x: 0, y: 0, a: .82, p: 0, show: 0, lift: 0, vx: 0, vy: 0, far: 0, hit: 0 };
const deepIn = b => b.type === 'lump' || b.type === 'cyst'; // no head to aim for: cut anywhere across the top
const span = (b, h) => deepIn(b) ? { reach: b.R * .64, most: b.R * .5, least: b.R * .17 } : isMini(b) ? { reach: b.R * .95, most: b.R * .62, least: 1.2 } : { reach: h.r * 1.9, most: h.r * 1.75, least: h.r * .5 };
const halfOf = l => hyp(l.x1 - l.x0, l.y1 - l.y0) / 2;
function cutTo(x, y) {
  const x0 = knife.x, y0 = knife.y, l = hyp(x - x0, y - y0); if (l < .5) return; knife.vx = lerp(knife.vx, x - x0, .4); knife.vy = lerp(knife.vy, y - y0, .4); knife.far += l; const n = Math.ceil(l / 2.5);
  for (let i = 1; i <= n; i++) {
    const X = lerp(x0, x, i / n), Y = lerp(y0, y, i / n); knife.x = X; knife.y = Y;
    for (const b of B) if (!b.done && hyp(b.x - X, b.y - Y) < b.R * 1.4) for (const h of b.heads) {
      if (h.ot || held && held.h === h) continue; const c = poreOf(b, h), q = span(b, h), d = hyp(c.x - X, c.y - Y);
      if (!h.sl) { if (d < q.reach) { h.sl = { x0: X, y0: Y, x1: X, y1: Y }; knife.hit++; b.hv -= 1.2; } continue; }
      h.sl.x1 = X; h.sl.y1 = Y; if (d > q.reach * 1.04 || halfOf(h.sl) >= q.most) endCut(b, h);
    }
  }
  if (B.some(b => b.heads.some(h => h.sl))) { sfx.at(ear(x), 1).slice(l / 8); feel.cut(l / 8); }
}
function endCut(b, h) {
  const l = h.sl, q = span(b, h), half = halfOf(l), c = poreOf(b, h); if (half < q.least) { h.sl = null; return; }
  const mx = (l.x0 + l.x1) / 2 - c.x, my = (l.y0 + l.y1) / 2 - c.y, R = RH(h); h.ta = Math.atan2(l.y1 - l.y0, l.x1 - l.x0); h.L = clamp(half / R, .5, 2.1);
  if (deepIn(b)) { h.x += mx; h.y += my; h.wx = h.wy = 0; } else { const w = hyp(mx, my) / R, k = w > .42 ? .42 / w : 1; h.wx = mx / R * k; h.wy = my / R * k; }
  const x = c.x + mx, y = c.y + my, lo = l.y1 > l.y0 ? 1 : -1; film(x, y, 2, 0, .75, .4, .1, 1, h.ta, half / 2 + 1.5); // a thread of blood along it, and one drop that runs
  drops.push({ id: nid(1), x: x + Math.cos(h.ta) * half * .8 * lo, y: y + Math.sin(h.ta) * half * .8 * lo + 2, v: isMini(b) ? .7 : rr(1.4, 2.4), bl: .95, h: null, b, stay: false, vy: 2, seed: rnd() * 99, trail: 0, t: T }); breach(b, h, 'cut'); if (!isMini(b)) knife.cut = b;
}
const dropCuts = () => { for (const b of B) for (const h of b.heads) h.sl = null; };
function liftKnife() {
  if (!knife.on) return; knife.on = false; for (const b of B) for (const h of b.heads) if (h.sl) endCut(b, h);
  if (knife.far < 5) for (const b of B) if (!b.done) for (const h of b.heads) { // a tap lances a small one, and does nothing to a big one
    const c = poreOf(b, h), a = hand.a0 || .4; if (h.ot || hyp(c.x - knife.x, c.y - knife.y) > span(b, h).reach) continue; if (!isMini(b)) return say('Draw the blade across it.'); const k = b.R * .42; h.sl = { x0: c.x - Math.cos(a) * k, y0: c.y - Math.sin(a) * k, x1: c.x + Math.cos(a) * k, y1: c.y + Math.sin(a) * k }; sfx.at(ear(c.x), 1).slice(1); return endCut(b, h); }
  const c = knife.cut, o = nearSpot(knife, 1.8); if (c && c.heads.every(h => h.ot)) { setTool('fingers'); if (!c.done) { hand.b = c; hand.s = hand.v = 0; hand.gT = T; } } // opened: put the blade down and squeeze
  else if (!knife.hit && o && knife.far < 12) { if (o.heads.every(h => h.ot)) { nudge('fingers'); say(o.done ? 'That one is empty.' : 'It is open. Use your fingers to squeeze it out.'); } else say('Draw the blade across it.'); }
}

/* ------------------------------------------------------------------ loop tool */
function loopTarget() {
  loop.tgt = null; if (!loop.on) return; let bd = 1e9;
  for (const b of B) for (const h of b.heads) { const c = poreOf(b, h), d = hyp(c.x - loop.x, c.y - loop.y), lim = isMini(b) ? 15 : h.r + 9; const use = h.q.length && (h.ot || b.type === 'mini') || b.done; if (use && d < lim && d < bd) { bd = d; loop.tgt = { b, h, acc: Math.exp(-Math.pow(d / 9.5, 2)) }; } }
}

/* ------------------------------------------------------------------ simulation step */
function step(dt) {
  T += dt; oozeNow = 0; gushNow = 0; stepSqueeze(dt);
  if (tool === 'loop') { loop.p += ((loop.on ? 1 : 0) - loop.p) * (1 - Math.exp(-dt * 9)); loopTarget(); } else { loop.on = false; loop.p = loop.p < .001 ? 0 : loop.p * .8; loop.tgt = null; }
  for (const b of B) stepSpot(b, dt);
  tug(dt); for (const s of strands) stepStrand(s, dt); strands = strands.filter(s => s.n.length);
  stepWaves(dt); stepBody(dt); stepDrops(dt); pad.v *= Math.exp(-dt * 9);
}
let lean = 0, leanT = 0;
function advise(dt) { // speak up about technique, sparingly
  const b = hand.b; if (!b || !hand.on || b.done || hand.t < .45 || b.pk && b.pk.on) return; hand.warned -= dt; if (hand.warned > 0) return; const t = technique(b), n = b.heads.find(h => h.q.length);
  let m = '';
  if (b.fat > .82) m = 'Ease off. Let it refill, then go again.';
  else if (t.an < .6) m = 'Pinch across the long side for more pressure.';
  else if (t.de < .55) m = t.wide ? 'A little closer in.' : b.deep ? 'It sits deep. Start your press wider.' : 'Start a little wider.';
  else if (t.ce < .6) m = 'Keep it centred between your fingers.';
  else if (n && !n.ot && n.tn > .72 && !b.tough) m = 'Hold it, it is about to go.';
  if (m) { say(m); hand.warned = 2.6; }
}
function frame(real) {
  if (reel.on) return roll(real); stepWait(real); if (tape) tape.t += real; watch(real);
  if (held) { held.t += real; if (held.t < held.len - .004) { sfx.ooze(0, 0, real); sfx.gush(0, real); feel.frame(); return; } const q = held; held = null; if (B.includes(q.b) && (q.how === 'pocket' || !q.h.ot)) breach(q.b, q.h, q.how, 1); }
  const d = Math.min(real, .05), h = 1 / 100, n = Math.max(1, Math.ceil(d / h)); for (let i = 0; i < n && !held; i++) step(d / n);
  sfx.ooze(gushNow ? 0 : oozeNow, oozeWet, real); sfx.gush(gushNow, real, flowAt); if (!gushNow && (hand.on || loop.on || twz.on && twz.ten < .12)) feel.ooze(oozeNow); if (hand.on && hand.b && hand.s > .2 && !held) feel.idle(hand.b.done ? .06 : .10 + .16 * clamp(hand.s)); if (hand.on && !hand.b.done && feel.mute && (hand.still += real) > 1.1 && (stat.toldS || 0) < 2) { stat.toldS = (stat.toldS || 0) + 1; hand.still = -9; say('Keep your finger moving a little. You will feel it build.'); } feel.frame(); sfx.wipe(pad.on ? pad.v * .5 : 0, ear(pad.x)); advise(real);
  stepGlass(real); shake *= Math.exp(-real * 9); cam.kick *= Math.exp(-real * 9); if (cam.kick < 1e-4) cam.kick = 0; if (lean < 1e-4) lean = 0;
  if (pan.on || Math.abs(cam.vx) + Math.abs(cam.vy) > 2) { if (!pan.on) { cam.tx += cam.vx * real; cam.ty += cam.vy * real; const k = Math.exp(-real * 4.5); cam.vx *= k; cam.vy *= k; } clampCam(); cam.x = cam.tx; cam.y = cam.ty; }
  if (pad.on) edge(real);
  leanT = hand.on ? .55 : leanT - real; const hb = hand.b, hh = hb && leanT > 0 && !RM && !isMini(hb) && !hb.done && (hb.pk && hb.pk.on ? hb.pk : 0) || hb && leanT > 0 && !RM && !isMini(hb) && !hb.done && hb.heads.find(h => !h.ot || h.rt < .11 || h.gush && !h.gush.idle || h.q[0] && h.q[0].k === 'core'); lean += ((hh ? hh.ot && hh.q[0] && hh.q[0].k === 'core' ? .14 + .14 * hh.q[0].grip : (hb.huge ? .11 : .26) * ss(.45, 1, hh.tn) : 0) - lean) * (1 - Math.exp(-real * 4));
  if (hand.on && hb && !RM) shake = Math.max(shake, 1.7 * clamp(hb.R / 60) * Math.max(hb.pk ? hb.pk.jit : 0, ...hb.heads.map(h => h.jit))); // you strain, and the view trembles with you
  const e = 1 - Math.exp(-real * 5.2); cam.x += (cam.tx - cam.x) * e; cam.y += (cam.ty - cam.y) * e; { const z = cam.tz * (1 + cam.kick + lean); cam.z += (z - cam.z) * (1 - Math.exp(-real * 7)); if (Math.abs(z - cam.z) < 1e-4) cam.z = z; } if (Math.abs(cam.tx - cam.x) < .02) cam.x = cam.tx; if (Math.abs(cam.ty - cam.y) < .02) cam.y = cam.ty; // it comes to a full stop, so a still picture is truly still
  for (const b of B) if (b.ring !== undefined && b.ring < 1) b.ring += real * 1.5;
  loop.show += ((tool === 'loop' && loop.on ? 1 : 0) - loop.show) * (1 - Math.exp(-real * 16)); pad.show += ((pad.on ? 1 : 0) - pad.show) * (1 - Math.exp(-real * 16));
  filmT += real; checkT -= real; if (checkT < 0) { checkT = .4; drawGoals(); const q = !hand.on && sites.find(q => !q.told && !leftAt(q).length); if (q) { q.told = 1; if (sites.some(q => leftAt(q).length)) nudge2(); } } mapT -= real; if (mapT < 0) { mapT = .1; drawMap(); }
  if (sayT > 0 && (sayT -= real) <= 0) $('coach').classList.add('off');
  if (T > 20 && sayT <= 0 && !stat.ripeT && !hand.on && B.some(b => b.ripe >= 1 && !b.done)) { stat.ripeT = 1; say('Shiny crops are ripe. Burst a big one nearby to set them off.'); }
  knife.show += ((knife.on ? 1 : 0) - knife.show) * (1 - Math.exp(-real * 16)); knife.p += ((knife.on ? 1 : 0) - knife.p) * (1 - Math.exp(-real * 14)); knife.vx *= Math.exp(-real * 12); knife.vy *= Math.exp(-real * 12);
  twz.show += ((twz.on ? 1 : 0) - twz.show) * (1 - Math.exp(-real * 16)); twz.p += ((twz.on ? 1 : 0) - twz.p) * (1 - Math.exp(-real * 22));
}
let filmT = 0, checkT = 0, sayT = 0;
function edge(dt) { if (!lastPt) return; const m = 58, v = 260 / scale() * dt; let x = 0, y = 0; if (lastPt.x < m) x = -1; if (lastPt.x > vw - m) x = 1; if (lastPt.y < m + 50) y = -1; if (lastPt.y > vh - 150) y = 1; if (x || y) { const a = cam.tx, b = cam.ty; cam.tx += x * v; cam.ty += y * v; clampCam(); cam.x += cam.tx - a; cam.y += cam.ty - b; } }

/* ------------------------------------------------------------------ drawing */
const u4 = n => new Float32Array(n * 4), UF = u4(2), UD = u4(1), UW = u4(2), MB = 16, MH = 18, MT = 320, TS = (4 * MB + 4 * MH) * 4; // what each tile holds: four lines a spot, four a head
const TD = new Float32Array(MT * TS), TI = new Int32Array(TD.buffer), TR = new Int32Array(MT * 8), TK = new Int32Array(MT), VF = new Float32Array(48), VI = new Int32Array(VF.buffer);
let fw = null; // forward skin displacement, so everything on the skin rides with it
function hands() {
  const b = hand.b; UF.fill(0); UD.fill(0); fw = null; if (!b || Math.abs(hand.s) < .003) { return [1, 0, 0, 1]; }
  const s = hand.s, G = grip(b), R = G.R, w = hand.w, cl = w * (1 - .38 * clamp(s, -.5, 1.3)), sg = Math.min(60, Math.max(R * .78, 17) + w * .12), mx = G.x + hand.ox, my = G.y + hand.oy;
  const D = clamp((w - cl) * .42, -sg * .4, sg * .46), dent = Math.max(0, s) * (6 + Math.min(R, 62) * .15);
  for (let i = 0; i < 2; i++) { const g = i ? -1 : 1; UF.set([mx + hand.ax * cl * g, my + hand.ay * cl * g, dent, sg], i * 4); UD.set([-hand.ax * D * g, -hand.ay * D * g], i * 2); }
  const am = clamp(Math.max(0, s) - .05, 0, 1.1) * 1.10 * (isMini(b) ? .8 : b.huge ? .72 : 1); fw = { f: UF, d: UD, k: .20 * am, x: G.x + hand.ox * .5, y: G.y + hand.oy * .5, s: Math.max(R, 17) * 1.05, vx: -hand.ay, vy: hand.ax }; return [hand.ax, hand.ay, am, cl];
}
function D(x, y) { if (!fw) return [0, 0]; let a = 0, b = 0; for (let i = 0; i < 2; i++) { const ex = x - UF[i * 4], ey = y - UF[i * 4 + 1], q = (ex * ex + ey * ey) / (2 * UF[i * 4 + 3] ** 2); if (q > 9) continue; const g = Math.exp(-q); a += UD[i * 2] * g; b += UD[i * 2 + 1] * g; } { const ex = x - fw.x, ey = y - fw.y, q = (ex * ex + ey * ey) / (2 * fw.s * fw.s); if (q < 9) { const k = (ex * fw.vx + ey * fw.vy) * fw.k * Math.exp(-q); a += fw.vx * k; b += fw.vy * k; } } return [a, b]; }
function mapFwd(x, y) { if (!fw) return [x, y]; let d = D(x, y); for (let i = 0; i < 3; i++) d = D(x + d[0], y + d[1]); return [x + d[0], y + d[1]]; }
function build(sx, sy) {
  bP.n = bW.n = 0; const hx = vw / scale() / 2 + 40, hy = vh / scale() / 2 + 40, vis = (x, y) => Math.abs(x - cam.x) < hx && Math.abs(y - cam.y) < hy;
  const put = (x, y, r, h, asp, ang, tn, wet, sd, lump, soft = 0, id = 0) => bP.add(x, y, r, Math.min(h, 24), asp, ang, tn, wet, sd, lump, soft, id); let cid = 16e6;
  for (const s of strands) { let lx, ly, lz, lr, lo = null; for (let i = 0; i < s.n.length; i++) { const o = s.n[i]; if (!vis(o.x, o.y)) { lo = null; continue; }
    const p = mapFwd(o.x, o.y), t = Math.min(1, .72 + i * .10, s.on ? 1 : .62 + (s.n.length - 1 - i) * .12), z = o.z || 0, r = o.r * t * (1 + z * .006), sl = o.sl || 0, x = p[0], y = p[1] - z * .26, one = (x, y, z, r, sd, id) => put(x, y, r * (1 + .26 * sl), r * (s.gap ? 1 : .90) * (1 - .22 * sl), 1, 0, o.tone, o.wet, sd, s.gap ? .30 : .27, z > .05 ? 1 + Math.min(z, 24 - Math.min(r, 20)) : 0, id);
    one(x, y, z, r, o.seed, o.id); if (lo && !s.gap) one((x + lx) / 2, (y + ly) / 2, (z + lz) / 2, (r + lr) / 2, (o.seed + lo.seed) / 2, 11e6 + o.id); lo = o; lx = x; ly = y; lz = z; lr = r; } }
  for (const o of body) { if (!vis(o.x, o.y)) continue; const p = o.air ? [o.x, o.y] : mapFwd(o.x, o.y), k = 1 + o.z * .010; const sf = o.cream ? 1 - clamp(o.puddle || 0) : 0; put(p[0], p[1] - o.z * .32, o.r * k * (1 + .42 * sf), o.r * k * o.flat * (1 + .35 * sf), o.asp, o.ang, o.tone, o.wet, o.seed, o.lump, sf || -(o.tp || 0), o.id); if (o.z > .5) bW.add(p[0] + o.z * .50, p[1] + o.z * .58, o.r * 1.5 + o.z * .06, 0, o.asp, o.ang, 0, 0, o.id, 0, 0, clamp(1.2 - o.z * .008, .3, 1)); }
  for (const k of links) { if (!k.id) k.id = nid(1); const a = mapFwd(k.a.x, k.a.y), pb = k.pore ? poreOf(k.pore.b, k.pore.h) : k.b, b = mapFwd(pb.x, pb.y); if (!vis(a[0], a[1])) continue; const za = (k.a.z || 0) * .32, zb = (pb.z || 0) * .32, l = hyp(a[0] - b[0], a[1] - b[1]), st = clamp(k.len / Math.max(l, k.len), .22, 1), n = Math.min(40, Math.ceil(l / 1.1)); for (let i = 1; i < n; i++) { const t = i / n, m = 4 * t * (1 - t), r = (k.goo ? Math.min(k.a.r, k.b.r) * 1.15 : k.r) * lerp(1, st, .35 + .65 * m), fl = k.goo ? (k.a.flat + k.b.flat) / 2 : 1; put(lerp(a[0], b[0], t), lerp(a[1] - za, b[1] - zb, t) + m * 1.2, r, r * fl, 1, 0, k.tone, k.wet, i * .17, .15, k.goo ? 1 : 0, 2e6 + k.id % 2e5 * 40 + i); } }
  for (const b of B) for (const h of b.heads) { const q = h.ot && h.q[0]; if (!q || q.k !== 'core' || q.go) continue; // firm, pale and wedged between the lips
    const R = coreSee(q), j = h.jit * 1.3, c = mapFwd(b.px + h.x + h.wx * RH(h) + Math.sin(T * 187) * j, b.py + h.y + h.wy * RH(h) + Math.sin(T * 151) * j), ca = Math.cos(h.ta), sa = Math.sin(h.ta), z = R * lerp(.26, .92, q.e), tn = q.sac ? lerp(-1.3, -1.9, ss(0, .5, q.e)) : lerp(-.30, -.95, ss(0, .5, q.e));
    put(c[0], c[1], R * 1.02, z, 1.26, h.ta, tn, .9, h.sd, .10, 0, cid++); put(c[0] + ca * R * .45, c[1] + sa * R * .45, R * .7, z * .72, 1.1, h.ta, tn, .9, h.sd * .7, .10, 1, cid++);
    if (q.e > .28) for (let i = 0; i < q.th; i++) { const a = h.ta + Math.PI / 2 + (i & 1 ? Math.PI : 0) + (i < 2 ? .5 : -.6), d0 = R * .82, d1 = R * lerp(1.15, 1.75, q.e); for (let k = 0; k <= 7; k++) { const t = k / 7, d = lerp(d0, d1, t); put(c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d, lerp(.85, .5, 4 * t * (1 - t)), lerp(z * .7, 1.1, t), 1, 0, -.3, 1, .3, 0, 0, cid++); } } }
  for (const b of B) if (b.type === 'pearl') for (const h of b.heads) if (h.ot && h.q.length) { const e = clamp(h.em), R = h.q[0].r * lerp(.62, .98, e), c = mapFwd(b.px + h.x + h.wx * RH(h), b.py + h.y + h.wy * RH(h)); put(c[0], c[1], R, R * lerp(.34, .95, e), 1, 0, -1.95, .6, h.sd, .03); } // the bead shows in the cut
  for (const b of B) for (const h of b.heads) if (!h.ot && h.weak && h.tn > HUSH) { // a bead wells up at the weak point just before it goes
    const k = ss(HUSH, 1, h.tn), R = h.r * 1.42, p = mapFwd(b.px + h.x + h.wx * R, b.py + h.y + h.wy * R), q = lerp(.4, 2.7, k); put(p[0], p[1], q, q * .8, 1.1, h.ta, .10, 1, h.sd, .05); bW.add(p[0], p[1] + q * .5, q * 2, q * .5, 1, 0, b.deep ? .6 : .03, 0, 0, 0, 0, 0); }
  for (const d of drops) { if (!vis(d.x, d.y)) continue; const p = mapFwd(d.x, d.y), r = d.r * 1.72; bW.add(p[0], p[1], r, d.r, 1, 0, d.bl, 0, d.id, 0, 0, 0); if (!d.stay) bW.add(p[0] - .4, p[1] - d.r * .9, r * .74, d.r * .7, 1, 0, d.bl, 0, d.id + .5, 0, 0, 0); }
}
let filmHot = 0;
function drawFilm() { // true if the film was touched
  const due = filmT > .28 && (filmHot > 0 || over); if (filmT > .28 && !due) filmT = 0; if (bFa.n) filmHot = 40; if (!due && !bFa.n && !bFs.n) return false;
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, tFilm.f); gl.viewport(0, 0, tFilm.w, tFilm.h); const uv = [W / 2, H / 2, 2 / W, 2 / H];
  gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); if (bFs.n) { bFs.draw(PF, uv); bFs.n = 0; }
  if (due) { // wetness dries, irritation calms, and after a while there is none left to fade
    const k = Math.min(3, Math.floor(filmT / .14)); filmHot -= filmT; filmT = 0; gl.useProgram(PC.p); const e = over ? k * 5 / 255 : 0; gl.uniform4f(PC.u.uC, e, e, k * 1.6 / 255, k * 1.01 / 255); gl.colorMask(over, over, true, true); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.colorMask(true, true, true, true);
  }
  gl.blendEquation(gl.FUNC_ADD); if (bFa.n) { bFa.draw(PF, uv); bFa.n = 0; } return true;
}
const NM = 16; let MG = new Int32Array(1), MF = MG, mc = 0, mr = 0; // where on the screen there is muck, in squares, with a fingerprint of it, both summed so any box can be asked about at once
function findMuck(X, Y, s) {
  const c = Math.ceil(vw / NM), r = Math.ceil(vh / NM); if (c !== mc || r !== mr) { mc = c; mr = r; MG = new Int32Array((c + 1) * (r + 1)); MF = new Int32Array(MG.length); } MG.fill(0); MF.fill(0); const w = mc + 1;
  for (const b of [bP, bW]) for (let i = 0, a = b.a, n = b.n * 12; i < n; i += 12) {
    const x = (a[i] - X) * s + vw / 2, y = (a[i + 1] - Y) * s + vh / 2, R = (a[i + 2] * Math.max(1, a[i + 4]) + 9) * s, x0 = Math.max(0, Math.floor((x - R) / NM)), x1 = Math.min(mc - 1, Math.floor((x + R) / NM)), y0 = Math.max(0, Math.floor((y - R) / NM)), y1 = Math.min(mr - 1, Math.floor((y + R) / NM));
    if (x1 < x0 || y1 < y0) continue; const k = mix32(b.i, i, 12, b === bP ? 7 : 11);
    for (let v = y0; v <= y1; v++) for (let u = x0, o = (v + 1) * w + 1; u <= x1; u++) { MG[o + u] = 1; MF[o + u] += k; }
  }
  for (let v = 1; v <= mr; v++) for (let u = 1, o = v * w; u <= mc; u++) { MG[o + u] += MG[o + u - 1] + MG[o - w + u] - MG[o - w + u - 1]; MF[o + u] += MF[o + u - 1] + MF[o - w + u] - MF[o - w + u - 1]; }
}
let epoch = 0, pasteKey = 0, wasFocal = 0, wasGleam = 0;
function globals(u, X, Y, s, ax, fc) {
  gl.uniform2f(u.uView, vw, vh); gl.uniform2f(u.uCam, X, Y); gl.uniform2f(u.uWorld, W, H); gl.uniform2f(u.uTone, tone[0], tone[1]); gl.uniform1f(u.uSc, s); gl.uniform4fv(u.uF, UF); gl.uniform4fv(u.uD, UD); gl.uniform4f(u.uFm, ...FM); gl.uniform4f(u.uAx, ...ax); gl.uniform4f(u.uFc, ...fc);
}
const NONE = [0, 0, 0, 0, 0], q20 = v => Math.round(v * 20) / 20, under = (x, y, q) => q.w < .01 ? NONE : [x + q20(q.x), y + q20(q.y), q20(q.r), q20(q.h), Math.round(q.w * 100) / 100];
function lump(b) { // the pocket shows as a firm swelling of its own once the rest has gone down round it
  const k = b.pk, up = ss(.40, .96, b.drain) * k.full * (1 - .8 * b.cal); if (up < .02) return null; const snap = held && held.b === b && held.how === 'pocket' ? 1 + .22 * held.k : 1, j = RM ? 0 : k.jit * 1.4, x = b.px + k.x + Math.cos(k.a) * k.slide + Math.sin(T * 183) * j, y = b.py + k.y + Math.sin(k.a) * k.slide + Math.sin(T * 157) * j, tg = snap > 1 ? 1 : Math.round(k.tight * 200) / 200;
  return { b: k, x, y, reach: k.R * 3.6 + 12, b0: [x, y, k.R * (1 + .05 * tg), k.H * up * (1 + .32 * tg) * snap * lerp(1, b.hk, .5)], b1: [1.05 * up, tg * up, .30 * up, b.seed * .61 + .2], b2: [Math.cos(k.a), Math.sin(k.a), 1.14, .25 * up], b3: under(x, y, k.pus), heads: [] };
}
function splitting(b, h) { // the frozen instant: a hairline split at full stretch
  const e = ss(0, 1, held.t / held.len), R = h.r * 1.5; if (!h.weak) weaken(b, h);
  return [[b.px + h.x, b.py + h.y, R * 1.06, Math.min(1, h.white * 1.25)], [.45, 0, (1.6 + 5.6 * (1 - h.depth)) * (b.huge ? 2.6 : 1.25), 1], [h.ta, lerp(.50, .92, e), lerp(.07, .20, e), 1], [h.wx, h.wy, .12, h.sd]];
}
function look() { // everything a picture is made of, apart from the sprites
  const ax = hands(); build(); const adds = tape && bFa.n ? bFa.a.slice(0, bFa.n * 12) : null; if (drawFilm()) epoch++; const s = scale(), jt = held ? T + held.t : T, tremor = held ? Math.max(shake, 3.2 * held.k * (1 - held.t / held.len) * !RM) : shake, jx = tremor > .05 ? Math.sin(jt * 210) * tremor / s : 0, jy = tremor > .05 ? Math.sin(jt * 173 + 1) * tremor / s : 0, X = cam.x + jx, Y = cam.y + jy, hx = vw / s / 2, hy = vh / s / 2;
  UW.fill(0); if (!RM) waves.slice(-2).forEach((q, i) => { const a = q.a * Math.pow(1 - q.r / q.far, 1.2); if (a > .01) UW.set([q.x, q.y, q.r, a], i * 4); });
  const grp = hand.b && grip(hand.b), fc = grp ? [grp.x + hand.ox * .5, grp.y + hand.oy * .5, Math.max(grp.R, 17), hand.b.seed] : [0, 0, 0, 0], rp = tool === 'loop' && loop.p > .01 ? [loop.x, loop.y, 8.5, loop.p] : [0, 0, 8.5, 0];
  const seen = [], beatT = Math.floor(T * 30) / 30; // slow things move in small steps, so the skin between can rest
  for (const b of hand.b ? [hand.b, ...B.filter(b => b !== hand.b)] : B) {
    if (Math.abs(b.x - X) > hx + b.reach || Math.abs(b.y - Y) > hy + b.reach) continue;
    let tg = Math.round(b.tight * 200) / 200; const act = hand.b === b ? Math.max(0, hand.s) : 0, dr = b.done ? 1 : b.drain, throb = b.base && !b.done && !RM ? 1 + .035 * (1 - dr) * Math.pow(Math.max(0, Math.sin(beatT * 5.2 + b.seed * 20)), 3) : 1;
    let hh = b.H * lerp(1, b.done ? lerp(.20, -.40, b.hol) : .34, dr) * b.hk * throb * (1 + (.70 * act * (1 - dr) + .46 * tg) * Math.min(1, 19 / b.H)), k = clamp(b.cal * 3);
    const tight = held && held.b === b && held.how !== 'pocket'; if (tight) { hh *= 1 + .20 * held.k; tg = 1; }
    seen.push({ b, x: b.x, y: b.y, reach: b.reach, b0: [b.px, b.py, b.R * (1 + .06 * tg), hh], b1: [b.red * lerp(1, .74, dr) * lerp(1, .34, b.cal) + act * .20 + (b.sore || 0) * .5, tg * (1 - dr * .7), b.purple * lerp(1, .6, dr) * lerp(1, .5, b.cal), b.seed], b2: [Math.cos(b.ang), Math.sin(b.ang), b.asp, b.pale * lerp(1, .3, dr)], b3: under(b.px, b.py, b.pus),
      heads: b.heads.map(h => { if (tight && held.h === h) return splitting(b, h); const j = h.jit * 1.3, q = h.q[0], rp = h.ot ? 0 : Math.round(clamp(b.ripe) ** 2 * 64) / 64; return [
        [b.px + h.x + Math.sin(T * 199) * j, b.py + h.y + Math.sin(T * 163) * j, h.ot ? RH(h) * lerp(1, .72, b.cal) : h.r * (1 + .42 * h.tn + .34 * rp), Math.min(1, h.white * (1 + .5 * rp))],
        [h.open * lerp(1, .42, b.cal) * (h.q.length ? .8 : 1), 0, h.ot ? lerp(6.2, .5, Math.min(1, h.sag * 1.25)) + (q && q.k === 'core' && !q.go ? 6.5 * q.e : 0) : (1.6 + 1.9 * rp + (3.9 + 1.7 * built(h)) * h.tn) * (1 - h.depth * .8) * (1 + .5 * clamp((h.r - 8) / 8)) * (b.huge ? h.main ? 2.6 : 2.2 : 1), h.ot ? (h.q.length ? 1 : 0) : Math.max(h.tn, .55 * rp)],
        [h.ta, h.ot ? h.tl * lerp(1, .50, k) : 0, h.ot ? h.tw * lerp(1, .20, k) : 0, h.weak && !h.depth ? h.ot ? .5 * (1 - h.sag) : ss(.5, .97, h.tn) : 0],
        [h.wx, h.wy, h.ot ? clamp(h.tl * 1.1) * lerp(1, .55, h.sag) * lerp(1, .16, k) : 0, h.cut ? -h.sd - .01 : h.sd]]; }) });
    if (b.pk) { const o = lump(b); if (o) seen.push(o); }
  }
  return { X, Y, x: cam.x, y: cam.y, s, ax, fc, rp, seen, focal, gleam, adds, live: true };
}
function draw() {
  const S = reel.on ? reel.S : look(); if (!S) return; const { X, Y, s, ax, fc, rp, seen, focal } = S, uv = [X, Y, 2 * s / vw, -2 * s / vh], hx = vw / s / 2, hy = vh / s / 2; if (reel.on) soak();
  const fine = focal > .5 ? .5 : 1, qw = Math.min(cv.width, Math.round(vw * quality * fine)), qh = Math.min(cv.height, Math.round(vh * quality * fine)); if (qw !== rw || qh !== rh) { rw = qw; rh = qh; stale = true; } rs = rw / vw; // while the eye is on the glass the skin is out of focus, so it need not be drawn finely
  if (stale) { epoch++; TK.fill(0); } const gw = Math.ceil(rw / 2), gh = Math.ceil(rh / 2);
  VF.set([X, Y, s, rw, rh, tone[0], tone[1], ...ax, ...fc, ...rp]); VF.set(UW, 19); VF.set(UF, 27); VF.set(UD, 35); VI[39] = epoch; const vk = mix32(VI, 0, 40, 7);
  // paste and fluid, only when they or the view have moved
  const pk = mix32(VI, 0, 5, bP.sum(bW.sum(1))) || 1, muck = bP.n + bW.n > 0;
  if (stale || pk !== pasteKey) {
    pasteKey = pk; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0, 0, 0, 0);
    for (const [t, b, p, w, h] of [[tP, bP, PP, rw, rh], [tW, bW, PW, gw, gh]]) if (b.n || t.full) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); b.draw(p, uv); t.full = b.n; }
  }
  gl.disable(gl.BLEND); if (muck) findMuck(X, Y, s);
  // split the screen only where it is crowded, so each pixel looks at a handful of spots, and keep the clean parts apart from the mucky ones
  const slip = 6 + Math.max(hyp(UD[0], UD[1]), hyp(UD[2], UD[3])), kx = 2 * hx / rw, ky = 2 * hy / rh, cu = vw / rw / NM, cv_ = vh / rh / NM, part = Math.max(90, Math.sqrt(vw * vh) / 9); let nt = 0, dirty = 0, area = 0, mf = 0;
  const dirt = (x0, y0, x1, y1) => { const a = Math.floor(x0 * cu), b = Math.min(mc, Math.ceil(x1 * cu)), c = Math.floor((rh - y1) * cv_), d = Math.min(mr, Math.ceil((rh - y0) * cv_)), w = mc + 1, n = MG[d * w + b] - MG[c * w + b] - MG[d * w + a] + MG[c * w + a]; mf = MF[d * w + b] - MF[c * w + b] - MF[d * w + a] + MF[c * w + a] | 0; return n === 0 ? 0 : n < (b - a) * (d - c) ? 1 : 2; };
  const tile = (x0, y0, x1, y1, from) => {
    const l = X - hx + x0 * kx, q = X - hx + x1 * kx, t = Y + hy - y1 * ky, e = Y + hy - y0 * ky, L = from.filter(o => hyp(o.x - clamp(o.x, l, q), o.y - clamp(o.y, t, e)) < o.reach + slip), at = a => hyp(a[0][0] - clamp(a[0][0], l, q), a[0][1] - clamp(a[0][1], t, e)) < a[0][2] * 3.5 + slip; let n = 0, m = 0; for (const o of L) for (const a of o.heads) if (at(a)) m++;
    const w = x1 - x0, h = y1 - y0, size = Math.max(w, h) / rs, much = L.length > MB || m > MH, wet = muck ? dirt(x0, y0, x1, y1) : 0, mine = mf; if (nt < MT - 40 && (size > (much ? 26 : 150) && (much || L.length > 5) || wet === 1 && size > part)) { if (w > h) { const c = (x0 + x1) >> 1; tile(x0, y0, c, y1, L); tile(c, y0, x1, y1, L); } else { const c = (y0 + y1) >> 1; tile(x0, y0, x1, c, L); tile(x0, c, x1, y1, L); } return; }
    if (much) draw.full = (draw.full || 0) + 1; if (nt >= MT) return; const i = nt++, o = i * TS, g = o + 16 * MB; m = 0;
    for (const p of L) { if (n >= MB) break; TD.set(p.b0, o + n * 4); TD.set(p.b1, o + 4 * MB + n * 4); TD.set(p.b2, o + 8 * MB + n * 4); { const [x, y, r, h, w] = p.b3, z = o + 12 * MB + n * 4; TD[z] = x; TD[z + 1] = y; TD[z + 2] = w < .01 ? 0 : Math.round(r * 10) + Math.min(w, .99); TD[z + 3] = h; } n++; for (const a of p.heads) if (m < MH && at(a)) { for (let k = 0; k < 4; k++) TD.set(a[k], g + (k * MH + m) * 4); m++; } }
    let k = Math.imul(vk ^ x0 ^ y0 << 12, 0x01000193) ^ (n | m << 8 | (wet ? 1 : 0) << 16) ^ x1 * 7919 ^ y1 * 104729; for (let j = 0; j < 4; j++) k = mix32(TI, o + 4 * MB * j, n * 4, k); for (let j = 0; j < 4; j++) k = mix32(TI, g + 4 * MH * j, m * 4, k); if (wet) k = Math.imul(k ^ mine, 0x01000193); k = k || 1;
    const j = i * 8; TR[j] = x0; TR[j + 1] = y0; TR[j + 2] = w; TR[j + 3] = h; TR[j + 4] = n; TR[j + 5] = m; TR[j + 6] = wet ? 1 : 0; TR[j + 7] = TK[i] === k ? 0 : 1; TK[i] = k; if (TR[j + 7]) { dirty++; area += w * h; }
  };
  tile(0, 0, rw, rh, seen); draw.tiles = nt; draw.dirty = dirty; draw.part = area / (rw * rh);
  if (dirty) {
    gl.enable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, tG.f); if (dirty === nt) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, gw, gh); gl.useProgram(PS.p); let u = PS.u; globals(u, X, Y, s, ax, fc);
    gl.uniform2f(u.uGo, 1 / gw, 1 / gh); gl.uniform4fv(u.uWv, UW); gl.uniform4f(u.uRing, ...rp); const fx = gw / rw, fy = gh / rh;
    const heads = (o, m) => { if (m) { gl.uniform4fv(u.uH0, TD, o, m * 4); gl.uniform4fv(u.uH1, TD, o + 4 * MH, m * 4); gl.uniform4fv(u.uH2, TD, o + 8 * MH, m * 4); if (u.uH3) gl.uniform4fv(u.uH3, TD, o + 12 * MH, m * 4); } };
    for (let i = 0, j = 0; i < nt; i++, j += 8) if (TR[j + 7]) {
      const o = i * TS, n = TR[j + 4], m = TR[j + 5]; gl.uniform1i(u.uN, n); gl.uniform1i(u.uHn, m); if (n) { gl.uniform4fv(u.uB0, TD, o, n * 4); gl.uniform4fv(u.uB1, TD, o + 4 * MB, n * 4); gl.uniform4fv(u.uB2, TD, o + 8 * MB, n * 4); gl.uniform4fv(u.uB3, TD, o + 12 * MB, n * 4); } heads(o + 16 * MB, m);
      const a = Math.floor(TR[j] * fx), b = Math.floor(TR[j + 1] * fy); gl.scissor(a, b, Math.ceil((TR[j] + TR[j + 2]) * fx) - a, Math.ceil((TR[j + 1] + TR[j + 3]) * fy) - b); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (muck) {
      let on = false; u = PX.u; for (let i = 0, j = 0; i < nt; i++, j += 8) if (TR[j + 7] && TR[j + 6]) {
        if (!on) { on = true; gl.bindFramebuffer(gl.FRAMEBUFFER, tD.f); gl.useProgram(PX.p); gl.uniform2f(u.uGo, 1 / gw, 1 / gh); gl.uniform2f(u.uView, vw, vh); gl.uniform2f(u.uKP, rw / tP.w, rh / tP.h); gl.uniform1f(u.uSc, s); }
        const a = Math.floor(TR[j] * fx), b = Math.floor(TR[j + 1] * fy); gl.scissor(a, b, Math.ceil((TR[j] + TR[j + 2]) * fx) - a, Math.ceil((TR[j + 1] + TR[j + 3]) * fy) - b); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, tS.f); if (dirty === nt) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); gl.viewport(0, 0, rw, rh);
    for (let v = 0; v < 2; v++) {
      let on = false; for (let i = 0, j = 0; i < nt; i++, j += 8) if (TR[j + 7] && TR[j + 6] === v) {
        if (!on) { on = true; gl.useProgram(PM[v].p); u = PM[v].u; globals(u, X, Y, s, ax, fc); gl.uniform1f(u.uT, T % 10); gl.uniform2f(u.uOne, 1 / rw, 1 / rh); gl.uniform2f(u.uKP, rw / tP.w, rh / tP.h); gl.uniform2f(u.uKW, gw / tW.w, gh / tW.h); gl.uniform2f(u.uKG, gw / tG.w, gh / tG.h); gl.uniform2f(u.uKE, (gw - .5) / tG.w, (gh - .5) / tG.h); }
        const m = TR[j + 5]; gl.uniform1i(u.uHn, m); heads(i * TS + 16 * MB, m); gl.scissor(TR[j], TR[j + 1], TR[j + 2], TR[j + 3]); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    gl.disable(gl.SCISSOR_TEST);
  }
  present(dirty > 0 || stale || dev, S); if (S.live) { overlay(X, Y, s); if (tape) keepFrame(S); } stale = false;
}
/* Muck on the mirror is lit once and kept. Only the squares where something has landed, run or been wiped are done again. */
const GC = 8, GR = 16, GN = GC * GR, GK = new Int32Array(GN), GH = new Int32Array(GN), GM = new Uint8Array(GR), GD = new Uint8Array(GR); // the last fingerprint of each square, the new one, which have muck, which need doing
function runs(M, inv, f) { // boxes of squares that are set: along each row, joining rows that match
  const all = (1 << GC) - 1; for (let y = 0; y < GR;) {
    const m = M[y]; let y1 = y + 1; while (y1 < GR && M[y1] === m) y1++; const bits = inv ? ~m & all : m;
    for (let x = 0; x < GC;) { if (!(bits >> x & 1)) { x++; continue; } let x1 = x + 1; while (x1 < GC && bits >> x1 & 1) x1++; f(x, y, x1, y1); x = x1; } y = y1;
  }
}
const boxed = (w, h) => (x, y, x1, y1) => { const a = Math.floor(x * w / GC), c = h - Math.floor(y1 * h / GR); gl.scissor(a, c, Math.floor(x1 * w / GC) - a, h - Math.floor(y * h / GR) - c); gl.drawArrays(gl.TRIANGLES, 0, 3); };
function drawMirror(mw, mh) { // true if any of it changed
  GH.fill(0); const I = bG.i;
  for (let i = 0, a = bG.a, n = bG.n * 12; i < n; i += 12) {
    const R = a[i + 2] * Math.max(1, a[i + 4]) + 12, x0 = Math.max(0, Math.floor((a[i] - R) / vw * GC)), x1 = Math.min(GC - 1, Math.floor((a[i] + R) / vw * GC)), y0 = Math.max(0, Math.floor((a[i + 1] - R) / vh * GR)), y1 = Math.min(GR - 1, Math.floor((a[i + 1] + R) / vh * GR)); if (x1 < x0 || y1 < y0) continue; const k = mix32(I, i, 12, 7) | 1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) GH[y * GC + x] = Math.imul(GH[y * GC + x] ^ k, 0x01000193) || 1;
  }
  let x0 = GC, x1 = 0, y0 = GR, y1 = 0; for (let y = 0; y < GR; y++) { let m = 0, d = 0; for (let x = 0; x < GC; x++) { const i = y * GC + x; if (GH[i]) m |= 1 << x; if (GH[i] !== GK[i] || stale && GH[i]) { GK[i] = GH[i]; if (GH[i]) { d |= 1 << x; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } else drawMirror.gone = true; } } GM[y] = m; GD[y] = d; }
  if (x1 <= x0) { const g = drawMirror.gone; drawMirror.gone = false; return g; }
  drawMirror.gone = false; gl.enable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, tM.f); gl.viewport(0, 0, mw, mh);
  { const a = Math.max(0, Math.floor(x0 * mw / GC) - 14 * mw / vw | 0), b = Math.min(mw, Math.ceil(x1 * mw / GC + 14 * mw / vw)), c = Math.max(0, mh - Math.floor(y1 * mh / GR) - 14 * mw / vw | 0), d = Math.min(mh, Math.ceil(mh - Math.floor(y0 * mh / GR) + 14 * mw / vw)); gl.scissor(a, c, b - a, d - c); } // a little over, for the lit layer looks at what is beside it
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); bG.draw(PP, [vw / 2, vh / 2, 2 / vw, -2 / vh]); gl.disable(gl.BLEND);
  const u = PL.u; gl.bindFramebuffer(gl.FRAMEBUFFER, tL.f); gl.useProgram(PL.p); gl.uniform2f(u.uView, vw, vh); gl.uniform2f(u.uKM, mw / tM.w, mh / tM.h); gl.uniform2f(u.uSt, 1 / mw, 1 / mh); gl.uniform1f(u.uPx, mw / vw); runs(GD, 0, boxed(mw, mh)); gl.disable(gl.SCISSOR_TEST); return true;
}
/* ------------------------------------------------------------------ replay */
/* While a massive one goes off, everything each picture was drawn from is kept: where every blob, spot and finger was, what was
   heard and what was felt. A replay draws those again at a quarter of the speed, filling in between, and touches nothing in the game. */
const SLOW = .25, LEAD = .2, REST = 1.15; // how slow, how much of the build-up is kept, how much comes after
let tape = null, lastTape = null, topTape = null, fresh = 0, offerT = 0;
const reel = { on: false, tape: null, S: null, t: 0, r: 0, i: -1, e: 0, k: -1, P: null, W: null, G: null, down: -1e9, back: null, then: null }, bRe = new Batch(1400);
for (const [o, L, touch] of [[sfx, ['give', 'rip', 'part', 'pop', 'quake', 'spit', 'smack', 'splat', 'core', 'suck', 'fly', 'slosh'], 0], [feel, ['give', 'pop'], 1]]) for (const n of L) { const f = o[n]; o[n] = (...a) => { if (tape && !reel.on) tape.ev.push([tape.seen, touch, n, a, sfx.where, sfx.close]); return f(...a); }; }
function copyFilm(a, b, r) { // r: which part of a, in pixels
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.f); gl.blitFramebuffer(...(r || [0, 0, a.w, a.h]), 0, 0, b.w, b.h, gl.COLOR_BUFFER_BIT, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
function startTape(b, h, q = h) { // q: what is building up, the head or a pocket behind it
  const s = scale(), hx = vw / s * .6, hy = vh / s * .6, x0 = clamp(cam.x - hx, 0, W - 2), x1 = clamp(cam.x + hx, x0 + 2, W), y0 = clamp(cam.y - hy, 0, H - 2), y1 = clamp(cam.y + hy, y0 + 2, H), slot = topTape && topTape.slot === 0 ? 1 : 0;
  lastTape = null; fresh = 0; offer(0); tape = { b, h, q, pw: 0, x: b.x + h.x, y: b.y + h.y, slot, box: [x0, y0, x1 - x0, y1 - y0], t: 0, seen: 0, at: null, len: 0, F: [], ev: [], adds: [] }; copyFilm(tFilm, FS3[slot], [x0, y0, x1, y1].map(v => Math.round(v * FS)));
}
function keepFrame(S) {
  const L = tape, F = L.F, q = F[F.length - 1]; if (S.adds) L.adds.push([L.t, S.adds]); if (q && L.t - q.t < .012) return; const gk = bG.sum(3), cut = b => b.a.slice(0, b.n * 12);
  F.push({ t: L.t, x: S.x, y: S.y, s: S.s, ax: S.ax, fc: S.fc, rp: S.rp, seen: S.seen, focal: S.focal, gleam: S.gleam, uf: UF.slice(), ud: UD.slice(), uw: UW.slice(), P: cut(bP), W: cut(bW), G: q && q.gk === gk ? q.G : cut(bG), gk, gush: gushNow, fa: flowAt }); L.seen = L.t;
  if (L.at === null) while (F.length > 2 && F[1].t < L.t - LEAD) F.shift();
}
function watch(real) {
  if (!tape && hand.on && hand.b && hand.b.huge) { const b = hand.b, h = b.heads.find(h => h.main), q = b.pk && b.pk.on ? b.pk : h.ot ? null : h; if (q && q.tn > .88) startTape(b, h, q); }
  else if (tape && tape.at === null) { if (!hand.on || hand.b !== tape.b || tape.q === tape.h && tape.h.ot || tape.q.tn < .8) tape = null; }
  else if (tape && tape.t > tape.at + tape.len + REST) { const L = tape; tape = null; if (L.F.length > 8) { lastTape = L; fresh = 1; if (!topTape || L.pw >= topTape.pw) topTape = L; } }
  if (fresh && !pts.size) { fresh = 0; offer(7); } else if (offerT > 0 && (offerT -= real) <= 0) offer(0);
}
function offer(t) { offerT = t; $('again').hidden = !(t > 0); }
function endTapes() { if (reel.on) { reel.then = null; stopReel(); } tape = lastTape = topTape = null; fresh = 0; offer(0); }
function playTape(L) {
  if (!L || reel.on) return; sfx.start(); wait = null; pts.clear(); release(); letGo(); pan.on = loop.on = pad.on = knife.on = false; dropCuts(); tape = null; const R = reel, t = L.F[0].t, [x, y, w, h] = L.box;
  Object.assign(R, { on: true, tape: L, S: null, t, r: 0, i: -1, e: L.ev.findIndex(q => q[0] >= t), k: -1, down: -1e9, back: document.activeElement, then: null }); if (R.e < 0) R.e = L.ev.length;
  FM = [-x / w, -y / h, 1 / w, 1 / h]; bind('tFilm', FS3[2].t); stale = true; sfx.slow(1); sfx.ooze(0, 0, 0); sfx.wipe(0); ov.style.visibility = 'hidden'; drawn = false; document.body.classList.add('reel'); $('reel').hidden = false; $('reelT').textContent = feel.mode === 'ios' && feel.on ? 'Slow motion. Slide a finger to feel it.' : 'Slow motion'; $('reelX').focus({ preventScroll: true });
}
function stopReel() {
  const R = reel; if (!R.on) return; R.on = false; const own = R.tape === lastTape && $('end').hidden; R.tape = R.S = R.P = R.W = R.G = null; FM = [0, 0, 1 / W, 1 / H]; bind('tFilm', tFilm.t); GK.fill(0); stale = true; sfx.slow(0); sfx.gush(0, 0); document.body.classList.remove('reel'); $('reel').hidden = true;
  offer(own ? 7 : 0); if (R.back && R.back.isConnected) R.back.focus({ preventScroll: true }); R.back = null; const f = R.then; R.then = null; if (f) f();
}
function pairUp(a, b, k) { // for each blob in the later picture, where it was in the earlier one. k: where its name is kept
  const M = new Map(), at = new Int32Array(b.length / 12).fill(-1); for (let i = 0; i < a.length; i += 12) if (a[i + k]) M.set(a[i + k], i);
  for (let i = 0; i < b.length; i += 12) { const j = M.get(b[i + k]); if (j !== undefined) { at[i / 12] = j; M.delete(b[i + k]); } } return { at, gone: [...M.values()] };
}
const EASY = [0, 1, 2, 3, 4, 6, 7, 9, 10];
function between(q, a, b, m, k, u, from) { // from: new blobs come out of there
  const o = q.a; let n = 0;
  for (let i = 0; i < b.length && n < q.max; i += 12) {
    const j = m.at[i / 12], p = n++ * 12; for (let c = 0; c < 12; c++) o[p + c] = b[i + c];
    if (j >= 0) { if (Math.abs(a[j] - b[i]) + Math.abs(a[j + 1] - b[i + 1]) > 240) continue; for (const c of EASY) o[p + c] = lerp(a[j + c], b[i + c], u); if (Math.abs(a[j + 5] - b[i + 5]) < 1) o[p + 5] = lerp(a[j + 5], b[i + 5], u); if (k !== 11) o[p + 11] = lerp(a[j + 11], b[i + 11], u); }
    else if (b[i + k]) { if (from && hyp(b[i] - from.x, b[i + 1] - from.y) < 130) { o[p] = lerp(from.x, b[i], u); o[p + 1] = lerp(from.y, b[i + 1], u); } o[p + 2] = b[i + 2] * lerp(.35, 1, u); o[p + 3] = b[i + 3] * lerp(.35, 1, u); }
  }
  for (const i of m.gone) { if (n >= q.max) break; const p = n++ * 12; for (let c = 0; c < 12; c++) o[p + c] = a[i + c]; o[p + 2] *= lerp(1, .5, u); o[p + 3] *= lerp(1, .5, u); } q.n = n;
}
function roll(real) {
  const R = reel, L = R.tape, F = L.F; R.r += real; R.t += real * SLOW; if (R.t >= F[F.length - 1].t) return stopReel();
  for (; R.e < L.ev.length && L.ev[R.e][0] <= R.t; R.e++) { const [, touch, n, a, x, c] = L.ev[R.e]; if (touch) feel[n](...a); else if (n === 'spit') feel.spit(a[0], () => sfx.at(x, c).spit(a[0])); else sfx.at(x, c)[n](...a); }
  let i = Math.max(0, R.i); while (F[i + 1].t <= R.t) i++; const a = F[i], b = F[i + 1], u = clamp((R.t - a.t) / (b.t - a.t)), mix = (p, q) => p.map((v, i) => lerp(v, q[i], u));
  if (i !== R.i) { R.i = i; R.P = pairUp(a.P, b.P, 11); R.W = pairUp(a.W, b.W, 8); R.G = pairUp(a.G, b.G, 11); }
  between(bP, a.P, b.P, R.P, 11, u, L); between(bW, a.W, b.W, R.W, 8, u, L); between(bG, a.G, b.G, R.G, 11, u);
  for (let k = 0; k < 8; k += 4) { const same = a.uw[k] === b.uw[k] && a.uw[k + 1] === b.uw[k + 1]; for (let c = 0; c < 4; c++) { UW[k + c] = same ? lerp(a.uw[k + c], b.uw[k + c], u) : b.uw[k + c]; UF[k + c] = a.uf[3] && b.uf[3] ? lerp(a.uf[k + c], b.uf[k + c], u) : b.uf[k + c]; } } for (let c = 0; c < 4; c++) UD[c] = a.uf[3] && b.uf[3] ? lerp(a.ud[c], b.ud[c], u) : b.ud[c];
  const seen = b.seen.map(o => { const p = a.seen.find(q => q.b === o.b); if (!p || p.heads.length !== o.heads.length) return o; return { x: o.x, y: o.y, reach: o.reach, b0: mix(p.b0, o.b0), b1: mix(p.b1, o.b1), b2: o.b2, b3: p.b3[4] && o.b3[4] ? mix(p.b3, o.b3) : o.b3, heads: o.heads.map((h, i) => { const g = p.heads[i]; return [mix(g[0], h[0]), mix(g[1], h[1]), Math.abs(g[2][0] - h[2][0]) > 1 ? h[2] : mix(g[2], h[2]), [lerp(g[3][0], h[3][0], u), lerp(g[3][1], h[3][1], u), lerp(g[3][2], h[3][2], u), h[3][3]]]; }) }; });
  // a slow push in on the opening, which stays where it was on the screen so that what hits the mirror still lines up
  const s0 = lerp(a.s, b.s, u), s = s0 * (RM ? 1 : 1 + .3 * ss(0, 1.2, R.r)); R.S = { X: L.x - (L.x - lerp(a.x, b.x, u)) * s0 / s, Y: L.y - (L.y - lerp(a.y, b.y, u)) * s0 / s, s, ax: a.uf[3] && b.uf[3] ? mix(a.ax, b.ax) : b.ax, fc: b.fc, rp: b.rp, seen, focal: .35 * lerp(a.focal, b.focal, u), gleam: lerp(a.gleam, b.gleam, u), live: false };
  sfx.gush(lerp(a.gush, b.gush, u), real, lerp(a.fa, b.fa, u)); feel.frame();
}
function soak() { // what had soaked into the skin by now
  const R = reel, L = R.tape, q = FS3[2], [x, y, w, h] = L.box; if (R.k < 0) { copyFilm(FS3[L.slot], q); R.k = 0; epoch++; } bRe.n = 0;
  for (; R.k < L.adds.length && L.adds[R.k][0] <= R.t; R.k++) { const a = L.adds[R.k][1], n = Math.min(a.length / 12, bRe.max - bRe.n); if (n > 0) { bRe.a.set(a.subarray(0, n * 12), bRe.n * 12); bRe.n += n; } }
  if (!bRe.n) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.viewport(0, 0, q.w, q.h); bRe.draw(PF, [x + w / 2, y + h / 2, 2 / w, 2 / h]); gl.disable(gl.BLEND); epoch++;
}
/* To the screen: scaled up if need be, thrown out of focus behind a fresh hit, and the mirror over it. */
let mirrorW = 0, hadGlass = false;
function present(fresh, { live, focal, gleam }) {
  if (live) buildGlass(); const some = live ? glass.length + shots.length > 0 : bG.n > 0, shine = RM || gleam < .02 ? 0 : gleam, mw = Math.min(cv.width, Math.round(vw * quality)), mh = Math.min(cv.height, Math.round(vh * quality)); if (mw !== mirrorW) { mirrorW = mw; GK.fill(0); }
  if (some) { if (drawMirror(mw, mh)) fresh = true; } else if (hadGlass) { GK.fill(0); GM.fill(0); fresh = true; } hadGlass = some;
  if (!fresh && !shine && !wasGleam && focal === wasFocal) return; wasGleam = shine; wasFocal = focal; // nothing has changed, so what is on the screen can stay
  if (focal > 0) { const u = PH.u; gl.bindFramebuffer(gl.FRAMEBUFFER, tB.f); gl.viewport(0, 0, tB.w, tB.h); gl.useProgram(PH.p); gl.uniform2f(u.uOne, 1 / tB.w, 1 / tB.h); gl.uniform2f(u.uKS, rw / tS.w, rh / tS.h); gl.uniform2f(u.uE, 1 / tS.w, 1 / tS.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.enable(gl.SCISSOR_TEST); const box = boxed(cv.width, cv.height);
  for (let v = 0; v < 2; v++) {
    const u = PG[v].u; gl.useProgram(PG[v].p); gl.uniform2f(u.uRes, cv.width, cv.height); gl.uniform2f(u.uView, vw, vh); gl.uniform2f(u.uKS, rw / tS.w, rh / tS.h); gl.uniform2f(u.uE, 1 / tS.w, 1 / tS.h); gl.uniform2f(u.uKM, mw / tL.w, mh / tL.h); gl.uniform2f(u.uEM, 1 / tL.w, 1 / tL.h); gl.uniform2f(u.uKB, 1, 1); gl.uniform2f(u.uEB, 1 / tB.w, 1 / tB.h);
    gl.uniform1f(u.uFocal, focal); gl.uniform1f(u.uSharp, focal > .5 ? 0 : clamp((cv.width / rw - 1) * .45, 0, .2)); runs(GM, !v, box);
  }
  gl.disable(gl.SCISSOR_TEST); if (shine) { const u = PZ.u; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(PZ.p); gl.uniform2f(u.uRes, cv.width, cv.height); gl.uniform2f(u.uView, vw, vh); gl.uniform1f(u.uGleam, shine); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); } // a glint runs across the glass
}
function warm() { // a phone finishes building each shader the first time it draws, so do that now and not in the middle of a burst
  gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1); gl.blendFunc(gl.ONE, gl.ONE); gl.blendEquation(gl.FUNC_ADD);
  for (const [t, p] of [[tG, PS], [tD, PX], [tS, PM[0]], [tS, PM[1]], [tL, PL], [tB, PH], [null, PG[0]], [null, PG[1]]]) { gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, t && t.f); gl.useProgram(p.p); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.enable(gl.BLEND); gl.useProgram(PZ.p); gl.drawArrays(gl.TRIANGLES, 0, 3); for (const [t, b, p] of [[tP, bP, PP], [tM, bG, PP], [tW, bW, PW]]) { b.n = 0; b.add(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); b.draw(p, [0, 0, 1, 1]); b.n = 0; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, tFilm.f); for (const e of [gl.FUNC_REVERSE_SUBTRACT, gl.FUNC_ADD]) { gl.blendEquation(e); bFa.add(0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0); bFa.draw(PF, [0, 0, 1, 1]); bFa.n = 0; }
  gl.useProgram(PC.p); gl.uniform4f(PC.u.uC, 0, 0, 0, 0); gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); for (const m of [true, false]) { gl.colorMask(m, m, true, true); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.colorMask(true, true, true, true); gl.blendEquation(gl.FUNC_ADD);
  gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); stale = true;
}
/* Sixty frames a second comes first. When frames run late the skin is drawn a little less finely straight away. When there has
   been time to spare it is drawn finer again, and a step that proves too much is not tried again for a while. */
const BEAT = 1000 / 60, gear = { n: 0, late: 0, sum: 0, spare: 0, wait: 5, rose: 99, beat: BEAT, from: 0, was: 0, quick: 0 };
function pace(ms) {
  const g = gear; if (ms > 250) { g.n = g.late = g.sum = 0; return; } g.rose += ms / 1000; if (++g.n <= 0) return; g.sum += ms; if (ms > g.beat * 1.3) g.late++; // the first few after a change belong to the old setting
  if (g.beat > BEAT) { g.quick = ms < g.beat * .75 ? g.quick + 1 : 0; if (g.quick > 15) { g.beat = BEAT; g.quick = 0; } }
  if (g.late >= 5) {
    const mean = g.sum / g.n; if (g.rose < 3) g.wait = Math.min(60, g.wait * 2); if (!g.from) { g.from = quality; g.was = mean; }
    if (quality > .9) quality = Math.max(.9, quality * .85); else if (g.was && mean > g.was * .88) { quality = g.from; g.beat = Math.max(BEAT, mean); g.from = 0; } // drawing less made no odds: something else sets the pace, such as low power mode, so keep it sharp
    g.n = -3; g.late = g.sum = g.spare = 0; store.set('sharp', quality); return;
  }
  if (g.n >= 20) { if (g.late < 2 && draw.part > .6) { g.spare += g.sum / 1000; if (g.spare > 1) g.from = 0; } g.n = g.late = g.sum = 0; }
  if (g.spare > g.wait && quality < dpr) { quality = Math.min(dpr, quality * 1.1); g.spare = g.rose = 0; store.set('sharp', quality); }
}
let drawn = true;
function overlay(X, Y, s) {
  const lump = guides && B.find(b => b.pk && b.pk.on && !b.pk.held && b.pk.t > (stat.pockets ? 4 : .8)), busy = lump || wait || guides && hand.b && hand.on && hand.s > .05 || knife.show > .01 || twz.show > .01 || loop.show > .01 || pad.show > .01 || B.some(o => o.ring !== undefined && o.ring < 1 || o.heads.some(h => h.sl)); if (!busy && !drawn) return; if (busy !== drawn) ov.style.visibility = busy ? '' : 'hidden'; drawn = busy;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, vw, vh); cx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (vw / 2 - X * s), dpr * (vh / 2 - Y * s)); cx.lineCap = 'round'; cx.lineJoin = 'round';
  // where the fingertips bear down
  const b = hand.b; if (guides && b && hand.on && hand.s > .05 && !isMini(b)) { const q = technique(b).q, c = q > .72 ? '255,255,255' : '255,236,190'; for (let i = 0; i < 2; i++) { const g = i ? -1 : 1, r = UF[3] * .74, a = Math.atan2(-hand.ay * g, -hand.ax * g); cx.strokeStyle = `rgba(${c},${(.10 + .22 * q) * clamp(hand.s * 1.5)})`; cx.lineWidth = (1.2 + 1.2 * q) / s; cx.beginPath(); cx.arc(UF[i * 4], UF[i * 4 + 1], r, a - .75, a + .75); cx.stroke(); } }
  if (wait && wait.t > .03) { const b = wait.b, u = clamp(wait.t / wait.need), G = b.huge ? { x: wait.wx, y: wait.wy, R: 40 } : b; cx.strokeStyle = `rgba(255,255,255,${.75 * u})`; cx.lineWidth = 2.4 / s; cx.beginPath(); cx.arc(G.x, G.y, Math.max(G.R, 14) * lerp(1.9, 1.35, u), 0, TAU); cx.stroke(); } // the grip closing in
  if (lump) { const k = lump.pk, a = k.a, u = RM ? .5 : .5 - .5 * Math.cos((k.t - .8) * 4.4), d = k.R * (1.75 - .32 * u); cx.strokeStyle = `rgba(255,255,255,${.25 + .5 * u})`; cx.lineWidth = 2.6 / s; cx.beginPath(); cx.arc(lump.x + k.x + Math.cos(a) * (d + 15), lump.y + k.y + Math.sin(a) * (d + 15), 15, a + Math.PI - .95, a + Math.PI + .95); cx.stroke(); } // where a fingertip should go
  for (const o of B) if (o.ring !== undefined && o.ring < 1) { const t = o.ring; cx.strokeStyle = `rgba(255,255,255,${.55 * (1 - t) * (1 - t)})`; cx.lineWidth = 3.2 * (1 - t) + .3; cx.beginPath(); cx.arc(o.x, o.y, o.R * (1 + 1.5 * (1 - Math.pow(1 - t, 3))), 0, TAU); cx.stroke(); }
  for (const b of B) for (const h of b.heads) if (h.sl) { const l = h.sl; for (const [w, c] of [[4.4, 'rgba(255,236,214,.35)'], [2.6, 'rgba(150,22,18,.75)'], [1.1, 'rgba(60,2,4,.9)']]) { cx.strokeStyle = c; cx.lineWidth = w; cx.beginPath(); cx.moveTo(l.x0, l.y0); cx.lineTo(l.x1, l.y1); cx.stroke(); } } // the line of the cut
  if (knife.show > .01) drawKnife(); if (twz.show > .01) { drawTweezers(); drawTension(s); }
  if (loop.show > .01) { cx.globalAlpha = loop.show; const ln = 210, a = loop.a, dx = Math.cos(a), dy = Math.sin(a), r = 9.5, lift = 5 * (1 - loop.p) + 1.5; const P = (ox, oy, w, c) => { cx.strokeStyle = c; cx.lineWidth = w; cx.beginPath(); cx.ellipse(loop.x + ox, loop.y + oy, r, r * .94, a, 0, TAU); cx.stroke(); cx.beginPath(); cx.moveTo(loop.x + dx * r + ox, loop.y + dy * r + oy); cx.lineTo(loop.x + dx * ln + ox * 5, loop.y + dy * ln + oy * 5); cx.stroke(); }; P(lift * .8, lift, 4.6, 'rgba(60,16,8,.10)'); P(lift * .8, lift, 2.8, 'rgba(60,16,8,.18)'); P(0, 0, 3.2, '#4d585e'); P(-.2, -.2, 2.3, '#94a2a9'); P(-.55, -.6, .9, '#f4f9fb'); cx.lineWidth = 7; cx.strokeStyle = '#6d7b82'; cx.beginPath(); cx.moveTo(loop.x + dx * 74, loop.y + dy * 74); cx.lineTo(loop.x + dx * ln, loop.y + dy * ln); cx.stroke(); cx.lineWidth = 2; cx.strokeStyle = 'rgba(255,255,255,.7)'; cx.beginPath(); cx.moveTo(loop.x + dx * 76 - 1.6, loop.y + dy * 76 - 1.6); cx.lineTo(loop.x + dx * ln - 1.6, loop.y + dy * ln - 1.6); cx.stroke(); cx.globalAlpha = 1; }
  if (pad.show > .01) { const R = pad.R * 1.10; cx.globalAlpha = pad.show; for (const [k, o] of [[1.10, .07], [1.05, .10], [1, .12]]) { cx.fillStyle = `rgba(60,16,8,${o})`; cx.beginPath(); cx.arc(pad.x + 3.2, pad.y + 4.4, pad.R * k, 0, TAU); cx.fill(); } cx.save(); cx.translate(pad.x, pad.y); cx.rotate(pad.a); cx.drawImage(pad.c, -R, -R, R * 2, R * 2); cx.globalCompositeOperation = 'multiply'; cx.drawImage(pad.st, -R, -R, R * 2, R * 2); cx.restore(); cx.globalAlpha = 1; }
}

/* ------------------------------------------------------------------ input */
const pts = new Map(), pan = { on: false, x: 0, y: 0, t: 0 }; let lastPt = null, guides = store.get('guides', true);
// the spot you mean: the one whose edge is closest for its size, and the one already in hand if it is still full
function drawKnife() {
  const body = d => { cx.beginPath(); cx.moveTo(0, 0); cx.bezierCurveTo(5, -8, 17, -11.5, 31, -11.5); cx.lineTo(62, -10); cx.lineTo(62, 6); cx.lineTo(33, 5); if (!d) { cx.closePath(); return; } cx.lineTo(0, 0); cx.moveTo(62, -12.5); cx.lineTo(84, -10); cx.lineTo(262, -11); cx.arc(262, 0, 11, -Math.PI / 2, Math.PI / 2); cx.lineTo(84, 10); cx.lineTo(62, 9); cx.closePath(); };
  const a = knife.a + clamp(knife.vx * .02 - knife.vy * .012, -.16, .16), up = 6 * (1 - knife.p); cx.save(); cx.globalAlpha = knife.show; cx.translate(knife.x, knife.y);
  for (const [k, o] of [[1, .10], [.6, .14]]) { cx.save(); cx.translate(1 + up + 3 * k, 1.5 + up + 4 * k); cx.rotate(a + .05); cx.fillStyle = `rgba(60,16,8,${o})`; body(1); cx.fill(); cx.restore(); }
  cx.rotate(a); let g = cx.createLinearGradient(0, -12, 0, 12); g.addColorStop(0, '#f3f8fa'); g.addColorStop(.32, '#aebac1'); g.addColorStop(.62, '#dfe7ea'); g.addColorStop(1, '#7d8b92'); cx.fillStyle = g; body(1); cx.fill(); cx.lineWidth = .8; cx.strokeStyle = '#4d585ecc'; cx.stroke();
  g = cx.createLinearGradient(0, -12, 6, 7); g.addColorStop(0, '#c4cfd5'); g.addColorStop(.45, '#f9fcfd'); g.addColorStop(1, '#93a1a8'); cx.fillStyle = g; body(0); cx.fill();
  cx.strokeStyle = '#ffffff'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(.6, -.4); cx.bezierCurveTo(5.5, -7.4, 17, -10.7, 31, -10.7); cx.lineTo(58, -9.4); cx.stroke(); // the honed edge
  cx.strokeStyle = '#7b8990'; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(42, -2.5); cx.lineTo(57, -2.3); cx.stroke(); cx.strokeStyle = '#6a787fbb'; cx.lineWidth = 1.7; for (let i = 0; i < 9; i++) { cx.beginPath(); cx.moveTo(98 + i * 7, -8.5); cx.lineTo(98 + i * 7, 8.5); cx.stroke(); }
  cx.strokeStyle = 'rgba(255,255,255,.75)'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(88, -6.6); cx.lineTo(258, -7.4); cx.stroke(); cx.restore();
}
const nearSpot = (p, k = 3) => { let r = null, bd = 1e9; for (const b of B) { const d = hyp(b.x - p.x, b.y - p.y), lim = isMini(b) ? 34 : b.R * (b.huge ? Math.min(k, 1.4) : b.done ? Math.min(k, 1.5) : k), open = b.heads.some(h => h.ot), hold = hand.b === b && !b.done && T - (hand.gT || 0) < (open ? 5 : 2.5), w = Math.max(d / 200, (d - b.R * .85) / (b.R + 20)) * (hold ? open ? .25 : .5 : 1) + (b.done ? .6 : 0); if (d < lim && w < bd) { bd = w; r = b; } } return r; };
function aim(b, p) {
  // pressing again at the same place on the glass keeps the grip, though the camera has leaned in since
  const s = scale(), gx = (p.x - cam.x) * s, gy = (p.y - cam.y) * s, same = hand.b === b && hand.w && T - hand.gT < 2 && hyp(gx - hand.gx, gy - hand.gy) < 16 && !(b.huge && b.at.ot && !b.at.q.length) && !(b.pk && b.pk.on && !b.pk.held); hand.gT = T; if (same) return; const k = b.pk && b.pk.on ? b.pk : null; if (k) k.held = 1; hand.gx = gx; hand.gy = gy; if (b.huge) headFor(b, p);
  const G = grip(b), dx = p.x - G.x, dy = p.y - G.y, d = hyp(dx, dy); if (d > G.R * .45) { hand.ax = dx / d; hand.ay = dy / d; hand.w = d < G.R * 1.35 ? G.R * (b.deep && !k ? 2.2 : 1.75) : clamp(d, 17, G.R * (b.huge ? 2.2 : 3.1)); } else { if (hand.b !== b) { hand.ax = -Math.sin(b.ang + .5); hand.ay = Math.cos(b.ang + .5); } hand.w = Math.max(24, G.R * 1.75); } const off = d > G.R * .45; hand.fx = off ? dx / d : 0; hand.fy = off ? dy / d : 0; if (k) { const C = Math.cos(k.a), S = Math.sin(k.a); if (!off) { hand.ax = C; hand.ay = S; } k.good = off ? ss(-.45, .25, (dx * C + dy * S) / d) : 1; } if (isMini(b)) hand.w = clamp(hand.w, 23, 32); hand.off = 0; hand.ox = hand.oy = 0; }
/* A finger on the skin moves the skin. Only one held still on a spot squeezes it. */
let wait = null; // a finger resting on a spot, and how long it has been there
const HOLD = .17, SLOP = 9;
function touched(p) { // the spot under a finger. The one you are working on can also be taken from beside it
  const s = scale(), pad = 25 / s; let r = null, bd = 1e9;
  for (const b of B) { const d = hyp(b.x - p.x, b.y - p.y), mine = hand.b === b && !b.done && T - (hand.gT || -9) < 4, lim = mine ? isMini(b) ? pad * 1.25 : b.R * (b.huge ? 1.25 : 2.2) + 8 : b.done ? Math.max(18 / s, b.R * .8) : Math.max(pad, b.R * (b.huge ? 1.02 : 1.12), b.pk && b.pk.on ? b.pk.d + b.pk.R * 1.7 : 0), w = d / lim * (mine ? .7 : 1) + (b.done ? .5 : 0);
    if ((d < lim || mine && !isMini(b) && hyp((p.x - cam.x) * s - hand.gx, (p.y - cam.y) * s - hand.gy) < 34) && w < bd) { bd = w; r = b; } } return r;
}
function stepWait(dt) { // it has been still for long enough
  if (!wait || (wait.t += dt) < wait.need) return; const { b, x, y } = wait; wait = null; if (!pts.size || hand.on) return; aim(b, toWorld(x, y)); hand.push = 0; press(b, 'hold');
}
function startPan(x, y) { wait = null; pan.on = true; pan.x = x; pan.y = y; pan.far = 0; pan.t = performance.now(); cam.vx = cam.vy = 0; cam.tx = cam.x; cam.ty = cam.y; }
function movePan(x, y) {
  const s = scale(), dx = (pan.x - x) / s, dy = (pan.y - y) / s, t = performance.now(), dt = Math.max(8, t - pan.t) / 1000; pan.far += hyp(pan.x - x, pan.y - y); if (pan.far > 5) { cam.tz = 1; hand.gT = -99; }
  cam.tx += dx; cam.ty += dy; clampCam(); cam.vx = lerp(cam.vx, dx / dt, .35); cam.vy = lerp(cam.vy, dy / dt, .35); pan.x = x; pan.y = y; pan.t = t;
}
const mid = () => { const a = [...pts.values()]; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: hyp(a[0].x - a[1].x, a[0].y - a[1].y), a }; };
function pinch(start) {
  const m = mid(), A = toWorld(m.a[0].x, m.a[0].y), Z = toWorld(m.a[1].x, m.a[1].y), b = hand.b, dx = A.x - Z.x, dy = A.y - Z.y, d = hyp(dx, dy) || 1; hand.ax = dx / d; hand.ay = dy / d; hand.fx = hand.fy = 0; if (start && b.pk && b.pk.on) b.pk.held = b.pk.good = 1;
  if (start && b.huge) headFor(b, { x: (A.x + Z.x) / 2, y: (A.y + Z.y) / 2 }); const G = grip(b); if (start) { hand.d0 = m.d; hand.w = clamp(d / 2, G.R * 1.1, G.R * 3.1); hand.peak = m.d; } hand.peak = Math.max(hand.peak, m.d);
  hand.ox = clamp((A.x + Z.x) / 2 - G.x, -G.R, G.R) * .6; hand.oy = clamp((A.y + Z.y) / 2 - G.y, -G.R, G.R) * .6; hand.off = hyp(hand.ox, hand.oy) / .6;
  const c = (hand.peak - m.d) / (hand.peak * .36); hand.raw = clamp(.18 + c * 1.05, 0, 1.25);
}
const hit = feel.hit;
hit.addEventListener('pointerdown', e => {
  sfx.start(); if (reel.on) { reel.down = performance.now(); return; } if (!IOS) { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { } } pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); lastPt = pts.get(e.pointerId); const p = toWorld(e.clientX, e.clientY), touch = e.pointerType === 'touch';
  if (pts.size === 2) {
    const m = mid(), c = toWorld(m.x, m.y);
    if (tool === 'fingers' && !(pan.on && pan.far > 14)) { const b = hand.on ? hand.b : nearSpot(c, 1.2); if (b && hyp(b.x - c.x, b.y - c.y) < Math.max(26, b.R * (hand.on ? 2 : 1.2))) { wait = null; if (!hand.on) press(b, 'pinch'); hand.mode = 'pinch'; hand.push = 0; pinch(true); pan.on = false; return; } }
    release(); letGo(); loop.on = pad.on = knife.on = false; dropCuts(); startPan(m.x, m.y); pan.two = true; return;
  }
  if (pts.size > 2) return; pan.two = false;
  if (tool === 'fingers') {
    const b = touched(p); if (b) { wait = { b, x: e.clientX, y: e.clientY, wx: p.x, wy: p.y, t: 0, need: hand.b === b && T - (hand.gT || -9) < 2 ? .06 : HOLD }; return; }
  } else if (tool === 'knife') {
    const y = p.y - (touch ? 58 / scale() : 0);
    if (nearSpot({ x: p.x, y }, 1.5) || nearSpot(p, 1.3) || B.some(b => isMini(b) && hyp(b.x - p.x, b.y - y) < 48)) { Object.assign(knife, { on: true, x: p.x, y, lift: touch ? 58 : 0, vx: 0, vy: 0, far: 0, hit: 0, cut: null }); return; }
  } else if (tool === 'tweeze') { if (seize(p, touch)) return;
  } else if (tool === 'loop') {
    const y = p.y - (touch ? 58 / scale() : 0); if (nearSpot({ x: p.x, y }, 1.4) || nearSpot(p, 1.3) || B.some(b => isMini(b) && hyp(b.x - p.x, b.y - y) < 48)) { loop.on = true; loop.x = p.x; loop.y = y; loop.a = .95; loop.lift = touch ? 58 : 0; sfx.steel(); return; }
  } else { pad.on = true; pad.lift = touch ? 26 / scale() : 0; pad.x = pad.lx = p.x; pad.y = pad.ly = p.y - pad.lift; pad.a = rr(-.4, .4); return; }
  startPan(e.clientX, e.clientY);
});
hit.addEventListener('pointermove', e => {
  const q = pts.get(e.pointerId); if (!q) return;
  if (hand.on) { const l = hyp(e.clientX - q.x, e.clientY - q.y); hand.trav += l; hand.still = 0; hand.work = Math.min(1, hand.work + l / 90); } // working at it presses harder
  q.x = e.clientX; q.y = e.clientY; lastPt = q; const p = toWorld(e.clientX, e.clientY);
  if (wait && hyp(q.x - q.x0, q.y - q.y0) > SLOP) { startPan(q.x0, q.y0); if (pts.size < 2) return movePan(q.x, q.y); }
  if (pts.size >= 2) { if (hand.on && hand.mode === 'pinch') pinch(); else if (pan.on) { const m = mid(); movePan(m.x, m.y); } return; }
  if (pan.on) return movePan(e.clientX, e.clientY);
  if (hand.on && hand.mode === 'hold' && !hand.kept) { // a quick swipe that is not a push towards the spot moves the skin instead, except while it is going off
    const b = hand.b, G = grip(b), c = toWorld(q.x0, q.y0), mx = q.x - q.x0, my = q.y - q.y0, mv = hyp(mx, my), ix = G.x - c.x, iy = G.y - c.y, il = hyp(ix, iy), into = il > G.R * .6 ? (mx * ix + my * iy) / (mv * il || 1) : -1;
    if (hand.t > .30 || b.heads.some(h => h.gush || h.ot && h.rt < 1)) hand.kept = 1; else if (mv > 26 && into < .6 || mv > 80) { release(); b.sq--; b.taps = 0; hand.combo = 0; startPan(e.clientX, e.clientY); return; }
  }
  if (hand.on && hand.mode === 'hold') { // drag round to turn, push in to press harder
    const b = hand.b, G = grip(b), bx = (G.x - cam.x) * scale() + vw / 2, by = (G.y - cam.y) * scale() + vh / 2, dx = q.x - bx, dy = q.y - by, d = hyp(dx, dy), mv = hyp(q.x - q.x0, q.y - q.y0); if (mv > (e.pointerType === 'touch' ? 4 : 9) && d > 22) { const a = Math.atan2(hand.ay, hand.ax); let t = Math.atan2(dy, dx) - a; t = Math.atan2(Math.sin(t), Math.cos(t)); if (Math.abs(t) > Math.PI / 2) t -= Math.sign(t) * Math.PI; const n = a + t * .25; hand.ax = Math.cos(n); hand.ay = Math.sin(n); hand.push = clamp((hyp(q.x0 - bx, q.y0 - by) - d) / 90, -.35, .25); hand.fx = dx / d; hand.fy = dy / d; if (b.pk && b.pk.on) b.pk.good = ss(-.45, .25, (dx * Math.cos(b.pk.a) + dy * Math.sin(b.pk.a)) / d); }
  }
  if (loop.on) { loop.x = p.x; loop.y = p.y - loop.lift / scale(); }
  if (knife.on) cutTo(p.x, p.y - knife.lift / scale()); if (twz.on) drawOut(p);
  if (pad.on) wipe(p.x, p.y - pad.lift);
});
function up(e) {
  if (reel.on && e.type === 'pointerup' && performance.now() - reel.down < 240) return stopReel(); // a tap ends it, a finger left resting feels it
  if (!pts.delete(e.pointerId)) return; sfx.start();
  if (pts.size === 1 && (pan.on || hand.mode === 'pinch' && hand.on)) { release(); if (pan.on) { const q = [...pts.values()][0]; pan.x = q.x; pan.y = q.y; } return; }
  if (pts.size) return; if (wait && e.type === 'pointerup') { wait = null; if (!stat.toldH || stat.toldH < 2) { stat.toldH = (stat.toldH || 0) + 1; say('Press and hold it to squeeze.'); } } wait = null; release(); pan.on = false; if (performance.now() - pan.t > 90) cam.vx = cam.vy = 0; loop.on = false; pad.on = false; liftKnife(); letGo(); lastPt = null;
}
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) hit.addEventListener(n, up);
for (const n of IOS ? ['gesturestart'] : ['touchstart', 'touchmove', 'gesturestart']) hit.addEventListener(n, e => e.preventDefault(), { passive: false });
hit.addEventListener('contextmenu', e => e.preventDefault());
hit.addEventListener('wheel', e => { e.preventDefault(); if (hand.on || reel.on) return; cam.tz = 1; cam.tx += (e.shiftKey ? e.deltaY : e.deltaX) / scale(); cam.ty += (e.shiftKey ? 0 : e.deltaY) / scale(); clampCam(); }, { passive: false });
addEventListener('blur', () => { wait = null; pts.clear(); release(); letGo(); pan.on = loop.on = pad.on = knife.on = false; dropCuts(); });
addEventListener('keydown', e => { if (reel.on) { if (e.key === 'Escape') stopReel(); return; } if (e.metaKey || e.ctrlKey || !$('how').hidden || !$('end').hidden) { if (e.key === 'Escape' && !$('how').hidden) toggleHow(false); return; } const k = { 1: 'fingers', 2: 'knife', 3: 'tweeze', 4: 'loop', 5: 'pad' }[e.key]; if (k) setTool(k, true); if (e.key === 'r' && !e.repeat) reset(); if (e.key === 'n' || e.key === '.') hop(1); if (e.key === 'p' || e.key === ',') hop(-1); const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { cam.tz = 1; cam.tx += d[0] * 90; cam.ty += d[1] * 90; clampCam(); } });

/* ------------------------------------------------------------------ interface */
const say = m => { if (!m) return; const c = $('coach'); c.textContent = m; c.classList.remove('off'); sayT = 1.9 + m.length * .035; };
const nudge = k => { const e = $('t-' + k); e.classList.remove('nudge'); void e.offsetWidth; e.classList.add('nudge'); };
const nudge2 = () => { const e = $('nextGo'); e.classList.remove('nudge'); void e.offsetWidth; e.classList.add('nudge'); };
const tools = ['fingers', 'knife', 'tweeze', 'loop', 'pad'];
function setTool(t, user) {
  if (user && t === 'pad' && tool === 'pad' && pad.load > .05) { pad.fresh(); stat.pads++; say('Fresh pad.'); sfx.tick(1.3); }
  release(); letGo(); loop.on = pad.on = knife.on = false; dropCuts(); $('t-' + t).classList.remove('nudge'); tool = t; for (const k of tools) $('t-' + k).setAttribute('aria-pressed', k === t); if (user) { sfx.tick(); if (t === 'knife' && !stat.told3) { stat.told3 = 1; say('Draw the blade across it. Squeeze it tight first for a bigger burst.'); } if (t === 'tweeze' && !stat.told4) { stat.told4 = 1; say('Grab what is stuck in an open one and pull it out slowly.'); } }
}
for (const k of tools) $('t-' + k).addEventListener('click', () => { sfx.start(); setTool(k, true); });
const ICON = { spots: '<circle cx="9" cy="9" r="5.200" fill="#d8493c"/><circle cx="9" cy="8.700" r="2.200" fill="#ffeeb0"/>', big: '<circle cx="9" cy="9" r="8.600" fill="#b8322c"/><circle cx="6.300" cy="7" r="2.100" fill="#ffeeb0"/><circle cx="11.900" cy="7.200" r="2.300" fill="#ffeeb0"/><circle cx="8.900" cy="12" r="2.700" fill="#ffeeb0"/>', cysts: '<circle cx="9" cy="9" r="8.200" fill="#e9b79c" stroke="#a8604a" stroke-width="1.200"/><path d="M4.600 11.200L13.400 6.800" stroke="#8d1713" stroke-width="2.200" stroke-linecap="round"/>', clean: '<circle cx="9" cy="9" r="7.300" fill="#fff" stroke="#8ea2a9" stroke-width="1.600"/><path d="M5.500 10.500c2-3 5 1.500 7-2.500" fill="none" stroke="#dcb74e" stroke-width="2.200" stroke-linecap="round"/>' };
const LABEL = { spots: 'Pimples', big: 'Big ones', cysts: 'Cysts', clean: 'Wipe up' };
let shown = {};
function goals() {
  const of = k => { const L = B.filter(b => b.grp === k); return [L.filter(b => b.done).length, L.length]; }, left = debris() + messy() + onGlass() + shots.length;
  stat.peak = Math.max(stat.peak || 0, left);
  return { spots: of('spots'), big: of('big'), cysts: of('cysts'), clean: [left < Math.max(6, stat.peak * .05) ? 1 : 0, 1, left] };
}
function drawGoals(fresh) {
  if (fresh) { shown = {}; $('goals').innerHTML = Object.keys(LABEL).map(k => `<button id="g-${k}"><svg viewBox="0 0 18 18" aria-hidden="true">${ICON[k]}</svg><span></span></button>`).join(''); for (const k in LABEL) $('g-' + k).addEventListener('click', () => jump(k)); }
  const g = goals(), extracted = KINDS.every(k => g[k][0] >= g[k][1]), used = stat.spots > 0;
  for (const k in LABEL) { const [a, n] = g[k], done = k === 'clean' ? used && a : a >= n, t = done ? '✓' : k === 'clean' ? (used ? 'Wipe' : '–') : `${a}/${n}`; if (shown[k] === t) continue; const el = $('g-' + k); el.querySelector('span').textContent = t; el.setAttribute('aria-label', `${LABEL[k]}: ${k === 'clean' ? (done ? 'clean' : 'needs wiping') : a + ' of ' + n}. Jump to next.`); el.classList.toggle('ok', !!done); if (shown[k] !== undefined) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } shown[k] = t; }
  if (extracted && g.clean[0] && !over && used && !twz.on) { over = true; const n = B; setTimeout(() => n === B && finish(), 900); }
  else if (extracted && !over && !stat.told) { stat.told = 1; const n = B; setTimeout(() => { if (!over && n === B) say('All out. Wipe up the mess to finish.'); }, 1500); }
}
function jump(k) {
  sfx.start(); const c = { x: cam.x, y: cam.y }, near = L => L.sort((a, b) => hyp(a.x - c.x, a.y - c.y) - hyp(b.x - c.x, b.y - c.y))[0]; let t, tl;
  if (KINDS.includes(k)) { const L = B.filter(b => b.grp === k && !b.done); t = near(L.filter(b => b.huge && b.heads.some(h => h.ot))) || near(L.filter(b => hyp(b.x - cam.x, b.y - cam.y) < b.R && b.heads.some(h => h.ot))) || near(L.filter(b => b.huge)) || near(L); const cut = t && t.heads.some(h => !h.ot); tl = t && t.tough && cut ? 'knife' : t && !cut && t.big && t.heads.some(h => h.q[0] && h.q[0].k === 'core') ? 'tweeze' : tool === 'knife' && k === 'cysts' && cut ? 'knife' : 'fingers'; }
  if (k === 'clean' && onGlass()) { setTool('pad'); return say('Wipe the mirror.'); }
  if (k === 'clean') { tl = 'pad'; const M = []; mess.forEach((v, i) => { if (v > .13) M.push({ x: (i % GX + .5) * CELL, y: (Math.floor(i / GX) + .5) * CELL }); }); t = near([...body.filter(o => o.r > 2.3), ...strands.flatMap(s => s.n), ...M]); }
  if (!t) return say(k === 'clean' ? 'Nothing to wipe.' : 'All done here.'); goTo(t, tl);
}
function goTo(t, tl) { // glide there and frame it
  if (tl && tool !== tl) setTool(tl); if (t.tough && !stat.toldC) { stat.toldC = 1; say(t.type === 'pearl' ? 'Little cysts with a hard bead inside. Nick each one and it pops out.' : 'A sealed cyst. Draw the knife across it.'); }
  cam.vx = cam.vy = 0; hand.gT = -99; cam.tz = t.huge ? fitZ(t) : 1; cam.tx = t.x; cam.ty = t.y; clampCam(); if (RM) { cam.x = cam.tx; cam.y = cam.ty; }
}
const toolFor = t => { const cut = t.heads.some(h => !h.ot); return t.tough && cut ? 'knife' : !cut && t.big && t.heads.some(h => h.q[0] && h.q[0].k === 'core') ? 'tweeze' : 'fingers'; };
let sites = [], here = null; // the places to go, in the order you would walk them. A crop is one place
const leftAt = q => q.L.filter(b => !b.done);
function hop(d) { // the next one that still has something in it
  sfx.start(); if (reel.on || !$('how').hidden || !$('end').hidden) return; const n = sites.length, at = q => hyp(q.x - cam.tx, q.y - cam.ty); if (!sites.some(q => leftAt(q).length)) return jump('clean');
  let c = here && hyp(here.cx - cam.tx, here.cy - cam.ty) < 150 / scale() ? here : sites.reduce((m, q) => at(q) < at(m) ? q : m), i = sites.indexOf(c); if (c !== here && at(c) > 260 && leftAt(c).length) i -= d; do i = (i + d + n) % n; while (!leftAt(sites[i]).length);
  const q = here = sites[i], L = leftAt(q), t = L[0]; $('nextGo').classList.remove('nudge'); goTo(L.length > 1 ? { ...t, x: L.reduce((s, b) => s + b.x, 0) / L.length, y: L.reduce((s, b) => s + b.y, 0) / L.length } : t, toolFor(t)); q.cx = cam.tx; q.cy = cam.ty; sfx.tick(1.1);
}
$('prevGo').addEventListener('click', () => hop(-1)); $('nextGo').addEventListener('click', () => hop(1));
const map = $('map'), mx = map.getContext('2d'), MW = 58, MK = MW / W, MHt = Math.round(H * MK); map.width = MW * 2; map.height = MHt * 2; let mapT = 0;
function drawMap() {
  mx.setTransform(2 * MK, 0, 0, 2 * MK, 0, 0); mx.fillStyle = '#eec4ab'; mx.fillRect(0, 0, W, H); const s = scale(), px = 1 / MK;
  mx.fillStyle = '#d9a640'; for (let i = 0; i < mess.length; i++) if (mess[i] > .13) mx.fillRect(i % GX * CELL - 4, Math.floor(i / GX) * CELL - 4, 28, 28);
  for (const b of B) { const r = Math.max(b.R * .95, 2.1 * px); mx.beginPath(); mx.arc(b.x, b.y, b.done ? 1.5 * px : r, 0, TAU); if (b.done) { mx.fillStyle = '#17795a'; mx.fill(); continue; } mx.fillStyle = b.tough ? '#a8604a' : '#c5302a'; mx.fill(); if (b.R > 24) { mx.beginPath(); mx.arc(b.x, b.y, r * .42, 0, TAU); mx.fillStyle = '#ffeeb0'; mx.fill(); } }
  const w = vw / s, h = vh / s, x = Math.max(px * .8, cam.x - w / 2), y = Math.max(px * .8, cam.y - h / 2); mx.lineWidth = 1.7 * px; mx.strokeStyle = '#2f63d6'; mx.strokeRect(x, y, Math.min(W - px * .8, cam.x + w / 2) - x, Math.min(H - px * .8, cam.y + h / 2) - y);
}
{ const go = (e, down) => { const r = map.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H; let t = null; if (down) { let bd = 11 / MK; for (const q of sites) if (leftAt(q).length) { const d = hyp(q.x - x, q.y - y); if (d < bd) { bd = d; t = q; } } } if (t) { here = t; goTo(t.L.length > 1 ? { ...leftAt(t)[0], x: t.x, y: t.y } : t.L[0]); t.cx = cam.tx; t.cy = cam.ty; return; } cam.vx = cam.vy = 0; hand.gT = -99; cam.tz = 1; cam.tx = x; cam.ty = y; clampCam(); }; let on = null;
  map.addEventListener('pointerdown', e => { sfx.start(); e.preventDefault(); on = { x: e.clientX, y: e.clientY }; try { map.setPointerCapture(e.pointerId); } catch { } go(e, true); });
  map.addEventListener('pointermove', e => { if (on && hyp(e.clientX - on.x, e.clientY - on.y) > 4) { on.x = -99; go(e); } }); for (const n of ['pointerup', 'pointercancel']) map.addEventListener(n, () => { on = null; }); for (const n of ['touchstart', 'touchmove']) map.addEventListener(n, e => e.preventDefault(), { passive: false }); }
function finish() {
  if (reel.on) { reel.then = finish; return; }
  const q = stat.qt ? Math.round(100 * stat.q / stat.qt) : 0, mm = Math.round(stat.long * MM * 10) / 10, rec = mm > best.strand, far = Math.round(stat.jet * MM), recJ = far > (best.jet || 0); best.jet = Math.max(best.jet || 0, far); best.strand = Math.max(best.strand, mm); best.patch = Math.max(best.patch, patch); store.set('best', best); store.set('patch', patch + 1);
  const R = [['Longest strand', `${mm} mm${rec ? ' (new best)' : ''}`], ['Best ever', `${best.strand} mm`], ['Furthest squirt', `${far} mm${recJ ? ' (new best)' : ''}`], ...(stat.gush > .5 ? [['Longest gush', `${stat.gush.toFixed(1)} s`]] : []), ...(stat.chain > 1 ? [['Longest chain', `${stat.chain} pops`]] : []), ...(stat.mirror ? [['Mirror hits', `${stat.mirror}`]] : []), ...(stat.pockets ? [['Hidden pockets', `${stat.pockets}`]] : []), ['Technique', `${q}%`], ['Pads used', `${stat.pads}`]]; R.unshift(['Popped', `${stat.spots}`], ['Cores out whole', `${stat.cores} of ${B.filter(b => b.big).length}`]);
  $('stats').replaceChildren(...R.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; })); $('endT').textContent = `${place} is clear`; $('bestGo').hidden = !topTape; offer(0); $('end').hidden = false; $('next').focus({ preventScroll: true }); sfx.done();
}
function toggleHow(v) { $('how').hidden = !v; if (v) $('howX').focus({ preventScroll: true }); }
$('help').addEventListener('click', () => toggleHow(true)); $('howX').addEventListener('click', () => { sfx.start(); toggleHow(false); });
$('how').addEventListener('click', e => { if (e.target.id === 'how') toggleHow(false); });
$('next').addEventListener('click', () => newPatch(patch + 1)); $('skip').addEventListener('click', () => { toggleHow(false); newPatch(patch + 1); });
function reset() { // a fresh random set, same level
  if (!$('end').hidden) return; sfx.start(); newPatch(patch, true); sfx.tick(1.25); if (!RM) { cv.animate([{ opacity: 0 }, { opacity: 1 }], 260); $('resetI').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], { duration: 420, easing: 'ease-out' }); } const n = B.reduce((a, b) => (a[b.grp]++, a), { spots: 0, big: 0, cysts: 0 }); const of = (v, o, m) => `${v} ${v === 1 ? o : m}`; say(`Fresh set: ${of(n.spots, 'pimple', 'pimples')}, ${of(n.big, 'big one', 'big ones')}, ${of(n.cysts, 'cyst', 'cysts')}.`);
}
$('reset').addEventListener('click', reset); $('again').addEventListener('click', () => playTape(lastTape)); $('bestGo').addEventListener('click', () => playTape(topTape)); $('reelX').addEventListener('click', stopReel);
const showSnd = () => { $('snd').setAttribute('aria-pressed', sfx.on); $('sndOn').toggleAttribute('hidden', !sfx.on); $('sndOff').toggleAttribute('hidden', sfx.on); }; $('snd').addEventListener('click', () => { sfx.toggle(); showSnd(); }); showSnd();
const showG = () => { $('guides').setAttribute('aria-pressed', guides); $('guides').textContent = guides ? 'Guides on' : 'Guides off'; }; $('guides').addEventListener('click', () => { guides = !guides; store.set('guides', guides); showG(); }); showG();
$('iosTip').hidden = !feel.mute; $('feelRow').hidden = feel.mode === 'none' || !navigator.maxTouchPoints; $('feelOn').checked = feel.on; if (!IOS) $('feelOn').removeAttribute('switch'); $('feelOn').addEventListener('change', e => { feel.set(e.target.checked); if (e.target.checked && !IOS) feel.freed(.5); });

/* ------------------------------------------------------------------ run */
pad.init(); pad.edge(); warm(); let last = 0;
function begin(d) { const n = d && d.patch || (dev ? 1 : store.get('patch', 1)); newPatch(clamp(n | 0, 1, 9999)); setTimeout(() => say('Hold a pimple to squeeze it. Drag to look around.'), 500); if (!dev) requestAnimationFrame(tick); }
function tick(t) {
  requestAnimationFrame(tick); const ms = last ? t - last : 16; last = t; if (document.hidden) return; pace(ms);
  frame(Math.min(ms, 100) / 1000); draw();
}
const hot = self.claude && self.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ patch }));
if (hot && hot.ready) hot.ready(begin); else begin(hot && hot.data);
self.pressIt = dev ? b => press(b, 'hold') : undefined;
if (dev) self.game = { sfx, feel, hop, touched, get sites() { return sites; }, get wait() { return wait; }, HOLD, grip, headFor, fitZ, get full() { return draw.full || 0; }, get tiles() { return draw.tiles; }, get dirty() { return draw.dirty; }, VF, set part(v) { draw.part = v; }, get quality() { return quality; }, set quality(q) { quality = q; }, set stale(v) { stale = v; }, gear, pace, spurt, breach, finish, get glass() { return glass; }, get shots() { return shots; }, get links() { return links; }, shootMirror, frame, draw, step, twz, seize, letGo, reset, knife, chain, wave, cutTo, endCut, get tool() { return tool; }, get gushNow() { return gushNow; }, reel, get tape() { return tape; }, get lastTape() { return lastTape; }, get topTape() { return topTape; }, get held() { return held; }, playTape, stopReel, pocket, ear, get B() { return B; }, get waves() { return waves; }, get body() { return body; }, get strands() { return strands; }, get drops() { return drops; }, get mess() { return mess; }, get stat() { return stat; }, get T() { return T; }, hand, loop, pad, cam, say, newPatch, setTool, jump, spot, goals, scale, setTone: i => { tone = TONES[i]; }, reseed: s => { seed = s; }, toScreen: (x, y) => ({ x: (x - cam.x) * scale() + vw / 2, y: (y - cam.y) * scale() + vh / 2 }), best };
}
