/**
 * render-queue-kit.mjs — Brand-Neutral Hardware-Capped Parallel Render Queue
 * Auto-detects PC GPU VRAM, total/free RAM, and CPU cores to enforce a safe
 * concurrency cap (`max_parallel_renders`: 1, 2, or 3), dynamically throttles
 * down to 1 if free RAM drops below 15% (>85% used) or any render hits an
 * OOM/GPU error, parses `raea` probe diagnostics (`*.render.json` including
 *   `has3d: true` enforcement, hard-cut guard `hardCutCount <= maxHardCuts`,
 *   shot-duration guard (`<= 5.2s`), static micro-drift guard (`staticShotPairs`),
 *   shadow-map cap (`<= 2048`), cross-scene continuous camera-handoff seam continuity
 *   (`validateCameraSeamHandoff` + zero unapproved `fade`/`cut`/`xfade` seams),
 *   and `[STAGE3D_DIAG]` 2D face/body-buried occlusion, focal-prop sightline occlusion
 *   (`focal-prop-occlusion` with `intentionalOcclusionReason` nuance), occlusion-bypass guard,
 *   focal-character minimum screen height (>= 15%), full-body lower caption-band clearance
 *   (with tight close-up tolerance), character texture aspect-ratio integrity (±2% native
 *   `image.width / image.height` lock), viewport edge-margin, mid-shot `characterVanish`, and cross-scene `pose-variety` monotony guard), and automatically composites ONE batched
 *   `probe-sheet.png` across all probed scenes at the end of `--mode probe`.
 *
 * Usage:
 *   node render-queue-kit.mjs --detect-only
 *   node render-queue-kit.mjs --manifest scenes.json --mode probe [--max-parallel N] [--max-hard-cuts N] [--max-shot-sec N] [--max-shadow-map N] [--max-non-handoff-seams N] [--probe-sheet path.png] [--allow-2d] [--out-report probe-report.json]
 *   node render-queue-kit.mjs --manifest scenes.json --mode render [--max-parallel N] [--max-hard-cuts N] [--max-shot-sec N] [--max-shadow-map N] [--max-non-handoff-seams N] [--allow-2d] [--out-report render-report.json]
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";

function getArg(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--")
    ? process.argv[i + 1]
    : fallback;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

export function detectHardware() {
  const totalRamGB = +(os.totalmem() / 1073741824).toFixed(2);
  const freeRamGB = +(os.freemem() / 1073741824).toFixed(2);
  const ramUsedPct = +(((os.totalmem() - os.freemem()) / os.totalmem()) * 100).toFixed(1);
  const cpus = os.cpus().length;

  let gpuName = "Unknown";
  let vramGB = 0;
  let gpuSource = "none";

  try {
    const out = execFileSync(
      "nvidia-smi",
      ["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
      { encoding: "utf8", timeout: 4000, stdio: ["ignore", "pipe", "ignore"] }
    ).trim();
    if (out) {
      const firstLine = out.split(/\r?\n/)[0];
      const parts = firstLine.split(",").map((s) => s.trim());
      if (parts.length >= 2) {
        gpuName = parts[0];
        const mib = parseFloat(parts[1]);
        if (Number.isFinite(mib) && mib > 0) {
          vramGB = +(mib / 1024).toFixed(2);
          gpuSource = "nvidia-smi";
        }
      }
    }
  } catch {
    // Fallback below
  }

  if (gpuSource === "none" && process.platform === "win32") {
    try {
      const psOut = execFileSync(
        "powershell",
        [
          "-NoProfile",
          "-Command",
          "Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Json -Compress",
        ],
        { encoding: "utf8", timeout: 6000, stdio: ["ignore", "pipe", "ignore"] }
      ).trim();
      if (psOut) {
        const parsed = JSON.parse(psOut);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        let best = list[0];
        for (const item of list) {
          if ((item?.AdapterRAM || 0) > (best?.AdapterRAM || 0)) best = item;
        }
        if (best?.Name) {
          gpuName = String(best.Name);
          vramGB = best.AdapterRAM ? +(Number(best.AdapterRAM) / 1073741824).toFixed(2) : 0;
          gpuSource = "windows-wmi";
        }
      }
    } catch {
      // Leave unknown -> safe cap 1
    }
  }

  const isIntegratedOrWeak =
    !gpuName ||
    gpuName === "Unknown" ||
    /intel|uhd|iris|basic display|microsoft basic|radeon\(tm\) graphics/i.test(gpuName);

  let recommendedCap = 1;
  let tier = "laptop-or-constrained";
  if (isIntegratedOrWeak || vramGB <= 4.0 || totalRamGB <= 8.5 || cpus <= 4) {
    recommendedCap = 1;
    tier = "laptop-or-constrained";
  } else if (vramGB >= 15.5 && totalRamGB >= 31.0 && cpus >= 8) {
    recommendedCap = 3;
    tier = "workstation-16gb-plus";
  } else if (vramGB >= 5.5 && totalRamGB >= 15.0) {
    recommendedCap = 2;
    tier = "desktop-6-to-12gb";
  } else {
    recommendedCap = 1;
    tier = "conservative-default";
  }

  return {
    gpuName,
    vramGB,
    gpuSource,
    totalRamGB,
    freeRamGB,
    ramUsedPct,
    cpus,
    tier,
    max_parallel_renders: recommendedCap,
  };
}

function getRamUsedPct() {
  return ((os.totalmem() - os.freemem()) / os.totalmem()) * 100;
}

function isOomOrGpuError(text) {
  return /out of memory|oom|vulkan|wgpu|device lost|bad_alloc|heap limit|failed to allocate|gpu memory|memory allocation/i.test(
    text || ""
  );
}

function runCommandAsync(cmd, args, cwd) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(cmd, args, {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d.toString("utf8");
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString("utf8");
    });
    child.on("error", (err) => {
      resolve({
        code: 1,
        stdout,
        stderr: stderr + "\n" + err.message,
        elapsedSec: +((Date.now() - t0) / 1000).toFixed(2),
      });
    });
    child.on("close", (code) => {
      resolve({
        code: code ?? 1,
        stdout,
        stderr,
        elapsedSec: +((Date.now() - t0) / 1000).toFixed(2),
      });
    });
  });
}

const HAS3D_ERROR_MSG =
  "Scene produced has3d=false (blank 3D canvas — ensure createStageProgram calls renderer.setAnimationLoop and mounts <StageThree>)";

function parseStage3dDiagnostics(combinedLog) {
  const faceOcclusions = [];
  const focalPropOcclusions = [];
  const intentionalFocalOcclusions = [];
  const occlusionBypasses = [];
  const smallSubjects = [];
  const captionBandOverlaps = [];
  const characterAspectDistortions = [];
  const characterAspectTelemetry = [];
  const edgeMargins = [];
  const zFightingFindings = [];
  const characterVanishes = [];
  let characterPoseTelemetry = {};
  let characterPoseBeatCounts = {};
  let openingPoses = {};
  let intentionalMotifReasons = {};
  let castLayoutSignature = null;
  let cameraTelemetry = null;
  const seen = new Set();
  for (const line of combinedLog.split(/\r?\n/)) {
    const idx = line.indexOf("[STAGE3D_DIAG]");
    if (idx < 0) continue;
    const jsonText = line.slice(idx + "[STAGE3D_DIAG]".length).trim();
    if (seen.has(jsonText)) continue;
    try {
      const rec = JSON.parse(jsonText);
      seen.add(jsonText);
      if (rec.type === "face-occlusion" || rec.type === "body-buried-occlusion") faceOcclusions.push(rec);
      else if (rec.type === "focal-prop-occlusion") focalPropOcclusions.push(rec);
      else if (rec.type === "intentional-focal-occlusion") intentionalFocalOcclusions.push(rec);
      else if (rec.type === "occlusion-bypass") occlusionBypasses.push(rec);
      else if (rec.type === "small-subject") smallSubjects.push(rec);
      else if (rec.type === "caption-band-overlap") captionBandOverlaps.push(rec);
      else if (rec.type === "character-aspect-distortion") characterAspectDistortions.push(rec);
      else if (rec.type === "character-aspect-telemetry") characterAspectTelemetry.push(rec);
      else if (rec.type === "edge-margin") edgeMargins.push(rec);
      else if (rec.type === "z-fighting") zFightingFindings.push(rec);
      else if (rec.type === "characterVanish" || rec.type === "character-vanish") characterVanishes.push(rec);
      else if (rec.type === "character-pose-telemetry") {
        if (rec.characterPoseTelemetry && typeof rec.characterPoseTelemetry === "object") {
          for (const [ck, arr] of Object.entries(rec.characterPoseTelemetry)) {
            if (!Array.isArray(arr)) continue;
            if (!characterPoseTelemetry[ck]) characterPoseTelemetry[ck] = [];
            for (const p of arr) if (!characterPoseTelemetry[ck].includes(p)) characterPoseTelemetry[ck].push(p);
          }
        }
        if (rec.characterPoseBeatCounts && typeof rec.characterPoseBeatCounts === "object") {
          for (const [ck, counts] of Object.entries(rec.characterPoseBeatCounts)) {
            if (!counts || typeof counts !== "object") continue;
            if (!characterPoseBeatCounts[ck]) characterPoseBeatCounts[ck] = {};
            for (const [p, c] of Object.entries(counts)) {
              const n = Number(c) || 0;
              if (n > (characterPoseBeatCounts[ck][p] || 0)) characterPoseBeatCounts[ck][p] = n;
            }
          }
        }
        if (rec.openingPoses && typeof rec.openingPoses === "object") {
          for (const [ck, p] of Object.entries(rec.openingPoses)) {
            if (p && !openingPoses[ck]) openingPoses[ck] = String(p);
          }
        }
        if (rec.intentionalMotifReasons && typeof rec.intentionalMotifReasons === "object") {
          for (const [ck, r] of Object.entries(rec.intentionalMotifReasons)) {
            if (typeof r === "string" && r.trim().length >= 10 && !intentionalMotifReasons[ck]) {
              intentionalMotifReasons[ck] = r.trim();
            }
          }
        }
      }
      else if (rec.type === "cast-layout-telemetry") {
        const cls = rec.castLayoutSignature;
        if (cls && Array.isArray(cls.castIds) && cls.avgScreenXByChar && typeof cls.avgScreenXByChar === "object") {
          const prevSamples = Number(castLayoutSignature?.sampleCount) || 0;
          const nextSamples = Number(cls.sampleCount) || 1;
          if (!castLayoutSignature || nextSamples >= prevSamples) {
            castLayoutSignature = {
              castIds: cls.castIds.map(String),
              avgScreenXByChar: cls.avgScreenXByChar,
              sampleCount: nextSamples,
            };
          }
        }
      }
      else if (rec.type === "camera-telemetry") {
        const frames = Array.isArray(rec.hardCutFrames) ? rec.hardCutFrames.map(Number).filter(Number.isFinite) : [];
        const count = Number.isFinite(Number(rec.hardCutCount)) ? Number(rec.hardCutCount) : frames.length;
        const shotCount = Number.isFinite(Number(rec.shotCount)) ? Number(rec.shotCount) : 0;
        const maxShotDurationSec = Number.isFinite(Number(rec.maxShotDurationSec)) ? Number(rec.maxShotDurationSec) : 0;
        const longShots = Array.isArray(rec.longShots) ? rec.longShots : [];
        const staticShotPairs = Array.isArray(rec.staticShotPairs) ? rec.staticShotPairs : [];
        const startPose = rec.startPose && Array.isArray(rec.startPose.pos) && Array.isArray(rec.startPose.look) ? rec.startPose : null;
        const endPose = rec.endPose && Array.isArray(rec.endPose.pos) && Array.isArray(rec.endPose.look) ? rec.endPose : null;
        const maxShadowMapSize = Number.isFinite(Number(rec.maxShadowMapSize)) ? Number(rec.maxShadowMapSize) : 0;
        const cdr = rec.cameraDistanceRange && Number.isFinite(Number(rec.cameraDistanceRange.minDist)) && Number.isFinite(Number(rec.cameraDistanceRange.maxDist)) ? rec.cameraDistanceRange : null;
        if (!cameraTelemetry) {
          cameraTelemetry = {
            hardCutCount: count,
            hardCutFrames: frames,
            shotCount,
            maxShotDurationSec,
            longShots,
            staticShotPairs,
            startPose,
            endPose,
            maxShadowMapSize,
            cameraDistanceRange: cdr,
          };
        } else {
          if (count > cameraTelemetry.hardCutCount) {
            cameraTelemetry.hardCutCount = count;
            cameraTelemetry.hardCutFrames = frames;
          }
          if (shotCount > (cameraTelemetry.shotCount || 0)) {
            cameraTelemetry.shotCount = shotCount;
            cameraTelemetry.maxShotDurationSec = maxShotDurationSec;
            cameraTelemetry.longShots = longShots;
            cameraTelemetry.staticShotPairs = staticShotPairs;
            cameraTelemetry.startPose = startPose;
            cameraTelemetry.endPose = endPose;
            if (cdr) cameraTelemetry.cameraDistanceRange = cdr;
          }
          if (cdr && !cameraTelemetry.cameraDistanceRange) {
            cameraTelemetry.cameraDistanceRange = cdr;
          }
          if (maxShadowMapSize > (cameraTelemetry.maxShadowMapSize || 0)) {
            cameraTelemetry.maxShadowMapSize = maxShadowMapSize;
          }
        }
      }
    } catch {
      // Ignore malformed line
    }
  }
  return {
    faceOcclusions,
    focalPropOcclusions,
    intentionalFocalOcclusions,
    occlusionBypasses,
    smallSubjects,
    captionBandOverlaps,
    characterAspectDistortions,
    characterAspectTelemetry,
    edgeMargins,
    zFightingFindings,
    characterVanishes,
    characterPoseTelemetry,
    characterPoseBeatCounts,
    openingPoses,
    intentionalMotifReasons,
    castLayoutSignature,
    cameraTelemetry,
  };
}

export function evaluatePoseVariety(sceneResults, opts = {}) {
  const list = Array.isArray(sceneResults) ? sceneResults : [];
  const sceneCount = list.length;
  const minEnforcedScenes = Number.isFinite(opts.minEnforcedScenes) ? opts.minEnforcedScenes : 6;
  const minTelemetryScenes = Number.isFinite(opts.minTelemetryScenes) ? opts.minTelemetryScenes : 4;
  const minRecurringScenes = Number.isFinite(opts.minRecurringScenes) ? opts.minRecurringScenes : 5;
  const maxDominantSceneShare = Number.isFinite(opts.maxDominantSceneShare) ? opts.maxDominantSceneShare : 0.40;
  const maxConsecutiveSamePose = Number.isFinite(opts.maxConsecutiveSamePose) ? opts.maxConsecutiveSamePose : 3;
  const manifestMotifReason =
    typeof opts.allowIntentionalMotifReason === "string" && opts.allowIntentionalMotifReason.trim().length >= 10
      ? opts.allowIntentionalMotifReason.trim()
      : "";
  const manifestMotifsByChar =
    opts.intentionalMotifReasons && typeof opts.intentionalMotifReasons === "object" ? opts.intentionalMotifReasons : {};

  const charStats = new Map();
  const firstSceneOpeningPoses = {};

  for (let i = 0; i < list.length; i++) {
    const r = list[i] || {};
    const sceneId = r.id || `scene-${i + 1}`;
    const posesObj = r.characterPoseTelemetry && typeof r.characterPoseTelemetry === "object" ? r.characterPoseTelemetry : {};
    const beatsObj = r.characterPoseBeatCounts && typeof r.characterPoseBeatCounts === "object" ? r.characterPoseBeatCounts : {};
    const openObj = r.openingPoses && typeof r.openingPoses === "object" ? r.openingPoses : {};
    const motifObj = r.intentionalMotifReasons && typeof r.intentionalMotifReasons === "object" ? r.intentionalMotifReasons : {};

    if (i === 0) {
      for (const [ck, arr] of Object.entries(posesObj)) {
        const op = openObj[ck] || (Array.isArray(arr) && arr.length ? arr[0] : null);
        if (op) firstSceneOpeningPoses[ck] = String(op);
      }
      for (const [ck, op] of Object.entries(openObj)) {
        if (op && !firstSceneOpeningPoses[ck]) firstSceneOpeningPoses[ck] = String(op);
      }
    }

    for (const [ck, rawArr] of Object.entries(posesObj)) {
      const arr = Array.isArray(rawArr) ? [...new Set(rawArr.map(String).filter(Boolean))] : [];
      if (!arr.length) continue;
      let st = charStats.get(ck);
      if (!st) {
        st = {
          character: ck,
          sceneAppearances: 0,
          scenes: [],
          distinctPoses: new Set(),
          poseBeatCounts: {},
          poseSceneCounts: {},
          openingPose: openObj[ck] || arr[0],
          motifReason: "",
          streakByPose: {},
          maxStreakByPose: {},
        };
        charStats.set(ck, st);
      }
      st.sceneAppearances += 1;
      st.scenes.push({ sceneId, poses: arr });
      const mr =
        (typeof motifObj[ck] === "string" && motifObj[ck].trim().length >= 10 && motifObj[ck].trim()) ||
        (typeof manifestMotifsByChar[ck] === "string" && manifestMotifsByChar[ck].trim().length >= 10 && manifestMotifsByChar[ck].trim()) ||
        manifestMotifReason;
      if (mr && !st.motifReason) st.motifReason = mr;

      const sceneBeats = beatsObj[ck] && typeof beatsObj[ck] === "object" ? beatsObj[ck] : null;
      const seenInScene = new Set(arr);
      for (const p of seenInScene) {
        st.distinctPoses.add(p);
        st.poseSceneCounts[p] = (st.poseSceneCounts[p] || 0) + 1;
        const bc = sceneBeats && Number.isFinite(Number(sceneBeats[p])) && Number(sceneBeats[p]) > 0 ? Number(sceneBeats[p]) : 1;
        st.poseBeatCounts[p] = (st.poseBeatCounts[p] || 0) + bc;
      }
      for (const p of Object.keys(st.streakByPose)) {
        if (!seenInScene.has(p)) st.streakByPose[p] = 0;
      }
      for (const p of seenInScene) {
        const nextStreak = (st.streakByPose[p] || 0) + 1;
        st.streakByPose[p] = nextStreak;
        if (nextStreak > (st.maxStreakByPose[p] || 0)) st.maxStreakByPose[p] = nextStreak;
      }
    }
  }

  const enforced = sceneCount >= minEnforcedScenes;
  const evaluated = sceneCount >= minTelemetryScenes;
  const characters = {};
  const violations = [];
  const intentionalMotifs = [];

  for (const [ck, st] of charStats.entries()) {
    const distinctPoses = [...st.distinctPoses];
    const totalPoseBeats = Object.values(st.poseBeatCounts).reduce((a, b) => a + b, 0);
    let dominantPose = "";
    let dominantSceneCount = 0;
    for (const [p, c] of Object.entries(st.poseSceneCounts)) {
      if (c > dominantSceneCount) {
        dominantPose = p;
        dominantSceneCount = c;
      }
    }
    const dominantSceneShare = st.sceneAppearances > 0 ? +(dominantSceneCount / st.sceneAppearances).toFixed(3) : 0;
    let longestStreakPose = "";
    let maxConsecutiveScenes = 0;
    for (const [p, s] of Object.entries(st.maxStreakByPose)) {
      if (s > maxConsecutiveScenes) {
        longestStreakPose = p;
        maxConsecutiveScenes = s;
      }
    }
    const minMonotonyDistinct = st.sceneAppearances >= 6 ? 6 : 5;
    const isRecurring = st.sceneAppearances >= minRecurringScenes;
    const reasons = [];
    if (isRecurring) {
      if (distinctPoses.length < minMonotonyDistinct) {
        reasons.push(`stuck on ${distinctPoses.length} distinct pose(s) across ${st.sceneAppearances} scenes (monotony floor: >=${minMonotonyDistinct})`);
      }
      if (dominantSceneCount >= 3 && dominantSceneShare > maxDominantSceneShare) {
        reasons.push(`generic pose "${dominantPose}" repeats in ${dominantSceneCount}/${st.sceneAppearances} scenes (${Math.round(dominantSceneShare * 100)}% > ${Math.round(maxDominantSceneShare * 100)}%)`);
      }
      if (maxConsecutiveScenes >= maxConsecutiveSamePose) {
        reasons.push(`pose "${longestStreakPose}" repeats back-to-back across ${maxConsecutiveScenes} consecutive scenes (>=${maxConsecutiveSamePose})`);
      }
    }

    const summaryRec = {
      character: ck,
      sceneAppearances: st.sceneAppearances,
      totalPoseBeats,
      distinctPoseCount: distinctPoses.length,
      distinctPoses,
      openingPose: st.openingPose,
      poseCounts: st.poseBeatCounts,
      poseSceneCounts: st.poseSceneCounts,
      dominantPose: dominantPose || null,
      dominantSceneShare,
      maxConsecutiveScenes,
      longestStreakPose: longestStreakPose || null,
      intentionalMotifReason: st.motifReason || null,
    };
    characters[ck] = summaryRec;

    if (reasons.length > 0) {
      if (st.motifReason) {
        intentionalMotifs.push({ character: ck, reason: st.motifReason, notes: reasons });
      } else if (enforced) {
        violations.push({
          type: "pose-repetition",
          character: ck,
          sceneAppearances: st.sceneAppearances,
          distinctPoseCount: distinctPoses.length,
          totalPoseBeats,
          poseCounts: st.poseBeatCounts,
          poseSceneCounts: st.poseSceneCounts,
          dominantPose,
          dominantSceneShare,
          maxConsecutiveScenes,
          longestStreakPose,
          reasons,
          message: `Character "${ck}" failed pose-variety monotony guard: ${reasons.join("; ")}. Cast beat-appropriate poses from the active Skin CATALOG.md (or declare allowIntentionalMotifReason for a deliberate recurring motif) — fit to the beat always wins.`,
        });
      }
    }
  }

  return {
    evaluated,
    enforced,
    sceneCount,
    openingPoses: firstSceneOpeningPoses,
    characters,
    intentionalMotifs,
    violations,
    ok: violations.length === 0,
  };
}

export function evaluateShotScaleAndStagingVariety(sceneResults, opts = {}) {
  const list = Array.isArray(sceneResults) ? sceneResults : [];
  const sceneCount = list.length;
  const minEnforcedScenes = Number.isFinite(opts.minEnforcedScenes) ? opts.minEnforcedScenes : 6;
  const minDistRatio = Number.isFinite(opts.minDistRatio) ? opts.minDistRatio : 1.25;
  const minFovSpan = Number.isFinite(opts.minFovSpan) ? opts.minFovSpan : 4;
  const minFlatRunScenes = Number.isFinite(opts.minFlatRunScenes) ? opts.minFlatRunScenes : 6;
  const minGluedCastSize = Number.isFinite(opts.minGluedCastSize) ? opts.minGluedCastSize : 3;
  const maxSlotSpread = Number.isFinite(opts.maxSlotSpread) ? opts.maxSlotSpread : 0.08;
  const minGluedSceneShare = Number.isFinite(opts.minGluedSceneShare) ? opts.minGluedSceneShare : 0.80;
  const flatOverride =
    typeof opts.allowFlatCameraDistanceReason === "string" && opts.allowFlatCameraDistanceReason.trim().length >= 10
      ? opts.allowFlatCameraDistanceReason.trim()
      : "";
  const gluedOverride =
    typeof opts.allowGluedCastLineupReason === "string" && opts.allowGluedCastLineupReason.trim().length >= 10
      ? opts.allowGluedCastLineupReason.trim()
      : "";

  const enforced = sceneCount >= minEnforcedScenes;
  const evaluated = sceneCount >= minEnforcedScenes;
  const violations = [];

  const camRows = [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i] || {};
    const c = r.cameraDistanceRange;
    if (
      c &&
      Number.isFinite(Number(c.minDist)) &&
      Number.isFinite(Number(c.maxDist)) &&
      Number(c.minDist) > 0 &&
      Number(c.maxDist) >= Number(c.minDist) &&
      Number.isFinite(Number(c.minFov)) &&
      Number.isFinite(Number(c.maxFov))
    ) {
      camRows.push({
        id: r.id || `scene-${i + 1}`,
        minDist: Number(c.minDist),
        maxDist: Number(c.maxDist),
        minFov: Number(c.minFov),
        maxFov: Number(c.maxFov),
      });
    }
  }

  let gMinD = null;
  let gMaxD = null;
  let gRatio = null;
  let gMinF = null;
  let gMaxF = null;
  let gFovSpan = null;
  let maxFlatRun = 0;
  let flatRunIds = [];

  if (camRows.length) {
    gMinD = +Math.min(...camRows.map((x) => x.minDist)).toFixed(3);
    gMaxD = +Math.max(...camRows.map((x) => x.maxDist)).toFixed(3);
    gRatio = +(gMaxD / Math.max(1e-4, gMinD)).toFixed(3);
    gMinF = +Math.min(...camRows.map((x) => x.minFov)).toFixed(2);
    gMaxF = +Math.max(...camRows.map((x) => x.maxFov)).toFixed(2);
    gFovSpan = +(gMaxF - gMinF).toFixed(2);
    for (let i = 0; i < camRows.length; i++) {
      let mnD = camRows[i].minDist;
      let mxD = camRows[i].maxDist;
      let mnF = camRows[i].minFov;
      let mxF = camRows[i].maxFov;
      for (let j = i; j < camRows.length; j++) {
        mnD = Math.min(mnD, camRows[j].minDist);
        mxD = Math.max(mxD, camRows[j].maxDist);
        mnF = Math.min(mnF, camRows[j].minFov);
        mxF = Math.max(mxF, camRows[j].maxFov);
        if (mxD / Math.max(1e-4, mnD) < minDistRatio && mxF - mnF < minFovSpan) {
          const ln = j - i + 1;
          if (ln > maxFlatRun) {
            maxFlatRun = ln;
            flatRunIds = camRows.slice(i, j + 1).map((x) => x.id);
          }
        } else {
          break;
        }
      }
    }
  }

  const globalFlat =
    camRows.length >= minFlatRunScenes &&
    gRatio !== null &&
    gFovSpan !== null &&
    gRatio < minDistRatio &&
    gFovSpan < minFovSpan;
  if (enforced && !flatOverride && camRows.length >= minFlatRunScenes && (globalFlat || maxFlatRun >= minFlatRunScenes)) {
    violations.push({
      type: "flat-camera-distance",
      message: `Flat single-distance camera conveyor belt detected across ${maxFlatRun}/${sceneCount} consecutive scenes (dist ${gMinD}..${gMaxD}, ratio=${gRatio} < ${minDistRatio}; fov ${gMinF}..${gMaxF}, span=${gFovSpan}deg < ${minFovSpan}deg). Vary real camera distance and lens framing across Wide, Medium, and Close-Up/Detail beats instead of y-bobbing at one fixed wide distance.`,
      details: {
        scenesWithTelemetry: camRows.length,
        minDist: gMinD,
        maxDist: gMaxD,
        distRatio: gRatio,
        minFov: gMinF,
        maxFov: gMaxF,
        fovSpan: gFovSpan,
        maxFlatRunScenes: maxFlatRun,
        flatRunSceneIds: flatRunIds,
      },
    });
  }

  const castRows = [];
  const bySig = new Map();
  for (let i = 0; i < list.length; i++) {
    const r = list[i] || {};
    const clg = r.castLayoutSignature;
    if (!clg || !Array.isArray(clg.castIds) || !clg.avgScreenXByChar) continue;
    const ids = clg.castIds.map(String).filter(Boolean);
    if (!ids.length) continue;
    castRows.push({ id: r.id || `scene-${i + 1}`, castIds: ids, avgX: clg.avgScreenXByChar });
    if (ids.length >= minGluedCastSize) {
      const sig = ids.join("|");
      let b = bySig.get(sig);
      if (!b) {
        b = { castIds: ids, rows: [] };
        bySig.set(sig, b);
      }
      b.rows.push({ id: r.id || `scene-${i + 1}`, avgX: clg.avgScreenXByChar });
    }
  }

  let domSig = null;
  let domIds = [];
  let domRows = [];
  for (const [sig, b] of bySig.entries()) {
    if (b.rows.length > domRows.length) {
      domSig = sig;
      domIds = b.castIds;
      domRows = b.rows;
    }
  }

  const matchShare = sceneCount > 0 ? +(domRows.length / sceneCount).toFixed(3) : 0;
  const slotSpreads = {};
  let maxObservedSpread = null;
  if (domRows.length >= 2) {
    let mxS = 0;
    for (const cid of domIds) {
      const xs = domRows.map((r) => Number(r.avgX[cid])).filter(Number.isFinite);
      if (xs.length >= 2) {
        const sp = +(Math.max(...xs) - Math.min(...xs)).toFixed(4);
        slotSpreads[cid] = sp;
        if (sp > mxS) mxS = sp;
      }
    }
    maxObservedSpread = +mxS.toFixed(4);
  }

  let gluedHit = false;
  let coreCount = domRows.length;
  let coreSpread = maxObservedSpread;
  const needed = Math.ceil(sceneCount * minGluedSceneShare);
  if (domRows.length >= needed && domIds.length >= minGluedCastSize) {
    const calcSp = (rows) => {
      let mx = 0;
      const sp = {};
      for (const cid of domIds) {
        const xs = rows.map((r) => Number(r.avgX[cid])).filter(Number.isFinite);
        const s = xs.length >= 2 ? Math.max(...xs) - Math.min(...xs) : 0;
        sp[cid] = +s.toFixed(4);
        if (s > mx) mx = s;
      }
      return { mx: +mx.toFixed(4), sp };
    };
    let cur = domRows.slice();
    let st = calcSp(cur);
    if (st.mx < maxSlotSpread) {
      gluedHit = true;
      coreCount = cur.length;
      coreSpread = st.mx;
      Object.assign(slotSpreads, st.sp);
    } else {
      while (cur.length > needed) {
        const mid = {};
        for (const cid of domIds) {
          const xs = cur.map((r) => Number(r.avgX[cid])).filter(Number.isFinite);
          mid[cid] = (Math.min(...xs) + Math.max(...xs)) * 0.5;
        }
        let worstIdx = 0;
        let worstD = -1;
        for (let k = 0; k < cur.length; k++) {
          let d = 0;
          for (const cid of domIds) {
            d = Math.max(d, Math.abs(Number(cur[k].avgX[cid]) - mid[cid]));
          }
          if (d > worstD) {
            worstD = d;
            worstIdx = k;
          }
        }
        cur.splice(worstIdx, 1);
        st = calcSp(cur);
        if (st.mx < maxSlotSpread) {
          gluedHit = true;
          coreCount = cur.length;
          coreSpread = st.mx;
          Object.assign(slotSpreads, st.sp);
          break;
        }
      }
    }
  }

  if (enforced && !gluedOverride && gluedHit) {
    violations.push({
      type: "glued-cast-lineup",
      message: `Glued cast-lineup stickers detected: identical ${domIds.length}-character left-to-right lineup [${domIds.join(" -> ")}] pinned to nearly identical screen-X slots (maxSpread=${coreSpread} < ${maxSlotSpread}) across ${coreCount}/${sceneCount} scenes (${Math.round((coreCount / sceneCount) * 100)}% >= ${Math.round(minGluedSceneShare * 100)}%). Vary cast size per beat (1, 2, or 3 characters) and stage distinct 3D diorama angles/compositions per Act.`,
      details: {
        dominantSignature: domSig,
        dominantCastIds: domIds,
        matchingScenes: coreCount,
        sceneCount,
        matchShare: +(coreCount / sceneCount).toFixed(3),
        maxSlotSpread: coreSpread,
        slotSpreadsByChar: slotSpreads,
      },
    });
  }

  return {
    evaluated,
    enforced,
    sceneCount,
    cameraDistanceSummary: {
      scenesWithTelemetry: camRows.length,
      minDist: gMinD,
      maxDist: gMaxD,
      distRatio: gRatio,
      minFov: gMinF,
      maxFov: gMaxF,
      fovSpan: gFovSpan,
      maxFlatRunScenes: maxFlatRun,
      flatRunSceneIds: flatRunIds,
    },
    castLayoutSummary: {
      scenesWithTelemetry: castRows.length,
      dominantSignature: domSig,
      dominantCastIds: domIds,
      matchingScenes: coreCount,
      matchShare,
      maxSlotSpread: coreSpread,
      slotSpreadsByChar: slotSpreads,
    },
    violations,
    ok: violations.length === 0,
  };
}

function persistPoseTelemetry(rj, diag) {
  if (!rj?.path || !rj?.data || typeof rj.data !== "object") return;
  const hasPoses = Object.keys(diag.characterPoseTelemetry || {}).length > 0;
  const hasCast = Boolean(diag.castLayoutSignature);
  if (!hasPoses && !hasCast) return;
  const patch = {};
  if (hasPoses) {
    patch.characterPoseTelemetry = diag.characterPoseTelemetry;
    patch.characterPoseBeatCounts = diag.characterPoseBeatCounts;
    patch.openingPoses = diag.openingPoses;
    patch.intentionalMotifReasons = diag.intentionalMotifReasons;
  }
  if (hasCast) {
    patch.castLayoutSignature = diag.castLayoutSignature;
  }
  const needsWrite = Object.keys(patch).some((k) => JSON.stringify(rj.data[k]) !== JSON.stringify(patch[k]));
  if (needsWrite) {
    try {
      Object.assign(rj.data, patch);
      fs.writeFileSync(rj.path, JSON.stringify(rj.data, null, 2), "utf8");
    } catch {
      // Non-fatal if render.json is read-only
    }
  }
}

function resolveCameraTelemetry(rj, diagTelemetry) {
  const fromJsonCount = Number.isFinite(Number(rj?.data?.hardCutCount)) ? Number(rj.data.hardCutCount) : null;
  const fromJsonFrames = Array.isArray(rj?.data?.hardCutFrames)
    ? rj.data.hardCutFrames.map(Number).filter(Number.isFinite)
    : null;
  const fromDiagCount = diagTelemetry ? diagTelemetry.hardCutCount : null;
  const fromDiagFrames = diagTelemetry ? diagTelemetry.hardCutFrames : null;

  const hardCutFrames =
    fromDiagFrames && fromDiagFrames.length >= (fromJsonFrames?.length || 0)
      ? fromDiagFrames
      : fromJsonFrames || [];
  const hardCutCount = Math.max(fromJsonCount ?? 0, fromDiagCount ?? 0, hardCutFrames.length);
  const shotCount = diagTelemetry?.shotCount ?? (Number.isFinite(Number(rj?.data?.shotCount)) ? Number(rj.data.shotCount) : 0);
  const maxShotDurationSec = diagTelemetry?.maxShotDurationSec ?? (Number.isFinite(Number(rj?.data?.maxShotDurationSec)) ? Number(rj.data.maxShotDurationSec) : 0);
  const longShots = Array.isArray(diagTelemetry?.longShots)
    ? diagTelemetry.longShots
    : Array.isArray(rj?.data?.longShots)
      ? rj.data.longShots
      : [];
  const staticShotPairs = Array.isArray(diagTelemetry?.staticShotPairs)
    ? diagTelemetry.staticShotPairs
    : Array.isArray(rj?.data?.staticShotPairs)
      ? rj.data.staticShotPairs
      : [];
  const startPose = diagTelemetry?.startPose || rj?.data?.startPose || null;
  const endPose = diagTelemetry?.endPose || rj?.data?.endPose || null;
  const cameraDistanceRange = diagTelemetry?.cameraDistanceRange || rj?.data?.cameraDistanceRange || null;
  const maxShadowMapSize = Math.max(
    Number.isFinite(Number(diagTelemetry?.maxShadowMapSize)) ? Number(diagTelemetry.maxShadowMapSize) : 0,
    Number.isFinite(Number(rj?.data?.maxShadowMapSize)) ? Number(rj.data.maxShadowMapSize) : 0
  );

  // Persist camera/shot/shadow telemetry into `.render.json` so downstream tools always see it there too
  if (rj?.path && rj?.data && typeof rj.data === "object") {
    const patch = {
      hardCutCount,
      hardCutFrames,
      shotCount,
      maxShotDurationSec,
      longShots,
      staticShotPairs,
      startPose,
      endPose,
      cameraDistanceRange,
      maxShadowMapSize,
    };
    const needsWrite = Object.keys(patch).some(
      (k) => JSON.stringify(rj.data[k]) !== JSON.stringify(patch[k])
    );
    if (needsWrite) {
      try {
        Object.assign(rj.data, patch);
        fs.writeFileSync(rj.path, JSON.stringify(rj.data, null, 2), "utf8");
      } catch {
        // Non-fatal if render.json is read-only
      }
    }
  }

  return {
    hardCutCount,
    hardCutFrames,
    shotCount,
    maxShotDurationSec,
    longShots,
    staticShotPairs,
    startPose,
    endPose,
    cameraDistanceRange,
    maxShadowMapSize,
  };
}

function resolveMaxHardCuts(scene, opts = {}) {
  if (scene?.allowHardCut === true) return Infinity;
  if (typeof scene?.maxHardCuts === "number" && Number.isFinite(scene.maxHardCuts)) {
    return Math.max(0, scene.maxHardCuts);
  }
  if (typeof opts.maxHardCuts === "number" && Number.isFinite(opts.maxHardCuts)) {
    return Math.max(0, opts.maxHardCuts);
  }
  return 0;
}

function resolveMaxShotDurationSec(scene, opts = {}) {
  if (scene?.allowLongHold === true) return Infinity;
  if (typeof scene?.maxShotDurationSec === "number" && Number.isFinite(scene.maxShotDurationSec)) {
    return Math.max(0.5, scene.maxShotDurationSec);
  }
  if (typeof opts.maxShotDurationSec === "number" && Number.isFinite(opts.maxShotDurationSec)) {
    return Math.max(0.5, opts.maxShotDurationSec);
  }
  return 5.2;
}

function resolveMaxShadowMapSize(scene, opts = {}) {
  if (typeof scene?.maxShadowMapSize === "number" && Number.isFinite(scene.maxShadowMapSize)) {
    return Math.max(256, scene.maxShadowMapSize);
  }
  if (typeof opts.maxShadowMapSize === "number" && Number.isFinite(opts.maxShadowMapSize)) {
    return Math.max(256, opts.maxShadowMapSize);
  }
  return 2048;
}

function evaluateSceneCameraGates(scene, rj, diag, opts = {}) {
  const tel = resolveCameraTelemetry(rj, diag.cameraTelemetry);
  const maxHardCuts = resolveMaxHardCuts(scene, opts);
  const maxShotSecLimit = resolveMaxShotDurationSec(scene, opts);
  const maxShadowMapSizeLimit = resolveMaxShadowMapSize(scene, opts);
  const allowStaticShots = Boolean(scene?.allowStaticShots || opts.allowStaticShots);

  const hardCutFailed = tel.hardCutCount > maxHardCuts;
  const hardCutError = hardCutFailed
    ? `Scene "${scene.id}" contains ${tel.hardCutCount} unmotivated hard cut(s) at frame(s) [${tel.hardCutFrames.join(", ")}] (maxHardCuts=${maxHardCuts}). Remove \`cut: true\` and use smooth \`evalShotCamera\` glides instead.`
    : null;

  let effectiveLongShots = [];
  if (Number.isFinite(maxShotSecLimit)) {
    effectiveLongShots = tel.longShots.filter((ls) => Number(ls.durationSec) > maxShotSecLimit);
    if (effectiveLongShots.length === 0 && tel.maxShotDurationSec > maxShotSecLimit) {
      effectiveLongShots = [
        {
          shotIndex: -1,
          t0: 0,
          t1: tel.maxShotDurationSec,
          durationSec: tel.maxShotDurationSec,
          maxAllowedSec: maxShotSecLimit,
        },
      ];
    }
  }
  const longShotFailed = effectiveLongShots.length > 0;
  const longShotError = longShotFailed
    ? `Scene "${scene.id}" has ${effectiveLongShots.length} shot(s) exceeding ${maxShotSecLimit}s max hold (${effectiveLongShots.map((s) => `shot[${s.shotIndex}]=${s.durationSec}s`).join(", ")}). Split into 3-5s shots with distinct camera framings.`
    : null;

  const effectiveStaticPairs = allowStaticShots ? [] : tel.staticShotPairs;
  const staticShotFailed = effectiveStaticPairs.length > 0;
  const staticShotError = staticShotFailed
    ? `Scene "${scene.id}" has ${effectiveStaticPairs.length} fake micro-drift static shot pair(s) (${effectiveStaticPairs.map((p) => `shot[${p.fromIndex}]->shot[${p.toIndex}] posDelta=${p.posDelta} rel=${p.relPosDelta} lookDelta=${p.lookDelta} angle=${p.angleDeltaDeg}deg fov=${p.fovDelta}deg`).join("; ")}). Every shot change must visibly reframe (push-in, pull-back, lateral pan, orbit, crane, or focal-length zoom).`
    : null;

  const shadowMapFailed = tel.maxShadowMapSize > maxShadowMapSizeLimit;
  const shadowMapError = shadowMapFailed
    ? `Scene "${scene.id}" uses shadow map size ${tel.maxShadowMapSize}x${tel.maxShadowMapSize} exceeding cap ${maxShadowMapSizeLimit} (kit default 1536). Lower shadow.mapSize <= ${maxShadowMapSizeLimit} to prevent 4x render slowdowns.`
    : null;

  return {
    ...tel,
    maxHardCuts,
    hardCutFailed,
    hardCutError,
    maxShotSecLimit,
    longShots: effectiveLongShots,
    longShotFailed,
    longShotError,
    staticShotPairs: effectiveStaticPairs,
    staticShotFailed,
    staticShotError,
    maxShadowMapSizeLimit,
    shadowMapFailed,
    shadowMapError,
  };
}

export function validateCrossSceneSeams(scenes, results, manifestMeta = {}, opts = {}) {
  const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const posEps = opts.seamPosEps ?? 0.05;
  const lookEps = opts.seamLookEps ?? 0.05;
  const fovEps = opts.seamFovEps ?? 0.5;
  const defaultTransition = String(manifestMeta.transition || "handoff").trim().toLowerCase();
  const explicitMaxNonHandoff =
    typeof opts.maxNonHandoffSeams === "number" && Number.isFinite(opts.maxNonHandoffSeams)
      ? opts.maxNonHandoffSeams
      : typeof manifestMeta.maxNonHandoffSeams === "number" && Number.isFinite(manifestMeta.maxNonHandoffSeams)
        ? manifestMeta.maxNonHandoffSeams
        : null;
  const seams = [];
  let approvedNonHandoffCount = 0;
  let plannedActDissolveCount = 0;

  for (let i = 0; i < scenes.length - 1; i++) {
    const sa = scenes[i];
    const sb = scenes[i + 1];
    const ra = results[i];
    const rb = results[i + 1];
    const transition = String(sa.exitTransition ?? sa.transition ?? defaultTransition ?? "handoff").trim().toLowerCase();
    const allowNonHandoffSeam = sa.allowNonHandoffSeam === true;
    const seamReason = typeof sa.seamReason === "string" ? sa.seamReason.trim() : "";
    const actA = sa.act !== undefined && sa.act !== null ? String(sa.act).trim() : "";
    const actB = sb.act !== undefined && sb.act !== null ? String(sb.act).trim() : "";
    const isDifferentAct = Boolean(actA && actB && actA !== actB);
    const isDissolveTransition =
      transition === "dissolve" || transition === "fade" || transition === "crossfade" || transition === "xfade";
    const isPlannedActDissolve =
      isDissolveTransition && (sa.actShift === true || sa.allowActDissolve === true || isDifferentAct || (allowNonHandoffSeam && Boolean(seamReason)));

    if (transition !== "handoff") {
      if (isPlannedActDissolve) {
        plannedActDissolveCount += 1;
        const resolvedReason =
          seamReason || (isDifferentAct ? `Intentional Act-shift dissolve (${actA} -> ${actB})` : "Intentional 3D diorama Act-shift dissolve");
        seams.push({
          from: sa.id,
          to: sb.id,
          transition,
          allowNonHandoffSeam: true,
          plannedActDissolve: true,
          actFrom: actA || null,
          actTo: actB || null,
          seamReason: resolvedReason,
          posDelta: null,
          lookDelta: null,
          fovDelta: null,
          ok: true,
          error: null,
        });
        continue;
      }
      if (!allowNonHandoffSeam || !seamReason) {
        const error = `Seam "${sa.id}" -> "${sb.id}" uses non-handoff transition "${transition}" without explicit allowNonHandoffSeam: true and seamReason (or intentional Act-shift dissolve with actShift: true / distinct act IDs). Use continuous "handoff" camera glides within each 3D diorama Act via handoffShotFrom, or intentional Act-shift dissolves between discrete Acts.`;
        console.error(`[render-queue] FAIL seam "${sa.id}" -> "${sb.id}": ${error}`);
        seams.push({
          from: sa.id,
          to: sb.id,
          transition,
          allowNonHandoffSeam,
          seamReason: seamReason || null,
          posDelta: null,
          lookDelta: null,
          fovDelta: null,
          ok: false,
          error,
        });
        continue;
      }
      approvedNonHandoffCount += 1;
      if (explicitMaxNonHandoff !== null && approvedNonHandoffCount > explicitMaxNonHandoff) {
        const error = `Seam "${sa.id}" -> "${sb.id}" exceeds manifest maxNonHandoffSeams=${explicitMaxNonHandoff} (approvedNonHandoffCount=${approvedNonHandoffCount}).`;
        console.error(`[render-queue] FAIL seam "${sa.id}" -> "${sb.id}": ${error}`);
        seams.push({
          from: sa.id,
          to: sb.id,
          transition,
          allowNonHandoffSeam,
          seamReason,
          posDelta: null,
          lookDelta: null,
          fovDelta: null,
          ok: false,
          error,
        });
        continue;
      }
      seams.push({
        from: sa.id,
        to: sb.id,
        transition,
        allowNonHandoffSeam: true,
        seamReason,
        posDelta: null,
        lookDelta: null,
        fovDelta: null,
        ok: true,
        error: null,
      });
      continue;
    }

    const ep = ra?.endPose || null;
    const sp = rb?.startPose || null;
    if (!ep || !sp) {
      seams.push({
        from: sa.id,
        to: sb.id,
        transition: "handoff",
        allowNonHandoffSeam: false,
        seamReason: null,
        posDelta: null,
        lookDelta: null,
        fovDelta: null,
        ok: true,
        skipped: "no-shot-pose-telemetry",
        error: null,
      });
      continue;
    }

    const posDelta = +d3(ep.pos, sp.pos).toFixed(4);
    const lookDelta = +d3(ep.look, sp.look).toFixed(4);
    const fovDelta = +Math.abs((ep.fov ?? 38) - (sp.fov ?? 38)).toFixed(4);
    const ok = posDelta <= posEps && lookDelta <= lookEps && fovDelta <= fovEps;
    const error = ok
      ? null
      : `Camera teleport across handoff seam "${sa.id}" -> "${sb.id}": posDelta=${posDelta} (max ${posEps}), lookDelta=${lookDelta} (max ${lookEps}), fovDelta=${fovDelta} (max ${fovEps}). Chain "${sb.id}" opening shot with handoffShotFrom(prevEndPose, ...) across one shared connected world.`;
    if (!ok) {
      console.error(`[render-queue] FAIL seam "${sa.id}" -> "${sb.id}": ${error}`);
    }
    seams.push({
      from: sa.id,
      to: sb.id,
      transition: "handoff",
      allowNonHandoffSeam: false,
      seamReason: null,
      posDelta,
      lookDelta,
      fovDelta,
      ok,
      error,
    });
  }

  return {
    seams,
    totalSeamFailures: seams.filter((s) => !s.ok).length,
    plannedActDissolveCount,
    maxNonHandoffSeams: explicitMaxNonHandoff ?? 0,
  };
}

/* ============================================================================
   PORTABLE PURE-NODE 5x7 BITMAP LABEL RENDERER + BATCHED `probe-sheet.png`
   Works on 100% of ffmpeg builds (no libfreetype / drawtext dependency!)
   ============================================================================ */

