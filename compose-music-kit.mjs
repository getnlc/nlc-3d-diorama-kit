/**
 * compose-music-kit.mjs — Brand-Neutral, 100% Grid-Locked Procedural Music Engine
 * Generates clean, upbeat, continuous gap-free music of ANY duration obeying ALL 5
 * Musical Grid & Sync Invariants:
 *   1. Strict bar/beat grid lock (zero wall-clock mid-bar chord shifts)
 *   2. Consistent 4/4 (8-step / 16-step) meter across all layers (zero 6-vs-8 clashes)
 *   3. ZERO master-bus stereo delay on drums/bass (zero ghost kicks or off-beat echoes)
 *   4. Zero-latency percussion transients (kick & clap/snare peak right at t = 0.000s)
 *   5. Diatonic bass-chord harmony lock (zero minor-7th clashing over major-7th chords)
 *
 * Styles:
 *   --style acoustic-strings  (124 BPM, Bright D Major — upbeat explainer)
 *   --style modern-tech       (126 BPM, E Dorian / G Major — clean pulse)
 *   --style hybrid-drive      (128 BPM, Bright A Major / F#m — tech bass + acoustic chops)
 *
 * Usage:
 *   node compose-music-kit.mjs --style acoustic-strings --duration 165 --out music.wav [--bpm 124] [--seed 8080124]
 */

import fs from "node:fs";
import path from "node:path";

const SR = 48000;
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

function getArg(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class StereoMix {
  constructor(n) { this.n = n; this.L = new Float32Array(n); this.R = new Float32Array(n); }
  addMono(startSample, samples, gain = 1, pan = 0) {
    const gL = gain * Math.cos(((pan + 1) * Math.PI) / 4), gR = gain * Math.sin(((pan + 1) * Math.PI) / 4);
    const s0 = Math.max(0, Math.round(startSample)), end = Math.min(this.n, s0 + samples.length);
    for (let i = s0; i < end; i++) { const v = samples[i - s0]; this.L[i] += v * gL; this.R[i] += v * gR; }
  }
  addStereo(startSample, Lbuf, Rbuf, gain = 1) {
    const s0 = Math.max(0, Math.round(startSample)), end = Math.min(this.n, s0 + Lbuf.length);
    for (let i = s0; i < end; i++) { this.L[i] += Lbuf[i - s0] * gain; this.R[i] += Rbuf[i - s0] * gain; }
  }
}

function synthKick(vel = 0.80) {
  const len = Math.ceil(0.20 * SR), out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    phase += (2 * Math.PI * (48 + 115 * Math.exp(-t * 52))) / SR;
    const click = t < 0.006 ? Math.sin(2 * Math.PI * 2200 * t) * Math.exp(-t * 420) * 0.22 : 0;
    out[i] = Math.tanh((Math.sin(phase) * Math.min(1, t / 0.0018) * Math.exp(-t * 15.5) + click) * 1.15) * vel * 0.72;
  }
  return out;
}

function synthClapSnare(vel = 0.66, rng = Math.random) {
  const len = Math.ceil(0.125 * SR), out = new Float32Array(len);
  let hp = 0, prev = 0, lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const n = (rng() * 2 - 1) * Math.min(1, t / 0.001) * Math.exp(-t * 42);
    hp = 0.80 * (hp + n - prev); prev = n;
    lp += 0.42 * (hp - lp);
    const body = Math.sin(2 * Math.PI * (205 + 150 * Math.exp(-t * 110)) * t) * Math.min(1, t / 0.001) * Math.exp(-t * 48) * 0.36;
    out[i] = Math.tanh((lp * 1.05 + body) * 1.15) * vel * 0.56;
  }
  return out;
}

function synthHiHat(open = false, vel = 0.36, rng = Math.random) {
  const len = Math.ceil((open ? 0.14 : 0.038) * SR), out = new Float32Array(len);
  let hp1 = 0, prev1 = 0, hp2 = 0, prev2 = 0;
  const decay = open ? 26 : 105;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const metal = Math.sin(2 * Math.PI * 6420 * t) * 0.24 + Math.sin(2 * Math.PI * 8190 * t) * 0.18 + Math.sin(2 * Math.PI * 9730 * t) * 0.14;
    const raw = ((rng() * 2 - 1) * 0.84 + metal * 0.32) * Math.min(1, t / 0.001) * Math.exp(-t * decay);
    hp1 = 0.85 * (hp1 + raw - prev1); prev1 = raw;
    hp2 = 0.82 * (hp2 + hp1 - prev2); prev2 = hp1;
    out[i] = hp2 * vel * 0.40;
  }
  return out;
}

