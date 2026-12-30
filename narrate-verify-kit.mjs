/**
 * narrate-verify-kit.mjs — Brand-Neutral ElevenLabs TTS Generator + Mandatory Voice Fidelity Check
 * Enforces the Narration Voice Fidelity Rule:
 *   1. Queries GET /v1/voices/{voiceId}?with_settings=true to inspect verified models & preview_url.
 *   2. Automatically selects the best verified model from high_quality_base_model_ids (prefers
 *      eleven_v4_turbo -> eleven_v4 -> verified_languages[0] -> never blindly guesses eleven_v3!).
 *   3. Uses untouched native voice defaults unless explicitly overridden by the owner.
 *   4. Measures objective median fundamental pitch (F0 Hz) on BOTH official preview_url and generated
 *      narration, failing loudly if pitch drifts > maxDriftPct (default 20%).
 *
 * Usage:
 *   ELEVENLABS_API_KEY=... node narrate-verify-kit.mjs --voice <voiceId> --script <script.json> --out <voice.wav> [--timing <timing.json>]
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

function getArg(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function enforcePaidTtsCircuitBreaker(scriptPath, outWav) {
  const joined = `${path.basename(scriptPath)} ${path.basename(outWav)} ${outWav}`.toLowerCase();
  if (/(^|[\\/_.-])(qc[-_]?scratch|scratch[-_]?voice|scratch|draft[-_]?tts|stage3[-_]?tts)([\\/_.-]|$)/.test(joined)) {
    throw new Error(
      `BLOCKED BY PAID-TTS CIRCUIT BREAKER: "${outWav}" looks like a Stage 3 scratch/QC/draft render. ` +
      `Paid ElevenLabs TTS is strictly banned in Stage 3 (Scripting) and runs ONLY once on a locked script in Stage 5 (Voiceover).`
    );
  }
  const dir = path.dirname(outWav);
  const ledgerPath = path.join(dir, ".elevenlabs-paid-ledger.json");
  const scriptBytes = fs.readFileSync(scriptPath);
  const scriptHash = crypto.createHash("sha256").update(scriptBytes).digest("hex").slice(0, 16);
  let ledger = { renders: [] };
  if (fs.existsSync(ledgerPath)) {
    try { ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8")); } catch {}
  }
  if (!Array.isArray(ledger.renders)) ledger.renders = [];
  const allowRerender = hasFlag("owner-approved-rerender");
  if (!allowRerender) {
    const dup = ledger.renders.find((r) => r.scriptHash === scriptHash && fs.existsSync(outWav));
    if (dup) {
      throw new Error(
        `BLOCKED BY PAID-TTS CIRCUIT BREAKER: Identical script (${scriptHash}) was already rendered to ${outWav} at ${dup.at}. ` +
        `Reuse the existing WAV instead of spending duplicate credits (or pass --owner-approved-rerender with explicit owner approval).`
      );
    }
    const maxPerFolder = 2;
    if (ledger.renders.length >= maxPerFolder) {
      throw new Error(
        `BLOCKED BY PAID-TTS CIRCUIT BREAKER: ${ledger.renders.length} paid ElevenLabs renders already recorded in ${dir} (cap=${maxPerFolder}). ` +
        `Never loop paid TTS. Get explicit owner approval and pass --owner-approved-rerender if a rerender is genuinely needed.`
      );
    }
  }
  return { ledgerPath, ledger, scriptHash };
}

function measureMedianF0(audioPath) {
  const raw = execFileSync("ffmpeg", [
    "-v", "error", "-i", audioPath, "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"
  ], { maxBuffer: 64 * 1024 * 1024 });
  const samples = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
  const sr = 16000, win = 640, hop = 320, minLag = Math.floor(sr / 320), maxLag = Math.floor(sr / 60);
  const f0s = [];
  for (let off = 0; off + win < samples.length; off += hop) {
    let energy = 0;
    for (let i = 0; i < win; i++) energy += samples[off + i] * samples[off + i];
    if (Math.sqrt(energy / win) < 0.025) continue;
    let bestLag = 0, bestCorr = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let c = 0, e1 = 0, e2 = 0;
      for (let i = 0; i < win - lag; i++) {
        const a = samples[off + i], b = samples[off + i + lag];
        c += a * b; e1 += a * a; e2 += b * b;
      }
      const norm = e1 > 0 && e2 > 0 ? c / Math.sqrt(e1 * e2) : 0;
      if (norm > bestCorr) { bestCorr = norm; bestLag = lag; }
    }
    if (bestCorr > 0.62 && bestLag > 0) f0s.push(sr / bestLag);
  }
  f0s.sort((a, b) => a - b);
  return f0s.length ? f0s[Math.floor(f0s.length / 2)] : 0;
}

function parseWords(alignment) {
  const words = [];
  let w = null;
  alignment.characters.forEach((c, k) => {
    if (/\s/.test(c)) { if (w) { words.push(w); w = null; } return; }
    if (!w) w = { t: "", s: alignment.character_start_times_seconds[k], e: 0 };
    w.t += c;
    w.e = alignment.character_end_times_seconds[k];
  });
  if (w) words.push(w);
  return words;
}

function pickVerifiedModel(voiceMeta, requestedModel) {
  const verified = new Set([
    ...(voiceMeta.high_quality_base_model_ids || []),
    ...((voiceMeta.verified_languages || []).map((v) => v.model_id).filter(Boolean))
  ]);
  if (requestedModel && requestedModel !== "auto-verified-from-api") {
    if (verified.size && !verified.has(requestedModel)) {
      throw new Error(`Model "${requestedModel}" is NOT in verified models [${[...verified].join(", ")}] for voice ${voiceMeta.name}`);
    }
    return requestedModel;
  }
  const preference = ["eleven_v4_turbo", "eleven_v4", "eleven_turbo_v2_5", "eleven_multilingual_v2"];
  for (const m of preference) if (verified.has(m)) return m;
  return [...verified][0] || "eleven_multilingual_v2";
}

async function main() {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("Set ELEVENLABS_API_KEY env var");
  const voiceId = getArg("voice");
  const scriptPath = getArg("script");
  const outWav = path.resolve(getArg("out", "voice.wav"));
  const timingOut = path.resolve(getArg("timing", outWav.replace(/\.wav$/i, "-timing.json")));
  const maxDriftPct = parseFloat(getArg("max-drift-pct", "20"));
  const requestedModel = getArg("model", "auto-verified-from-api");
  if (!voiceId || !scriptPath) throw new Error("Required: --voice <voiceId> --script <script.json>");

  const breaker = enforcePaidTtsCircuitBreaker(scriptPath, outWav);

  const metaResp = await fetch(`https://api.elevenlabs.io/v1/voices/${voiceId}?with_settings=true`, {
    headers: { "xi-api-key": apiKey }
  });
  if (!metaResp.ok) throw new Error(`Voice lookup failed: HTTP ${metaResp.status}`);
  const voiceMeta = await metaResp.json();
  const modelId = pickVerifiedModel(voiceMeta, requestedModel);
  console.log(`Voice "${voiceMeta.name}" -> verified model: ${modelId}`);

  // Record paid spend intent BEFORE calling ElevenLabs so partial/failed loops still count against the cap.
  fs.mkdirSync(path.dirname(outWav), { recursive: true });
  breaker.ledger.renders.push({
    at: new Date().toISOString(),
    scriptHash: breaker.scriptHash,
    script: path.basename(scriptPath),
    out: path.basename(outWav),
    modelId,
    voiceId
  });
  fs.writeFileSync(breaker.ledgerPath, JSON.stringify(breaker.ledger, null, 2));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-verify-"));
  let previewF0 = 0;
  if (voiceMeta.preview_url) {
    const prevBuf = Buffer.from(await (await fetch(voiceMeta.preview_url)).arrayBuffer());
    const prevFile = path.join(tmpDir, "preview.mp3");
    fs.writeFileSync(prevFile, prevBuf);
    previewF0 = measureMedianF0(prevFile);
    console.log(`Official preview median F0: ${previewF0.toFixed(1)} Hz`);
  }

  const script = JSON.parse(fs.readFileSync(scriptPath, "utf8"));
  const parts = Array.isArray(script) ? script : (script.parts || [{ id: "part1", text: script.text }]);
  const breathPause = script.breathPause ?? 0.26;
  const endTail = script.endTail ?? 0.55;

  const partFiles = [];
  const timelineWords = [];
  let offset = 0;

  for (let idx = 0; idx < parts.length; idx++) {
    const p = parts[idx];
    const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ text: p.text, model_id: modelId })
    });
    if (!resp.ok) throw new Error(`TTS failed on ${p.id || idx}: HTTP ${resp.status}`);
    const data = await resp.json();
    const mp3 = path.join(tmpDir, `part-${idx}.mp3`);
    fs.writeFileSync(mp3, Buffer.from(data.audio_base64, "base64"));
    const words = parseWords(data.alignment);
    const dur = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3], { encoding: "utf8" }).trim());
    const trim = Math.min(dur, (words.length ? words[words.length - 1].e : dur) + 0.08);
    partFiles.push({ mp3, trim, pad: idx === parts.length - 1 ? endTail : breathPause });
    for (const w of words) {
      timelineWords.push({ t: w.t, s: +(w.s + offset).toFixed(3), e: +(w.e + offset).toFixed(3), part: idx + 1 });
    }
    offset += trim + (idx === parts.length - 1 ? endTail : breathPause);
  }

  fs.mkdirSync(path.dirname(outWav), { recursive: true });
  const ffInputs = partFiles.flatMap((pf) => ["-i", pf.mp3]);
  const filters = partFiles.map((pf, i) =>
    `[${i}:a]atrim=0:${pf.trim.toFixed(4)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,afade=t=in:st=0:d=0.015,afade=t=out:st=${Math.max(0, pf.trim - 0.025).toFixed(4)}:d=0.025,apad=pad_dur=${pf.pad}[v${i}]`
  );
  const concat = `${partFiles.map((_, i) => `[v${i}]`).join("")}concat=n=${partFiles.length}:v=0:a=1[vo]`;
  execFileSync("ffmpeg", ["-y", "-v", "warning", ...ffInputs, "-filter_complex", [...filters, concat].join(";"), "-map", "[vo]", "-c:a", "pcm_s16le", outWav], { stdio: "inherit" });

  const genF0 = measureMedianF0(outWav);
  const driftPct = previewF0 > 0 ? Math.abs(genF0 - previewF0) / previewF0 * 100 : 0;
  console.log(`Generated narration median F0: ${genF0.toFixed(1)} Hz (drift vs preview: ${driftPct.toFixed(1)}%)`);
  fs.rmSync(tmpDir, { recursive: true, force: true });

  if (previewF0 > 0 && driftPct > maxDriftPct) {
    throw new Error(`VOICE FIDELITY FAIL: median pitch drifted ${driftPct.toFixed(1)}% (preview ${previewF0.toFixed(1)} Hz vs generated ${genF0.toFixed(1)} Hz). Check verified model!`);
  }

  fs.writeFileSync(timingOut, JSON.stringify({
    voiceId, voiceName: voiceMeta.name, modelId,
    previewF0Hz: +previewF0.toFixed(1), generatedF0Hz: +genF0.toFixed(1), pitchDriftPct: +driftPct.toFixed(1),
    totalDur: +offset.toFixed(3), words: timelineWords
  }, null, 2));
  console.log(`PASS: saved ${outWav} and ${timingOut}`);
}

main().catch((err) => { console.error(err.message || err); process.exit(1); });