const FONT_5X7 = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "-": [0, 0, 0, 31, 0, 0, 0],
  "_": [0, 0, 0, 0, 0, 0, 31],
  ".": [0, 0, 0, 0, 0, 12, 12],
  ":": [0, 12, 12, 0, 12, 12, 0],
  "/": [1, 2, 2, 4, 8, 8, 16],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 2, 4, 8, 31],
  "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [28, 18, 17, 17, 17, 18, 28],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 17, 25, 21, 19, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
};

function writeLabelBmp(text, outPath, opts = {}) {
  const scale = opts.scale || 2;
  const padX = opts.padX || 8;
  const padY = opts.padY || 6;
  const upper = String(text || "").toUpperCase().slice(0, 28);
  const charStep = 6 * scale;
  const w = Math.max(24, padX * 2 + upper.length * charStep);
  const h = padY * 2 + 7 * scale;
  const rowStride = Math.ceil((w * 3) / 4) * 4;
  const pixelBytes = rowStride * h;
  const buf = Buffer.alloc(54 + pixelBytes);

  // BMP Header (24-bit BGR)
  buf.write("BM", 0);
  buf.writeUInt32LE(54 + pixelBytes, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(w, 18);
  buf.writeInt32LE(h, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(pixelBytes, 34);

  const bg = opts.bgBgr || [63, 33, 22]; // #16213f dark navy
  const border = opts.borderBgr || [90, 162, 201]; // warm gold border
  const fg = opts.fgBgr || [245, 248, 255]; // crisp off-white

  const setPx = (x, y, bgr) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const bmpY = h - 1 - y;
    const off = 54 + bmpY * rowStride + x * 3;
    buf[off] = bgr[0];
    buf[off + 1] = bgr[1];
    buf[off + 2] = bgr[2];
  };

  for (let y = 0; y < h; y++) {
    const isBorder = y === 0 || y === h - 1;
    for (let x = 0; x < w; x++) {
      setPx(x, y, isBorder || x === 0 || x === w - 1 ? border : bg);
    }
  }

  for (let ci = 0; ci < upper.length; ci++) {
    const glyph = FONT_5X7[upper[ci]] || FONT_5X7[" "];
    const ox = padX + ci * charStep;
    for (let gy = 0; gy < 7; gy++) {
      const rowBits = glyph[gy];
      for (let gx = 0; gx < 5; gx++) {
        if ((rowBits >> (4 - gx)) & 1) {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              setPx(ox + gx * scale + sx, padY + gy * scale + sy, fg);
            }
          }
        }
      }
    }
  }

  fs.writeFileSync(outPath, buf);
}

