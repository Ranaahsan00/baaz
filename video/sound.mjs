// The music and sounds of the how-to video. Every one of them is worked out
// here from plain numbers: no recordings, so nobody has to be asked or paid.
import fs from "node:fs";

export const RATE = 44100;
/** The dance in the film and the music keep the same time. */
export const BEAT = { first: 12.05, length: 64.45 / 128 };

const TAU = Math.PI * 2;
// The same "random" numbers every time, so the film can be built again.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const noise = () => rnd() * 2 - 1;
const make = (seconds, f) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => f(i / RATE));
const fade = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));

function filter(type, f0, q0 = 0.707) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2;
  const set = (f, q = q0) => {
    const w = (TAU * f) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (type === "low") { b1 = (1 - c) / a0; b0 = b2 = b1 / 2; }
    if (type === "high") { b1 = -(1 + c) / a0; b0 = b2 = -b1 / 2; }
    if (type === "band") { b0 = al / a0; b1 = 0; b2 = -b0; }
    a1 = (-2 * c) / a0;
    a2 = (1 - al) / a0;
  };
  set(f0);
  const run = (x) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
  run.set = set;
  return run;
}

// -------------------------------------------------------------- instruments

/** A plucked string, like a rubab. */
function pluck(f, seconds, bright = 0.55) {
  const ring = new Float32Array(4096);
  const period = RATE / f - 0.5;
  const keep = 10 ** ((-3 * period) / RATE / (seconds * 0.95));
  let soft = 0, w = Math.floor(period) + 2, before = 0;
  for (let i = 0; i < w; i++) { soft += (noise() - soft) * (0.2 + 0.75 * bright); ring[i] = soft; }
  const body = filter("band", 240, 1.1), wood = filter("band", 640, 1.4);
  return make(seconds, (t) => {
    const at = w - period, lo = Math.floor(at), k = at - lo;
    const s = ring[lo & 4095] * (1 - k) + ring[(lo + 1) & 4095] * k;
    const v = keep * 0.5 * (s + before);
    before = s;
    ring[w++ & 4095] = v;
    return (v + 0.7 * body(v) + 0.45 * wood(v)) * fade(t, seconds, seconds - 0.04);
  });
}

/** A small bell: music box, chimes. */
const bell = (f, seconds, hard = 0.5) => make(seconds, (t) =>
  (Math.sin(TAU * f * t) * Math.exp((-4.6 * t) / seconds) + hard * 0.5 * Math.sin(TAU * f * 3.01 * t) * Math.exp((-11 * t) / seconds) + hard * 0.22 * Math.sin(TAU * f * 5.43 * t) * Math.exp((-24 * t) / seconds)) * fade(t, 0, 0.002));

/** A bamboo flute that slides from note to note. notes: {at, long, f} */
function flute(notes, seconds) {
  let i = 0, f = notes[0].f, phase = 0, level = 0;
  const air = filter("band", 900, 2.2), hiss = filter("high", 5000);
  return make(seconds, (t) => {
    while (i + 1 < notes.length && t >= notes[i + 1].at) i++;
    const n = notes[i], since = t - n.at;
    f += (n.f - f) * 0.0016;
    const on = t >= n.at && since < n.long - 0.035;
    level += ((on ? 1 : 0) - level) * (on ? 0.0011 : 0.0016);
    const wave = 1 + 0.0075 * Math.sin(TAU * 5.3 * t) * fade(since, 0.22, 0.6);
    phase += (f * wave) / RATE;
    const p = TAU * phase, e = level * (0.82 + 0.18 * Math.exp(-since * 9));
    const breath = noise();
    air.set(Math.min(4000, f * 2));
    return e * (Math.sin(p) + 0.34 * e * Math.sin(2 * p) + 0.13 * e * Math.sin(3 * p) + 0.04 * Math.sin(4 * p)) * 0.62 + level * (0.16 * air(breath) + 0.012 * hiss(breath));
  });
}

/** Free reeds, held softly behind everything. */
const reeds = (freqs, seconds) => {
  const low = filter("low", 1500);
  return make(seconds, (t) => {
    let s = 0;
    for (const f of freqs) for (const [n, a] of [[1, 1], [2, 0.6], [3, 0.42], [4, 0.2], [5, 0.14]]) s += a * (Math.sin(TAU * f * n * t) + 0.7 * Math.sin(TAU * (f * n * 1.0022) * t + n));
    return low(s) * 0.09 * fade(t, 0, 0.09) * fade(t, seconds, seconds - 0.12) * (1 + 0.08 * Math.sin(TAU * 4.7 * t));
  });
};

