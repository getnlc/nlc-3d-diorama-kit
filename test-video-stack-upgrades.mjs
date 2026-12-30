/**
 * test-video-stack-upgrades.mjs — Automated Verification Suite for 3D Diorama Kit
 *
 * Covers:
 *   1. mix-studio-kit.mjs: two-pass linear loudnorm (zero dynamic pumping), -15 LUFS / <= -1.8 dBTP,
 *      and SOF/EOF micro-fade eliminating sof_chop / eof_chop.
 *   2. stitch-scenes-kit.mjs: checkSeamFrameDiffs (handoff pass + mismatch fail + fade informational),
 *      checkDialogueMusicSnr (good SNR pass + drowned bed fail), checkAudioEdges (hot start fail + faded pass).
 *   3. generate-kit-catalog.mjs: indexes stage3d-lib.tsx exports, SYMPTOM-FIX.md, and optional CATALOG.md assets into compact JSON.
 *
 * Usage:
 *   node test-video-stack-upgrades.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import { mixStudioAudio, parseLoudnormJson } from "./mix-studio-kit.mjs";
import {
  checkAudioEdges,
  checkDialogueMusicSnr,
  checkSeamFrameDiffs,
} from "./stitch-scenes-kit.mjs";
import { generateKitCatalog } from "./generate-kit-catalog.mjs";
import { initAssetsFolder } from "./init-assets.mjs";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kit3d-upgrades-test-"));

function writeStereoWav(outPath, durationSec, sampleFn, sr = 48000) {
  const numFrames = Math.round(durationSec * sr);
  const dataBytes = numFrames * 4; // 2 ch * 16-bit
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // stereo
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numFrames; i++) {
    const t = i / sr;
    const [l, r] = sampleFn(t);
    const il = Math.max(-32768, Math.min(32767, Math.round(l * 32767)));
    const ir = Math.max(-32768, Math.min(32767, Math.round(r * 32767)));
    buf.writeInt16LE(il, 44 + i * 4);
    buf.writeInt16LE(ir, 44 + i * 4 + 2);
  }
  fs.writeFileSync(outPath, buf);
}

function writeSolidMp4(outPath, rgb, width = 320, height = 180, frames = 10) {
  const raw = Buffer.alloc(width * height * 3 * frames);
  for (let p = 0; p < raw.length; p += 3) {
    raw[p] = rgb[0];
    raw[p + 1] = rgb[1];
    raw[p + 2] = rgb[2];
  }
  execFileSync(
    "ffmpeg",
    [
      "-y", "-v", "error",
      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${width}x${height}`, "-r", "30",
      "-i", "pipe:0",
      "-pix_fmt", "yuv420p",
      outPath,
    ],
    { input: raw }
  );
}

function run(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}\n`, err);
    process.exitCode = 1;
  }
}

try {
  // 1. parseLoudnormJson unit check
  run("mix-studio parseLoudnormJson parses FFmpeg stderr JSON", () => {
    const sample = `[Parsed_loudnorm_4 @ 0x1] {\n  "input_i": "-20.12",\n  "input_tp": "-3.50",\n  "input_lra": "5.10",\n  "input_thresh": "-30.20",\n  "target_offset": "0.15",\n  "normalization_type": "linear"\n}`;
    const parsed = parseLoudnormJson(sample);
    assert.equal(parsed.input_i, "-20.12");
    assert.equal(parsed.normalization_type, "linear");
  });

  // Synthetic fixtures: 4s voice (with 1.6s middle pause) + hot-start 4s music bed
  const voiceWav = path.join(tmpDir, "voice.wav");
  const musicWav = path.join(tmpDir, "music.wav");
  const mixedWav = path.join(tmpDir, "mixed.wav");
  const drownedWav = path.join(tmpDir, "drowned.wav");

  writeStereoWav(voiceWav, 4.0, (t) => {
    const active = (t >= 0.25 && t <= 1.25) || (t >= 2.75 && t <= 3.75);
    const s = active ? 0.25 * Math.sin(2 * Math.PI * 440 * t) : 0;
    return [s, s];
  });
  // Hot-start stereo music: slams in at -6 dBFS on sample 0
  writeStereoWav(musicWav, 4.0, (t) => {
    const l = 0.5 * Math.sin(2 * Math.PI * 220 * t);
    const r = 0.5 * Math.sin(2 * Math.PI * 223 * t);
    return [l, r];
  });
  // Drowned mix (voice + un-attenuated loud music)
  writeStereoWav(drownedWav, 4.0, (t) => {
    const active = (t >= 0.25 && t <= 1.25) || (t >= 2.75 && t <= 3.75);
    const v = active ? 0.25 * Math.sin(2 * Math.PI * 440 * t) : 0;
    const m = 0.45 * Math.sin(2 * Math.PI * 220 * t);
    return [v + m, v + m];
  });

  // 2. mixStudioAudio linear loudnorm + micro-fade + ceiling
  run("mixStudioAudio enforces linear normalization, <= -1.8 dBTP, and clears sof_chop/eof_chop", () => {
    const res = mixStudioAudio({
      voice: voiceWav,
      music: musicWav,
      outWav: mixedWav,
      bedDb: -18.5,
      targetLufs: -15,
      ceilingDb: -1.8,
      microFadeMs: 15,
    });
    assert.ok(
      res.loudnormMode === "linear" || res.loudnormMode.startsWith("linear-gain-fallback"),
      `Expected linear mode, got ${res.loudnormMode}`
    );
    assert.ok(res.metrics.lufs !== null && Math.abs(res.metrics.lufs - -15) <= 1.2, `LUFS out of range: ${res.metrics.lufs}`);
    assert.ok(res.metrics.truePeakDbtp !== null && res.metrics.truePeakDbtp <= -1.8, `True peak exceeded -1.8 dBTP: ${res.metrics.truePeakDbtp}`);

    const edges = checkAudioEdges(mixedWav, { edgeDb: -45, windowMs: 20 });
    assert.equal(edges.sof_chop, false, `Expected sof_chop=false, got ${JSON.stringify(edges.sof)}`);
    assert.equal(edges.eof_chop, false, `Expected eof_chop=false, got ${JSON.stringify(edges.eof)}`);
    assert.equal(edges.passed, true);
  });

  // 3. checkAudioEdges negative test on hot-start raw music.wav
  run("checkAudioEdges detects sof_chop=true on hot-start audio", () => {
    const hotEdges = checkAudioEdges(musicWav, { edgeDb: -45, windowMs: 20 });
    assert.equal(hotEdges.sof_chop, true, "Hot-start music.wav must fail sof_chop");
    assert.equal(hotEdges.passed, false);
  });

  // 4. checkDialogueMusicSnr positive & negative tests
  run("checkDialogueMusicSnr passes clean mix and fails drowned mix", () => {
    const goodSnr = checkDialogueMusicSnr(mixedWav, { voicePath: voiceWav, minSnrDb: 8 });
    assert.equal(goodSnr.passed, true, `Expected clean mix SNR >= 8 dB, got ${JSON.stringify(goodSnr)}`);
    assert.ok(goodSnr.snrDb >= 8, `Expected snrDb >= 8, got ${goodSnr.snrDb}`);

    const badSnr = checkDialogueMusicSnr(drownedWav, { voicePath: voiceWav, minSnrDb: 8 });
    assert.equal(badSnr.passed, false, `Expected drowned mix to fail SNR, got ${JSON.stringify(badSnr)}`);
  });

  // 5. checkSeamFrameDiffs positive (matching handoff), negative (mismatched handoff), and informational fade
  run("checkSeamFrameDiffs validates handoff MAE/PSNR and treats fades as informational", () => {
    const clipBlue = path.join(tmpDir, "clip-blue.mp4");
    const clipBlue2 = path.join(tmpDir, "clip-blue2.mp4");
    const clipOrange = path.join(tmpDir, "clip-orange.mp4");
    writeSolidMp4(clipBlue, [34, 68, 136]);
    writeSolidMp4(clipBlue2, [36, 70, 138]);
    writeSolidMp4(clipOrange, [238, 119, 34]);

    const goodEntries = [{ id: "s1", file: clipBlue }, { id: "s2", file: clipBlue2 }];
    const goodPlan = { seams: [{ index: 0, from: "s1", to: "s2", transition: "handoff", offsetSec: 0.33 }] };
    const goodRes = checkSeamFrameDiffs(goodEntries, goodPlan, { maxHandoffMae: 22, minHandoffPsnr: 18 });
    assert.equal(goodRes.passed, true, `Matching handoff should pass: ${JSON.stringify(goodRes)}`);
    assert.ok(goodRes.seams[0].mae < 5 && goodRes.seams[0].psnrDb > 30);

    const badEntries = [{ id: "s1", file: clipBlue }, { id: "s2", file: clipOrange }];
    const badHandoffRes = checkSeamFrameDiffs(badEntries, goodPlan, { maxHandoffMae: 22, minHandoffPsnr: 18 });
    assert.equal(badHandoffRes.passed, false, `Mismatched handoff must fail: ${JSON.stringify(badHandoffRes)}`);
    assert.ok(badHandoffRes.seams[0].mae > 50);

    const fadePlan = { seams: [{ index: 0, from: "s1", to: "s2", transition: "fade", offsetSec: 0.2 }] };
    const fadeRes = checkSeamFrameDiffs(badEntries, fadePlan, { maxHandoffMae: 22, minHandoffPsnr: 18 });
    assert.equal(fadeRes.passed, true, "Approved fade seam should be informational and pass");
    assert.equal(fadeRes.seams[0].informational, true);
  });

  // 6. generateKitCatalog validation (brand-neutral standalone + synthetic owner CATALOG.md)
  run("generateKitCatalog indexes stage3d-lib.tsx exports, SYMPTOM-FIX.md, and optional CATALOG.md cleanly", () => {
    const outStandalone = path.join(tmpDir, "kit-catalog.standalone.json");
    const { payload: standalone } = generateKitCatalog({ outPath: outStandalone });
    const rereadStandalone = JSON.parse(fs.readFileSync(outStandalone, "utf8"));
    assert.ok(rereadStandalone.stage3dLib.exportCount >= 100, `Expected >=100 exports, got ${rereadStandalone.stage3dLib.exportCount}`);
    assert.equal(rereadStandalone.assets, null);
    assert.ok(rereadStandalone.symptomFixes.length >= 10, `Expected >=10 symptomFixes, got ${rereadStandalone.symptomFixes.length}`);
    assert.ok(standalone.stage3dLib.functions.some((f) => f.name === "mountOnFloor"));

    const synthCatalog = path.join(tmpDir, "CATALOG.md");
    fs.writeFileSync(
      synthCatalog,
      [
        "## 1. Canonical Character Poses",
        "- **Hero (2):** `heroIdle`, `heroPointing`",
        "## 2. Story & Business Cutout Props",
        "`propChecklist`, `propTicket`",
        "## 3A. Core 3D Models",
        "| Module | Builder | Meshes | Extra |",
        "|---|---|---|---|",
        "| `modelDesk` | `buildDesk(THREE)` | 12 | — |",
        "## 4. Pre-Dressed 3D Environments",
        "| Module | Builder | Meshes | Anchors | Slots | Notes |",
        "|---|---|---|---|---|---|",
        "| `envStudio` | `buildEnvStudio(THREE)` | 40 | `wide, close` | `center` | — |",
        "## 5. Reusable 3D Camera Moves",
        "| Move | Description |",
        "|---|---|",
        "| `pushIn` | Smooth push toward hero |",
      ].join("\n"),
      "utf8"
    );
    const outWithAssets = path.join(tmpDir, "kit-catalog.assets.json");
    generateKitCatalog({ catalogPath: synthCatalog, outPath: outWithAssets });
    const rereadAssets = JSON.parse(fs.readFileSync(outWithAssets, "utf8"));
    assert.equal(rereadAssets.assets.counts.posesSvg, 2);
    assert.equal(rereadAssets.assets.counts.propsSvg, 2);
    assert.equal(rereadAssets.assets.counts.totalModels3d, 1);
    assert.equal(rereadAssets.assets.counts.environments3d, 1);
    assert.equal(rereadAssets.assets.counts.cameraMoves, 1);
  });

  // 7. initAssetsFolder scaffolding + strict non-destructive idempotency
  run("initAssetsFolder scaffolds expected folders/files and never overwrites existing user files", () => {
    const assetsRoot = path.join(tmpDir, "my-brand-assets");
    const first = initAssetsFolder(assetsRoot);
    assert.equal(first.ok, true);
    assert.ok(fs.existsSync(path.join(assetsRoot, "characters", "CATALOG.md")));
    assert.ok(fs.existsSync(path.join(assetsRoot, "props")));
    assert.ok(fs.existsSync(path.join(assetsRoot, "renders")));
    assert.ok(fs.existsSync(path.join(assetsRoot, "work")));
    assert.ok(fs.existsSync(path.join(assetsRoot, "brand-theme.json")));
    assert.deepEqual(first.createdFiles.sort(), ["brand-theme.json", "characters/CATALOG.md"]);
    assert.deepEqual(first.skippedFiles, []);

    // Mutate user-owned files to prove second run is strictly non-destructive
    const customTheme = JSON.stringify({ owner: "My Custom Studio", custom: true }, null, 2);
    const customCatalog = "# My Custom Catalog\n";
    fs.writeFileSync(path.join(assetsRoot, "brand-theme.json"), customTheme, "utf8");
    fs.writeFileSync(path.join(assetsRoot, "characters", "CATALOG.md"), customCatalog, "utf8");

    const second = initAssetsFolder(assetsRoot);
    assert.equal(second.ok, true);
    assert.deepEqual(second.createdFiles, []);
    assert.deepEqual(second.skippedFiles.sort(), ["brand-theme.json", "characters/CATALOG.md"]);
    assert.equal(fs.readFileSync(path.join(assetsRoot, "brand-theme.json"), "utf8"), customTheme);
    assert.equal(fs.readFileSync(path.join(assetsRoot, "characters", "CATALOG.md"), "utf8"), customCatalog);
  });
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
