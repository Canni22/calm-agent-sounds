// Loudness and silence measurements that mirror the PeonPing registry checks:
// integrated loudness (ITU-R BS.1770, K-weighted, gated), true-ish peak, and trailing silence below -35 dBFS.

/** Biquad with fixed coefficients (direct form I). */
function biquad(x, b0, b1, b2, a1, a2) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/** K-weighting filter coefficients for any sample rate (BS.1770-4 derivation). */
function kWeight(x, rate) {
  // stage 1: high shelf
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / rate);
  const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const s1 = biquad(x, (Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0);
  // stage 2: high pass
  f0 = 38.13547087602444; Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / rate);
  a0 = 1 + K / Q + K * K;
  return biquad(s1, 1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0);
}

/** Integrated loudness in LUFS, or null for clips shorter than 0.5 s (the registry skips those too). */
export function lufs(samples, rate) {
  if (samples.length / rate < 0.5) return null;
  const y = kWeight(samples, rate);
  const block = Math.round(0.4 * rate);
  const hop = Math.round(0.1 * rate);
  const powers = [];
  for (let s = 0; s + block <= y.length; s += hop) {
    let sum = 0;
    for (let i = s; i < s + block; i++) sum += y[i] * y[i];
    powers.push(sum / block);
  }
  const L = (p) => -0.691 + 10 * Math.log10(p);
  let gated = powers.filter((p) => L(p) > -70);
  if (!gated.length) return -Infinity;
  const rel = L(gated.reduce((a, b) => a + b, 0) / gated.length) - 10;
  gated = gated.filter((p) => L(p) > rel);
  return L(gated.reduce((a, b) => a + b, 0) / gated.length);
}

/** Seconds of trailing audio below `db` dBFS (sample amplitude), like ffmpeg silencedetect. */
export function trailingSilence(samples, rate, db = -35) {
  const limit = Math.pow(10, db / 20);
  let last = samples.length - 1;
  while (last > 0 && Math.abs(samples[last]) < limit) last--;
  return (samples.length - 1 - last) / rate;
}

export function peakDb(samples) {
  let p = 0;
  for (const v of samples) p = Math.max(p, Math.abs(v));
  return 20 * Math.log10(p);
}

/** Read a 16-bit mono WAV written by engine.wav(). */
export function readWav(buf) {
  const rate = buf.readUInt32LE(24);
  const n = (buf.length - 44) / 2;
  const s = new Float64Array(n);
  for (let i = 0; i < n; i++) s[i] = buf.readInt16LE(44 + i * 2) / 32768;
  return { samples: s, rate };
}