function collectProbedFrames(sceneResults) {
  const tiles = [];
  for (const r of sceneResults) {
    if (!r?.probeOut || !fs.existsSync(r.probeOut)) continue;
    const pngs = fs
      .readdirSync(r.probeOut)
      .filter((f) => f.toLowerCase().endsWith(".png") && f.toLowerCase() !== "probe-sheet.png")
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    for (const f of pngs) {
      const m = f.match(/(\d+)/);
      const frameLabel = m ? `F${parseInt(m[1], 10)}` : path.basename(f, ".png");
      tiles.push({
        sceneId: r.id,
        label: `${r.id} ${frameLabel}`,
        pngPath: path.join(r.probeOut, f),
      });
    }
  }
  return tiles;
}

export function buildBatchedProbeSheet(sceneResults, outPath, opts = {}) {
  const tiles = collectProbedFrames(sceneResults);
  if (!tiles.length) return null;

  const tileWidth = opts.tileWidth || 360;
  const cols = opts.cols || Math.min(4, Math.max(2, Math.ceil(Math.sqrt(tiles.length))));
  const rows = Math.ceil(tiles.length / cols);
  const resolvedOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "stage3d-probe-labels-"));
  const t0 = Date.now();
  try {
    const ffArgs = ["-y", "-v", "warning"];
    const filterParts = [];
    const tileStreams = [];

    for (let i = 0; i < tiles.length; i++) {
      const labelBmp = path.join(tmpDir, `lbl-${i}.bmp`);
      writeLabelBmp(tiles[i].label, labelBmp, { scale: 2 });
      const imgIdx = i * 2;
      const lblIdx = i * 2 + 1;
      ffArgs.push("-i", tiles[i].pngPath, "-i", labelBmp);
      filterParts.push(
        `[${imgIdx}:v]scale=${tileWidth}:-2:flags=lanczos,format=rgba[s${i}];[s${i}][${lblIdx}:v]overlay=10:10[t${i}]`
      );
      tileStreams.push(`[t${i}]`);
    }

    if (tiles.length === 1) {
      filterParts.push(`[t0]format=rgb24[out]`);
    } else {
      filterParts.push(
        `${tileStreams.join("")}concat=n=${tiles.length}:v=1:a=0,tile=${cols}x${rows}:margin=8:padding=8:color=0x16213f,format=rgb24[out]`
      );
    }

    ffArgs.push("-filter_complex", filterParts.join(";"), "-map", "[out]", "-frames:v", "1", "-update", "1", resolvedOut);
    execFileSync("ffmpeg", ffArgs, { stdio: "inherit" });

    const sizeBytes = fs.existsSync(resolvedOut) ? fs.statSync(resolvedOut).size : 0;
    return {
      probeSheetPath: resolvedOut,
      tileCount: tiles.length,
      cols,
      rows,
      tileWidth,
      sizeBytes,
      elapsedSec: +((Date.now() - t0) / 1000).toFixed(2),
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
}

function readImagePixelDims(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(65536);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    if (bytesRead >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      return w > 0 && h > 0 ? { width: w, height: h } : null;
    }
    if (bytesRead >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let off = 2;
      while (off + 9 < bytesRead) {
        if (buf[off] !== 0xff) { off++; continue; }
        const marker = buf[off + 1];
        if (marker === 0xd9 || marker === 0xda) break;
        const len = buf.readUInt16BE(off + 2);
        if (len < 2) break;
        if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
          const h = buf.readUInt16BE(off + 5);
          const w = buf.readUInt16BE(off + 7);
          return w > 0 && h > 0 ? { width: w, height: h } : null;
        }
        off += 2 + len;
      }
    }
    if (bytesRead >= 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
      const chunk = buf.toString("ascii", 12, 16);
      if (chunk === "VP8X") {
        const w = 1 + buf.readUIntLE(24, 3);
        const h = 1 + buf.readUIntLE(27, 3);
        return w > 0 && h > 0 ? { width: w, height: h } : null;
      }
      if (chunk === "VP8 " && bytesRead >= 30) {
        const w = buf.readUInt16LE(26) & 0x3fff;
        const h = buf.readUInt16LE(28) & 0x3fff;
        return w > 0 && h > 0 ? { width: w, height: h } : null;
      }
    }
  } catch {
    // Non-fatal
  }
  return null;
}