const bass = (f, seconds) => make(seconds, (t) => Math.tanh(1.5 * (Math.sin(TAU * f * t) + 0.3 * Math.sin(2 * TAU * f * t))) * Math.exp((-2.6 * t) / seconds) * fade(t, 0, 0.008) * fade(t, seconds, seconds - 0.03));

/** A horn; open says how far the mouthpiece opens at each moment. */
function horn(f, seconds, open = (t) => 0.4 + 0.6 * Math.exp(-t * 4), shake = 0) {
  const low = filter("low", 800, 1.3);
  let phase = 0;
  return make(seconds, (t) => {
    phase += (f * (1 + shake * Math.sin(TAU * 5.6 * t) * fade(t, 0.15, 0.4))) / RATE;
    low.set(260 + 2100 * open(t));
    return low(2 * (phase % 1) - 1) * fade(t, 0, 0.025) * fade(t, seconds, seconds - 0.08) * 0.8;
  });
}

// Drums. ge: the deep left hand; na, tin: the ringing right hand; ka: a flat slap.
const drums = {
  ge: () => { let p = 0; return make(0.42, (t) => { p += (58 + 44 * Math.sin(Math.min(1, t / 0.13) * Math.PI * 0.5)) / RATE; return Math.sin(TAU * p) * Math.exp(-t * 8.5) * fade(t, 0, 0.003) + noise() * 0.12 * Math.exp(-t * 180); }); },
  na: () => ring(330, [[1, 0.16, 11], [2, 1, 15], [3.01, 0.5, 21], [4.03, 0.28, 30], [5.1, 0.16, 40]], 0.24, 0.5),
  tin: () => ring(330, [[1, 0.7, 7], [2, 0.8, 10], [3.01, 0.22, 18], [4.03, 0.08, 30]], 0.42, 0.18),
  ka: () => { const b = filter("band", 720, 1.2); return make(0.07, (t) => b(noise()) * 2.4 * Math.exp(-t * 70)); },
  boom: () => { let p = 0; return make(0.4, (t) => { p += (54 + 95 * Math.exp(-t * 34)) / RATE; return Math.tanh(2 * Math.sin(TAU * p)) * Math.exp(-t * 9) + noise() * 0.25 * Math.exp(-t * 220); }); },
  slap: () => { const b = filter("band", 1850, 0.9); return make(0.12, (t) => b(noise()) * 2.6 * Math.exp(-t * 48) + 0.35 * Math.sin(TAU * 410 * t) * Math.exp(-t * 55)); },
  clap: () => { const b = filter("band", 1400, 1.1); return make(0.2, (t) => b(noise()) * 2.4 * (t < 0.03 ? ((t * 100) % 1 < 0.5 ? 1 : 0.25) : Math.exp(-(t - 0.03) * 32))); },
  jingle: () => { const h = filter("high", 6200); return make(0.16, (t) => h(noise()) * Math.exp(-t * 34) * 0.7 + 0.12 * Math.sin(TAU * 7300 * t) * Math.exp(-t * 26)); },
  shake: () => { const h = filter("high", 5200); return make(0.06, (t) => h(noise()) * fade(t, 0, 0.012) * Math.exp(-t * 60)); },
};
function ring(f, parts, seconds, knock) {
  const h = filter("high", 1800);
  return make(seconds, (t) => parts.reduce((s, [n, a, d]) => s + a * Math.sin(TAU * f * n * t) * Math.exp(-t * d), 0) * 0.5 * fade(t, 0, 0.0015) + knock * h(noise()) * Math.exp(-t * 320));
}

// ------------------------------------------------------------- the falcon's voice

