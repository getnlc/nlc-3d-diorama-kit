/**
 * stitch-scenes-kit.mjs — Brand-Neutral Seamless Camera-Handoff Lossless Concat &
 * Optional `xfade` Scene Stitcher, Audio Muxer, Spec Verifier, Fast FFmpeg Contact Sheet
 * & 540p Proxy Generator.
 *
 * Modes:
 *   1. Stitch + continuous Stage 5 audio mux + spec/loudness/splice/seam-diff/SNR/audio-edge/duration verification:
 *      node stitch-scenes-kit.mjs --scenes scene-01.mp4,scene-02.mp4 --audio mix-studio.wav --out final.mp4
 *           [--transition handoff|cut|fade|smoothleft|smoothright|smoothup|smoothdown|wipeleft|wiperight]
 *           [--transition-sec 0] [--kbps 5000] [--max-duration-delta 0.1]
 *           [--max-handoff-mae 22] [--min-handoff-psnr 18] [--min-snr-db 8] [--edge-db -45] [--voice voice.wav]
 *           [--report stitch-report.json] [--sheet-out sheet.jpg] [--proxies-dir proxies/]
 *      (Default: `handoff` lossless 0ms concat for connected 3D worlds sharing exact camera handoffs;
 *       optional per-seam `transition: "fade"` or directional `xfade` when a scene genuinely opts in.)
 *
 *   2. Fast FFmpeg contact sheet (~1-2.5s; avoids raea media sheet hangs):
 *      node stitch-scenes-kit.mjs --sheet --input final.mp4 --out contact-sheet.jpg [--cols 4] [--rows 3] [--tile-width 360]
 *
 *   3. Compressed 540p low-res QC proxies (for remote or long-form QC):
 *      node stitch-scenes-kit.mjs --proxies --input final.mp4 --out-dir proxies/ [--segment-sec 60] [--width 540]
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { evaluatePoseVariety, evaluateShotScaleAndStagingVariety } from "./render-queue-kit.mjs";

function getArg(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--")
    ? process.argv[i + 1]
    : fallback;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

export function probeMedia(filePath) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration,bit_rate,size:stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,sample_rate,channels",
      "-of",
      "json",
      filePath,
    ],
    { encoding: "utf8" }
  );
  const parsed = JSON.parse(out);
  const v = (parsed.streams || []).find((s) => s.codec_type === "video") || {};
  const a = (parsed.streams || []).find((s) => s.codec_type === "audio") || null;

  let fps = null;
  if (v.r_frame_rate && v.r_frame_rate.includes("/")) {
    const [num, den] = v.r_frame_rate.split("/").map(Number);
    if (den) fps = +(num / den).toFixed(3);
  }
  const durationSec = parsed.format?.duration ? +parseFloat(parsed.format.duration).toFixed(3) : 0;
  const bitrateMbps = parsed.format?.bit_rate ? +(parseFloat(parsed.format.bit_rate) / 1e6).toFixed(2) : 0;
  const sizeMB = parsed.format?.size ? +(parseInt(parsed.format.size, 10) / (1024 * 1024)).toFixed(2) : 0;

  return {
    file: filePath,
    durationSec,
    width: v.width || 0,
    height: v.height || 0,
    fps,
    nbFrames: v.nb_frames ? parseInt(v.nb_frames, 10) : null,
    videoCodec: v.codec_name || null,
    bitrateMbps,
    sizeMB,
    audioCodec: a?.codec_name || null,
    audioSampleRate: a?.sample_rate ? parseInt(a.sample_rate, 10) : null,
    audioChannels: a?.channels || null,
  };
}

export function measureLoudness(filePath) {
  const res = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", filePath, "-af", "ebur128=peak=true", "-f", "null", "-"],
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

export function checkSpliceSeams(filePath, seamTimestamps = []) {
  const res = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-i", filePath, "-vf", "blackdetect=d=0.06:pix_th=0.10", "-an", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const log = `${res.stdout || ""}\n${res.stderr || ""}`;
  const blackIntervals = [];
  const rx = /black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)/g;
  let m;
  while ((m = rx.exec(log))) {
    blackIntervals.push({
      start: parseFloat(m[1]),
      end: parseFloat(m[2]),
      duration: parseFloat(m[3]),
    });
  }

  const seamGlitches = [];
  for (const seamT of seamTimestamps) {
    for (const blk of blackIntervals) {
      if (blk.start <= seamT + 0.12 && blk.end >= seamT - 0.12) {
        seamGlitches.push({ seamSec: +seamT.toFixed(3), blackInterval: blk });
      }
    }
  }

  return {
    seamTimestamps: seamTimestamps.map((t) => +t.toFixed(3)),
    blackIntervalCount: blackIntervals.length,
    seamGlitchCount: seamGlitches.length,
    seamGlitches,
    passed: seamGlitches.length === 0,
  };
}

function extractRgbFrame(filePath, which = "first", width = 320, height = 180) {
  const frameBytes = width * height * 3;
  const vf = `scale=${width}:${height}:flags=bilinear,format=rgb24`;
  const args =
    which === "last"
      ? ["-hide_banner", "-v", "error", "-sseof", "-0.25", "-i", filePath, "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
      : ["-hide_banner", "-v", "error", "-i", filePath, "-frames:v", "1", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"];
  const res = spawnSync("ffmpeg", args, { maxBuffer: 32 * 1024 * 1024 });
  if (res.status !== 0 || !res.stdout || res.stdout.length < frameBytes) {
    return null;
  }
  if (which === "last") {
    const numFrames = Math.floor(res.stdout.length / frameBytes);
    const start = (numFrames - 1) * frameBytes;
    return res.stdout.subarray(start, start + frameBytes);
  }
  return res.stdout.subarray(0, frameBytes);
}

export function checkSeamFrameDiffs(entries, seamPlan, opts = {}) {
  const width = opts.width || 320;
  const height = opts.height || 180;
  const maxHandoffMae = Number.isFinite(opts.maxHandoffMae) ? opts.maxHandoffMae : 22.0;
  const minHandoffPsnr = Number.isFinite(opts.minHandoffPsnr) ? opts.minHandoffPsnr : 18.0;
  const results = [];

  for (let k = 0; k < seamPlan.seams.length; k++) {
    const seam = seamPlan.seams[k];
    const fromClip = entries[k]?.file;
    const toClip = entries[k + 1]?.file;
    const isHandoff = seam.transition === "handoff";
    const bufA = fromClip ? extractRgbFrame(fromClip, "last", width, height) : null;
    const bufB = toClip ? extractRgbFrame(toClip, "first", width, height) : null;

    if (!bufA || !bufB || bufA.length !== bufB.length) {
      results.push({
        index: k,
        from: seam.from,
        to: seam.to,
        transition: seam.transition,
        offsetSec: seam.offsetSec,
        mae: null,
        maeNorm: null,
        psnrDb: null,
        informational: !isHandoff,
        passed: !isHandoff,
        error: "Could not extract boundary frames",
      });
      continue;
    }

    let sumAbs = 0;
    let sumSq = 0;
    const n = bufA.length;
    for (let i = 0; i < n; i++) {
      const diff = bufA[i] - bufB[i];
      sumAbs += diff < 0 ? -diff : diff;
      sumSq += diff * diff;
    }
    const mae = +(sumAbs / n).toFixed(2);
    const maeNorm = +(mae / 255).toFixed(4);
    const mse = sumSq / n;
    const psnrDb = mse === 0 ? 99.99 : +(10 * Math.log10((255 * 255) / mse)).toFixed(2);
    const passed = isHandoff ? mae <= maxHandoffMae && psnrDb >= minHandoffPsnr : true;

    results.push({
      index: k,
      from: seam.from,
      to: seam.to,
      transition: seam.transition,
      offsetSec: seam.offsetSec,
      mae,
      maeNorm,
      psnrDb,
      informational: !isHandoff,
      passed,
    });
  }

  const handoffSeams = results.filter((r) => !r.informational);
  const failedCount = results.filter((r) => !r.passed).length;
  return {
    thresholds: { maxHandoffMae, minHandoffPsnr },
    checkedCount: results.length,
    handoffSeamCount: handoffSeams.length,
    failedCount,
    maxObservedHandoffMae: handoffSeams.length
      ? Math.max(...handoffSeams.map((r) => (r.mae ?? 0)))
      : null,
    minObservedHandoffPsnr: handoffSeams.length
      ? Math.min(...handoffSeams.map((r) => (r.psnrDb ?? 99.99)))
      : null,
    seams: results,
    passed: failedCount === 0,
  };
}

function decodeMonoF32(filePath, sampleRate = 16000) {
  const res = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-v", "error", "-i", filePath, "-ac", "1", "-ar", String(sampleRate), "-f", "f32le", "-"],
    { maxBuffer: 128 * 1024 * 1024 }
  );
  if (res.status !== 0 || !res.stdout || res.stdout.length < 4) return null;
  const count = Math.floor(res.stdout.length / 4);
  return new Float32Array(res.stdout.buffer, res.stdout.byteOffset, count);
}

function rmsDbFromSlice(samples, start, len) {
  if (len <= 0) return -120;
  let sumSq = 0;
  for (let i = start; i < start + len; i++) {
    const s = samples[i];
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / len);
  return rms <= 1e-6 ? -120 : +(20 * Math.log10(rms)).toFixed(2);
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))));
  return sorted[idx];
}

export function checkDialogueMusicSnr(audioPath, opts = {}) {
  const minSnrDb = Number.isFinite(opts.minSnrDb) ? opts.minSnrDb : 8.0;
  const sr = 16000;
  const winSamples = Math.round(sr * 0.1); // 100 ms windows
  const mix = decodeMonoF32(audioPath, sr);
  if (!mix || mix.length < winSamples * 10) {
    return {
      mode: "unavailable",
      minSnrDbAllowed: minSnrDb,
      dialogueRmsDb: null,
      bedRmsDb: null,
      snrDb: null,
      passed: true,
    };
  }

  // Skip first/last 0.5s fades when measuring body SNR
  const marginWins = 5;
  const totalWins = Math.floor(mix.length / winSamples);
  const startWin = Math.min(marginWins, Math.floor(totalWins * 0.1));
  const endWin = Math.max(startWin + 1, totalWins - startWin);

  const mixWinDb = [];
  for (let w = startWin; w < endWin; w++) {
    mixWinDb.push(rmsDbFromSlice(mix, w * winSamples, winSamples));
  }

  // If a companion voice stem exists, use exact speech-active vs speech-pause mask on the final mix
  const voicePath = opts.voicePath && fs.existsSync(opts.voicePath) ? opts.voicePath : "";
  if (voicePath) {
    const voice = decodeMonoF32(voicePath, sr);
    if (voice && voice.length >= endWin * winSamples) {
      const speechMixDb = [];
      const pauseMixDb = [];
      for (let w = startWin; w < endWin; w++) {
        const vDb = rmsDbFromSlice(voice, w * winSamples, winSamples);
        const mDb = mixWinDb[w - startWin];
        if (mDb <= -65) continue;
        if (vDb >= -28) speechMixDb.push(mDb);
        else if (vDb <= -48) pauseMixDb.push(mDb);
      }
      if (speechMixDb.length >= 5 && pauseMixDb.length >= 3) {
        speechMixDb.sort((a, b) => a - b);
        pauseMixDb.sort((a, b) => a - b);
        const dialogueRmsDb = +percentile(speechMixDb, 0.5).toFixed(2);
        const bedRmsDb = +percentile(pauseMixDb, 0.5).toFixed(2);
        const snrDb = +(dialogueRmsDb - bedRmsDb).toFixed(2);
        return {
          mode: "voice-masked",
          minSnrDbAllowed: minSnrDb,
          speechWindowCount: speechMixDb.length,
          pauseWindowCount: pauseMixDb.length,
          dialogueRmsDb,
          bedRmsDb,
          snrDb,
          passed: snrDb >= minSnrDb,
        };
      }
    }
  }

  // Standalone mix-only fallback: compare active speech (P85) against music-bed floor (P15)
  const active = mixWinDb.filter((db) => db > -65).sort((a, b) => a - b);
  if (active.length < 10) {
    return {
      mode: "mix-percentile",
      minSnrDbAllowed: minSnrDb,
      dialogueRmsDb: null,
      bedRmsDb: null,
      snrDb: null,
      passed: true,
    };
  }
  const dialogueRmsDb = +percentile(active, 0.85).toFixed(2);
  const bedRmsDb = +percentile(active, 0.15).toFixed(2);
  const snrDb = +(dialogueRmsDb - bedRmsDb).toFixed(2);
  return {
    mode: "mix-percentile",
    minSnrDbAllowed: minSnrDb,
    windowCount: active.length,
    dialogueRmsDb,
    bedRmsDb,
    snrDb,
    passed: snrDb >= minSnrDb,
  };
}

function measureWindowMetrics(buf, takeFromEnd = false, targetFloats = 1920) {
  if (!buf || buf.length < 4) return { rmsDbfs: -120, peakDbfs: -120 };
  const totalFloats = Math.floor(buf.length / 4);
  const floats = new Float32Array(buf.buffer, buf.byteOffset, totalFloats);
  const len = Math.min(totalFloats, targetFloats);
  const start = takeFromEnd ? Math.max(0, totalFloats - len) : 0;
  let sumSq = 0;
  let peak = 0;
  for (let i = start; i < start + len; i++) {
    const s = floats[i];
    const a = s < 0 ? -s : s;
    if (a > peak) peak = a;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, len));
  return {
    rmsDbfs: rms <= 1e-6 ? -120 : +(20 * Math.log10(rms)).toFixed(2),
    peakDbfs: peak <= 1e-6 ? -120 : +(20 * Math.log10(peak)).toFixed(2),
  };
}

export function checkAudioEdges(audioPath, opts = {}) {
  const edgeDb = Number.isFinite(opts.edgeDb) ? opts.edgeDb : -45.0;
  const windowMs = Number.isFinite(opts.windowMs) ? opts.windowMs : 20;
  const sr = 48000;
  const ch = 2;
  const targetFloats = Math.round((windowMs / 1000) * sr) * ch;
  const winSec = (windowMs / 1000).toFixed(4);

  const sofRes = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-v", "error", "-i", audioPath, "-t", winSec, "-ac", String(ch), "-ar", String(sr), "-f", "f32le", "-"],
    { maxBuffer: 8 * 1024 * 1024 }
  );
  const eofRes = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-v", "error", "-sseof", "-0.12", "-i", audioPath, "-ac", String(ch), "-ar", String(sr), "-f", "f32le", "-"],
    { maxBuffer: 8 * 1024 * 1024 }
  );

  const sofMetrics = measureWindowMetrics(sofRes.stdout, false, targetFloats);
  const eofMetrics = measureWindowMetrics(eofRes.stdout, true, targetFloats);
  const sofChop = sofMetrics.rmsDbfs > edgeDb || sofMetrics.peakDbfs > edgeDb;
  const eofChop = eofMetrics.rmsDbfs > edgeDb || eofMetrics.peakDbfs > edgeDb;

  return {
    file: audioPath,
    edgeThresholdDbfs: edgeDb,
    windowMs,
    sof: { ...sofMetrics, chop: sofChop },
    eof: { ...eofMetrics, chop: eofChop },
    sof_chop: sofChop,
    eof_chop: eofChop,
    passed: !sofChop && !eofChop,
  };
}

export function generateContactSheet(inputPath, outPath, opts = {}) {
  const cols = opts.cols || 4;
  const rows = opts.rows || 3;
  const tileWidth = opts.tileWidth || 360;
  const totalTiles = cols * rows;

  const info = probeMedia(inputPath);
  const dur = Math.max(0.2, info.durationSec);
  const sampleFps = Math.max(0.05, totalTiles / dur);

  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  const t0 = Date.now();
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-v",
      "warning",
      "-i",
      path.resolve(inputPath),
      "-vf",
      `fps=${sampleFps.toFixed(4)},scale=${tileWidth}:-1,tile=${cols}x${rows}:margin=6:padding=6:color=0x16213f`,
      "-frames:v",
      "1",
      "-update",
      "1",
      "-q:v",
      "3",
      path.resolve(outPath),
    ],
    { stdio: "inherit" }
  );
  const elapsedSec = +((Date.now() - t0) / 1000).toFixed(2);
  const sizeBytes = fs.statSync(path.resolve(outPath)).size;
  return {
    outPath: path.resolve(outPath),
    cols,
    rows,
    tileWidth,
    elapsedSec,
    sizeBytes,
  };
}

const ALLOWED_TRANSITIONS = new Set([
  "handoff",
  "cut",
  "fade",
  "smoothleft",
  "smoothright",
  "smoothup",
  "smoothdown",
  "wipeleft",
  "wiperight",
]);
const LOSSLESS_TRANSITIONS = new Set(["handoff", "cut"]);

function pickMasterVideoEncoderArgs(kbps = 5000) {
  const targetKbps = Math.max(1500, Math.round(kbps));
  try {
    const out = execFileSync("ffmpeg", ["-hide_banner", "-encoders"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    if (/\blibx264\b/.test(out)) {
      return ["-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "30"];
    }
    if (/\bh264_nvenc\b/.test(out)) {
      return [
        "-c:v",
        "h264_nvenc",
        "-b:v",
        `${targetKbps}k`,
        "-maxrate",
        `${Math.round(targetKbps * 1.4)}k`,
        "-pix_fmt",
        "yuv420p",
        "-r",
        "30",
      ];
    }
    if (/\bh264_mf\b/.test(out)) {
      return ["-c:v", "h264_mf", "-b:v", `${targetKbps}k`, "-pix_fmt", "yuv420p", "-r", "30"];
    }
    if (/\blibopenh264\b/.test(out)) {
      return ["-c:v", "libopenh264", "-b:v", `${targetKbps}k`, "-pix_fmt", "yuv420p", "-r", "30"];
    }
  } catch {
    // Fallback below
  }
  return ["-c:v", "mpeg4", "-q:v", "2", "-pix_fmt", "yuv420p", "-r", "30"];
}

function pickProxyVideoEncoderArgs() {
  try {
    const out = execFileSync("ffmpeg", ["-hide_banner", "-encoders"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    if (/\blibx264\b/.test(out)) return ["-c:v", "libx264", "-preset", "veryfast", "-crf", "28"];
    if (/\bh264_nvenc\b/.test(out)) return ["-c:v", "h264_nvenc", "-b:v", "900k"];
    if (/\bh264_mf\b/.test(out)) return ["-c:v", "h264_mf", "-b:v", "900k"];
    if (/\blibopenh264\b/.test(out)) return ["-c:v", "libopenh264", "-b:v", "900k"];
  } catch {
    // Fallback below
  }
  return ["-c:v", "mpeg4", "-q:v", "6"];
}

export function generateProxies(inputPath, outDir, opts = {}) {
  const targetWidth = opts.width || 540;
  const segmentSec = opts.segmentSec || 60;
  const resolvedIn = path.resolve(inputPath);
  const resolvedOutDir = path.resolve(outDir);
  fs.mkdirSync(resolvedOutDir, { recursive: true });

  const info = probeMedia(resolvedIn);
  const vEncArgs = pickProxyVideoEncoderArgs();
  const t0 = Date.now();
  const clips = [];

  if (info.durationSec <= segmentSec + 2) {
    const outClip = path.join(resolvedOutDir, "proxy-001.mp4");
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "warning",
        "-i",
        resolvedIn,
        "-vf",
        `scale=${targetWidth}:-2`,
        ...vEncArgs,
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        "-movflags",
        "+faststart",
        outClip,
      ],
      { stdio: "inherit" }
    );
    clips.push(probeMedia(outClip));
  } else {
    const pattern = path.join(resolvedOutDir, "proxy-%03d.mp4");
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "warning",
        "-i",
        resolvedIn,
        "-vf",
        `scale=${targetWidth}:-2`,
        ...vEncArgs,
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        "-f",
        "segment",
        "-segment_time",
        String(segmentSec),
        "-reset_timestamps",
        "1",
        pattern,
      ],
      { stdio: "inherit" }
    );
    for (const f of fs.readdirSync(resolvedOutDir).filter((n) => n.endsWith(".mp4")).sort()) {
      clips.push(probeMedia(path.join(resolvedOutDir, f)));
    }
  }

  return {
    outDir: resolvedOutDir,
    targetWidth,
    segmentSec,
    elapsedSec: +((Date.now() - t0) / 1000).toFixed(2),
    clipCount: clips.length,
    clips,
  };
}

function resolveSceneEntries() {
  const scenesArg = getArg("scenes", "");
  if (scenesArg) {
    return {
      manifestMeta: {},
      entries: scenesArg
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((p, idx) => ({ id: `scene-${idx + 1}`, file: path.resolve(p) })),
    };
  }
  const manifestArg = getArg("manifest", "");
  if (manifestArg) {
    const mp = path.resolve(manifestArg);
    const baseDir = path.dirname(mp);
    const raw = JSON.parse(fs.readFileSync(mp, "utf8"));
    const list = Array.isArray(raw) ? raw : raw.scenes || [];
    const manifestMeta = Array.isArray(raw) ? {} : raw;
    return {
      manifestMeta,
      entries: list.map((s, idx) => ({
        id: s.id || `scene-${idx + 1}`,
        file: path.resolve(baseDir, s.out || `out/${s.id}.mp4`),
        exitTransition: s.exitTransition ?? s.transition,
        act: s.act,
        actShift: s.actShift === true,
        allowActDissolve: s.allowActDissolve === true,
        allowNonHandoffSeam: s.allowNonHandoffSeam === true,
        seamReason: typeof s.seamReason === "string" ? s.seamReason.trim() : "",
        transitionSec: s.transitionSec,
        padTailSec: s.padTailSec,
        kbps: s.kbps,
      })),
    };
  }
  const dirArg = getArg("clips-dir", "");
  if (dirArg) {
    const dp = path.resolve(dirArg);
    return {
      manifestMeta: {},
      entries: fs
        .readdirSync(dp)
        .filter((f) => f.endsWith(".mp4"))
        .sort()
        .map((f, idx) => ({ id: path.basename(f, ".mp4") || `scene-${idx + 1}`, file: path.join(dp, f) })),
    };
  }
  return { manifestMeta: {}, entries: [] };
}

function normalizeTransitionName(rawName, fallback = "handoff") {
  const raw = String(rawName || fallback).trim().toLowerCase();
  const name = raw === "crossfade" || raw === "dissolve" || raw === "xfade" ? "fade" : raw;
  if (!ALLOWED_TRANSITIONS.has(name)) {
    throw new Error(
      `Invalid transition "${rawName}". Allowed: ${[...ALLOWED_TRANSITIONS].join(", ")}`
    );
  }
  return name;
}

export function buildSeamPlan(entries, inputProbes, opts = {}) {
  const defaultTransition = normalizeTransitionName(opts.defaultTransition ?? "handoff", "handoff");
  const defaultTransitionSec = Number.isFinite(opts.defaultTransitionSec)
    ? opts.defaultTransitionSec
    : LOSSLESS_TRANSITIONS.has(defaultTransition)
      ? 0
      : 0.4;
  const cliTransitionOverride = opts.cliTransitionOverride ? normalizeTransitionName(opts.cliTransitionOverride, defaultTransition) : "";
  const cliAllowNonHandoff = Boolean(opts.cliAllowNonHandoffSeam);
  const cliSeamReason = typeof opts.cliSeamReason === "string" ? opts.cliSeamReason.trim() : "";
  const hasCliSecOverride = typeof opts.cliTransitionSecOverride === "number" && Number.isFinite(opts.cliTransitionSecOverride);
  const seams = [];
  let runningDur = inputProbes[0]?.durationSec || 0;

  for (let k = 0; k < entries.length - 1; k++) {
    const entry = entries[k];
    const nextEntry = entries[k + 1];
    const rawTransition = cliTransitionOverride || entry.exitTransition || defaultTransition;
    const transition = normalizeTransitionName(rawTransition, defaultTransition);
    const actA = entry.act !== undefined && entry.act !== null ? String(entry.act).trim() : "";
    const actB = nextEntry.act !== undefined && nextEntry.act !== null ? String(nextEntry.act).trim() : "";
    const isDifferentAct = Boolean(actA && actB && actA !== actB);
    const isDissolve = transition === "fade";
    const isPlannedActDissolve =
      isDissolve && (entry.actShift === true || entry.allowActDissolve === true || isDifferentAct);
    if (transition !== "handoff") {
      const seamApproved =
        isPlannedActDissolve ||
        (entry.allowNonHandoffSeam === true && Boolean(entry.seamReason)) ||
        (cliAllowNonHandoff && Boolean(cliSeamReason));
      if (!seamApproved) {
        throw new Error(
          `Blocked non-handoff seam "${entry.id}" -> "${nextEntry.id}" (transition="${rawTransition}") without explicit allowNonHandoffSeam: true + seamReason (or intentional Act-shift dissolve via actShift: true / distinct act IDs). ` +
            `Tactile 3D scenes within an Act MUST glide seamlessly across scene boundaries using handoffShotFrom + default "handoff" lossless 0ms concat. ` +
            `Between discrete 3D diorama Acts, declare exitTransition: "dissolve" (0.35-0.45s) with distinct act IDs or actShift: true (or set allowNonHandoffSeam: true and seamReason / --allow-non-handoff-seam --seam-reason "...").`
        );
      }
    }
    const isLossless = LOSSLESS_TRANSITIONS.has(transition);
    const rawDur =
      isLossless
        ? 0
        : hasCliSecOverride
          ? opts.cliTransitionSecOverride
          : entry.transitionSec ?? entry.padTailSec ?? (defaultTransitionSec > 0 ? defaultTransitionSec : 0.4);
    const d = isLossless ? 0 : Math.max(0, Number(rawDur) || 0);
    const nextDur = inputProbes[k + 1]?.durationSec || 0;
    const safeD = d > 0 ? Math.min(d, Math.max(0.05, runningDur * 0.45), Math.max(0.05, nextDur * 0.45)) : 0;
    const offset = +(runningDur - safeD).toFixed(4);

    seams.push({
      index: k,
      from: entry.id,
      to: nextEntry.id,
      transition: safeD > 0 ? transition : isLossless ? transition : "cut",
      transitionSec: +safeD.toFixed(4),
      offsetSec: offset,
      ...(transition !== "handoff"
        ? {
            allowNonHandoffSeam: true,
            ...(isPlannedActDissolve ? { plannedActDissolve: true, actFrom: actA || null, actTo: actB || null } : {}),
            seamReason:
              entry.seamReason ||
              cliSeamReason ||
              (isDifferentAct ? `Intentional Act-shift dissolve (${actA} -> ${actB})` : "Intentional 3D diorama Act-shift dissolve"),
          }
        : {}),
    });
    runningDur = runningDur + nextDur - safeD;
  }

  return {
    seams,
    expectedDurationSec: +runningDur.toFixed(4),
    usesXfade: seams.some((s) => !LOSSLESS_TRANSITIONS.has(s.transition) && s.transitionSec > 0),
  };
}

function main() {
  if (hasFlag("sheet")) {
    const input = getArg("input");
    const out = getArg("out", "contact-sheet.jpg");
    if (!input) throw new Error("--sheet requires --input <video.mp4> --out <sheet.jpg>");
    const res = generateContactSheet(input, out, {
      cols: parseInt(getArg("cols", "4"), 10),
      rows: parseInt(getArg("rows", "3"), 10),
      tileWidth: parseInt(getArg("tile-width", "360"), 10),
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (hasFlag("proxies")) {
    const input = getArg("input");
    const outDir = getArg("out-dir", "proxies");
    if (!input) throw new Error("--proxies requires --input <video.mp4> --out-dir <dir>");
    const res = generateProxies(input, outDir, {
      width: parseInt(getArg("width", "540"), 10),
      segmentSec: parseInt(getArg("segment-sec", "60"), 10),
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  const { manifestMeta, entries } = resolveSceneEntries();
  const clips = entries.map((e) => e.file);
  if (!clips.length) {
    throw new Error(
      "Usage: node stitch-scenes-kit.mjs --scenes s1.mp4,s2.mp4 [--audio mix.wav] [--transition smoothleft] [--transition-sec 0.4] --out final.mp4 | --sheet ... | --proxies ..."
    );
  }
  for (const c of clips) {
    if (!fs.existsSync(c)) throw new Error("Missing scene clip: " + c);
  }

  const audioPath = getArg("audio", "") ? path.resolve(getArg("audio")) : "";
  if (audioPath && !fs.existsSync(audioPath)) throw new Error("Missing --audio: " + audioPath);
  const outPath = path.resolve(getArg("out", "final.mp4"));
  const reportOut = getArg("report", "");
  const sheetOut = getArg("sheet-out", "");
  const proxiesDir = getArg("proxies-dir", "");
  const maxTruePeak = parseFloat(getArg("max-true-peak", "-1.5"));
  const maxDurationDelta = parseFloat(getArg("max-duration-delta", "0.1"));
  const maxHandoffMae = parseFloat(getArg("max-handoff-mae", "22"));
  const minHandoffPsnr = parseFloat(getArg("min-handoff-psnr", "18"));
  const minSnrDb = parseFloat(getArg("min-snr-db", "8"));
  const edgeDb = parseFloat(getArg("edge-db", "-45"));
  const voiceArg = getArg("voice", "");
  const autoVoicePath =
    !voiceArg && audioPath
      ? path.join(path.dirname(audioPath), "voice.wav")
      : "";
  const voicePath = voiceArg
    ? path.resolve(voiceArg)
    : autoVoicePath && fs.existsSync(autoVoicePath)
      ? autoVoicePath
      : "";
  const cliTransition = getArg("transition", "");
  const cliTransitionSec = getArg("transition-sec", "");
  const cliAllowNonHandoffSeam = hasFlag("allow-non-handoff-seam");
  const cliSeamReason = getArg("seam-reason", "");
  const defaultTransition = cliTransition || manifestMeta.transition || "handoff";
  const defaultTransitionSec =
    cliTransitionSec !== ""
      ? parseFloat(cliTransitionSec)
      : typeof manifestMeta.transitionSec === "number"
        ? manifestMeta.transitionSec
        : LOSSLESS_TRANSITIONS.has(defaultTransition.toLowerCase())
          ? 0
          : 0.4;
  const targetKbps = parseInt(getArg("kbps", String(entries[0]?.kbps || 5000)), 10);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const inputProbes = clips.map((c) => probeMedia(c));
  const audioProbe = audioPath ? probeMedia(audioPath) : null;
  const seamPlan = buildSeamPlan(entries, inputProbes, {
    defaultTransition,
    defaultTransitionSec,
    cliTransitionOverride: cliTransition || "",
    cliTransitionSecOverride: cliTransitionSec !== "" ? parseFloat(cliTransitionSec) : null,
    cliAllowNonHandoffSeam,
    cliSeamReason,
  });
  const seamTimestamps = seamPlan.seams.map((s) => s.offsetSec);

  const t0 = Date.now();
  let stitchMode = "lossless-concat";
  if (!seamPlan.usesXfade || clips.length === 1) {
    // Preserve fast lossless `-f concat -c copy` path whenever all seams are `"cut"` or transitionSec === 0
    const tmpList = path.join(os.tmpdir(), `stage3d-concat-${process.pid}-${Date.now()}.txt`);
    const listContent = clips
      .map((c) => `file '${c.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`)
      .join("\n");
    fs.writeFileSync(tmpList, listContent + "\n", "utf8");
    try {
      const ffArgs = ["-y", "-v", "warning", "-f", "concat", "-safe", "0", "-i", tmpList];
      if (audioPath) {
        ffArgs.push(
          "-i",
          audioPath,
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
          outPath
        );
      } else {
        ffArgs.push("-c", "copy", "-movflags", "+faststart", outPath);
      }
      execFileSync("ffmpeg", ffArgs, { stdio: "inherit" });
    } finally {
      try {
        fs.unlinkSync(tmpList);
      } catch {
        // ignore
      }
    }
  } else {
    // Smooth directional `xfade` filtergraph with exact probed cumulative offsets
    stitchMode = "xfade";
    const ffArgs = ["-y", "-v", "warning"];
    for (const c of clips) {
      ffArgs.push("-i", c);
    }
    const audioInputIdx = clips.length;
    if (audioPath) {
      ffArgs.push("-i", audioPath);
    }

    const filterParts = [];
    for (let i = 0; i < clips.length; i++) {
      filterParts.push(`[${i}:v]fps=30,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[vin${i}]`);
    }

    let prevLabel = "vin0";
    for (let k = 0; k < seamPlan.seams.length; k++) {
      const seam = seamPlan.seams[k];
      const nextIn = `vin${k + 1}`;
      const outLabel = k === seamPlan.seams.length - 1 ? "vout" : `vx${k}`;
      if (LOSSLESS_TRANSITIONS.has(seam.transition) || seam.transitionSec <= 0) {
        filterParts.push(`[${prevLabel}][${nextIn}]concat=n=2:v=1:a=0[${outLabel}]`);
      } else {
        filterParts.push(
          `[${prevLabel}][${nextIn}]xfade=transition=${seam.transition}:duration=${seam.transitionSec.toFixed(4)}:offset=${seam.offsetSec.toFixed(4)}[${outLabel}]`
        );
      }
      prevLabel = outLabel;
    }

    const vEncArgs = pickMasterVideoEncoderArgs(targetKbps);
    ffArgs.push("-filter_complex", filterParts.join(";"), "-map", `[${prevLabel}]`);
    if (audioPath) {
      ffArgs.push(
        "-map",
        `${audioInputIdx}:a:0`,
        ...vEncArgs,
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        "48000",
        "-movflags",
        "+faststart",
        "-shortest",
        outPath
      );
    } else {
      ffArgs.push(...vEncArgs, "-an", "-movflags", "+faststart", outPath);
    }
    execFileSync("ffmpeg", ffArgs, { stdio: "inherit" });
  }
  const stitchElapsedSec = +((Date.now() - t0) / 1000).toFixed(2);

  const finalMedia = probeMedia(outPath);
  const loudness = finalMedia.audioCodec ? measureLoudness(outPath) : { lufs: null, truePeakDbtp: null };
  const splice = checkSpliceSeams(outPath, seamTimestamps);
  const seamFrameDiffs = checkSeamFrameDiffs(entries, seamPlan, {
    maxHandoffMae,
    minHandoffPsnr,
  });
  const audioCheckTarget = audioPath || (finalMedia.audioCodec ? outPath : "");
  const dialogueMusicSnr = audioCheckTarget
    ? checkDialogueMusicSnr(audioCheckTarget, { voicePath, minSnrDb })
    : { mode: "none", passed: true };
  const audioEdges = audioCheckTarget
    ? checkAudioEdges(audioCheckTarget, { edgeDb, windowMs: 20 })
    : { sof_chop: false, eof_chop: false, passed: true };
  const truePeakPassed =
    loudness.truePeakDbtp === null ? true : loudness.truePeakDbtp <= maxTruePeak;
  const audioDurationSec = audioProbe ? audioProbe.durationSec : null;
  const durationDeltaSec =
    audioDurationSec !== null ? +Math.abs(finalMedia.durationSec - audioDurationSec).toFixed(3) : null;
  const durationParityPassed =
    durationDeltaSec === null ? true : durationDeltaSec <= maxDurationDelta;
  const zeroBlackFramesPassed = splice.blackIntervalCount === 0;

  // Cross-scene Pose Variety monotony guard across stitched scene clips (reads sibling `.render.json` telemetry when present)
  const scenePoseInputs = entries.map((e) => {
    const outDir = path.dirname(e.file);
    const stem = path.basename(e.file, path.extname(e.file));
    const candidates = [
      path.join(outDir, `${stem}.render.json`),
      `${e.file}.render.json`,
      path.join(outDir, `${e.id}.render.json`),
    ];
    let rjData = null;
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        try {
          rjData = JSON.parse(fs.readFileSync(c, "utf8"));
          break;
        } catch {
          // ignore unreadable render.json
        }
      }
    }
    return {
      id: e.id,
      characterPoseTelemetry: rjData?.characterPoseTelemetry || {},
      characterPoseBeatCounts: rjData?.characterPoseBeatCounts || {},
      openingPoses: rjData?.openingPoses || {},
      intentionalMotifReasons: rjData?.intentionalMotifReasons || {},
      cameraDistanceRange: rjData?.cameraDistanceRange || null,
      castLayoutSignature: rjData?.castLayoutSignature || null,
    };
  });
  const poseVariety = evaluatePoseVariety(scenePoseInputs, {
    allowIntentionalMotifReason: manifestMeta.allowIntentionalMotifReason,
    intentionalMotifReasons: manifestMeta.intentionalMotifReasons,
  });
  for (const pv of poseVariety.violations) {
    console.error(`[stitch-scenes] FAIL pose-variety: ${pv.message}`);
  }
  const shotScaleStaging = evaluateShotScaleAndStagingVariety(scenePoseInputs, {
    allowFlatCameraDistanceReason: manifestMeta.allowFlatCameraDistanceReason,
    allowGluedCastLineupReason: manifestMeta.allowGluedCastLineupReason,
  });
  for (const sv of shotScaleStaging.violations) {
    console.error(`[stitch-scenes] FAIL shot-scale-staging (${sv.type}): ${sv.message}`);
  }

  const sheet = sheetOut
    ? generateContactSheet(outPath, sheetOut, {
        cols: parseInt(getArg("cols", "4"), 10),
        rows: parseInt(getArg("rows", "3"), 10),
        tileWidth: parseInt(getArg("tile-width", "360"), 10),
      })
    : null;

  const proxies = proxiesDir
    ? generateProxies(outPath, proxiesDir, {
        width: parseInt(getArg("width", "540"), 10),
        segmentSec: parseInt(getArg("segment-sec", "60"), 10),
      })
    : null;

  const report = {
    ok:
      splice.passed &&
      seamFrameDiffs.passed &&
      dialogueMusicSnr.passed &&
      audioEdges.passed &&
      zeroBlackFramesPassed &&
      truePeakPassed &&
      durationParityPassed &&
      poseVariety.ok &&
      shotScaleStaging.ok &&
      finalMedia.durationSec > 0,
    stitchMode,
    stitchElapsedSec,
    inputClipCount: clips.length,
    expectedDurationSec: seamPlan.expectedDurationSec,
    audioDurationSec,
    durationDeltaSec,
    maxDurationDeltaAllowedSec: maxDurationDelta,
    durationParityPassed,
    zeroBlackFramesPassed,
    seams: seamPlan.seams,
    finalMedia,
    loudness,
    maxTruePeakAllowedDbtp: maxTruePeak,
    truePeakPassed,
    splice,
    seamFrameDiffs,
    dialogueMusicSnr,
    audioEdges,
    poseVariety,
    shotScaleStaging,
    sheet,
    proxies,
  };

  if (reportOut) {
    const rp = path.resolve(reportOut);
    fs.mkdirSync(path.dirname(rp), { recursive: true });
    fs.writeFileSync(rp, JSON.stringify(report, null, 2));
  }

  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    process.exitCode = 1;
  }
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  try {
    main();
  } catch (err) {
    console.error("[stitch-scenes] ERROR:", err.message || err);
    process.exit(1);
  }
}