function synthFunkBass(midi, durSec, vel = 0.80, bright = 0.60) {
  const f = midiToFreq(midi), len = Math.ceil((durSec + 0.08) * SR), out = new Float32Array(len);
  let lp1 = 0, lp2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.003) * (0.44 + 0.56 * Math.exp(-t * 6.5)) * (t > durSec ? Math.exp(-(t - durSec) * 32) : 1);
    if (env < 1e-5 && t > 0.015) break;
    const w = 2 * Math.PI * f * t;
    const osc = Math.sin(w) * 0.74 + Math.sin(w * 2) * 0.34 + Math.sin(w * 3) * 0.16 + Math.sin(w * 4) * 0.07;
    const alpha = Math.min(0.46, (2 * Math.PI * ((260 + bright * 280) + (540 + bright * 680) * Math.exp(-t * 26))) / SR);
    lp1 += alpha * (osc - lp1); lp2 += alpha * (lp1 - lp2);
    out[i] = Math.tanh(lp2 * 1.32) * env * vel * 0.62;
  }
  return out;
}

function synthChordChop(midis, durSec, vel = 0.56, bright = 0.68) {
  const len = Math.ceil((durSec + 0.20) * SR), L = new Float32Array(len), R = new Float32Array(len);
  for (let idx = 0; idx < midis.length; idx++) {
    const f = midiToFreq(midis[idx]), pan = -0.45 + (idx / Math.max(1, midis.length - 1)) * 0.9;
    const gL = Math.cos(((pan + 1) * Math.PI) / 4) * 0.25, gR = Math.sin(((pan + 1) * Math.PI) / 4) * 0.25;
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 6.4) * (t > durSec ? Math.exp(-(t - durSec) * 22) : 1);
      if (env < 1e-5 && t > 0.015) break;
      const w = 2 * Math.PI * f * t;
      const tone = Math.sin(w) * 0.78 + Math.sin(w * 2) * 0.30 + Math.sin(w * 3) * 0.12;
      const alpha = Math.min(0.38, (2 * Math.PI * (760 + bright * 900 * Math.exp(-t * 16))) / SR);
      lp += alpha * (tone * env * vel - lp);
      L[i] += lp * gL; R[i] += lp * gR;
    }
  }
  return { L, R };
}

function synthAcousticStrum(midis, vel = 0.64, rng = Math.random) {
  const len = Math.ceil(0.30 * SR), L = new Float32Array(len), R = new Float32Array(len);
  for (let sIdx = 0; sIdx < midis.length; sIdx++) {
    const f = midiToFreq(midis[sIdx]), period = Math.max(4, Math.round(SR / f)), buf = new Float32Array(period);
    const delaySamp = Math.round(sIdx * 0.003 * SR);
    let prev = 0;
    for (let i = 0; i < period; i++) {
      prev = prev * 0.58 + ((rng() * 2 - 1) * 0.65 + Math.sin(Math.PI * (i / period)) * 0.45) * 0.42;
      buf[i] = prev * vel;
    }
    let mean = 0; for (let i = 0; i < period; i++) mean += buf[i]; mean /= period;
    for (let i = 0; i < period; i++) buf[i] -= mean;
    const pan = -0.42 + (sIdx / Math.max(1, midis.length - 1)) * 0.84;
    const gL = Math.cos(((pan + 1) * Math.PI) / 4) * 0.28, gR = Math.sin(((pan + 1) * Math.PI) / 4) * 0.28;
    let idx = 0, lp = 0;
    for (let i = delaySamp; i < len; i++) {
      const t = (i - delaySamp) / SR, cur = buf[idx], next = buf[(idx + 1) % period];
      buf[idx] = (cur * 0.52 + next * 0.48) * 0.990; idx = (idx + 1) % period;
      lp += 0.32 * (cur - lp);
      const env = Math.exp(-t * 8.4);
      L[i] += lp * env * gL; R[i] += lp * env * gR;
    }
  }
  return { L, R };
}

function synthPizzicato(midi, vel = 0.80, rng = Math.random) {
  const f = midiToFreq(midi), period = Math.max(4, Math.round(SR / f)), len = Math.ceil(0.36 * SR);
  const out = new Float32Array(len), buf = new Float32Array(period);
  let prev = 0;
  for (let i = 0; i < period; i++) {
    prev = prev * 0.65 + ((rng() * 2 - 1) * 0.50 + Math.sin(Math.PI * (i / period)) * 0.65) * 0.35;
    buf[i] = prev * vel;
  }
  let mean = 0; for (let i = 0; i < period; i++) mean += buf[i]; mean /= period;
  for (let i = 0; i < period; i++) buf[i] -= mean;
  let idx = 0, lp1 = 0, lp2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR, cur = buf[idx], next = buf[(idx + 1) % period];
    buf[idx] = (cur * 0.54 + next * 0.46) * 0.991; idx = (idx + 1) % period;
    lp1 += 0.24 * (cur - lp1); lp2 += 0.30 * (lp1 - lp2);
    out[i] = lp2 * 1.18 * Math.exp(-t * 6.2) * 0.86;
  }
  return out;
}