function resolveTextureFilePath(texSrc, cwd, baseDir) {
  if (!texSrc || typeof texSrc !== "string") return null;
  const clean = texSrc.split(/[?#]/)[0].replace(/^file:\/\/\/?/i, "").replace(/^\/+/, "");
  if (!clean) return null;
  const candidates = [
    path.resolve(cwd, clean),
    path.resolve(cwd, "media", clean),
    path.resolve(baseDir, clean),
    path.resolve(baseDir, "media", clean),
  ];
  if (path.isAbsolute(texSrc)) candidates.unshift(texSrc);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function reconcileCharacterAspectDistortions(diag, cwd, baseDir, maxTolerance = 0.02) {
  const byKey = new Map();
  const addFinding = (f) => {
    const key = `${f.character}|${f.renderedAspect}|${f.textureAspect}`;
    if (!byKey.has(key)) byKey.set(key, f);
  };
  for (const t of diag.characterAspectTelemetry || []) {
    if (t.allowNonNativeAspect) continue;
    const fp = resolveTextureFilePath(t.texSrc, cwd, baseDir);
    const dims = fp ? readImagePixelDims(fp) : null;
    const tw = dims?.width || Number(t.texWidth) || 0;
    const th = dims?.height || Number(t.texHeight) || 0;
    if (!(tw > 0 && th > 0)) continue;
    const ta = +(tw / th).toFixed(4);
    const ra = Number(t.renderedAspect);
    if (!Number.isFinite(ra) || ra <= 0) continue;
    const err = Math.abs(ra - ta) / ta;
    if (err > maxTolerance) {
      addFinding({
        frame: t.frame ?? 0,
        type: "character-aspect-distortion",
        character: t.character,
        renderedAspect: +ra.toFixed(4),
        textureAspect: ta,
        distortionPct: +(err * 100).toFixed(2),
        maxTolerancePct: +(maxTolerance * 100).toFixed(2),
        texWidth: tw,
        texHeight: th,
        texSrc: t.texSrc,
      });
    }
  }
  for (const raw of diag.characterAspectDistortions || []) {
    const fp = resolveTextureFilePath(raw.texSrc, cwd, baseDir);
    const dims = fp ? readImagePixelDims(fp) : null;
    if (dims) {
      const ta = +(dims.width / dims.height).toFixed(4);
      const ra = Number(raw.renderedAspect);
      const err = Math.abs(ra - ta) / ta;
      if (err > maxTolerance) {
        addFinding({
          ...raw,
          textureAspect: ta,
          distortionPct: +(err * 100).toFixed(2),
          texWidth: dims.width,
          texHeight: dims.height,
        });
      }
    } else {
      addFinding(raw);
    }
  }
  diag.characterAspectDistortions = [...byKey.values()];
}

function parseRenderJson(outDir, entryFile, outFile = "") {
  if (!fs.existsSync(outDir)) return null;
  const entryStem = path.basename(entryFile, path.extname(entryFile));
  const outStem = outFile ? path.basename(outFile, path.extname(outFile)) : "";
  const candidates = [];
  if (outStem) candidates.push(path.join(outDir, `${outStem}.render.json`));
  if (outFile) candidates.push(`${outFile}.render.json`);
  candidates.push(path.join(outDir, `${entryStem}.render.json`));

  for (const target of candidates) {
    if (fs.existsSync(target)) {
      try {
        return { path: target, data: JSON.parse(fs.readFileSync(target, "utf8")) };
      } catch {
        return null;
      }
    }
  }

  if (!outFile) {
    const fallback = fs.readdirSync(outDir).filter((f) => f.endsWith(".render.json"));
    if (fallback.length) {
      const target = path.join(outDir, fallback[0]);
      try {
        return { path: target, data: JSON.parse(fs.readFileSync(target, "utf8")) };
      } catch {
        return null;
      }
    }
  }
  return null;
}

function probeClipFrames(filePath) {
  try {
    const out = execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height,nb_frames,r_frame_rate:format=duration",
        "-of",
        "json",
        filePath,
      ],
      { encoding: "utf8", timeout: 10000 }
    );
    const parsed = JSON.parse(out);
    const st = parsed.streams?.[0] || {};
    return {
      width: st.width || null,
      height: st.height || null,
      nbFrames: st.nb_frames ? parseInt(st.nb_frames, 10) : null,
      fps: st.r_frame_rate || null,
      durationSec: parsed.format?.duration ? +parseFloat(parsed.format.duration).toFixed(3) : null,
    };
  } catch {
    return null;
  }
}

async function runSceneTask(scene, mode, baseDir, opts = {}) {
  const entryPath = path.resolve(baseDir, scene.entry);
  const cwd = scene.cwd ? path.resolve(baseDir, scene.cwd) : path.dirname(entryPath);
  const allow2d = Boolean(opts.allow2d || scene.allow2d);
  const args = ["render", entryPath];

  if (scene.props) {
    args.push("--props", path.resolve(baseDir, scene.props));
  }
  if (scene.composition) {
    args.push("--composition", String(scene.composition));
  }

  if (mode === "probe") {
    const frames = Array.isArray(scene.frames) && scene.frames.length ? scene.frames : [15, 45];
    const probeOut = path.resolve(baseDir, scene.probeOut || `preview/${scene.id}`);
    fs.mkdirSync(probeOut, { recursive: true });
    args.push("--at", frames.join(","), "-o", probeOut);
    if (Array.isArray(scene.extraArgs)) args.push(...scene.extraArgs);

    const res = await runCommandAsync("raea", args, cwd);
    const combined = `${res.stdout}\n${res.stderr}`;
    const rj = parseRenderJson(probeOut, entryPath);
    const findings = rj?.data?.findings || [];
    const errors = findings.filter((f) => f.level === "error").slice();
    const warnings = findings.filter((f) => f.level === "warn" || f.level === "warning");
    const safeAreaWarnings = findings.filter((f) => String(f.check || "").toLowerCase().includes("safe"));
    const clipErrors = findings.filter((f) => String(f.check || "").toLowerCase().includes("clip"));
    const diag = parseStage3dDiagnostics(combined);
    reconcileCharacterAspectDistortions(diag, cwd, baseDir);

    const has3d = rj?.data ? rj.data.has3d === true : null;
    const has3dFailed = !allow2d && res.code === 0 && rj?.data?.has3d !== true;
    if (has3dFailed) {
      console.error(`[render-queue] FAIL "${scene.id}": ${HAS3D_ERROR_MSG}`);
      errors.push({ level: "error", check: "has3d", message: HAS3D_ERROR_MSG });
    }

    const camGates = evaluateSceneCameraGates(scene, rj, diag, opts);
  persistPoseTelemetry(rj, diag);
    if (camGates.hardCutFailed) {
      console.error(`[render-queue] FAIL "${scene.id}": ${camGates.hardCutError}`);
      errors.push({ level: "error", check: "hard-cut", message: camGates.hardCutError });
    }
    if (camGates.longShotFailed) {
      console.error(`[render-queue] FAIL "${scene.id}": ${camGates.longShotError}`);
      errors.push({ level: "error", check: "long-shot", message: camGates.longShotError });
    }
    if (camGates.staticShotFailed) {
      console.error(`[render-queue] FAIL "${scene.id}": ${camGates.staticShotError}`);
      errors.push({ level: "error", check: "static-micro-drift", message: camGates.staticShotError });
    }
    if (camGates.shadowMapFailed) {
      console.error(`[render-queue] FAIL "${scene.id}": ${camGates.shadowMapError}`);
      errors.push({ level: "error", check: "shadow-map-cap", message: camGates.shadowMapError });
    }

    if (diag.characterVanishes.length > 0) {
      console.error(
        `[render-queue] FAIL "${scene.id}": detected ${diag.characterVanishes.length} mid-shot characterVanish violation(s)`
      );
    }

    if (diag.faceOcclusions.length > 0) {
      const detail = diag.faceOcclusions
        .slice(0, 5)
        .map((f) => `${f.character} blocked by ${f.occluder} (${f.region || f.type}, overlap=${f.overlapRatio})`)
        .join("; ");
      const msg = `Scene "${scene.id}" has ${diag.faceOcclusions.length} face/body-buried occlusion violation(s): ${detail}. Restage characters in clear sightlines in front of furniture.`;
      console.error(`[render-queue] FAIL "${scene.id}": ${msg}`);
      errors.push({ level: "error", check: "face-occlusion", message: msg });
    }

    if (diag.focalPropOcclusions.length > 0) {
      const detail = diag.focalPropOcclusions
        .slice(0, 5)
        .map((f) => `${f.propName} blocked by ${f.occluderName} (blockedRatio=${f.blockedRatio}, frame=${f.frame ?? "?"})`)
        .join("; ");
      const msg = `Scene "${scene.id}" has ${diag.focalPropOcclusions.length} focal-prop sightline occlusion violation(s): ${detail}. Give readable cards/signs/screens a clear sightline (or set userData.intentionalOcclusionReason if covering the prop is the explicit story beat).`;
      console.error(`[render-queue] FAIL "${scene.id}": ${msg}`);
      errors.push({ level: "error", check: "focal-prop-occlusion", message: msg });
    }

    if (diag.occlusionBypasses.length > 0) {
      const sample = diag.occlusionBypasses
        .slice(0, 6)
        .map((b) => `${b.mesh}(maxY=${b.maxY})`)
        .join(", ");
      const msg = `Scene "${scene.id}" has ${diag.occlusionBypasses.length} solid tall mesh(es) (maxY > 0.15) illegally carrying userData.ignoreOcclusionCheck: ${sample}. Remove ignoreOcclusionCheck from desks/furniture/props/walls.`;
      console.error(`[render-queue] FAIL "${scene.id}": ${msg}`);
      errors.push({ level: "error", check: "occlusion-bypass", message: msg });
    }

    if (diag.smallSubjects.length > 0) {
      const detail = diag.smallSubjects
        .slice(0, 5)
        .map((s) => `${s.character} (${s.heightPx}px = ${(s.heightRatio * 100).toFixed(1)}% < ${(s.minHeightRatio * 100).toFixed(0)}%, depth=${s.depth})`)
        .join("; ");
      const msg = `Scene "${scene.id}" has ${diag.smallSubjects.length} undersized focal character violation(s): ${detail}. Scale focal characters larger or bring the camera closer.`;
      console.error(`[render-queue] FAIL "${scene.id}": ${msg}`);
      errors.push({ level: "error", check: "small-subject", message: msg });
    }

    if (diag.captionBandOverlaps.length > 0) {
      const detail = diag.captionBandOverlaps
        .slice(0, 5)
        .map((c) => `${c.character} (overlap=${c.overlapRatio}, upperY=${c.upperBoxPx[1]}..${c.upperBoxPx[3]}, captionY=${c.captionBandPx[1]}..${c.captionBandPx[3]})`)
        .join("; ");
      const msg = `Scene "${scene.id}" has ${diag.captionBandOverlaps.length} focal character(s) colliding with the lower caption band: ${detail}. Raise character framing above the reserved bottom-420px subtitle safe band (full body clear on wide/medium shots; tight close-ups use framing="close-up" or allowBottomCrop: true).`;
      console.error(`[render-queue] FAIL "${scene.id}": ${msg}`);
      errors.push({ level: "error", check: "caption-band-overlap", message: msg });
    }

    if (diag.characterAspectDistortions.length > 0) {
      const detail = diag.characterAspectDistortions
        .slice(0, 5)
        .map((a) => `${a.character} (rendered=${a.renderedAspect}, native=${a.textureAspect} [${a.texWidth}x${a.texHeight}], distortion=${a.distortionPct}% > ${a.maxTolerancePct}%)`)
        .join("; ");
      const msg = `Scene "${scene.id}" has ${diag.characterAspectDistortions.length} character texture aspect-ratio distortion violation(s): ${detail}. Let CutoutRig auto-lock its native texture width/height aspect (or set allowNonNativeAspect: true only for deliberate non-native styling).`;
      console.error(`[render-queue] FAIL "${scene.id}": ${msg}`);
      errors.push({ level: "error", check: "character-aspect-distortion", message: msg });
    }

    if (diag.zFightingFindings.length > 0) {
      const detail = diag.zFightingFindings
        .map((z) => `${z.meshA} vs ${z.meshB} (${z.face} yA=${z.yA} yB=${z.yB} yGap=${z.yGap})`)
        .join("; ");
      const zMsg = `Scene "${scene.id}" has ${diag.zFightingFindings.length} coplanar horizontal z-fighting violation(s): ${detail}. Separate floor/deck layers via mountOnFloor (>= 0.015) with polygonOffset.`;
      console.error(`[render-queue] FAIL "${scene.id}": ${zMsg}`);
      errors.push({ level: "error", check: "z-fighting", message: zMsg });
    }

    const ok =
      res.code === 0 &&
      !has3dFailed &&
      !camGates.hardCutFailed &&
      !camGates.longShotFailed &&
      !camGates.staticShotFailed &&
      !camGates.shadowMapFailed &&
      errors.length === 0 &&
      safeAreaWarnings.length === 0 &&
      diag.faceOcclusions.length === 0 &&
      diag.focalPropOcclusions.length === 0 &&
      diag.occlusionBypasses.length === 0 &&
      diag.smallSubjects.length === 0 &&
      diag.captionBandOverlaps.length === 0 &&
      diag.characterAspectDistortions.length === 0 &&
      diag.edgeMargins.length === 0 &&
      diag.zFightingFindings.length === 0 &&
      diag.characterVanishes.length === 0;

    return {
      id: scene.id,
      mode: "probe",
      ok,
      exitCode: res.code,
      elapsedSec: res.elapsedSec,
      probeOut,
      renderJsonPath: rj?.path || null,
      has3d,
      has3dError: has3dFailed ? HAS3D_ERROR_MSG : null,
      shotCount: camGates.shotCount,
      hardCutCount: camGates.hardCutCount,
      hardCutFrames: camGates.hardCutFrames,
      maxHardCuts: Number.isFinite(camGates.maxHardCuts) ? camGates.maxHardCuts : "unlimited",
      hardCutError: camGates.hardCutError,
      maxShotDurationSec: camGates.maxShotDurationSec,
      maxShotDurationLimitSec: Number.isFinite(camGates.maxShotSecLimit) ? camGates.maxShotSecLimit : "unlimited",
      longShotCount: camGates.longShots.length,
      longShots: camGates.longShots,
      longShotError: camGates.longShotError,
      staticShotPairCount: camGates.staticShotPairs.length,
      staticShotPairs: camGates.staticShotPairs,
      staticShotError: camGates.staticShotError,
      maxShadowMapSize: camGates.maxShadowMapSize,
      maxShadowMapSizeLimit: camGates.maxShadowMapSizeLimit,
      shadowMapError: camGates.shadowMapError,
      startPose: camGates.startPose,
      endPose: camGates.endPose,
      cameraDistanceRange: camGates.cameraDistanceRange,
      castLayoutSignature: diag.castLayoutSignature,
      errorCount: errors.length + (res.code !== 0 && errors.length === 0 ? 1 : 0),
      warningCount: warnings.length,
      safeAreaWarningCount: safeAreaWarnings.length,
      clipErrorCount: clipErrors.length,
      faceOcclusionCount: diag.faceOcclusions.length,
      focalPropOcclusionCount: diag.focalPropOcclusions.length,
      intentionalFocalOcclusionCount: diag.intentionalFocalOcclusions.length,
      occlusionBypassCount: diag.occlusionBypasses.length,
      smallSubjectCount: diag.smallSubjects.length,
      captionOverlapCount: diag.captionBandOverlaps.length,
      characterAspectDistortionCount: diag.characterAspectDistortions.length,
      edgeMarginCount: diag.edgeMargins.length,
      zFightingCount: diag.zFightingFindings.length,
      characterVanishCount: diag.characterVanishes.length,
      errors,
      warnings,
      safeAreaWarnings,
      faceOcclusions: diag.faceOcclusions,
      focalPropOcclusions: diag.focalPropOcclusions,
      intentionalFocalOcclusions: diag.intentionalFocalOcclusions,
      occlusionBypasses: diag.occlusionBypasses,
      smallSubjects: diag.smallSubjects,
      captionBandOverlaps: diag.captionBandOverlaps,
      characterAspectDistortions: diag.characterAspectDistortions,
      edgeMargins: diag.edgeMargins,
      zFightingFindings: diag.zFightingFindings,
      characterVanishes: diag.characterVanishes,
      characterPoseTelemetry: diag.characterPoseTelemetry,
      characterPoseBeatCounts: diag.characterPoseBeatCounts,
      openingPoses: diag.openingPoses,
      intentionalMotifReasons: diag.intentionalMotifReasons,
      oomOrGpuError: isOomOrGpuError(combined),
      logTail: combined.trim().split(/\r?\n/).slice(-12).join("\n"),
    };
  }

  const outPath = path.resolve(baseDir, scene.out || `out/${scene.id}.mp4`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const kbps = scene.kbps ?? 5000;
  args.push("--kbps", String(kbps), "-o", outPath);
  if (Array.isArray(scene.extraArgs)) args.push(...scene.extraArgs);

  const res = await runCommandAsync("raea", args, cwd);
  const combined = `${res.stdout}\n${res.stderr}`;
  const exists = fs.existsSync(outPath) && fs.statSync(outPath).size > 0;
  const media = exists ? probeClipFrames(outPath) : null;
  const rj = parseRenderJson(path.dirname(outPath), entryPath, outPath);
  const diag = parseStage3dDiagnostics(combined);
  reconcileCharacterAspectDistortions(diag, cwd, baseDir);

  const has3d = rj?.data ? rj.data.has3d === true : null;
  const has3dFailed = !allow2d && res.code === 0 && Boolean(rj?.data) && rj.data.has3d !== true;
  if (has3dFailed) {
    console.error(`[render-queue] FAIL "${scene.id}": ${HAS3D_ERROR_MSG}`);
  }

  const camGates = evaluateSceneCameraGates(scene, rj, diag, opts);
  persistPoseTelemetry(rj, diag);
  if (camGates.hardCutFailed) {
    console.error(`[render-queue] FAIL "${scene.id}": ${camGates.hardCutError}`);
  }
  if (camGates.longShotFailed) {
    console.error(`[render-queue] FAIL "${scene.id}": ${camGates.longShotError}`);
  }
  if (camGates.staticShotFailed) {
    console.error(`[render-queue] FAIL "${scene.id}": ${camGates.staticShotError}`);
  }
  if (camGates.shadowMapFailed) {
    console.error(`[render-queue] FAIL "${scene.id}": ${camGates.shadowMapError}`);
  }

  if (diag.characterVanishes.length > 0) {
    console.error(
      `[render-queue] FAIL "${scene.id}": detected ${diag.characterVanishes.length} mid-shot characterVanish violation(s)`
    );
  }

  if (diag.faceOcclusions.length > 0) {
    console.error(
      `[render-queue] FAIL "${scene.id}": detected ${diag.faceOcclusions.length} face/body-buried occlusion violation(s)`
    );
  }
  if (diag.focalPropOcclusions.length > 0) {
    const detail = diag.focalPropOcclusions
      .slice(0, 5)
      .map((f) => `${f.propName} blocked by ${f.occluderName} (blockedRatio=${f.blockedRatio}, frame=${f.frame ?? "?"})`)
      .join("; ");
    console.error(
      `[render-queue] FAIL "${scene.id}": detected ${diag.focalPropOcclusions.length} focal-prop sightline occlusion violation(s): ${detail}`
    );
  }
  if (diag.occlusionBypasses.length > 0) {
    console.error(
      `[render-queue] FAIL "${scene.id}": detected ${diag.occlusionBypasses.length} illegal ignoreOcclusionCheck bypass(es) on solid tall mesh(es)`
    );
  }
  if (diag.smallSubjects.length > 0) {
    console.error(
      `[render-queue] FAIL "${scene.id}": detected ${diag.smallSubjects.length} undersized focal character violation(s)`
    );
  }
  if (diag.captionBandOverlaps.length > 0) {
    console.error(
      `[render-queue] FAIL "${scene.id}": detected ${diag.captionBandOverlaps.length} lower caption-band overlap violation(s)`
    );
  }
  if (diag.characterAspectDistortions.length > 0) {
    const detail = diag.characterAspectDistortions
      .slice(0, 5)
      .map((a) => `${a.character} (rendered=${a.renderedAspect}, native=${a.textureAspect}, distortion=${a.distortionPct}%)`)
      .join("; ");
    console.error(
      `[render-queue] FAIL "${scene.id}": detected ${diag.characterAspectDistortions.length} character texture aspect-ratio distortion violation(s): ${detail}`
    );
  }

  if (diag.zFightingFindings.length > 0) {
    const detail = diag.zFightingFindings
      .map((z) => `${z.meshA} vs ${z.meshB} (${z.face} yA=${z.yA} yB=${z.yB} yGap=${z.yGap})`)
      .join("; ");
    console.error(
      `[render-queue] FAIL "${scene.id}": detected ${diag.zFightingFindings.length} coplanar horizontal z-fighting violation(s): ${detail}`
    );
  }

  return {
    id: scene.id,
    mode: "render",
    ok:
      res.code === 0 &&
      exists &&
      !has3dFailed &&
      !camGates.hardCutFailed &&
      !camGates.longShotFailed &&
      !camGates.staticShotFailed &&
      !camGates.shadowMapFailed &&
      diag.faceOcclusions.length === 0 &&
      diag.focalPropOcclusions.length === 0 &&
      diag.occlusionBypasses.length === 0 &&
      diag.smallSubjects.length === 0 &&
      diag.captionBandOverlaps.length === 0 &&
      diag.characterAspectDistortions.length === 0 &&
      diag.zFightingFindings.length === 0 &&
      diag.characterVanishes.length === 0,
    exitCode: res.code,
    elapsedSec: res.elapsedSec,
    outPath,
    renderJsonPath: rj?.path || null,
    has3d,
    has3dError: has3dFailed ? HAS3D_ERROR_MSG : null,
    shotCount: camGates.shotCount,
    hardCutCount: camGates.hardCutCount,
    hardCutFrames: camGates.hardCutFrames,
    maxHardCuts: Number.isFinite(camGates.maxHardCuts) ? camGates.maxHardCuts : "unlimited",
    hardCutError: camGates.hardCutError,
    maxShotDurationSec: camGates.maxShotDurationSec,
    maxShotDurationLimitSec: Number.isFinite(camGates.maxShotSecLimit) ? camGates.maxShotSecLimit : "unlimited",
    longShotCount: camGates.longShots.length,
    longShots: camGates.longShots,
    longShotError: camGates.longShotError,
    staticShotPairCount: camGates.staticShotPairs.length,
    staticShotPairs: camGates.staticShotPairs,
    staticShotError: camGates.staticShotError,
    maxShadowMapSize: camGates.maxShadowMapSize,
    maxShadowMapSizeLimit: camGates.maxShadowMapSizeLimit,
    shadowMapError: camGates.shadowMapError,
    startPose: camGates.startPose,
    endPose: camGates.endPose,
    cameraDistanceRange: camGates.cameraDistanceRange,
    castLayoutSignature: diag.castLayoutSignature,
    sizeBytes: exists ? fs.statSync(outPath).size : 0,
    media,
    faceOcclusionCount: diag.faceOcclusions.length,
    faceOcclusions: diag.faceOcclusions,
    focalPropOcclusionCount: diag.focalPropOcclusions.length,
    focalPropOcclusions: diag.focalPropOcclusions,
    intentionalFocalOcclusionCount: diag.intentionalFocalOcclusions.length,
    intentionalFocalOcclusions: diag.intentionalFocalOcclusions,
    occlusionBypassCount: diag.occlusionBypasses.length,
    occlusionBypasses: diag.occlusionBypasses,
    smallSubjectCount: diag.smallSubjects.length,
    smallSubjects: diag.smallSubjects,
    captionOverlapCount: diag.captionBandOverlaps.length,
    captionBandOverlaps: diag.captionBandOverlaps,
    characterAspectDistortionCount: diag.characterAspectDistortions.length,
    characterAspectDistortions: diag.characterAspectDistortions,
    edgeMarginCount: diag.edgeMargins.length,
    zFightingCount: diag.zFightingFindings.length,
    zFightingFindings: diag.zFightingFindings,
    characterVanishCount: diag.characterVanishes.length,
    characterVanishes: diag.characterVanishes,
    characterPoseTelemetry: diag.characterPoseTelemetry,
    characterPoseBeatCounts: diag.characterPoseBeatCounts,
    openingPoses: diag.openingPoses,
    intentionalMotifReasons: diag.intentionalMotifReasons,
    oomOrGpuError: isOomOrGpuError(combined),
    logTail: combined.trim().split(/\r?\n/).slice(-12).join("\n"),
  };
}

async function runQueue(scenes, mode, baseDir, initialCap, opts = {}) {
  let currentLimit = Math.max(1, initialCap);
  let throttledToOne = false;
  let throttleReason = "";
  const results = new Array(scenes.length);
  const pendingIndices = scenes.map((_, idx) => idx);
  const retried = new Set();
  const active = new Set();

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  while (pendingIndices.length > 0 || active.size > 0) {
    if (pendingIndices.length > 0) {
      const ramPct = getRamUsedPct();
      if (ramPct > 85 && currentLimit > 1) {
        currentLimit = 1;
        throttledToOne = true;
        throttleReason = `RAM usage reached ${ramPct.toFixed(1)}% (>85%)`;
        console.warn(`[render-queue] Throttling max_parallel_renders down to 1 (${throttleReason})`);
      }
    }

    while (pendingIndices.length > 0 && active.size < currentLimit) {
      const idx = pendingIndices.shift();
      const scene = scenes[idx];
      console.log(
        `[render-queue] Starting ${mode} for "${scene.id}" (active=${active.size + 1}/${currentLimit}, ram=${getRamUsedPct().toFixed(1)}%)`
      );
      const promise = runSceneTask(scene, mode, baseDir, opts).then((res) => {
        active.delete(promise);
        if (!res.ok && (res.oomOrGpuError || getRamUsedPct() > 85) && !retried.has(idx)) {
          retried.add(idx);
          currentLimit = 1;
          throttledToOne = true;
          throttleReason = res.oomOrGpuError
            ? `OOM/GPU error on "${scene.id}"`
            : `RAM >85% after failure on "${scene.id}"`;
          console.warn(
            `[render-queue] Auto-throttling to 1 and retrying "${scene.id}" serially (${throttleReason})`
          );
          pendingIndices.unshift(idx);
        } else {
          results[idx] = res;
          console.log(
            `[render-queue] Finished ${mode} for "${scene.id}" -> ok=${res.ok} (${res.elapsedSec}s)`
          );
        }
      });
      active.add(promise);
    }

    if (active.size > 0) {
      await Promise.race([...active, wait(250)]);
    }
  }

  return { results, finalLimit: currentLimit, throttledToOne, throttleReason };
}

async function main() {
  const hw = detectHardware();
  if (hasFlag("detect-only")) {
    console.log(JSON.stringify(hw, null, 2));
    return;
  }

  const manifestArg = getArg("manifest");
  const mode = getArg("mode", "probe").toLowerCase();
  const outReport = getArg("out-report", "");
  const probeSheetArg = getArg("probe-sheet", "");
  const overrideCap = parseInt(getArg("max-parallel", "0"), 10);
  const maxHardCutsArg = getArg("max-hard-cuts", "");
  const maxShotSecArg = getArg("max-shot-sec", "");
  const maxShadowMapArg = getArg("max-shadow-map", "");
  const maxNonHandoffArg = getArg("max-non-handoff-seams", "");
  const allow2d = hasFlag("allow-2d");

  if (!manifestArg) {
    throw new Error(
      "Usage: node render-queue-kit.mjs --manifest scenes.json --mode probe|render [--max-parallel N] [--max-hard-cuts N] [--max-shot-sec N] [--max-shadow-map N] [--max-non-handoff-seams N] [--probe-sheet path.png] [--allow-2d] [--out-report report.json] | --detect-only"
    );
  }
  if (mode !== "probe" && mode !== "render") {
    throw new Error(`Invalid --mode "${mode}". Use "probe" or "render".`);
  }

  const manifestPath = path.resolve(manifestArg);
  const baseDir = path.dirname(manifestPath);
  const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const manifestMeta = Array.isArray(raw) ? {} : raw;
  const scenes = Array.isArray(raw) ? raw : raw.scenes || [];
  if (!scenes.length) throw new Error("Manifest contains no scenes.");

  const manifestMaxHardCuts =
    typeof manifestMeta.maxHardCuts === "number" && Number.isFinite(manifestMeta.maxHardCuts)
      ? manifestMeta.maxHardCuts
      : 0;
  const maxHardCuts =
    maxHardCutsArg !== "" && Number.isFinite(parseInt(maxHardCutsArg, 10))
      ? parseInt(maxHardCutsArg, 10)
      : manifestMaxHardCuts;

  const maxShotDurationSec =
    maxShotSecArg !== "" && Number.isFinite(parseFloat(maxShotSecArg))
      ? parseFloat(maxShotSecArg)
      : typeof manifestMeta.maxShotDurationSec === "number" && Number.isFinite(manifestMeta.maxShotDurationSec)
        ? manifestMeta.maxShotDurationSec
        : 5.2;

  const maxShadowMapSize =
    maxShadowMapArg !== "" && Number.isFinite(parseInt(maxShadowMapArg, 10))
      ? parseInt(maxShadowMapArg, 10)
      : typeof manifestMeta.maxShadowMapSize === "number" && Number.isFinite(manifestMeta.maxShadowMapSize)
        ? manifestMeta.maxShadowMapSize
        : 2048;

  const maxNonHandoffSeams =
    maxNonHandoffArg !== "" && Number.isFinite(parseInt(maxNonHandoffArg, 10))
      ? parseInt(maxNonHandoffArg, 10)
      : typeof manifestMeta.maxNonHandoffSeams === "number" && Number.isFinite(manifestMeta.maxNonHandoffSeams)
        ? manifestMeta.maxNonHandoffSeams
        : null;

  const allowStaticShots = Boolean(manifestMeta.allowStaticShots);

  const effectiveCap =
    Number.isFinite(overrideCap) && overrideCap > 0
      ? Math.min(overrideCap, 4)
      : hw.max_parallel_renders;

  console.log(
    `[render-queue] Hardware: ${hw.gpuName} (${hw.vramGB} GB VRAM, ${hw.totalRamGB} GB RAM, ${hw.cpus} CPUs, tier=${hw.tier}) -> max_parallel_renders=${effectiveCap}, maxHardCuts=${maxHardCuts}, maxShotSec=${maxShotDurationSec}, maxShadowMap=${maxShadowMapSize}`
  );

  const t0 = Date.now();
  const run = await runQueue(scenes, mode, baseDir, effectiveCap, {
    allow2d,
    maxHardCuts,
    maxShotDurationSec,
    maxShadowMapSize,
    allowStaticShots,
  });

  const seamAudit = validateCrossSceneSeams(scenes, run.results, manifestMeta, {
    maxNonHandoffSeams,
  });

  const poseVariety = evaluatePoseVariety(run.results, {
    allowIntentionalMotifReason: manifestMeta.allowIntentionalMotifReason,
    intentionalMotifReasons: manifestMeta.intentionalMotifReasons,
  });
  for (const pv of poseVariety.violations) {
    console.error(`[render-queue] FAIL pose-variety: ${pv.message}`);
  }

  const shotScaleStaging = evaluateShotScaleAndStagingVariety(run.results, {
    allowFlatCameraDistanceReason: manifestMeta.allowFlatCameraDistanceReason,
    allowGluedCastLineupReason: manifestMeta.allowGluedCastLineupReason,
  });
  for (const sv of shotScaleStaging.violations) {
    console.error(`[render-queue] FAIL shot-scale-staging (${sv.type}): ${sv.message}`);
  }

  // Single-Pass Batched `probe-sheet.png` across all probed scenes
  let probeSheet = null;
  if (mode === "probe") {
    const firstProbeOut = run.results.find((r) => r?.probeOut)?.probeOut;
    const defaultSheetDir = firstProbeOut
      ? path.dirname(firstProbeOut)
      : outReport
        ? path.dirname(path.resolve(outReport))
        : path.resolve(baseDir, "preview");
    const sheetTarget = probeSheetArg
      ? path.resolve(probeSheetArg)
      : path.join(defaultSheetDir, "probe-sheet.png");
    try {
      probeSheet = buildBatchedProbeSheet(run.results, sheetTarget);
      if (probeSheet) {
        console.log(
          `[render-queue] Built batched probe-sheet.png (${probeSheet.tileCount} tiles, ${probeSheet.cols}x${probeSheet.rows}, ${probeSheet.sizeBytes} bytes, ${probeSheet.elapsedSec}s) -> ${probeSheet.probeSheetPath}`
        );
      }
    } catch (err) {
      console.warn("[render-queue] WARNING: failed to build probe-sheet.png:", err.message || err);
    }
  }

  const elapsedSec = +((Date.now() - t0) / 1000).toFixed(2);

  const summary = {
    mode,
    allow2d,
    maxHardCuts,
    hardware: hw,
    initialCap: effectiveCap,
    finalCap: run.finalLimit,
    throttledToOne: run.throttledToOne,
    throttleReason: run.throttleReason || null,
    elapsedSec,
    sceneCount: scenes.length,
    passedCount: run.results.filter((r) => r?.ok).length,
    failedCount: run.results.filter((r) => !r?.ok).length,
    totalErrors: run.results.reduce((a, r) => a + (r?.errorCount || (r?.ok ? 0 : 1)), 0),
    totalSafeAreaWarnings: run.results.reduce((a, r) => a + (r?.safeAreaWarningCount || 0), 0),
    totalFaceOcclusions: run.results.reduce((a, r) => a + (r?.faceOcclusionCount || 0), 0),
    totalFocalPropOcclusions: run.results.reduce((a, r) => a + (r?.focalPropOcclusionCount || 0), 0),
    totalIntentionalFocalOcclusions: run.results.reduce((a, r) => a + (r?.intentionalFocalOcclusionCount || 0), 0),
    totalOcclusionBypassFailures: run.results.reduce((a, r) => a + (r?.occlusionBypassCount || 0), 0),
    totalSmallSubjectFailures: run.results.reduce((a, r) => a + (r?.smallSubjectCount || 0), 0),
    totalCaptionOverlapFailures: run.results.reduce((a, r) => a + (r?.captionOverlapCount || 0), 0),
    totalCharacterAspectDistortions: run.results.reduce((a, r) => a + (r?.characterAspectDistortionCount || 0), 0),
    totalEdgeMarginViolations: run.results.reduce((a, r) => a + (r?.edgeMarginCount || 0), 0),
    totalZFightingFailures: run.results.reduce((a, r) => a + (r?.zFightingCount || 0), 0),
    totalCharacterVanishes: run.results.reduce((a, r) => a + (r?.characterVanishCount || 0), 0),
    totalHas3dFailures: run.results.reduce((a, r) => a + (r?.has3dError ? 1 : 0), 0),
    totalHardCutFailures: run.results.reduce((a, r) => a + (r?.hardCutError ? 1 : 0), 0),
    totalLongShots: run.results.reduce((a, r) => a + (r?.longShotCount || 0), 0),
    totalStaticShotPairs: run.results.reduce((a, r) => a + (r?.staticShotPairCount || 0), 0),
    totalShadowMapFailures: run.results.reduce((a, r) => a + (r?.shadowMapError ? 1 : 0), 0),
    totalSeamFailures: seamAudit.totalSeamFailures,
    plannedActDissolveCount: seamAudit.plannedActDissolveCount || 0,
    totalPoseRepetitionFailures: poseVariety.violations.length,
    poseVariety,
    totalShotScaleStagingFailures: shotScaleStaging.violations.length,
    shotScaleStaging,
    maxShotDurationLimitSec: maxShotDurationSec,
    maxShadowMapSizeLimit: maxShadowMapSize,
    maxNonHandoffSeams: seamAudit.maxNonHandoffSeams,
    seams: seamAudit.seams,
    probeSheetPath: probeSheet?.probeSheetPath || null,
    probeSheet,
    allPassed: run.results.every((r) => r?.ok) && seamAudit.totalSeamFailures === 0 && poseVariety.ok && shotScaleStaging.ok,
    scenes: run.results,
  };

  if (outReport) {
    const rp = path.resolve(outReport);
    fs.mkdirSync(path.dirname(rp), { recursive: true });
    fs.writeFileSync(rp, JSON.stringify(summary, null, 2));
  }

  console.log(JSON.stringify(summary, null, 2));
  if (!summary.allPassed) {
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  main().catch((err) => {
    console.error("[render-queue] ERROR:", err.message || err);
    process.exit(1);
  });
}
