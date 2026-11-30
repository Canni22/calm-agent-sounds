/*
 * A small synthesizer for interface sounds. No dependencies, no samples.
 *
 * Building blocks:
 *   - strike(): struck instruments built from partials that each ring with their own decay
 *     (marimba, felt, wood, kalimba, glass, celesta, bell)
 *   - tone(): an oscillator with an exponential pitch glide and a smooth envelope
 *   - noise(): filtered noise with an optional band-pass sweep (air, whooshes, breath)
 *   - finish(): DC filter, short room reverb, tail trim, click-free edges, peak normalization
 *   - loop(): renders a pattern three times and keeps the middle cycle, so loops are seamless
 *   - wav(): 16-bit mono PCM with deterministic dither
 *
 * Everything is deterministic: the same recipe always renders byte-identical files.
 */

export const RATE = 44100;
const TAU = Math.PI * 2;

/** Seeded random numbers (mulberry32), so noise and dither are reproducible. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Frequency of a note name such as "A4", "F#5" or "Bb3" (equal temperament, A4 = 440 Hz). */
export function hz(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Unknown note: ${name}`);
  const midi = (Number(m[3]) + 1) * 12 + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** An empty buffer of the given length in seconds. */
export function buffer(seconds) {
  return new Float32Array(Math.ceil(seconds * RATE));
}

/*
 * Struck instruments. Each partial is [ratio to the fundamental, gain, ring time in seconds (to -60 dB)].
 * "mallet" adds a short, soft knock at the start; "attack" softens the first milliseconds.
 */
export const INSTRUMENTS = {
  marimba: { attack: 0.0015, mallet: 0.35, partials: [[1, 1, 0.9], [3.93, 0.26, 0.22], [9.17, 0.07, 0.07]] },
  felt: { attack: 0.006, mallet: 0.08, partials: [[1, 1, 1.0], [2, 0.12, 0.35], [3, 0.03, 0.15]] },
  wood: { attack: 0.0008, mallet: 0.55, partials: [[1, 1, 0.12], [2.76, 0.42, 0.06], [5.4, 0.18, 0.03], [8.93, 0.07, 0.016]] },
  kalimba: { attack: 0.001, mallet: 0.25, partials: [[1, 1, 1.2], [5.4, 0.16, 0.18], [13.9, 0.04, 0.05]] },
  glass: { attack: 0.002, mallet: 0.15, partials: [[1, 1, 1.6], [2.32, 0.32, 0.9], [4.25, 0.16, 0.45], [6.63, 0.07, 0.22]] },
  celesta: { attack: 0.0015, mallet: 0.2, partials: [[1, 1, 1.3], [2, 0.28, 0.6], [3, 0.06, 0.3], [4.2, 0.08, 0.2]] },
  bell: {
    attack: 0.001,
    mallet: 0.2,
    partials: [[0.5, 0.2, 2.2], [1, 1, 1.8], [1.19, 0.28, 1.1], [1.5, 0.22, 0.9], [2, 0.26, 0.7], [2.74, 0.1, 0.35], [3, 0.07, 0.25]],
  },
};

/**
 * Strike an instrument once.
 * @param {Float32Array} out  buffer to add into
 * @param {object} o
 * @param {number} o.at        start time in seconds
 * @param {number} o.freq      fundamental in Hz
 * @param {string} o.instrument key of INSTRUMENTS
 * @param {number} [o.gain=1]
 * @param {number} [o.length=1] scales all ring times (0.3 = short UI blip)
 * @param {number} [o.bright=1] gain factor per octave for upper partials (below 1 = darker)
 * @param {number} [o.seed=1]  seed for the mallet knock
 */
export function strike(out, { at = 0, freq, instrument, gain = 1, length = 1, bright = 1, seed = 1 }) {
  const inst = INSTRUMENTS[instrument];
  if (!inst) throw new Error(`Unknown instrument: ${instrument}`);
  const start = Math.round(at * RATE);
  const attack = Math.max(1, Math.round(inst.attack * RATE));
  for (const [ratio, partGain, ring] of inst.partials) {
    const f = freq * ratio;
    if (f > RATE * 0.42) continue; // keep well below Nyquist
    const t60 = ring * length;
    const k = Math.exp(Math.log(0.001) / (t60 * RATE)); // -60 dB after t60 seconds
    const g = gain * partGain * (ratio > 1 ? Math.pow(bright, Math.log2(ratio)) : 1);
    const n = Math.min(out.length - start, Math.ceil(t60 * RATE));
    const w = (TAU * f) / RATE;
    let env = 1;
    for (let i = 0; i < n; i++) {
      const a = i < attack ? i / attack : 1;
      out[start + i] += g * a * env * Math.sin(w * i);
      env *= k;
    }
  }
  if (inst.mallet > 0) {
    noise(out, {
      at,
      dur: 0.006,
      gain: gain * inst.mallet * 0.35,
      attack: 0.0005,
      release: 0.005,
      lowpass: Math.min(freq * 5, 9000),
      seed,
    });
  }
}

const WAVES = {
  sine: (p) => Math.sin(p),
  // a rounder sine with a little warmth from the 2nd and 3rd harmonic
  soft: (p) => Math.sin(p) + 0.12 * Math.sin(2 * p) + 0.04 * Math.sin(3 * p),
  // band-limited triangle (odd harmonics 1, 3, 5)
  triangle: (p) => Math.sin(p) - Math.sin(3 * p) / 9 + Math.sin(5 * p) / 25,
};

/**
 * A sustained tone with an exponential glide from `freq` to `to`.
 * The envelope rises with a raised-cosine attack and falls with a raised-cosine release.
 */
export function tone(out, { at = 0, dur, freq, to = freq, wave = 'sine', attack = 0.005, release = 0.05, gain = 1 }) {
  const fn = WAVES[wave];
  if (!fn) throw new Error(`Unknown wave: ${wave}`);
  const start = Math.round(at * RATE);
  const n = Math.min(out.length - start, Math.round(dur * RATE));
  const a = Math.max(1, Math.round(attack * RATE));
  const r = Math.max(1, Math.round(release * RATE));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = freq * Math.pow(to / freq, t);
    let env = 1;
    if (i < a) env = 0.5 - 0.5 * Math.cos((Math.PI * i) / a);
    if (i > n - r) env *= 0.5 - 0.5 * Math.cos((Math.PI * (n - i)) / r);
    out[start + i] += gain * env * fn(phase);
    phase += (TAU * f) / RATE;
  }
}

/** Biquad filter (RBJ cookbook), coefficients can be updated per sample for sweeps. */
class Biquad {
  constructor() {
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  set(type, f, q = 0.707) {
    const w = (TAU * Math.min(f, RATE * 0.45)) / RATE;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b0, b1, b2;
    if (type === 'lowpass') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
    else if (type === 'highpass') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
    else [b0, b1, b2] = [alpha, 0, -alpha]; // bandpass, 0 dB peak
    const a0 = 1 + alpha;
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/**
 * Filtered noise. Use `lowpass`/`highpass` for a fixed color or `sweep: { from, to }`
 * for a band-pass that glides (exponentially) over the duration.
 * Pass `period` (seconds) to repeat the same noise, for seamless loops.
 */
export function noise(out, { at = 0, dur, gain = 1, attack = 0.005, release = 0.05, lowpass, highpass, sweep, q = 1, seed = 1, period }) {
  const rand = rng(seed);
  const start = Math.round(at * RATE);
  const n = Math.min(out.length - start, Math.round(dur * RATE));
  const a = Math.max(1, Math.round(attack * RATE));
  const r = Math.max(1, Math.round(release * RATE));
  const table = period ? Float32Array.from({ length: Math.round(period * RATE) }, () => rand() * 2 - 1) : null;
  const lp = lowpass ? new Biquad() : null;
  const hp = highpass ? new Biquad() : null;
  const bp = sweep ? new Biquad() : null;
  lp?.set('lowpass', lowpass);
  hp?.set('highpass', highpass);
  for (let i = 0; i < n; i++) {
    let x = table ? table[i % table.length] : rand() * 2 - 1;
    if (bp) {
      if (i % 16 === 0) bp.set('bandpass', sweep.from * Math.pow(sweep.to / sweep.from, i / n), q);
      x = bp.run(x);
    }
    if (lp) x = lp.run(x);
    if (hp) x = hp.run(x);
    let env = 1;
    if (i < a) env = 0.5 - 0.5 * Math.cos((Math.PI * i) / a);
    if (i > n - r) env *= 0.5 - 0.5 * Math.cos((Math.PI * (n - i)) / r);
    out[start + i] += gain * env * x;
  }
}

/** Short mono room (four damped combs and two allpasses). Returns a new buffer. */
export function reverb(input, { mix = 0.12, room = 0.6, damp = 0.4 } = {}) {
  const scale = RATE / 44100;
  const combs = [1116, 1188, 1277, 1356].map((d) => ({ buf: new Float32Array(Math.round(d * scale * 0.6)), i: 0, store: 0 }));
  const alls = [556, 441].map((d) => ({ buf: new Float32Array(Math.round(d * scale * 0.6)), i: 0 }));
  const feedback = 0.6 + room * 0.3;
  const out = new Float32Array(input.length);
  for (let n = 0; n < input.length; n++) {
    const x = input[n] * 0.25;
    let acc = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.store = y * (1 - damp) + c.store * damp;
      c.buf[c.i] = x + c.store * feedback;
      c.i = (c.i + 1) % c.buf.length;
      acc += y;
    }
    for (const ap of alls) {
      const b = ap.buf[ap.i];
      ap.buf[ap.i] = acc + b * 0.5;
      ap.i = (ap.i + 1) % ap.buf.length;
      acc = b - acc;
    }
    out[n] = input[n] + acc * mix;
  }
  return out;
}

function dcBlock(buf) {
  let x1 = 0;
  let y1 = 0;
  const r = 1 - (TAU * 18) / RATE;
  for (let i = 0; i < buf.length; i++) {
    const y = buf[i] - x1 + r * y1;
    x1 = buf[i];
    y1 = y;
    buf[i] = y;
  }
}

function peak(buf) {
  let p = 0;
  for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i]));
  return p;
}

function normalize(buf, peakDb) {
  const p = peak(buf);
  if (p === 0) return;
  const g = Math.pow(10, peakDb / 20) / p;
  for (let i = 0; i < buf.length; i++) buf[i] *= g;
}

/** Cut the silent tail: keep until the signal stays below `db` relative to the peak, plus 10 ms. */
function trimTail(buf, db = -66) {
  const limit = peak(buf) * Math.pow(10, db / 20);
  let end = buf.length - 1;
  while (end > 0 && Math.abs(buf[end]) < limit) end--;
  return buf.slice(0, Math.min(buf.length, end + Math.round(0.01 * RATE)));
}

function fadeEdges(buf, inMs = 0.5, outMs = 12) {
  const a = Math.round((inMs / 1000) * RATE);
  const r = Math.min(buf.length, Math.round((outMs / 1000) * RATE));
  for (let i = 0; i < a; i++) buf[i] *= i / a;
  for (let i = 0; i < r; i++) buf[buf.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / r);
}

/** DC filter, reverb, tail trim, click-free edges, peak normalization. */
export function finish(buf, { space, peakDb = -12, trimDb = -66 } = {}) {
  dcBlock(buf);
  let out = space ? reverb(buf, space) : buf;
  out = trimTail(out, trimDb);
  fadeEdges(out);
  normalize(out, peakDb);
  return out;
}

/**
 * A seamless loop: the pattern is drawn into three cycles, the reverb runs over all of them,
 * and the middle cycle is kept. Its start continues exactly where its end leaves off.
 * @param {number} seconds cycle length
 * @param {(out: Float32Array, cycleStart: number) => void} draw called once per cycle
 */
export function loop(seconds, draw, { space, peakDb = -20 } = {}) {
  const n = Math.round(seconds * RATE);
  const buf = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) draw(buf, c * seconds);
  dcBlock(buf);
  const wet = space ? reverb(buf, space) : buf;
  const out = wet.slice(n, 2 * n);
  normalize(out, peakDb);
  return out;
}

/** Round a frequency so that a whole number of periods fits into `seconds` (phase-continuous loops). */
export function fitToLoop(freq, seconds) {
  return Math.max(1, Math.round(freq * seconds)) / seconds;
}

/** 16-bit mono PCM WAV with deterministic triangular dither. */
export function wav(samples, seed = 7) {
  const rand = rng(seed);
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (offset, s) => [...s].forEach((ch, i) => data.setUint8(offset + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  data.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); // PCM
  data.setUint16(22, 1, true); // mono
  data.setUint32(24, RATE, true);
  data.setUint32(28, RATE * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  text(36, 'data');
  data.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const dither = (rand() - rand()) / 32768;
    const s = Math.max(-1, Math.min(1, samples[i] + dither));
    data.setInt16(44 + i * 2, Math.round(s * 32767), true);
  }
  return new Uint8Array(data.buffer);
}

/** Basic measurements for checks and documentation. */
export function measure(samples) {
  let p = 0;
  let sum = 0;
  let dc = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    p = Math.max(p, Math.abs(v));
    sum += v * v;
    dc += v;
  }
  const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  return {
    seconds: samples.length / RATE,
    peakDb: db(p),
    rmsDb: db(Math.sqrt(sum / samples.length)),
    dc: dc / samples.length,
    first: samples[0],
    last: samples[samples.length - 1],
  };
}