function synthWarmPad(midis, durSec, vel = 0.40, cut0 = 740, cut1 = 1260) {
  const relSec = 0.55, len = Math.ceil((durSec + relSec) * SR), L = new Float32Array(len), R = new Float32Array(len);
  const atk = Math.min(0.14, durSec * 0.25);
  for (let idx = 0; idx < midis.length; idx++) {
    const baseF = midiToFreq(midis[idx]), detunes = [-0.0036, 0, 0.0038];
    const pan = -0.48 + (idx / Math.max(1, midis.length - 1)) * 0.96;
    const gL = Math.cos(((pan + 1) * Math.PI) / 4) * 0.22, gR = Math.sin(((pan + 1) * Math.PI) / 4) * 0.22;
    let ph = [idx * 1.2, idx * 2.5, idx * 3.9], lpL = 0, lpR = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR, u = Math.min(1, t / Math.max(0.1, durSec));
      const eAtk = t < atk ? (t / atk) * (t / atk) * (3 - 2 * (t / atk)) : 1;
      const eRel = t > durSec ? Math.max(0, 1 - (t - durSec) / relSec) : 1;
      const env = eAtk * (eRel * eRel * (3 - 2 * eRel));
      if (env < 1e-5 && t > atk) break;
      let sL = 0, sR = 0;
      for (let v = 0; v < 3; v++) {
        ph[v] += (2 * Math.PI * baseF * (1 + detunes[v])) / SR;
        const p = ph[v], w = Math.sin(p) * 0.70 + Math.sin(p * 2) * 0.36 + Math.sin(p * 3) * 0.20 + Math.sin(p * 4) * 0.10;
        if (v === 0) sL += w * 0.55; else if (v === 1) { sL += w * 0.45; sR += w * 0.45; } else sR += w * 0.55;
      }
      const alpha = Math.min(0.36, (2 * Math.PI * (cut0 + (cut1 - cut0) * u)) / SR);
      lpL += alpha * (sL - lpL); lpR += alpha * (sR - lpR);
      L[i] += lpL * env * vel * gL; R[i] += lpR * env * vel * gR;
    }
  }
  return { L, R };
}

function synthSubDrone(midi, durSec, vel = 0.48) {
  const relSec = 0.35, f = midiToFreq(midi), len = Math.ceil((durSec + relSec) * SR), out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / SR, eAtk = t < 0.05 ? (t / 0.05) ** 2 * (3 - 2 * (t / 0.05)) : 1;
    const eRel = t > durSec ? Math.max(0, 1 - (t - durSec) / relSec) : 1;
    const env = eAtk * (eRel * eRel * (3 - 2 * eRel));
    if (env < 1e-5 && t > 0.05) break;
    const w = 2 * Math.PI * f * t;
    out[i] = Math.tanh((Math.sin(w) * 0.85 + Math.sin(w * 2) * 0.18) * 1.05) * env * vel * 0.48;
  }
  return out;
}

function synthFeltPiano(midi, durSec, vel = 0.56) {
  const f = midiToFreq(midi), len = Math.ceil((durSec + 0.45) * SR), out = new Float32Array(len);
  let lp = 0;
  const alpha = Math.min(0.36, (2 * Math.PI * (1150 + vel * 480)) / SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 1.25) * (t > durSec ? Math.exp(-(t - durSec) * 5.5) : 1);
    if (env < 1e-5 && t > 0.03) break;
    const w = 2 * Math.PI * f * t;
    const tone = Math.sin(w) * 0.84 + Math.sin(w * 2.001) * 0.32 * Math.exp(-t * 1.7) + Math.sin(w * 3.004) * 0.12 * Math.exp(-t * 3.2);
    lp += alpha * (tone * env * vel - lp);
    out[i] = lp * 0.50;
  }
  return out;
}