const MOUTH = { a: [820, 1350], e: [520, 1950], i: [340, 2350], o: [520, 920], u: [350, 860] };
/** Something between a chirp and talking: one short sound for each syllable. */
function speak(text, pitch) {
  const words = text.replace(/<[^>]+>/g, "").toLowerCase().split(/[^a-z']+/).filter(Boolean);
  const all = words.flatMap((w) => [...(w.match(/[^aeiou]*[aeiou]+/g) ?? [w]), " "]);
  const parts = [];
  let at = 0;
  all.forEach((syllable, n) => {
    if (syllable === " ") { at += 0.045; return; }
    const vowels = syllable.match(/[aeiou]+/)?.[0] ?? "e", v = MOUTH[vowels[0]] ?? MOUTH.e;
    const long = vowels.length > 1 ? 0.135 : 0.095;
    const high = pitch * (1.12 - 0.2 * (n / all.length)) * (0.94 + 0.16 * rnd());
    const one = filter("band", v[0], 5), two = filter("band", v[1], 7), hush = filter("high", 3500);
    const sharp = /^[sztkcpfjh]/.test(syllable) ? 0.03 : 0;
    let phase = 0;
    parts.push([at, make(long + sharp, (t) => {
      const s = t - sharp;
      if (s < 0) return hush(noise()) * 0.2 * (t / sharp);
      phase += (high * (1 + 0.1 * Math.sin((s / long) * Math.PI))) / RATE;
      const x = 2 * (phase % 1) - 1;
      return (one(x) * 1.5 + two(x) * 0.9) * Math.sin(Math.min(1, s / long) * Math.PI) ** 0.6;
    })]);
    at += long + sharp;
  });
  return parts;
}

// --------------------------------------------------------------- single sounds

const swish = (seconds, from, top, to, q = 1.1) => {
  const b = filter("band", from, q);
  return make(seconds, (t) => { const k = t / seconds; b.set(k < 0.5 ? from + (top - from) * k * 2 : top + (to - top) * (k * 2 - 1)); return b(noise()) * Math.sin(k * Math.PI) ** 2 * 2.6; });
};
const tock = (f, hard = 1) => { const b = filter("band", f, 2.5); return make(0.04, (t) => b(noise()) * hard * 4 * Math.exp(-t * 260)); };
const blob = (f) => { let p = 0; return make(0.11, (t) => { p += (f * (1 + 1.5 * fade(t, 0, 0.07))) / RATE; return Math.sin(TAU * p) * fade(t, 0, 0.004) * Math.exp(-t * 26); }); };
const D = 293.66;
const hz = (half) => D * 2 ** (half / 12);

/** name → what it adds to the film at that moment. */
const EFFECTS = {
  slow: () => {},
  dance: () => {},
  night: () => {},
  off(mix, t) {
    mix.put(t, tock(1500), 0.8);
    let p = 0;
    const low = filter("low", 1400);
    mix.put(t + 0.01, make(0.75, (x) => { p += (330 * Math.exp(-x * 4.6) + 26) / RATE; return low(2 * (p % 1) - 1) * Math.exp(-x * 3.4) * 0.6; }), 0.5, 0, 0.2);
  },
  on(mix, t) {
    mix.put(t, tock(2300), 0.8);
    let p = 0;
    mix.put(t, make(0.5, (x) => { p += (70 + 190 * fade(x, 0, 0.3)) / RATE; return Math.sin(TAU * p) * Math.sin(Math.min(1, x / 0.5) * Math.PI); }), 0.3);
  },
  sad(mix, t) {
    [233.1, 220, 207.7, 196].forEach((f, i) => {
      const long = i === 3 ? 1.35 : 0.36;
      mix.put(t + i * 0.44, horn(f, long, (x) => 0.12 + 0.75 * Math.sin(Math.min(1, x / (i === 3 ? 0.5 : 0.3)) * Math.PI) ** 2 + (i === 3 ? 0.16 * Math.sin(TAU * 5.2 * x) : 0), i === 3 ? 0.022 : 0.004), 0.5, -0.15, 0.25);
    });
  },
  whoosh(mix, t) {
    mix.sweep(t, swish(1.05, 260, 2600, 420), 0.95, -0.8, 0.3);
    mix.put(t + 0.12, cry(), 0.16, -0.3, 0.6);
  },
  land(mix, t) {
    mix.put(t, drums.boom(), 1.0);
    const low = filter("low", 420);
    mix.put(t, make(0.35, (x) => low(noise()) * Math.exp(-x * 13) * 1.6), 0.6);
    const h = filter("high", 4200);
    mix.put(t, make(1.4, (x) => h(noise()) * Math.exp(-x * 4.2) * 0.5), 0.35, 0.1, 0.5);
  },
  tada(mix, t) {
    for (const [at, long, add] of [[-0.252, 0.17, 0], [0, 1.1, 0]]) for (const [n, half] of [-5, 0, 4, 7, 12].entries()) mix.put(t + at, horn(hz(half + add), long, (x) => 0.25 + 0.75 * Math.exp(-x * 3)), 0.16, (n - 2) * 0.22, 0.4);
    EFFECTS.shimmer(mix, t + 0.05);
  },
  slide: (mix, t) => mix.sweep(t, swish(0.42, 500, 1700, 900, 0.8), 0.3, -0.5, 0.2),
  click(mix, t) { mix.put(t, tock(2600), 0.55); mix.put(t + 0.075, tock(3400, 0.6), 0.4); },
  tick: (mix, t) => mix.put(t, tock(1100), 0.7, 0, 0.2),
  pop: (mix, t, n) => mix.put(t, blob([420, 500, 560, 620][n % 4]), 0.5, 0, 0.15),
  shimmer: (mix, t) => [0, 2, 4, 7, 9, 12, 14, 16, 19, 24].forEach((half, i) => mix.put(t + i * 0.052, bell(hz(half + 12), 0.9, 0.6), 0.085, -0.6 + i * 0.13, 0.6)),
  snore(mix, t) {
    const b = filter("band", 330, 1.6), w = filter("band", 900, 6);
    mix.put(t, make(1.15, (x) => b(noise()) * 3 * (0.35 + 0.65 * Math.max(0, Math.sin(TAU * 27 * x))) * Math.sin((x / 1.15) * Math.PI) ** 1.5), 0.34, 0.35, 0.2);
    mix.put(t + 1.35, make(1.1, (x) => { w.set(1050 - 420 * (x / 1.1)); return w(noise()) * 3 * Math.sin((x / 1.1) * Math.PI) ** 2; }), 0.2, 0.35, 0.3);
  },
  done(mix, t) { [[0, 12], [0.12, 16], [0.24, 19], [0.36, 24]].forEach(([at, half]) => mix.put(t + at, bell(hz(half), 1.2, 0.7), 0.22, 0.1, 0.5)); },
};
/** Kee-ee! */
function cry() {
  let p = 0;
  const b = filter("band", 2700, 1.4);
  return make(0.55, (t) => { p += (2050 + 900 * Math.sin(Math.min(1, t / 0.5) * Math.PI) ** 0.5 + 60 * Math.sin(TAU * 31 * t)) / RATE; return b(2 * (p % 1) - 1 + 0.4 * noise()) * Math.sin(Math.min(1, t / 0.55) * Math.PI) ** 0.7; });
}

// -------------------------------------------------------------------- mixing

class Mix {
  constructor(seconds) {
    this.n = Math.ceil(seconds * RATE);
    for (const k of ["l", "r", "wl", "wr"]) this[k] = new Float32Array(this.n);
  }
  put(at, sound, gain = 1, pan = 0, wet = 0.12) {
    const from = Math.round(at * RATE);
    const l = gain * Math.cos(((pan + 1) * Math.PI) / 4) * 1.2, r = gain * Math.sin(((pan + 1) * Math.PI) / 4) * 1.2;
    for (let i = Math.max(0, -from); i < sound.length && from + i < this.n; i++) {
      const j = from + i, s = sound[i];
      this.l[j] += s * l; this.r[j] += s * r;
      this.wl[j] += s * l * wet; this.wr[j] += s * r * wet;
    }
  }
  /** The same, moving from one side to the other. */
  sweep(at, sound, gain, side, wet) {
    const to = (from, k) => sound.map((s, i) => { const x = i / sound.length; return s * (k ? x : 1 - x); });
    this.put(at, to(0, false), gain, side, wet);
    this.put(at, to(0, true), gain, -side, wet);
  }
  /** Turns what was mixed so far down to a stop, as if the power went. */
  stop(at, long = 0.5) {
    const from = Math.round(at * RATE), n = Math.round(long * RATE);
    for (const k of ["l", "r", "wl", "wr"]) {
      const copy = this[k].slice(from, from + n);
      let p = 0;
      for (let i = 0; from + i < this.n; i++) {
        const x = i / n;
        this[k][from + i] = x < 1 ? copy[Math.min(n - 1, Math.floor(p))] * (1 - x) : 0;
        p += Math.max(0, 1 - x) ** 1.3;
      }
    }
  }
  add(other) { for (const k of ["l", "r", "wl", "wr"]) for (let i = 0; i < this.n; i++) this[k][i] += other[k][i]; }
  /** Room around the dry sound, then left and right as one file. */
  finish() {
    const room = (x, spread) => {
      const out = new Float32Array(this.n);
      for (const d of [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]) {
        const size = d + spread, buf = new Float32Array(size);
        let p = 0, soft = 0;
        for (let i = 0; i < this.n; i++) { const y = buf[p]; soft = y * 0.72 + soft * 0.28; buf[p] = x[i] * 0.03 + soft * 0.83; p = p + 1 === size ? 0 : p + 1; out[i] += y; }
      }
      for (const d of [556, 441, 341, 225]) {
        const size = d + spread, buf = new Float32Array(size);
        let p = 0;
        for (let i = 0; i < this.n; i++) { const y = buf[p], v = out[i]; buf[p] = v + y * 0.5; p = p + 1 === size ? 0 : p + 1; out[i] = y - v; }
      }
      return out;
    };
    const wet = [room(this.wl, 0), room(this.wr, 23)];
    const pcm = new Int16Array(this.n * 2);
    let top = 0;
    for (let i = 0; i < this.n; i++) top = Math.max(top, Math.abs(this.l[i] + wet[0][i] * 3), Math.abs(this.r[i] + wet[1][i] * 3));
    const g = 1.25 / top;
    for (let i = 0; i < this.n; i++) for (const [c, dry] of [[0, this.l], [1, this.r]]) pcm[i * 2 + c] = Math.tanh((dry[i] + wet[c][i] * 3) * g) * 32000;
    return pcm;
  }
}

function wav(pcm) {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.byteLength, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.byteLength, 40);
  return Buffer.concat([head, Buffer.from(pcm.buffer)]);
}

// -------------------------------------------------------------------- the tune

const NOTE = { S: 0, R: 2, G: 4, M: 5, P: 7, D: 9, N: 11 };
/** "P2" lasts two eighths, "S'" is high, ".N" low, "-" silent. */
const tune = (text) => {
  let at = 0;
  return [...text.matchAll(/(\.?)([SRGMPDN])('?)(\d*)|-(\d*)/g)].flatMap((m) => {
    const long = Number(m[4] || m[5] || 1);
    const note = m[2] ? [{ at, long, half: NOTE[m[2]] + (m[3] ? 12 : 0) - (m[1] ? 12 : 0) }] : [];
    at += long;
    return note;
  });
};
const A = tune("G G M P P2 D P  M G R G M2 -2  R R G M M2 P M  G R S R G2 -2  G G M P P2 D S'  D P M P D2 -2  S' D P M G M P G  R G R .N S3 -");
const B = tune("S'2 R' S' D2 P2  D S' D P G2 -2  M2 D M P2 G2  R G M G R2 -2  S'2 R' S' D2 S'2  P D S' D P2 -2  M P D P M G R G  R .N .D .N S3 -");
const CHORD = { 1: [0, 4, 7], 2: [2, 5, 9], 4: [5, 9, 12], 5: [7, 11, 14], 6: [9, 12, 16] };
const CHORDS = { A: [1, 1, 2, 2, 5, 5, 1, 1, 1, 1, 4, 4, 4, 1, 5, 1], B: [4, 4, 1, 1, 4, 1, 5, 5, 4, 4, 1, 1, 2, 4, 5, 1] };

/** Plays bars `from` to `to` of a part, beginning at the moment `at`. */
function play(mix, part, at, eighth, { from = 0, to = 8, string = 0.5, blow = 0, beat = "tabla", chords = 0.5, deep = 0.55, runs = 0, loud = 1 }) {
  const notes = (part === "A" ? A : B).filter((n) => n.at >= from * 8 && n.at < to * 8).map((n) => ({ ...n, at: n.at - from * 8 }));
  const when = (step) => at + (step + (step % 2 ? 0.07 : 0)) * eighth;
  if (string) for (const n of notes) {
    mix.put(when(n.at), pluck(hz(n.half), 1.1), string * loud, -0.22, 0.2);
    mix.put(when(n.at) + 0.012, pluck(hz(n.half + 12), 0.7, 0.4), string * 0.3 * loud, 0.2, 0.25);
    // Long notes are struck again, the way a rubab does it.
    for (let i = 1; i < n.long; i++) mix.put(when(n.at + i), pluck(hz(n.half), 0.5, 0.35), string * 0.42 * loud, -0.22, 0.2);
  }
  if (blow) mix.put(at, flute(notes.map((n) => ({ at: when(n.at) - at, long: n.long * eighth, f: hz(n.half + 12) })), (to - from) * 8 * eighth + 0.3), blow * loud, 0.16, 0.42);
  for (let half = from * 2; half < to * 2; half++) {
    const c = CHORD[CHORDS[part][half]], t = at + (half - from * 2) * 4 * eighth;
    if (chords) mix.put(t, reeds(c.map((x) => hz(x - 12)), 4 * eighth), chords * 0.34 * loud, 0, 0.25);
    if (deep) { mix.put(t, bass(hz(c[0] - 24), 0.5), deep * loud, 0, 0); mix.put(t + 3 * eighth, bass(hz(c[half % 2 ? 0 : 2] - 24), 0.26), deep * 0.7 * loud, 0, 0); }
    if (runs) [0, 1, 2, 1].forEach((x, i) => mix.put(when((half - from * 2) * 4 + i), pluck(hz(c[x]), 0.6, 0.35), runs * loud, i % 2 ? 0.45 : -0.45, 0.25));
  }
  const strokes = {
    // Dha Ge Na Ti · Na Ka Dhin Na: the eight beats of kaherwa.
    tabla: [["ge+na", 1], ["ge", 0.5], ["na", 0.8], ["tin", 0.45], ["na", 0.7], ["ka", 0.55], ["ge+tin", 0.85], ["na", 0.7]],
    dhol: [["boom+slap", 1], ["slap", 0.55], ["slap", 0.8], ["boom", 0.6], ["boom+slap", 0.95], ["slap", 0.55], ["boom", 0.8], ["slap+boom", 0.7]],
  }[beat] ?? [];
  for (let step = 0; step < (to - from) * 8; step++) {
    const [names, v] = strokes[step % 8] ?? [];
    for (const n of names?.split("+") ?? []) mix.put(when(step), drums[n](), v * loud * (0.92 + 0.12 * rnd()) * { ge: 0.85, na: 0.42, tin: 0.36, ka: 0.4, boom: 0.9, slap: 0.42 }[n], n === "ge" || n === "boom" ? -0.1 : 0.14, 0.1);
    if (beat) mix.put(when(step), drums.shake(), (step % 2 ? 0.2 : 0.1) * loud, 0.5, 0.05);
    if (beat === "dhol") {
      if (step % 4 === 2) mix.put(when(step), drums.clap(), 0.5 * loud, -0.35, 0.25);
      if (step % 2) mix.put(when(step), drums.jingle(), 0.4 * loud, 0.4, 0.15);
    }
  }
}

/** The slow tune of an ordinary download. */
function trudge(mix) {
  [[0, 7], [-1, 6], [-2, 5], [-4, 3]].forEach(([low, high], bar) => {
    for (const [at, half, v] of [[0, low - 24, 1], [0.625, low - 17, 0.75]]) mix.put(bar * 1.25 + at, horn(hz(half), 0.42, (t) => 0.13 * Math.exp(-t * 3)), v * 0.8, -0.1, 0.12);
    for (const [at, f] of [[0.3125, 1050], [0.9375, 820]]) mix.put(bar * 1.25 + at, tock(f, 0.9), 0.55, 0.3, 0.3);
    [high, high - 2, high - 3].forEach((half, i) => mix.put(bar * 1.25 + 0.3125 * (i + 1), pluck(hz(half - 12), 0.4, 0.25), 0.5, 0.2, 0.2));
  });
}

function crickets(mix, from, to) {
  for (const [first, every, f, pan] of [[0, 0.66, 4300, -0.7], [0.31, 0.83, 4750, 0.7]]) for (let t = from + first; t < to; t += every)
    mix.put(t, make(0.13, (x) => Math.sin(TAU * f * x) * Math.max(0, Math.sin(TAU * 23 * x)) ** 2 * fade(x, 0.13, 0.1)), 0.05, pan, 0.4);
}

// ------------------------------------------------------------------- the film

/** scenes: as the film describes them. Returns a WAV file. */
export function soundtrack(scenes, seconds) {
  const mix = new Mix(seconds + 0.6);
  const start = scenes.map((s) => s.start);

  trudge(mix);
  mix.stop(start[0] + 5, 0.45);

  const eighth = BEAT.length / 2, bars = (n) => BEAT.first + n * 8 * eighth;
  play(mix, "A", bars(0), eighth, { string: 0.52, chords: 0.45 });
  play(mix, "B", bars(8), eighth, { string: 0, blow: 0.34, runs: 0.2 });
  play(mix, "A", bars(16), eighth, { to: 4, beat: "dhol", string: 0.6, blow: 0.2, deep: 0.8 });
  play(mix, "A", bars(20), eighth, { from: 4, string: 0.5, blow: 0 });
  play(mix, "B", bars(24), eighth, { to: 7, string: 0.3, blow: 0.3, runs: 0.14 });
  // The same words three times, ending exactly where the night begins.
  play(mix, "B", bars(31), eighth, { from: 7, string: 0.4, blow: 0.3, beat: "" });
  [0, 1, 1.5, 2.5, 3.5, 4, 5, 6, 6.5].forEach((s, i) => mix.put(bars(31) + s * eighth, drums[i % 3 === 1 ? "na" : "ge"](), i % 3 === 1 ? 0.45 : 0.9));

  const night = start[6];
  crickets(mix, night + 0.2, night + 10.6);
  A.slice(0, 19).forEach((n) => { const t = night + 0.5 + n.at * 0.31; mix.put(t, bell(hz(n.half + 12), 1.7, 0.5), 0.15, 0.1, 0.7); if (n.at % 8 === 0) mix.put(t, bell(hz(n.half - 5), 2.2, 0.2), 0.12, -0.2, 0.7); });

  const again = start[7], half = 0.25;
  const chase = new Mix(seconds + 0.6);
  play(chase, "A", again, half, { to: 2, beat: "dhol", string: 0.55, deep: 0.8 });
  chase.stop(again + 2.6, 0.4);
  mix.add(chase);
  [3.0, 3.75, 4.5].forEach((t, i) => mix.put(again + t, bell(hz([0, 4, 7][i]), 1.1, 0.3), 0.14, 0, 0.6));
  play(mix, "A", again + 5.5, half, { from: 4, to: 6, beat: "dhol", string: 0.55, blow: 0.22, deep: 0.8 });
  const end = start[8];
  play(mix, "B", end, half, { from: 6, to: 8, beat: "dhol", string: 0.5, blow: 0.28, deep: 0.8 });
  play(mix, "A", end + 4, half, { from: 7, to: 8, beat: "dhol", string: 0.5, blow: 0.28, deep: 0.8 });
  for (const [i, x] of [-12, 0, 4, 7, 12, 16].entries()) mix.put(end + 6 + i * 0.018, pluck(hz(x), 2.4, 0.6), 0.5, (i - 2.5) * 0.2, 0.5);
  mix.put(end + 6, reeds([-12, 0, 4, 7].map(hz), 2.2), 0.3, 0, 0.4);
  EFFECTS.land(mix, end + 6);

  const count = {};
  scenes.forEach((s, n) => {
    for (const [t, name] of s.sounds) EFFECTS[name](mix, s.start + t, (count[name + n] = (count[name + n] ?? -1) + 1));
    // Baaz speaks in every scene but the first and the one where he sleeps.
    if (n !== 0 && n !== 6) for (const [from, , words] of s.captions) for (const [at, sound] of speak(words, 430)) mix.put(s.start + from + 0.15 + at, sound, 0.13, 0.3, 0.15);
  });
  for (const [at, sound] of speak("bijli?", 190)) mix.put(6.15 + at, sound, 0.3, -0.2, 0.3);

  return wav(mix.finish());
}

// node sound.mjs scenes.json out.wav
if (process.argv[1]?.endsWith("sound.mjs")) {
  const { scenes, length } = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  fs.writeFileSync(process.argv[3], soundtrack(scenes, length));
}
