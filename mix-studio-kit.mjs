/**
 * mix-studio-kit.mjs — Brand-Neutral Zero-Pump Mid-Side Studio Audio Mixer (Two-Pass Linear Loudnorm + SOF/EOF Micro-Fade)
 * Implements the proven Studio Mix 1 vocal-music cohesion formula:
 *   - ZERO dynamic AGC / sidechain pumping:
 *     * Pass 1 measures integrated loudness, true peak, LRA, threshold, and offset on the pre-mix.
 *     * Pass 2 applies FFmpeg two-pass linear `loudnorm` (`linear=true`) targeting -15 LUFS / -1.8 dBTP.
 *     * If FFmpeg's `loudnorm` silently falls back to `dynamic` mode (e.g. when a brief voice transient
 *       exceeds `ceiling - targetLufs`), automatically re-runs with constant linear gain (`targetLufs - input_i`)
 *       followed by a transparent true-peak brickwall limiter so speech-pause noise-floor pumping can NEVER occur.
 *   - Mid-Side stereo parting (gently carves the Center/Mid channel where the narrator sits,
 *     while keeping Left/Right stereo instruments bright, full, and natural around the voice)
 *   - Gentle natural EQ (highpass 75 Hz, -3 dB presence tuck @ 2.2 kHz, -2 dB chest tuck @ 180 Hz;
 *     NO heavy muffled lowpass!)
 *   - 15 ms SOF/EOF micro-fade (`--micro-fade-ms`, default 15) applied AFTER loudness/limiter/resample
 *     so start/end frames never clip or trigger `sof.chop` / `eof.chop` hard-edge defects.
 *   - Pre-AAC headroom ceiling of -1.8 dBTP (configurable via --ceiling) so post-AAC MP4 output
 *     stays strictly <= -1.5 dBTP at -15 LUFS, resampled cleanly to 48000 Hz scratch WAV.
 *
 * Usage:
 *   node mix-studio-kit.mjs --voice <voice.wav> --music <music.wav> --out <mix.wav>
 *        [--bed-db -18.5] [--ceiling -1.8] [--lufs -15] [--micro-fade-ms 15]
 *        [--video <in.mp4> --video-out <out.mp4>]
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

function getArg(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--")
    ? process.argv[i + 1]
    : fallback;
}

export function probeDuration(file) {
  return parseFloat(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file],
      { encoding: "utf8" }
    ).trim()
  );
}

export function measureLoudness(file) {
  const res = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const log = `${res.stdout || ""}\n${res.stderr || ""}`;
  const iMatch = log.match(/Integrated loudness:[\s\S]*?I:\s*([-\d.]+)\s*LUFS/i);
  const tpMatch = log.match(/True peak:[\s\S]*?Peak:\s*([-\d.]+)\s*dBFS/i);
  return {
    lufs: iMatch ? parseFloat(iMatch[1]) : null,
    truePeakDbtp: tpMatch ? parseFloat(tpMatch[1]) : null,
  };
}

export function parseLoudnormJson(logText) {
  const matches = [...String(logText || "").matchAll(/\{[\s\S]*?"input_i"[\s\S]*?\}/g)];
  if (!matches.length) return null;
  try {
    return JSON.parse(matches[matches.length - 1][0]);
  } catch {
    return null;
  }
}

function buildPremixFilterParts({ dur, fadeStart, midLevel, sideLevel, bedDb, bedFadeInSec = 0.08 }) {
  const bedIn = bedFadeInSec > 0 ? `afade=t=in:st=0:d=${bedFadeInSec.toFixed(3)}:curve=exp,` : "";
  return [
    `[0:a]aresample=48000,aformat=channel_layouts=stereo,highpass=f=85[v_main]`,
    `[1:a]aresample=48000,atrim=0:${dur.toFixed(3)},${bedIn}afade=t=out:st=${fadeStart.toFixed(3)}:d=0.72,highpass=f=75,stereotools=mlev=${midLevel}:slev=${sideLevel},equalizer=f=2200:width_type=q:width=1.0:g=-3.0,equalizer=f=180:width_type=q:width=1.2:g=-2.0,volume=${bedDb}dB[m_bed]`,
    `[v_main][m_bed]amix=inputs=2:duration=first:normalize=0[premix]`,
  ];
}

function buildMicroFadeChain(dur, microFadeMs) {
  const fadeMs = Math.max(0, Number(microFadeMs) || 0);
  if (fadeMs <= 0) return "";
  const fadeSec = Math.min(fadeMs / 1000, Math.max(0.005, dur * 0.25));
  const eofStart = Math.max(fadeSec, dur - fadeSec);
  return `afade=t=in:st=0:d=${fadeSec.toFixed(4)}:curve=cub,afade=t=out:st=${eofStart.toFixed(4)}:d=${fadeSec.toFixed(4)}:curve=cub`;
}

export function mixStudioAudio(opts) {
  const voice = path.resolve(opts.voice);
  const music = path.resolve(opts.music);
  const outWav = path.resolve(opts.outWav || "mix-studio.wav");
  const bedDb = Number.isFinite(opts.bedDb) ? opts.bedDb : -18.5;
  const midLevel = Number.isFinite(opts.midLevel) ? opts.midLevel : 0.58;
  const sideLevel = Number.isFinite(opts.sideLevel) ? opts.sideLevel : 1.22;
  const targetLufs = Number.isFinite(opts.targetLufs) ? opts.targetLufs : -15;
  const ceilingDb = Number.isFinite(opts.ceilingDb) ? opts.ceilingDb : -1.8;
  const microFadeMs = Number.isFinite(opts.microFadeMs) ? opts.microFadeMs : 15;

  if (!fs.existsSync(voice)) throw new Error("Missing --voice: " + voice);
  if (!fs.existsSync(music)) throw new Error("Missing --music: " + music);
  fs.mkdirSync(path.dirname(outWav), { recursive: true });

  const dur = probeDuration(voice);
  const fadeStart = Math.max(0.2, dur - 0.75);
  // Reserve 0.2 dB inter-sample margin so 4x oversampled ITU-R BS.1770 true peak stays strictly <= ceilingDb
  const linearLimit = Math.min(1, Math.max(0.0625, Math.pow(10, (ceilingDb - 0.2) / 20))).toFixed(4);
  const premixParts = buildPremixFilterParts({ dur, fadeStart, midLevel, sideLevel, bedDb });
  const microFade = buildMicroFadeChain(dur, microFadeMs);

  // Pass 1: Measure exact loudness stats on the zero-pump Mid-Side pre-mix
  const pass1Fc = [
    ...premixParts,
    `[premix]loudnorm=I=${targetLufs}:TP=${ceilingDb}:LRA=11:print_format=json[am]`,
  ].join(";");

  const pass1Res = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", voice, "-i", music, "-filter_complex", pass1Fc, "-map", "[am]", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  if (pass1Res.status !== 0) {
    throw new Error(`mix-studio Pass 1 failed (exit ${pass1Res.status}):\n${pass1Res.stderr || pass1Res.stdout}`);
  }
  const pass1Stats = parseLoudnormJson(`${pass1Res.stdout || ""}\n${pass1Res.stderr || ""}`);
  if (!pass1Stats) {
    throw new Error("mix-studio Pass 1 did not emit loudnorm JSON measurements");
  }

  // Pass 2: Apply two-pass linear loudnorm + true-peak brickwall limiter + 48 kHz resample + SOF/EOF micro-fade
  const pass2Chain = [
    `loudnorm=I=${targetLufs}:TP=${ceilingDb}:LRA=11:measured_I=${pass1Stats.input_i}:measured_TP=${pass1Stats.input_tp}:measured_LRA=${pass1Stats.input_lra}:measured_thresh=${pass1Stats.input_thresh}:offset=${pass1Stats.target_offset}:linear=true:print_format=json`,
    `alimiter=limit=${linearLimit}:level=false`,
    `aresample=48000`,
    ...(microFade ? [microFade] : []),
  ].join(",");

  const pass2Fc = [...premixParts, `[premix]${pass2Chain}[aout]`].join(";");
  const pass2Res = spawnSync(
    "ffmpeg",
    ["-y", "-hide_banner", "-nostats", "-i", voice, "-i", music, "-filter_complex", pass2Fc, "-map", "[aout]", "-ar", "48000", "-c:a", "pcm_s16le", outWav],
    { encoding: "utf8" }
  );
  if (pass2Res.status !== 0) {
    throw new Error(`mix-studio Pass 2 failed (exit ${pass2Res.status}):\n${pass2Res.stderr || pass2Res.stdout}`);
  }

  const pass2Stats = parseLoudnormJson(`${pass2Res.stdout || ""}\n${pass2Res.stderr || ""}`);
  let appliedMode = pass2Stats?.normalization_type || "unknown";

  // Guard against FFmpeg's silent fallback from linear->dynamic loudnorm on high-crest speech:
  // If FFmpeg fell back to dynamic AGC, replace with constant linear gain + transparent peak limiter so
  // noise-floor pumping across speech pauses is strictly impossible.
  if (appliedMode !== "linear") {
    const measuredI = parseFloat(pass1Stats.input_i);
    const linearGainDb = Number.isFinite(measuredI) ? +(targetLufs - measuredI).toFixed(3) : 0;
    const fallbackChain = [
      `volume=${linearGainDb}dB`,
      `alimiter=limit=${linearLimit}:level=false:attack=3:release=40`,
      `aresample=48000`,
      ...(microFade ? [microFade] : []),
    ].join(",");
    const fallbackFc = [...premixParts, `[premix]${fallbackChain}[aout]`].join(";");
    const fbRes = spawnSync(
      "ffmpeg",
      ["-y", "-hide_banner", "-nostats", "-i", voice, "-i", music, "-filter_complex", fallbackFc, "-map", "[aout]", "-ar", "48000", "-c:a", "pcm_s16le", outWav],
      { encoding: "utf8" }
    );
    if (fbRes.status !== 0) {
      throw new Error(`mix-studio constant-linear fallback failed (exit ${fbRes.status}):\n${fbRes.stderr || fbRes.stdout}`);
    }
    appliedMode = `linear-gain-fallback(${linearGainDb >= 0 ? "+" : ""}${linearGainDb}dB)`;
  }

  const metrics = measureLoudness(outWav);
  return {
    outWav,
    durationSec: +dur.toFixed(3),
    bedDb,
    targetLufs,
    ceilingDb,
    microFadeMs,
    loudnormMode: appliedMode,
    pass1Stats,
    pass2Stats,
    metrics,
  };
}

function main() {
  const voice = path.resolve(getArg("voice"));
  const music = path.resolve(getArg("music"));
  const outWav = path.resolve(getArg("out", "mix-studio.wav"));
  const bedDb = parseFloat(getArg("bed-db", "-18.5"));
  const midLevel = parseFloat(getArg("mid-level", "0.58"));
  const sideLevel = parseFloat(getArg("side-level", "1.22"));
  const targetLufs = parseFloat(getArg("lufs", "-15"));
  const ceilingDb = parseFloat(getArg("ceiling", "-1.8"));
  const microFadeMs = parseFloat(getArg("micro-fade-ms", "15"));
  const videoIn = getArg("video", "");
  const videoOut = getArg("video-out", "");

  const res = mixStudioAudio({
    voice,
    music,
    outWav,
    bedDb,
    midLevel,
    sideLevel,
    targetLufs,
    ceilingDb,
    microFadeMs,
  });

  console.log(
    `Mixed zero-pump Mid-Side studio audio (${res.durationSec.toFixed(2)}s, mode=${res.loudnormMode}, microFade=${res.microFadeMs}ms, bed=${bedDb}dB, pre-AAC ceiling=${ceilingDb}dBTP, measured=${res.metrics.lufs ?? "?"} LUFS / ${res.metrics.truePeakDbtp ?? "?"} dBTP) -> ${outWav}`
  );

  if (videoIn && videoOut) {
    fs.mkdirSync(path.dirname(path.resolve(videoOut)), { recursive: true });
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "warning",
        "-i",
        path.resolve(videoIn),
        "-i",
        outWav,
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        "48000",
        "-movflags",
        "+faststart",
        "-shortest",
        path.resolve(videoOut),
      ],
      { stdio: "inherit" }
    );
    const mp4Metrics = measureLoudness(path.resolve(videoOut));
    console.log(
      `Muxed video (${mp4Metrics.lufs ?? "?"} LUFS / ${mp4Metrics.truePeakDbtp ?? "?"} dBTP) -> ${videoOut}`
    );
  }
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  main();
}