function masterBusClean(mix, durationSec, reverbWet = 0.13) {
  const n = mix.n, outL = new Float32Array(n), outR = new Float32Array(n);
  const combL = [1151, 1453, 1789, 2113], combR = [1193, 1499, 1831, 2161], gains = [0.64, 0.62, 0.59, 0.56];
  const runRev = (inp, delays) => {
    const acc = new Float32Array(n);
    for (let c = 0; c < delays.length; c++) {
      const buf = new Float32Array(delays[c]);
      let idx = 0, lp = 0;
      for (let i = 0; i < n; i++) {
        const y = buf[idx]; lp = lp * 0.46 + y * 0.54;
        buf[idx] = inp[i] + lp * gains[c]; idx = (idx + 1) % delays[c];
        acc[i] += y * 0.25;
      }
    }
    return acc;
  };
  const rL = runRev(mix.L, combL), rR = runRev(mix.R, combR);
  const fadeStart = Math.max(0.5, durationSec - 1.0);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let fade = t < 0.02 ? t / 0.02 : (t > fadeStart ? Math.max(0, 1 - (t - fadeStart) / 0.95) : 1);
    fade = fade * fade * (3 - 2 * fade);
    outL[i] = Math.tanh((mix.L[i] + (rL[i] * 0.7 + rR[i] * 0.3) * reverbWet) * 0.96) * fade;
    outR[i] = Math.tanh((mix.R[i] + (rR[i] * 0.7 + rL[i] * 0.3) * reverbWet) * 0.96) * fade;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
  const sc = peak > 0 ? 0.86 / peak : 1;
  for (let i = 0; i < n; i++) { outL[i] *= sc; outR[i] *= sc; }
  return { L: outL, R: outR };
}

function writeWav(filePath, L, R) {
  const n = L.length, dataSize = n * 4, buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + dataSize, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  let off = 44;
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), off);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), off + 2);
    off += 4;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
}

const PROGRESSIONS = {
  "acoustic-strings": {
    defaultBpm: 124,
    cycle: [
      { root: 38, gtr: [50, 54, 57, 62], pad: [50, 54, 57, 62, 66], pizz: [50, 54, 57, 62, 57, 54, 52, 57] },
      { root: 35, gtr: [47, 50, 54, 59], pad: [47, 50, 54, 59, 62], pizz: [47, 50, 54, 59, 57, 54, 50, 54] },
      { root: 43, gtr: [47, 50, 55, 59], pad: [43, 50, 55, 59, 62], pizz: [50, 55, 59, 62, 59, 55, 50, 55] },
      { root: 45, gtr: [49, 52, 57, 61], pad: [45, 52, 57, 61, 64], pizz: [52, 57, 61, 64, 61, 57, 52, 57] }
    ]
  },
  "modern-tech": {
    defaultBpm: 126,
    cycle: [
      { root: 40, pass: 10, chop: [52, 55, 59, 62], pad: [52, 55, 59, 62, 66] },
      { root: 36, pass: 9,  chop: [48, 52, 55, 59], pad: [48, 52, 55, 59, 62] },
      { root: 38, pass: 9,  chop: [50, 54, 57, 62], pad: [50, 54, 57, 62, 64] },
      { root: 43, pass: 9,  chop: [55, 59, 62, 66], pad: [55, 59, 62, 66, 69] }
    ]
  },
  "hybrid-drive": {
    defaultBpm: 128,
    cycle: [
      { root: 45, pass: 9,  chop: [57, 61, 64, 68], pad: [57, 61, 64, 68, 71], pizz: [57, 61, 64, 68, 64, 61, 59, 61] },
      { root: 42, pass: 10, chop: [54, 57, 61, 64], pad: [54, 57, 61, 64, 68], pizz: [54, 57, 61, 64, 61, 57, 54, 57] },
      { root: 38, pass: 9,  chop: [50, 54, 57, 61], pad: [50, 54, 57, 61, 64], pizz: [50, 54, 57, 61, 64, 61, 57, 54] },
      { root: 40, pass: 9,  chop: [52, 56, 59, 64], pad: [52, 56, 59, 64, 66], pizz: [52, 56, 59, 64, 61, 59, 56, 59] }
    ]
  }
};

function main() {
  const style = getArg("style", "acoustic-strings");
  const spec = PROGRESSIONS[style];
  if (!spec) throw new Error(`Unknown --style "${style}". Choose: ${Object.keys(PROGRESSIONS).join(", ")}`);
  const bpm = parseFloat(getArg("bpm", String(spec.defaultBpm)));
  const duration = Math.max(8, parseFloat(getArg("duration", "24.5")));
  const seed = parseInt(getArg("seed", "8080124"), 10);
  const outPath = path.resolve(getArg("out", `music-${style}.wav`));

  const rng = makeRng(seed);
  const mix = new StereoMix(Math.ceil((duration + 0.6) * SR));
  const beat = 60 / bpm, bar = beat * 4, sixteenth = beat / 4;
  const totalBars = Math.ceil((duration - 0.5) / bar);

  for (let bIdx = 0; bIdx < totalBars; bIdx++) {
    const b = spec.cycle[bIdx % spec.cycle.length];
    const t0 = bIdx * bar;
    const isLast = bIdx === totalBars - 1;
    const full = bIdx >= 4 || totalBars <= 6;
    const energy = 0.88 + Math.min(0.24, (bIdx / Math.max(1, totalBars)) * 0.24);
    const dur = isLast ? bar + 0.8 : bar;

    mix.addMono(t0 * SR, synthSubDrone(b.root, dur, 0.48), 0.48, 0.0);
    const pad = synthWarmPad(b.pad, dur, 0.36 * energy, 740, 1180);
    mix.addStereo(t0 * SR, pad.L, pad.R, 0.56);

    if (style === "acoustic-strings") {
      b.gtr.forEach((m, i) => mix.addMono((t0 + i * 0.005) * SR, synthFeltPiano(m, bar * 0.85, 0.52 * energy), 0.42, -0.24 + i * 0.16));
    }

    for (let step = 0; step < 16; step++) {
      const t = t0 + step * sixteenth;
      if (t >= duration - 0.25) break;
      const tail = isLast && step >= 10 ? 0.55 : 1.0;

      if (step === 0 || step === 4 || step === 8 || step === 12) {
        mix.addMono(t * SR, synthKick((step % 8 === 0 ? 0.78 : 0.60) * tail), 0.68, 0.0);
      }
      if (step === 4 || step === 12) {
        mix.addMono(t * SR, synthClapSnare((full ? 0.76 : 0.60) * tail, rng), 0.62, step === 4 ? -0.07 : 0.07);
      }
      if (step % 2 === 0 || full) {
        mix.addMono(t * SR, synthHiHat(step === 14 && full, (step % 4 === 2 ? 0.40 : 0.22) * tail, rng), 0.42, step % 4 === 2 ? 0.22 : -0.22);
      }

      if (style === "acoustic-strings") {
        if (step === 2 || step === 6 || step === 10 || step === 14) {
          const st = synthAcousticStrum(b.gtr, (full ? 0.74 : 0.60) * tail, rng);
          mix.addStereo(t * SR, st.L, st.R, 0.66);
        }
        if (step % 4 === 0) mix.addMono(t * SR, synthPizzicato(b.root, 0.82 * tail, rng), 0.74, -0.20);
        else if (step % 4 === 2) mix.addMono(t * SR, synthPizzicato(b.root + 7, 0.68 * tail, rng), 0.64, -0.16);
        if (step % 2 === 0) mix.addMono(t * SR, synthPizzicato(b.pizz[step / 2], (step % 4 === 0 ? 0.72 : 0.54) * tail, rng), 0.56, 0.22);
      } else {
        const bassMap = { 0: 0, 2: 12, 6: 7, 8: 0, 10: 12, 14: b.pass };
        if (step in bassMap) {
          mix.addMono(t * SR, synthFunkBass(b.root + bassMap[step], 0.13, (step % 8 === 0 ? 0.84 : 0.68) * tail, 0.64), 0.68, -0.06);
        }
        if (style === "modern-tech") {
          if (step === 2 || step === 10 || (full && (step === 6 || step === 14))) {
            const ch = synthChordChop(b.chop, 0.13, (full ? 0.62 : 0.50) * tail, 0.70);
            mix.addStereo(t * SR, ch.L, ch.R, 0.56);
          }
        } else {
          if (step === 2 || step === 6 || step === 10 || step === 14) {
            const st = synthAcousticStrum(b.chop, (full ? 0.72 : 0.58) * tail, rng);
            mix.addStereo(t * SR, st.L, st.R, 0.58);
          }
          if (step === 2 || step === 10) {
            const ch = synthChordChop(b.chop, 0.13, (full ? 0.54 : 0.42) * tail, 0.78);
            mix.addStereo(t * SR, ch.L, ch.R, 0.44);
          }
          if (full && step % 2 === 0) mix.addMono(t * SR, synthPizzicato(b.pizz[step / 2], (step % 4 === 0 ? 0.68 : 0.50) * tail, rng), 0.46, 0.24);
        }
      }
    }
  }

  const out = masterBusClean(mix, duration, style === "acoustic-strings" ? 0.14 : 0.12);
  writeWav(outPath, out.L, out.R);
  console.log(`Composed ${style} (${bpm} BPM, ${duration.toFixed(1)}s, ${totalBars} bars) -> ${outPath}`);
}

main();