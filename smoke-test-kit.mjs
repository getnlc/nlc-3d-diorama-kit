/**
 * smoke-test-kit.mjs — Brand-Neutral Targeted Code Smoke Test for `kit-3d/`
 * Run ONLY when shared rendering/audio code in `kit-3d/` changes.
 *
 * Verifies end-to-end:
 *   1. Clean split-library imports: TWO separate scene `.tsx` files import from `./stage3d-lib`
 *      with ZERO `registerRoot was already called` crash.
 *   2. Smooth default camera glides via `evalShotCamera` across 2 shots with `cut` omitted
 *      (`hardCutCount === 0`, mid-transition smooth interpolation + post-transition drift) and
 *      smooth cubic prop transitions via `evalPropTransition`.
 *   3. All 6 Engine-Level Diorama Craft Upgrades: cached procedural textures
 *      (`makePaperGrainTexture`, `makeWoodGrainTexture`, `makePageEdgeTexture`,
 *      `makeContactShadowTexture`, `makeLightBeamTexture`), grounded `addContactShadow`,
 *      `buildCraftedRoom`, `buildCraftedDesk`, `buildCraftedBookshelf`, `buildPaperStack`,
 *      and `setupStageLighting` (3-point + practical night lamp pool) across `daylight` & `night-studio`.
 *   4. Automated negative self-checks:
 *      (a) `render-queue-kit.mjs` fails loudly on a blank/2D scene with `has3d: false` (non-zero exit).
 *      (b) `render-queue-kit.mjs` fails loudly on an unmotivated hard cut (`cut: true`, `hardCutCount: 1 > maxHardCuts: 0`).
 *      (c) `checkFaceOcclusion2D` catches deliberate foreground face blocker + torso burial behind a solid desk EVEN when tagged with `ignoreOcclusionCheck`/`isEnvironmentSurface`, and `checkOcclusionBypass` catches the illegal bypass tag.
 *      (d) `checkViewportEdgeMargins` catches deliberate off-edge character.
 *      (e) `checkCharacterContinuity` catches deliberate mid-shot `.visible = false` vanish.
 *      (f) `checkHorizontalZFighting` + `render-queue-kit.mjs` fails loudly on coplanar floor slabs 5mm apart (`upperDeck` 0.550 vs `deckTrim` 0.555) and passes when separated via `mountOnFloor`.
 *      (g) `longShots` gate fails loudly on a 9.0s single shot (`> 5.2s`) and passes when split into 3-4.5s shots.
 *      (h) `staticShotPairs` gate fails loudly on 3 consecutive shots only 14-21cm apart (`static-micro-drift`) and passes on genuine Wide -> Push-In Close-Up -> Lateral Pan Medium reframing.
 *      (i) `maxShadowMapSize` cap fails loudly on a `4096x4096` shadow map (`> 2048`) and passes at `1536`/`2048`.
 *      (j) Cross-scene seam continuity gate fails loudly on unapproved `exitTransition: "fade"` AND on a mismatched camera handoff seam (both in `render-queue-kit.mjs` and `stitch-scenes-kit.mjs`), and passes on matched `handoffShotFrom` seams and explicitly justified opt-in dissolves.
 *      (k) `checkCharacterMinScreenHeight` (< 15% height) and `checkCaptionBandOverlap` (full-body `upperFraction: 0.96` / `minOverlapRatio: 0.06` on wide/medium shots catching lower-body/feet behind bottom-420px caption band, while intentional tight chest/face close-ups with `framing: "close-up"` / `allowBottomCrop` pass cleanly without false positives).
 *      (l) Automatic texture aspect-ratio lock in `CutoutRig` (passing squashed `aspect=0.76` on a `1024x1024` texture auto-locks to `1.000`, `setTexture` updates natively, `allowNonNativeAspect: true` opts out cleanly) and `checkCharacterAspectIntegrity` (`character-aspect-distortion`) failing loudly when forced distortion exceeds `±2%`.
 *   5. Verbatim timing-driven subtitles via `buildCaptionsFromTimings` (`words` & `segments`) +
 *      `mountOnWall` (`>= 0.02`) + `mountOnFloor` (`>= 0.015` + `polygonOffset`) + upgraded 3:1
 *      `setupStageLighting` (`hemi <= 0.40`, `key >= 2.1/1.35`, `normalBias=0.025`, `1536`, warm bounce) +
 *      `handoffShotFrom` / `validateCameraSeamHandoff` + safe-area caption alignment (`bottom >= 420px`, 0 warnings).
 *   6. `mix-studio-kit.mjs` produces `48000 Hz` scratch WAV (`-1.8 dBTP` pre-AAC -> `<= -1.5 dBTP` post-AAC).
 *   7. Batched `--mode probe` automatically outputs `probe-sheet.png` (> 10 KB) in ONE command +
 *      `--mode render` + `stitch-scenes-kit.mjs` lossless default `handoff` concat (0ms wipe,
 *      `durationDeltaSec <= 0.05s`, 0 black frames, 0 splice glitches) + optional `--transition fade`
 *      xfade check, fast contact sheet & `540p` QC proxy.
 *   8. Complete cleanup of temporary `.smoke-test-tmp/` directory on exit.
 *
 * Usage:
 *   node smoke-test-kit.mjs [--keep-tmp]
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { evaluatePoseVariety, evaluateShotScaleAndStagingVariety, validateCrossSceneSeams } from "./render-queue-kit.mjs";

const KIT_DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const TMP_DIR = path.join(KIT_DIR, ".smoke-test-tmp");
const KEEP_TMP = process.argv.includes("--keep-tmp");

function runNode(scriptName, args, cwd = KIT_DIR) {
  const fullScript = path.join(KIT_DIR, scriptName);
  try {
    return execFileSync(process.execPath, [fullScript, ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    const detail = [err.stdout, err.stderr].filter(Boolean).join("\n").slice(-2000);
    const wrapped = new Error(`${err.message}\n${detail}`);
    wrapped.exitCode = err.status ?? 1;
    wrapped.stdout = err.stdout || "";
    wrapped.stderr = err.stderr || "";
    throw wrapped;
  }
}

function probeAudioStream(filePath) {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "a:0",
      "-show_entries",
      "stream=sample_rate,channels,codec_name",
      "-of",
      "json",
      filePath,
    ],
    { encoding: "utf8" }
  );
  const parsed = JSON.parse(out);
  const st = parsed.streams?.[0] || {};
  return {
    sampleRateHz: st.sample_rate ? parseInt(st.sample_rate, 10) : null,
    channels: st.channels ?? null,
    codec: st.codec_name ?? null,
  };
}

function writeSyntheticVoiceWav(outPath, durationSec = 4.2, sampleRate = 48000) {
  const numSamples = Math.round(durationSec * sampleRate);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const edgeEnv = t < 0.03 || t > durationSec - 0.04 ? 0 : Math.min(1, (t - 0.03) / 0.04, (durationSec - 0.04 - t) / 0.12);
    const phraseEnv = Math.max(0, Math.sin(Math.PI * ((t % 1.35) / 1.35)));
    const env = Math.pow(phraseEnv, 0.45) * edgeEnv;
    const f0 = 152 + 18 * Math.sin(2 * Math.PI * 1.4 * t);
    const sig =
      0.55 * Math.sin(2 * Math.PI * f0 * t) +
      0.28 * Math.sin(2 * Math.PI * f0 * 2 * t) +
      0.12 * Math.sin(2 * Math.PI * f0 * 3 * t);
    const s = Math.max(-0.92, Math.min(0.92, sig * env * 0.62));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
}

const SYNTHETIC_VOICE_TIMING = {
  totalDur: 4.0,
  words: [
    { t: "Scene", s: 0.10, e: 0.28 },
    { t: "one", s: 0.30, e: 0.46 },
    { t: "shows", s: 0.48, e: 0.70 },
    { t: "bright", s: 0.72, e: 0.96 },
    { t: "daylight", s: 0.98, e: 1.32 },
    { t: "craft.", s: 1.34, e: 1.72 },
    { t: "Scene", s: 2.10, e: 2.30 },
    { t: "two", s: 2.32, e: 2.50 },
    { t: "switches", s: 2.52, e: 2.84 },
    { t: "to", s: 2.86, e: 2.98 },
    { t: "night", s: 3.00, e: 3.24 },
    { t: "studio", s: 3.26, e: 3.56 },
    { t: "verified.", s: 3.58, e: 3.88 },
  ],
};

function buildSceneTsx(
  sceneNum,
  moodName,
  shots,
  durationFrames,
  sliceStart,
  sliceEnd,
  expectedVerbatim,
  accentRule
) {
  return `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, Mix, registerRoot, staticFile } from "raea";
import {
  CaptionOverlay,
  CutoutRig,
  DEFAULT_MIX_CEILING,
  FLOOR_LAYER_MIN_Y_OFFSET,
  ShotSpec,
  StageMath,
  StageThree,
  WALL_MOUNT_MIN_Z_OFFSET,
  addContactShadow,
  buildCaptionsFromTimings,
  buildCraftedBookshelf,
  buildCraftedDesk,
  buildCraftedRoom,
  buildPaperStack,
  checkCharacterAspectIntegrity,
  checkHorizontalZFighting,
  evalPropTransition,
  evalShotCamera,
  handoffShotFrom,
  hexToSrgbBytes,
  makeContactShadowTexture,
  makeExteriorSkyBackdropTexture,
  makeFoldPivot,
  makeLightBeamTexture,
  makePageEdgeTexture,
  makePaperGrainTexture,
  makeWoodGrainTexture,
  mergeTheme,
  mountOnFloor,
  mountOnWall,
  resolveMoodPalette,
  setFoldState,
  setupStageLighting,
  validateCameraSeamHandoff,
} from "./stage3d-lib";

const SHOTS: ShotSpec[] = ${JSON.stringify(shots, null, 2)};

// Mechanical assertion: smooth default evalShotCamera glide (hardCutCount === 0, zero snap!)
{
  const s0 = SHOTS[0];
  const s1 = SHOTS[1];
  const midTransT = s1.t0 + 0.14;
  const mid = evalShotCamera(SHOTS, midTransT, { fps: 30 });
  const post = evalShotCamera(SHOTS, s1.t0 + 0.62, { fps: 30 });
  if (mid.hardCutCount !== 0 || mid.hardCutFrames.length !== 0) {
    throw new Error("evalShotCamera expected hardCutCount=0, got " + JSON.stringify(mid));
  }
  if (!mid.inTransition) {
    throw new Error("evalShotCamera expected smooth inTransition=true at t=" + midTransT);
  }
  const prevEndX = (s0.pos1 || s0.pos0)[0];
  const nextStartX = s1.pos0[0];
  const minX = Math.min(prevEndX, nextStartX);
  const maxX = Math.max(prevEndX, nextStartX);
  if (!(mid.pos[0] > minX && mid.pos[0] < maxX)) {
    throw new Error("evalShotCamera mid-transition X did not smoothly interpolate: " + JSON.stringify({ prevEndX, nextStartX, midX: mid.pos[0] }));
  }
  if (post.inTransition) {
    throw new Error("evalShotCamera expected inTransition=false after transition settled");
  }
  // Verify evalPropTransition smooth cubic enter/exit
  const pBefore = evalPropTransition(0.05, 0.20, 1.80, { enterDur: 0.40, exitDur: 0.35, mode: "pop" });
  const pMid = evalPropTransition(0.35, 0.20, 1.80, { enterDur: 0.40, exitDur: 0.35, mode: "pop" });
  const pSettled = evalPropTransition(0.80, 0.20, 1.80, { enterDur: 0.40, exitDur: 0.35, mode: "pop" });
  if (pBefore.visible || !pMid.visible || !(pMid.scale > 0.1 && pMid.scale < 0.99) || pSettled.scale !== 1) {
    throw new Error("evalPropTransition self-check failed: " + JSON.stringify({ pBefore, pMid, pSettled }));
  }
  // Verify all cached procedural textures instantiate cleanly with anisotropy=4 and true sRGB bytes (no double-gamma darkening)
  const [wr, wg, wb] = hexToSrgbBytes("#c99f6d");
  if (wr !== 201 || wg !== 159 || wb !== 109) {
    throw new Error("hexToSrgbBytes self-check failed: " + JSON.stringify([wr, wg, wb]));
  }
  const paperTex = makePaperGrainTexture("#f5ecda");
  const woodTex = makeWoodGrainTexture("#c99f6d");
  const pageTex = makePageEdgeTexture();
  const skyTex = makeExteriorSkyBackdropTexture("#bdd0f2", "#f8f0df", { silhouettes: false });
  const texChecks = [
    paperTex,
    woodTex,
    pageTex,
    makeContactShadowTexture(),
    makeLightBeamTexture("#ffe6b0"),
    skyTex,
  ];
  if (texChecks.some((tx) => !tx || tx.minFilter !== THREE.LinearFilter || tx.anisotropy !== 4)) {
    throw new Error("Procedural texture LinearFilter/anisotropy check failed");
  }
  const meanRgb = (tx: THREE.DataTexture) => {
    const d = tx.image.data as Uint8Array;
    let r = 0, g = 0, b = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    return [r / n, g / n, b / n];
  };
  const [pR, pG, pB] = meanRgb(paperTex);
  const [wR, wG, wB] = meanRgb(woodTex);
  const [sR, sG, sB] = meanRgb(skyTex);
  if (Math.abs(pR - 245) > 8 || Math.abs(pG - 236) > 8 || Math.abs(pB - 218) > 8 || Math.abs(wR - 201) > 12 || Math.abs(wG - 159) > 12 || Math.abs(wB - 109) > 12 || sR < 200 || sG < 210 || sB < 220) {
    throw new Error("Double-gamma regression detected in sRGB DataTexture: " + JSON.stringify({ paper: [pR, pG, pB], wood: [wR, wG, wB], sky: [sR, sG, sB] }));
  }
  // Verify handoffShotFrom + validateCameraSeamHandoff exact 3D camera continuity
  const nextHandoff = handoffShotFrom(
    SHOTS[SHOTS.length - 1],
    { pos: [0.35, 1.72, 4.50], look: [0.05, 0.56, -0.05], fov: 36.0 },
    0.0,
    1.2
  );
  const seamCheck = validateCameraSeamHandoff([
    { id: "scene-a", shots: SHOTS },
    { id: "scene-b", shots: [nextHandoff] },
  ]);
  if (!seamCheck.ok || seamCheck.seams[0].posDelta > 0.001 || seamCheck.seams[0].lookDelta > 0.001) {
    throw new Error("validateCameraSeamHandoff self-check failed: " + JSON.stringify(seamCheck));
  }
  // Verify CutoutRig automatic native texture aspect-ratio lock + setTexture + allowNonNativeAspect opt-out
  {
    const sqTex = new THREE.DataTexture(new Uint8Array(64 * 64 * 4), 64, 64, THREE.RGBAFormat);
    const tallTex = new THREE.DataTexture(new Uint8Array(32 * 64 * 4), 32, 64, THREE.RGBAFormat);
    const autoRig = new CutoutRig(sqTex, 0.76, 0.86, "#ddd", { name: "unitAutoLock" });
    if (Math.abs(autoRig.aspect - 1.0) > 1e-3 || Math.abs(autoRig.mesh.scale.x / autoRig.mesh.scale.y - 1.0) > 1e-3) {
      throw new Error("CutoutRig constructor failed to auto-lock 1:1 texture aspect: " + JSON.stringify({ aspect: autoRig.aspect, sx: autoRig.mesh.scale.x, sy: autoRig.mesh.scale.y }));
    }
    autoRig.setTexture(tallTex, 0.76, 0.86);
    if (Math.abs(autoRig.aspect - 0.5) > 1e-3 || Math.abs(autoRig.mesh.scale.x / autoRig.mesh.scale.y - 0.5) > 1e-3) {
      throw new Error("CutoutRig setTexture failed to auto-lock 1:2 texture aspect: " + JSON.stringify({ aspect: autoRig.aspect, sx: autoRig.mesh.scale.x, sy: autoRig.mesh.scale.y }));
    }
    const optOutRig = new CutoutRig(sqTex, 0.76, 0.86, "#ddd", { name: "unitOptOut", allowNonNativeAspect: true });
    if (Math.abs(optOutRig.aspect - 0.76) > 1e-3) {
      throw new Error("CutoutRig allowNonNativeAspect:true did not preserve explicit aspect");
    }
    const unitScene = new THREE.Scene();
    unitScene.add(autoRig.root, optOutRig.root);
    const unitFindings = checkCharacterAspectIntegrity(unitScene);
    if (unitFindings.length !== 0) {
      throw new Error("checkCharacterAspectIntegrity unexpected finding on auto-locked + opted-out rigs: " + JSON.stringify(unitFindings));
    }
  }
}

const VOICE_TIMING = ${JSON.stringify(SYNTHETIC_VOICE_TIMING)};

const CAPTIONS = buildCaptionsFromTimings(VOICE_TIMING, ${sliceStart}, ${sliceEnd}, {
  fps: 30,
  minWords: 4,
  maxWords: 8,
  accents: ${JSON.stringify(accentRule)},
});

// Mechanical verbatim & local-frame self-assertion for buildCaptionsFromTimings
{
  const joined = CAPTIONS.map((c) => c.text).join(" ");
  if (joined !== ${JSON.stringify(expectedVerbatim)}) {
    throw new Error("buildCaptionsFromTimings verbatim mismatch: got " + JSON.stringify(joined));
  }
  for (const c of CAPTIONS) {
    if (typeof c.frameStart !== "number" || typeof c.frameEnd !== "number") {
      throw new Error("buildCaptionsFromTimings missing local frameStart/frameEnd");
    }
    if (c.frameStart < 0 || c.frameEnd > ${durationFrames} || c.frameStart >= c.frameEnd) {
      throw new Error("buildCaptionsFromTimings invalid frame bounds: " + JSON.stringify(c));
    }
  }
  const segCaps = buildCaptionsFromTimings(
    { segments: [{ start: 0.1, end: 1.7, text: "Exact verbatim segment subtitle check." }] },
    0.0,
    2.0,
    { fps: 30, accents: [{ match: "verbatim", accent: "resolved" }] }
  );
  if (segCaps.length !== 1 || segCaps[0].text !== "Exact verbatim segment subtitle check." || segCaps[0].accent !== "resolved") {
    throw new Error("buildCaptionsFromTimings segments check failed: " + JSON.stringify(segCaps));
  }
  console.log("[SMOKE_CAPTIONS_OK] " + JSON.stringify({ scene: ${sceneNum}, count: CAPTIONS.length, captions: CAPTIONS }));
}

function createProgram() {
  const theme = mergeTheme();
  const mood = resolveMoodPalette(theme, ${JSON.stringify(moodName)});
  const pal = mood.palette;
  const light = mood.lighting;

  return function program(canvas: HTMLCanvasElement) {
    const loader = new THREE.TextureLoader();
    const loadTex = (rel: string) => {
      const tx = loader.load(staticFile(rel));
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    };
    const standeeTex = loadTex("tex/frame-00007.png");

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(1080, 1920, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = light.exposure;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.skyBottom);

    const camera = new THREE.PerspectiveCamera(38, 1080 / 1920, 0.1, 100);
    const rig = setupStageLighting(scene, mood);
    // Verify night-studio mood & setupStageLighting 3:1 studio lighting rig + 1536 crisp shadow + warm ground bounce
    {
      const nm = resolveMoodPalette(theme, "night-studio");
      const nScn = new THREE.Scene();
      const nRig = setupStageLighting(nScn, nm);
      if (Math.abs(nRig.hemi.intensity - 0.32) > 0.01 || nRig.key.intensity < 1.35 || nRig.hemi.groundColor.getHexString() !== "4a3b30" || !nRig.practical) {
        throw new Error("setupStageLighting night-studio self-check failed");
      }
    }
    const expectedHemi = mood.isNight ? 0.32 : 0.34;
    const expectedMinKey = mood.isNight ? 1.35 : 2.25;
    const expectedSkyHex = mood.isNight ? "8ea6d8" : "d6e4ff";
    const expectedGroundHex = mood.isNight ? "4a3b30" : "dfd3be";
    if (
      Math.abs(rig.hemi.intensity - expectedHemi) > 0.01 ||
      rig.key.intensity < expectedMinKey ||
      rig.key.shadow.normalBias !== 0.025 ||
      rig.key.shadow.mapSize.x !== 1536 ||
      rig.hemi.color.getHexString() !== expectedSkyHex ||
      rig.hemi.groundColor.getHexString() !== expectedGroundHex
    ) {
      throw new Error(
        "setupStageLighting v6 check failed: " +
          JSON.stringify({
            hemi: rig.hemi.intensity,
            key: rig.key.intensity,
            normalBias: rig.key.shadow.normalBias,
            shadowMap: rig.key.shadow.mapSize.x,
            skyHex: rig.hemi.color.getHexString(),
            groundHex: rig.hemi.groundColor.getHexString(),
          })
      );
    }

    // 1. Crafted miniature room (textured wall, wainscoting, baseboard, exterior window skyline, light shaft, wood floor + rug)
    const room = buildCraftedRoom({
      name: "smokeCraftedRoom_${sceneNum}",
      theme,
      mood,
      width: 4.2,
      height: 2.35,
      depth: 3.2,
    });
    scene.add(room.group);

    // Explicit mountOnFloor separation check (terrace deck on floor + trim on deck, cleanly separated >= 0.015 with polygonOffset)
    const terraceDeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.10, 0.45),
      new THREE.MeshStandardMaterial({ map: makeWoodGrainTexture(pal.woodSide || "#c29b6c"), roughness: 0.82 })
    );
    terraceDeck.name = "smokeTerraceDeck_${sceneNum}";
    terraceDeck.position.set(-1.15, 0, 0.45);
    mountOnFloor(terraceDeck, 0, 0.018, { isEnvironmentSurface: true });
    scene.add(terraceDeck);
    const terraceTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.010, 0.35),
      new THREE.MeshStandardMaterial({ map: makePaperGrainTexture(pal.surfaceAlt), roughness: 0.88 })
    );
    terraceTrim.name = "smokeTerraceTrim_${sceneNum}";
    terraceTrim.position.set(-1.15, 0, 0.45);
    mountOnFloor(terraceTrim, 0.10, 0.018, { isEnvironmentSurface: true });
    scene.add(terraceTrim);
    const zfPre = checkHorizontalZFighting(scene);
    if (zfPre.length !== 0 || !(terraceTrim.material as THREE.MeshStandardMaterial).polygonOffset || FLOOR_LAYER_MIN_Y_OFFSET !== 0.015) {
      throw new Error("mountOnFloor / checkHorizontalZFighting clean-scene assertion failed: " + JSON.stringify(zfPre));
    }

    // Explicit mountOnWall minimum clearance assertion
    const wallPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.014),
      new THREE.MeshStandardMaterial({ map: makePaperGrainTexture(pal.surface, { repeat: 3 }), roughness: 0.85 })
    );
    wallPlaque.position.set(0.85, 1.38, 0);
    mountOnWall(wallPlaque, 0.06, 1, 0.025, { isEnvironmentSurface: true });
    if (wallPlaque.position.z - 0.06 < WALL_MOUNT_MIN_Z_OFFSET) {
      throw new Error("mountOnWall failed minimum Z offset guarantee");
    }
    room.backWall.add(wallPlaque);

    // 2. Crafted bookshelf with varied books, spine bands, page edges, leaning book, and potted plant
    const shelf = buildCraftedBookshelf({
      name: "smokeBookshelf_${sceneNum}",
      theme,
      mood,
      width: 0.82,
      height: 1.06,
      depth: 0.24,
      shelves: 3,
      includeAccent: "plant",
    });
    shelf.group.position.set(1.12, 0, -1.06);
    scene.add(shelf.group);

    // 3. Crafted wood desk (wood grain, beveled lip, drawers + brass handles, blotter, tapered legs, contact shadow)
    const deskPivot = makeFoldPivot(0.28, -0.10);
    const desk = buildCraftedDesk({
      name: "smokeDesk_${sceneNum}",
      theme,
      mood,
      width: 0.96,
      depth: 0.48,
      height: 0.44,
    });
    deskPivot.hinge.add(desk.group);
    scene.add(deskPivot.anchor);

    // 4. Crafted staggered paper stack (page-edge texture + organic sheet rotation + contact shadow + smooth evalPropTransition)
    const stack = buildPaperStack({
      name: "smokePaperStack_${sceneNum}",
      sheets: 7,
      width: 0.22,
      depth: 0.28,
      accentTopHex: pal.highlight,
    });
    stack.group.position.set(0.22, desk.surfaceY + 0.002, 0.02);
    desk.group.add(stack.group);

    // Grounded accent shadow marker
    addContactShadow(scene, 0.35, 0.35, 0.22, { x: -0.65, z: 0.42, name: "smokeAmbientAO_${sceneNum}" });

    // 5. Clean unobstructed focal prop (proves 0 false positives in checkFocalPropOcclusion2D)
    const focalSign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.34),
      new THREE.MeshStandardMaterial({ color: "#fbf7ee", roughness: 0.72 })
    );
    focalSign.name = "smokeCleanFocalSign_${sceneNum}";
    focalSign.userData.isFocalProp = true;
    focalSign.position.set(0.28, 1.18, -0.18);
    scene.add(focalSign);

    // 6. Upright standee with automatic grounded contact shadow & automatic native 1024x1024 aspect-ratio lock (even when caller guesses 0.76!)
    const standee = new CutoutRig(standeeTex, 0.76, 0.86, pal.surfaceAlt, { name: "smokeStandee_${sceneNum}" });
    standee.root.userData.characterId = "smokeHero";
    standee.root.userData.poseName = ${sceneNum === 1 ? '"smokeHeroInspect"' : '"smokeHeroPresenting"'};
    scene.add(standee.root);

    renderer.setAnimationLoop((timeMs: number) => {
      const t = timeMs / 1000;
      evalShotCamera(SHOTS, t, { fps: 30, scene, camera });

      setFoldState(deskPivot, ${sceneNum === 1 ? "StageMath.seg(t, 0.04, 0.32)" : "1"}, 1.10);

      const pt = ${sceneNum === 1 ? 'evalPropTransition(t, 0.30, undefined, { enterDur: 0.38, mode: "pop" })' : "{ visible: true, scale: 1, offsetY: 0, offsetX: 0, rotX: 0 }"};
      stack.group.visible = pt.visible;
      stack.group.scale.setScalar(pt.scale);
      stack.group.position.y = desk.surfaceY + 0.002 + pt.offsetY;

      const u = StageMath.easeInOutCubic(StageMath.seg(t, 0.20, 1.3));
      standee.setGroundedMotion(StageMath.lerp(${sceneNum === 1 ? "-0.34, -0.24" : "-0.24, -0.18"}, u), 0.015, 0.26, 0.22, t * 8, Math.sin(Math.PI * u), t);
      if (standeeTex.image && standeeTex.image.width > 0) {
        const renderedRatio = standee.mesh.scale.x / standee.mesh.scale.y;
        const nativeRatio = standeeTex.image.width / standeeTex.image.height;
        if (Math.abs(renderedRatio - nativeRatio) / nativeRatio > 0.01) {
          throw new Error("CutoutRig async auto-lock failed on frame render: " + JSON.stringify({ renderedRatio, nativeRatio }));
        }
      }
      renderer.render(scene, camera);
    });
  };
}

function SmokeScene${sceneNum}() {
  const theme = useMemo(() => mergeTheme(), []);
  const program = useMemo(() => createProgram(), []);
  return (
    <AbsoluteFill>
      <StageThree program={program} diagnostics={{ shots: SHOTS }} />
      <CaptionOverlay theme={theme} captions={CAPTIONS} />
      <Mix lufs={-15} ceiling={DEFAULT_MIX_CEILING} />
    </AbsoluteFill>
  );
}

registerRoot(() => (
  <Composition id="smoke-scene-${sceneNum}" component={SmokeScene${sceneNum}} width={1080} height={1920} fps={30} durationInFrames={${durationFrames}} />
));
`;
}

function runNegativeDiagnosticSelfChecks(tmpDir) {
  // 1) Face-occlusion + edge-margin negative scene
  const badScenePath = path.join(tmpDir, "scene-diag-negative.tsx");
  const badTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot, staticFile } from "raea";
import { CutoutRig, StageThree } from "./stage3d-lib";

function BadScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(staticFile("tex/frame-00007.png"));
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1080 / 1920, 0.1, 100);
    camera.position.set(0, 1.2, 4.5);
    camera.lookAt(0, 0.6, 0);

    const edgeChar = new CutoutRig(tex, 280 / 440, 0.9, "#ddd", { name: "edgeClippedChar" });
    edgeChar.setGroundedMotion(-1.15, 0, 0.2, 0);
    scene.add(edgeChar.root);

    const faceChar = new CutoutRig(tex, 280 / 440, 0.9, "#ddd", { name: "occludedChar" });
    faceChar.setGroundedMotion(0.15, 0, 0.0, 0);
    scene.add(faceChar.root);

    const blocker = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.15), new THREE.MeshStandardMaterial({ color: "#e85d24" }));
    blocker.name = "foregroundBlocker";
    blocker.position.set(0.15, 0.72, 0.95);
    scene.add(blocker);

    renderer.setAnimationLoop(() => {
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="diag-neg" component={BadScene} width={1080} height={1920} fps={30} durationInFrames={10} />);
`;
  fs.writeFileSync(badScenePath, badTsx, "utf8");

  // 2) Deliberate mid-shot character vanish negative scene (.visible = false on frame 4+)
  const vanishScenePath = path.join(tmpDir, "scene-vanish-negative.tsx");
  const vanishTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot, staticFile } from "raea";
import { CutoutRig, StageThree } from "./stage3d-lib";

function VanishScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(staticFile("tex/frame-00007.png"));
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1080 / 1920, 0.1, 100);
    camera.position.set(0, 1.15, 4.6);
    camera.lookAt(0, 0.55, 0);

    const standee = new CutoutRig(tex, 280 / 440, 0.88, "#ddd", { name: "vanishingChar" });
    standee.setGroundedMotion(0.0, 0, 0.0, 0);
    scene.add(standee.root);

    renderer.setAnimationLoop((timeMs: number) => {
      const frameIdx = Math.round((timeMs / 1000) * 30);
      // Deliberate mid-shot teleport/vanish while still inside inner viewport on non-cut frame
      standee.root.visible = frameIdx < 4;
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="vanish-neg" component={VanishScene} width={1080} height={1920} fps={30} durationInFrames={10} />);
`;
  fs.writeFileSync(vanishScenePath, vanishTsx, "utf8");

  // 3) Deliberate silent-blank 2D scene (has3d: false)
  const blank2dScenePath = path.join(tmpDir, "scene-has3d-false-negative.tsx");
  const blank2dTsx = `import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "raea";

function Blank2dScene() {
  return (
    <AbsoluteFill style={{ background: "#f5ecda", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontSize: 48, color: "#16213f" }}>No 3D canvas mounted</div>
    </AbsoluteFill>
  );
}

registerRoot(() => <Composition id="has3d-false-neg" component={Blank2dScene} width={1080} height={1920} fps={30} durationInFrames={10} />);
`;
  fs.writeFileSync(blank2dScenePath, blank2dTsx, "utf8");

  // 4) Deliberate unmotivated hard-cut scene (`cut: true` -> hardCutCount: 1 > maxHardCuts: 0)
  const hardCutScenePath = path.join(tmpDir, "scene-hardcut-negative.tsx");
  const hardCutTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot } from "raea";
import { ShotSpec, StageThree, evalShotCamera } from "./stage3d-lib";

const BAD_SHOTS: ShotSpec[] = [
  { t0: 0.0, t1: 0.5, pos0: [-0.8, 1.6, 4.8], pos1: [-0.5, 1.6, 4.6], look0: [0, 0.5, 0], fov0: 38 },
  { t0: 0.5, t1: 1.0, pos0: [0.8, 1.8, 4.4], pos1: [0.6, 1.8, 4.3], look0: [0, 0.5, 0], fov0: 36, cut: true },
];

function HardCutNegScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#e5ecf7");
    const camera = new THREE.PerspectiveCamera(38, 1080 / 1920, 0.1, 100);
    scene.add(new THREE.HemisphereLight("#ffffff", "#cccccc", 1.0));
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: "#3b5998" }));
    box.position.y = 0.25;
    scene.add(box);
    renderer.setAnimationLoop((timeMs: number) => {
      evalShotCamera(BAD_SHOTS, timeMs / 1000, { fps: 30, scene, camera });
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} diagnostics={{ shots: BAD_SHOTS }} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="hardcut-neg" component={HardCutNegScene} width={1080} height={1920} fps={30} durationInFrames={30} />);
`;
  fs.writeFileSync(hardCutScenePath, hardCutTsx, "utf8");

  // 5) Deliberate coplanar horizontal z-fighting negative scene (exact v17 Scene 13 repro: upperDeck 0.550 vs deckTrim 0.555!)
  const zFightScenePath = path.join(tmpDir, "scene-zfight-negative.tsx");
  const zFightTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot } from "raea";
import { StageThree } from "./stage3d-lib";

function ZFightNegScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#dde3f5");
    const camera = new THREE.PerspectiveCamera(38, 1080 / 1920, 0.1, 100);
    camera.position.set(0, 2.2, 4.5);
    camera.lookAt(0, 0.55, 0);
    scene.add(new THREE.HemisphereLight("#eef5ff", "#dfd3be", 0.38));
    // Repro: upperDeck top = 0.550, deckTrim top = 0.555 (5mm gap -> WebGL depth flicker!)
    const upperDeck = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.10, 1.8),
      new THREE.MeshStandardMaterial({ color: "#e8dfc8" })
    );
    upperDeck.name = "upperDeck";
    upperDeck.position.set(0, 0.50, 0);
    scene.add(upperDeck);

    const deckTrim = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.01, 1.6),
      new THREE.MeshStandardMaterial({ color: "#cbbca0" })
    );
    deckTrim.name = "deckTrim";
    deckTrim.position.set(0, 0.55, 0);
    scene.add(deckTrim);

    renderer.setAnimationLoop(() => {
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="zfight-neg" component={ZFightNegScene} width={1080} height={1920} fps={30} durationInFrames={10} />);
`;
  fs.writeFileSync(zFightScenePath, zFightTsx, "utf8");

  // 6-9) Reusable minimal shot-telemetry negative scene builder (longshot, micro-drift, shadow-cap, seam-a/b/c)
  const buildMiniShotScene = (id, shots, opts = {}) => `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot } from "raea";
import { ShotSpec, StageThree, evalShotCamera } from "./stage3d-lib";
const S: ShotSpec[] = ${JSON.stringify(shots)};
function Mini() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);${opts.shadowMapSize ? "\n    renderer.shadowMap.enabled = true;" : ""}
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#e5ecf7");
    const camera = new THREE.PerspectiveCamera(38, 1080 / 1920, 0.1, 100);
    scene.add(new THREE.HemisphereLight("#eef5ff", "#dfd3be", 0.5));${opts.shadowMapSize ? `\n    const key = new THREE.DirectionalLight("#fff4de", 2.0); key.position.set(-4, 8, 5); key.castShadow = true; key.shadow.mapSize.set(${opts.shadowMapSize}, ${opts.shadowMapSize}); scene.add(key);` : ""}
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: "#3b5998" }));
    box.position.y = 0.25; scene.add(box);
    renderer.setAnimationLoop((timeMs: number) => { evalShotCamera(S, timeMs / 1000, { fps: 30, scene, camera }); renderer.render(scene, camera); });
  }, []);
  return <AbsoluteFill><StageThree program={program} diagnostics={{ shots: S }} /></AbsoluteFill>;
}
registerRoot(() => <Composition id="${id}" component={Mini} width={1080} height={1920} fps={30} durationInFrames={${opts.frames || 15}} />);
`;
  fs.writeFileSync(
    path.join(tmpDir, "scene-longshot-negative.tsx"),
    buildMiniShotScene("longshot-neg", [{ t0: 0, t1: 9, framing: "wide", pos0: [-0.8, 1.8, 5.2], pos1: [0.4, 1.8, 4.8], look0: [0, 0.5, 0], fov0: 38 }], { frames: 30 }),
    "utf8"
  );
  fs.writeFileSync(
    path.join(tmpDir, "scene-microdrift-negative.tsx"),
    buildMiniShotScene(
      "microdrift-neg",
      [
        { t0: 0, t1: 3.8, pos0: [0, 2, 6], pos1: [0.14, 2, 5.95], look0: [0, 0.6, 0], look1: [0.02, 0.6, 0], fov0: 38, fov1: 37.5 },
        { t0: 3.8, t1: 7.6, pos0: [0.14, 2, 5.95], pos1: [0.32, 2, 5.88], look0: [0.02, 0.6, 0], look1: [0.04, 0.6, 0], fov0: 37.5, fov1: 37 },
        { t0: 7.6, t1: 11.4, pos0: [0.32, 2, 5.88], pos1: [0.46, 2, 5.82], look0: [0.04, 0.6, 0], look1: [0.06, 0.6, 0], fov0: 37, fov1: 36.6 },
      ],
      { frames: 30 }
    ),
    "utf8"
  );
  fs.writeFileSync(
    path.join(tmpDir, "scene-shadowcap-negative.tsx"),
    buildMiniShotScene(
      "shadowcap-neg",
      [
        { t0: 0, t1: 1, pos0: [-1.2, 2, 5.2], pos1: [-0.8, 1.9, 5], look0: [0, 0.5, 0], fov0: 38 },
        { t0: 1, t1: 2, pos0: [0.3, 1.4, 3.2], pos1: [0.5, 1.35, 3], look0: [0.1, 0.55, 0], fov0: 32 },
      ],
      { frames: 30, shadowMapSize: 4096 }
    ),
    "utf8"
  );
  fs.writeFileSync(
    path.join(tmpDir, "scene-seam-a-negative.tsx"),
    buildMiniShotScene("seam-a-neg", [{ t0: 0, t1: 0.5, pos0: [-1, 1.8, 5], pos1: [0, 1.8, 4.8], look0: [0, 0.5, 0], fov0: 38 }]),
    "utf8"
  );
  fs.writeFileSync(
    path.join(tmpDir, "scene-seam-b-negative.tsx"),
    buildMiniShotScene("seam-b-neg", [{ t0: 0, t1: 0.5, pos0: [2.5, 1.2, 3.1], pos1: [2.8, 1.2, 3], look0: [1.2, 0.4, 0], fov0: 34 }]),
    "utf8"
  );
  fs.writeFileSync(
    path.join(tmpDir, "scene-seam-c-negative.tsx"),
    buildMiniShotScene("seam-c-neg", [{ t0: 0, t1: 0.5, pos0: [2.8, 1.2, 3], pos1: [1.5, 1.6, 4.2], look0: [0.5, 0.5, 0], fov0: 36 }]),
    "utf8"
  );

  // 10) Deliberate torso-buried-behind-bypass-tagged-desk + tiny-low-caption-colliding character negative scene
  const buriedSmallScenePath = path.join(tmpDir, "scene-buried-small-negative.tsx");
  const buriedSmallTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot, staticFile } from "raea";
import { CutoutRig, StageThree } from "./stage3d-lib";

function BuriedSmallScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(staticFile("tex/frame-00007.png"));
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1080 / 1920, 0.1, 100);
    camera.position.set(0, 1.55, 4.75);
    camera.lookAt(0, 1.25, -0.35);

    // Character peeking just forehead above a desk illegally tagged with ignoreOcclusionCheck + isEnvironmentSurface
    const buriedChar = new CutoutRig(tex, 280 / 440, 0.90, "#ddd", { name: "buriedBehindDeskChar" });
    buriedChar.setGroundedMotion(-0.35, 0.35, -0.35, 0);
    scene.add(buriedChar.root);

    const bypassDesk = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.88, 0.45),
      new THREE.MeshStandardMaterial({ color: "#9c7248" })
    );
    bypassDesk.name = "illegalBypassDesk";
    bypassDesk.position.set(-0.35, 0.44, 0.25);
    bypassDesk.userData.ignoreOcclusionCheck = true;
    bypassDesk.userData.isEnvironmentSurface = true;
    scene.add(bypassDesk);

    // Undersized focal character positioned low in the lower caption band
    const tinyLowChar = new CutoutRig(tex, 280 / 440, 0.44, "#ddd", { name: "tinyCaptionChar" });
    tinyLowChar.setGroundedMotion(0.35, 0.0, -0.35, 0);
    scene.add(tinyLowChar.root);

    renderer.setAnimationLoop(() => {
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="buried-small-neg" component={BuriedSmallScene} width={1080} height={1920} fps={30} durationInFrames={10} />);
`;
  fs.writeFileSync(buriedSmallScenePath, buriedSmallTsx, "utf8");

  // 11) Deliberate focal-prop sightline occlusion negative scene (unmarked blocked card FAILS loudly; intentionalOcclusionReason card logs info & PASSES)
  const focalPropScenePath = path.join(tmpDir, "scene-focalprop-negative.tsx");
  const focalPropTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot } from "raea";
import { StageThree } from "./stage3d-lib";

function FocalPropNegScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f5efe0");
    const camera = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 100);
    camera.position.set(0, 1.25, 4.8);
    camera.lookAt(0, 0.95, -0.5);
    scene.add(new THREE.HemisphereLight("#ffffff", "#dfd3be", 0.9));

    // Unmarked focal card blocked by a foreground barrier arm -> MUST FAIL with focal-prop-occlusion!
    const blockedGroup = new THREE.Group();
    blockedGroup.name = "blockedSignCard";
    blockedGroup.userData.isFocalProp = true;
    const blockedBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.56, 0.03),
      new THREE.MeshStandardMaterial({ color: "#fbf7ee" })
    );
    blockedBody.name = "blockedSignBody";
    blockedGroup.add(blockedBody);
    blockedGroup.position.set(-0.12, 1.22, -0.60);
    scene.add(blockedGroup);

    const gateArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.14, 0.08),
      new THREE.MeshStandardMaterial({ color: "#e86320" })
    );
    gateArm.name = "foregroundGateArm";
    gateArm.position.set(-0.12, 1.22, -0.25);
    scene.add(gateArm);

    // Intentionally occluded focal card with valid intentionalOcclusionReason -> MUST NOT FAIL (logged as intentional-focal-occlusion)
    const intentionalCard = new THREE.Mesh(
      new THREE.PlaneGeometry(0.50, 0.56),
      new THREE.MeshStandardMaterial({ color: "#fbf7ee" })
    );
    intentionalCard.name = "intentionalBuriedCard";
    intentionalCard.userData.isFocalProp = true;
    intentionalCard.userData.intentionalOcclusionReason = "Story beat: papers intentionally burying the proposal card";
    intentionalCard.position.set(0.32, 0.58, -0.62);
    scene.add(intentionalCard);

    const noiseSlip = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.36, 0.03),
      new THREE.MeshStandardMaterial({ color: "#c9a24a" })
    );
    noiseSlip.name = "intentionalNoiseSlip";
    noiseSlip.position.set(0.32, 0.58, -0.35);
    scene.add(noiseSlip);

    renderer.setAnimationLoop(() => {
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="focalprop-neg" component={FocalPropNegScene} width={1080} height={1920} fps={30} durationInFrames={10} />);
`;
  fs.writeFileSync(focalPropScenePath, focalPropTsx, "utf8");

  // 12) Deliberate character aspect-ratio distortion negative scene (forced 0.76 squash on 1024x1024 PNG FAILS loudly; auto-locked 0.76 & allowNonNativeAspect:true PASS cleanly)
  const aspectNegPath = path.join(tmpDir, "scene-aspect-negative.tsx");
  const aspectNegTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot, staticFile } from "raea";
import { CutoutRig, StageThree } from "./stage3d-lib";

function AspectNegScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(staticFile("tex/frame-00007.png"));
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f5efe0");
    const camera = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 100);
    camera.position.set(0, 1.35, 5.2);
    camera.lookAt(0, 0.65, 0);
    scene.add(new THREE.HemisphereLight("#ffffff", "#dfd3be", 0.9));

    // Caller passes guessed 0.76 on 1024x1024 -> CutoutRig auto-locks to 1.000 (0 distortion!)
    const autoChar = new CutoutRig(tex, 0.76, 0.78, "#ddd", { name: "autoLockedChar" });
    autoChar.setGroundedMotion(-0.55, 0.20, 0.0, 0);
    scene.add(autoChar.root);

    // Explicitly squashed via non-uniform root scale (0.76x horizontal = 24% distortion -> MUST FAIL loudly!)
    const squashedChar = new CutoutRig(tex, 1.0, 0.78, "#ddd", { name: "squashedChar" });
    squashedChar.setGroundedMotion(0.0, 0.20, 0.0, 0);
    squashedChar.root.scale.set(0.76, 1.0, 1.0);
    scene.add(squashedChar.root);

    // Deliberate opt-out with allowNonNativeAspect: true -> MUST NOT FAIL!
    const optOutChar = new CutoutRig(tex, 0.76, 0.78, "#ddd", { name: "intentionalStretchChar", allowNonNativeAspect: true });
    optOutChar.setGroundedMotion(0.55, 0.20, 0.0, 0);
    scene.add(optOutChar.root);

    renderer.setAnimationLoop(() => {
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="aspect-neg" component={AspectNegScene} width={1080} height={1920} fps={30} durationInFrames={10} />);
`;
  fs.writeFileSync(aspectNegPath, aspectNegTsx, "utf8");

  // 13) Deliberate wide/medium lower-body caption-band overlap negative scene (upper 70% clear above y=1330, lower 25-30% feet behind subtitle bar -> MUST FAIL under v6.4 full-body clearance!)
  const captionLowerNegPath = path.join(tmpDir, "scene-caption-lowerbody-negative.tsx");
  const captionLowerNegTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot, staticFile } from "raea";
import { CutoutRig, ShotSpec, StageThree, evalShotCamera } from "./stage3d-lib";

const MED_SHOTS: ShotSpec[] = [
  { t0: 0.0, t1: 1.0, framing: "medium", pos0: [0, 1.15, 4.4], pos1: [0.1, 1.15, 4.35], look0: [0, 0.75, 0], fov0: 40 },
];

function CaptionLowerNegScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(staticFile("tex/frame-00007.png"));
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f5efe0");
    const camera = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 100);
    scene.add(new THREE.HemisphereLight("#ffffff", "#dfd3be", 0.9));

    // Character top ~ y=900px, bottom ~ y=1470px: upper 70% ends at ~1299px (< 1330px), but feet/lower 25% sit directly behind bottom-420px subtitle pill (1330..1510)!
    const lowerChar = new CutoutRig(tex, 1.0, 0.90, "#ddd", { name: "lowerBodyOverlapChar" });
    lowerChar.setGroundedMotion(0.0, -0.05, 0.0, 0);
    scene.add(lowerChar.root);

    renderer.setAnimationLoop((timeMs: number) => {
      evalShotCamera(MED_SHOTS, timeMs / 1000, { fps: 30, scene, camera });
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} diagnostics={{ shots: MED_SHOTS }} /></AbsoluteFill>;
}

registerRoot(() => <Composition id="caption-lowerbody-neg" component={CaptionLowerNegScene} width={1080} height={1920} fps={30} durationInFrames={10} />);
`;
  fs.writeFileSync(captionLowerNegPath, captionLowerNegTsx, "utf8");

  const negManifest = path.join(tmpDir, "diag-neg.json");
  fs.writeFileSync(
    negManifest,
    JSON.stringify({
      scenes: [
        { id: "diag-neg", entry: "scene-diag-negative.tsx", frames: [2], probeOut: "preview-neg/diag-neg" },
        { id: "buried-small-neg", entry: "scene-buried-small-negative.tsx", frames: [2], probeOut: "preview-neg/buried-small-neg" },
        { id: "focalprop-neg", entry: "scene-focalprop-negative.tsx", frames: [2], probeOut: "preview-neg/focalprop-neg" },
        { id: "aspect-neg", entry: "scene-aspect-negative.tsx", frames: [2], probeOut: "preview-neg/aspect-neg" },
        { id: "caption-lowerbody-neg", entry: "scene-caption-lowerbody-negative.tsx", frames: [2], probeOut: "preview-neg/caption-lowerbody-neg" },
        { id: "vanish-neg", entry: "scene-vanish-negative.tsx", frames: [2, 3, 4, 5], probeOut: "preview-neg/vanish-neg" },
        { id: "has3d-false-neg", entry: "scene-has3d-false-negative.tsx", frames: [2], probeOut: "preview-neg/has3d-false-neg" },
        { id: "hardcut-neg", entry: "scene-hardcut-negative.tsx", frames: [5, 20], probeOut: "preview-neg/hardcut-neg" },
        { id: "zfight-neg", entry: "scene-zfight-negative.tsx", frames: [2], probeOut: "preview-neg/zfight-neg" },
        { id: "longshot-neg", entry: "scene-longshot-negative.tsx", frames: [5], probeOut: "preview-neg/longshot-neg" },
        { id: "microdrift-neg", entry: "scene-microdrift-negative.tsx", frames: [5], probeOut: "preview-neg/microdrift-neg" },
        { id: "shadowcap-neg", entry: "scene-shadowcap-negative.tsx", frames: [5], probeOut: "preview-neg/shadowcap-neg" },
        { id: "seam-a-neg", entry: "scene-seam-a-negative.tsx", frames: [5], probeOut: "preview-neg/seam-a-neg" },
        { id: "seam-b-neg", entry: "scene-seam-b-negative.tsx", frames: [5], probeOut: "preview-neg/seam-b-neg", exitTransition: "fade" },
        { id: "seam-c-neg", entry: "scene-seam-c-negative.tsx", frames: [5], probeOut: "preview-neg/seam-c-neg" },
      ],
    }),
    "utf8"
  );

  const negReportPath = path.join(tmpDir, "diag-neg-report.json");
  let exitedNonZero = false;
  let negErrorOutput = "";
  try {
    runNode("render-queue-kit.mjs", ["--manifest", negManifest, "--mode", "probe", "--out-report", negReportPath]);
  } catch (err) {
    exitedNonZero = true;
    negErrorOutput = `${err.stdout || ""}\n${err.stderr || ""}\n${err.message || ""}`;
  }

  if (!exitedNonZero) {
    throw new Error("Negative self-check FAILED: render-queue-kit.mjs exited 0 on failing negative scenes!");
  }
  const rep = JSON.parse(fs.readFileSync(negReportPath, "utf8"));
  if (rep.allPassed !== false) {
    throw new Error("Negative self-check FAILED: report.allPassed should be false!");
  }
  if (rep.totalFaceOcclusions < 2) {
    throw new Error("Negative self-check FAILED: checkFaceOcclusion2D did not catch BOTH foreground face blocker AND desk torso burial! got=" + rep.totalFaceOcclusions);
  }
  if (rep.totalOcclusionBypassFailures < 1) {
    throw new Error("Negative self-check FAILED: checkOcclusionBypass did not catch illegal ignoreOcclusionCheck on solid desk!");
  }
  if (rep.totalSmallSubjectFailures < 1) {
    throw new Error("Negative self-check FAILED: checkCharacterMinScreenHeight did not catch tiny (<15%) focal character!");
  }
  if (rep.totalCaptionOverlapFailures < 1) {
    throw new Error("Negative self-check FAILED: checkCaptionBandOverlap did not catch low focal character colliding with lower caption band!");
  }
  const buriedSmallRes = rep.scenes.find((s) => s.id === "buried-small-neg");
  if (
    !buriedSmallRes ||
    buriedSmallRes.occlusionBypassCount < 1 ||
    !buriedSmallRes.occlusionBypasses?.some((b) => b.mesh === "illegalBypassDesk") ||
    !buriedSmallRes.faceOcclusions?.some((f) => f.character === "buriedBehindDeskChar" && f.occluder === "illegalBypassDesk") ||
    buriedSmallRes.smallSubjectCount < 1 ||
    !buriedSmallRes.smallSubjects?.some((s) => s.character === "tinyCaptionChar") ||
    buriedSmallRes.captionOverlapCount < 1 ||
    !buriedSmallRes.captionBandOverlaps?.some((c) => c.character === "tinyCaptionChar")
  ) {
    throw new Error("Negative self-check FAILED: buried-small-neg missing expected hardened gate findings: " + JSON.stringify(buriedSmallRes));
  }
  if (rep.totalFocalPropOcclusions < 1) {
    throw new Error("Negative self-check FAILED: checkFocalPropOcclusion2D did not catch blockedSignCard behind foregroundGateArm!");
  }
  const focalPropRes = rep.scenes.find((s) => s.id === "focalprop-neg");
  if (
    !focalPropRes ||
    focalPropRes.focalPropOcclusionCount < 1 ||
    !focalPropRes.focalPropOcclusions?.some((f) => f.propName === "blockedSignCard" && f.occluderName === "foregroundGateArm") ||
    focalPropRes.focalPropOcclusions?.some((f) => f.propName === "intentionalBuriedCard") ||
    focalPropRes.intentionalFocalOcclusionCount < 1 ||
    !focalPropRes.intentionalFocalOcclusions?.some((f) => f.propName === "intentionalBuriedCard")
  ) {
    throw new Error("Negative self-check FAILED: focalprop-neg missing expected blocking/intentional split: " + JSON.stringify(focalPropRes));
  }
  if (rep.totalCharacterAspectDistortions < 1) {
    throw new Error("Negative self-check FAILED: checkCharacterAspectIntegrity did not catch squashed 0.76x character!");
  }
  const aspectRes = rep.scenes.find((s) => s.id === "aspect-neg");
  if (
    !aspectRes ||
    aspectRes.characterAspectDistortionCount < 1 ||
    !aspectRes.characterAspectDistortions?.some((a) => a.character === "squashedChar" && a.distortionPct >= 20 && a.texWidth === 1024 && a.texHeight === 1024) ||
    aspectRes.characterAspectDistortions?.some((a) => a.character === "autoLockedChar" || a.character === "intentionalStretchChar")
  ) {
    throw new Error("Negative self-check FAILED: aspect-neg expected ONLY squashedChar (with real 1024x1024 disk dims) to fail (autoLockedChar & intentionalStretchChar must pass): " + JSON.stringify(aspectRes));
  }
  const captionLowerRes = rep.scenes.find((s) => s.id === "caption-lowerbody-neg");
  if (
    !captionLowerRes ||
    captionLowerRes.captionOverlapCount < 1 ||
    !captionLowerRes.captionBandOverlaps?.some((c) => c.character === "lowerBodyOverlapChar")
  ) {
    throw new Error("Negative self-check FAILED: caption-lowerbody-neg did not catch medium-shot character whose feet/lower body sit behind lower caption band: " + JSON.stringify(captionLowerRes));
  }

  // Unit self-check for nuanced Cross-Scene Pose Variety monotony guard (evaluatePoseVariety)
  const monotonousRun = evaluatePoseVariety([
    { id: "s01", characterPoseTelemetry: { lead: ["leadPointing", "leadAha"] }, openingPoses: { lead: "leadPointing" } },
    { id: "s02", characterPoseTelemetry: { lead: ["leadPointing", "leadConfused"] } },
    { id: "s03", characterPoseTelemetry: { lead: ["leadPointing", "leadCoffeeSmile"] } },
    { id: "s04", characterPoseTelemetry: { lead: ["leadPointing", "leadAha"] } },
    { id: "s05", characterPoseTelemetry: { lead: ["leadConfused", "leadCoffeeSmile"] } },
    { id: "s06", characterPoseTelemetry: { lead: ["leadPointing", "leadAha"] } },
    { id: "s07", characterPoseTelemetry: { lead: ["leadCoffeeSmile", "leadAha"] } },
    { id: "s08", characterPoseTelemetry: { lead: ["leadPointing", "leadConfused"] } },
  ]);
  if (monotonousRun.ok !== false || monotonousRun.violations.length < 1 || monotonousRun.violations[0].type !== "pose-repetition") {
    throw new Error("Pose-variety negative self-check FAILED: looping 4 poses across 8 scenes should fail loudly: " + JSON.stringify(monotonousRun));
  }
  const variedRun = evaluatePoseVariety([
    { id: "s01", characterPoseTelemetry: { lead: ["leadDeskWork", "leadInspecting"] }, openingPoses: { lead: "leadDeskWork" } },
    { id: "s02", characterPoseTelemetry: { lead: ["leadDeciding", "leadWalkingRight"] } },
    { id: "s03", characterPoseTelemetry: { lead: ["leadPointingChart"] } },
    { id: "s04", characterPoseTelemetry: { lead: ["leadPresentingBoard", "leadAha"] } },
    { id: "s05", characterPoseTelemetry: { lead: ["leadConfused", "leadChasingWorried"] } },
    { id: "s06", characterPoseTelemetry: { lead: ["leadInspecting", "leadDeciding"] } },
    { id: "s07", characterPoseTelemetry: { lead: ["leadHighFiveCelebrate"] } },
    { id: "s08", characterPoseTelemetry: { lead: ["leadCoffeeSmile", "leadPresentingBoard"] } },
  ]);
  if (variedRun.ok !== true || variedRun.violations.length !== 0 || variedRun.openingPoses?.lead !== "leadDeskWork") {
    throw new Error("Pose-variety positive self-check FAILED: beat-matched varied poses across 8 scenes should pass cleanly: " + JSON.stringify(variedRun));
  }
  const motifRun = evaluatePoseVariety(
    [
      { id: "s01", characterPoseTelemetry: { lead: ["leadInspecting"] }, intentionalMotifReasons: { lead: "Deliberate story motif: detective inspecting each chapter clue" } },
      { id: "s02", characterPoseTelemetry: { lead: ["leadInspecting"] } },
      { id: "s03", characterPoseTelemetry: { lead: ["leadInspecting"] } },
      { id: "s04", characterPoseTelemetry: { lead: ["leadInspecting"] } },
      { id: "s05", characterPoseTelemetry: { lead: ["leadInspecting"] } },
      { id: "s06", characterPoseTelemetry: { lead: ["leadInspecting"] } },
    ]
  );
  if (motifRun.ok !== true || motifRun.intentionalMotifs.length !== 1) {
    throw new Error("Pose-variety intentional motif nuance self-check FAILED: " + JSON.stringify(motifRun));
  }

  // Unit self-check for Directing-Quality Guard (evaluateShotScaleAndStagingVariety)
  const flatSideScrollerRun = evaluateShotScaleAndStagingVariety([
    { id: "s01", cameraDistanceRange: { minDist: 7.23, maxDist: 7.59, minFov: 42, maxFov: 42 }, castLayoutSignature: { castIds: ["lead", "worker", "reviewer"], avgScreenXByChar: { lead: 0.24, worker: 0.50, reviewer: 0.76 } } },
    { id: "s02", cameraDistanceRange: { minDist: 7.27, maxDist: 7.65, minFov: 42, maxFov: 42 }, castLayoutSignature: { castIds: ["lead", "worker", "reviewer"], avgScreenXByChar: { lead: 0.25, worker: 0.51, reviewer: 0.77 } } },
    { id: "s03", cameraDistanceRange: { minDist: 7.23, maxDist: 7.55, minFov: 42, maxFov: 42 }, castLayoutSignature: { castIds: ["lead", "worker", "reviewer"], avgScreenXByChar: { lead: 0.24, worker: 0.50, reviewer: 0.76 } } },
    { id: "s04", cameraDistanceRange: { minDist: 7.43, maxDist: 7.56, minFov: 42, maxFov: 42 }, castLayoutSignature: { castIds: ["lead", "worker", "reviewer"], avgScreenXByChar: { lead: 0.25, worker: 0.50, reviewer: 0.75 } } },
    { id: "s05", cameraDistanceRange: { minDist: 7.24, maxDist: 7.60, minFov: 42, maxFov: 42 }, castLayoutSignature: { castIds: ["lead", "worker", "reviewer"], avgScreenXByChar: { lead: 0.24, worker: 0.51, reviewer: 0.76 } } },
    { id: "s06", cameraDistanceRange: { minDist: 7.19, maxDist: 7.49, minFov: 42, maxFov: 42 }, castLayoutSignature: { castIds: ["lead", "worker", "reviewer"], avgScreenXByChar: { lead: 0.25, worker: 0.50, reviewer: 0.76 } } },
  ]);
  const flatTypes = new Set(flatSideScrollerRun.violations.map((v) => v.type));
  if (flatSideScrollerRun.ok !== false || !flatTypes.has("flat-camera-distance") || !flatTypes.has("glued-cast-lineup")) {
    throw new Error("Shot-scale/staging negative self-check FAILED: flat side-scroller must fail BOTH flat-camera-distance AND glued-cast-lineup: " + JSON.stringify(flatSideScrollerRun));
  }

  const variedDioramaActsRun = evaluateShotScaleAndStagingVariety([
    { id: "s01", cameraDistanceRange: { minDist: 3.10, maxDist: 5.80, minFov: 34, maxFov: 40 }, castLayoutSignature: { castIds: ["lead"], avgScreenXByChar: { lead: 0.42 } } },
    { id: "s02", cameraDistanceRange: { minDist: 2.20, maxDist: 4.10, minFov: 30, maxFov: 36 }, castLayoutSignature: { castIds: ["lead", "worker"], avgScreenXByChar: { lead: 0.31, worker: 0.68 } } },
    { id: "s03", cameraDistanceRange: { minDist: 2.50, maxDist: 5.40, minFov: 32, maxFov: 38 }, castLayoutSignature: { castIds: ["worker", "reviewer"], avgScreenXByChar: { worker: 0.35, reviewer: 0.66 } } },
    { id: "s04", cameraDistanceRange: { minDist: 2.10, maxDist: 3.60, minFov: 30, maxFov: 35 }, castLayoutSignature: { castIds: ["reviewer"], avgScreenXByChar: { reviewer: 0.52 } } },
    { id: "s05", cameraDistanceRange: { minDist: 3.40, maxDist: 6.10, minFov: 35, maxFov: 42 }, castLayoutSignature: { castIds: ["reviewer", "lead", "worker"], avgScreenXByChar: { reviewer: 0.22, lead: 0.54, worker: 0.80 } } },
    { id: "s06", cameraDistanceRange: { minDist: 2.35, maxDist: 4.90, minFov: 31, maxFov: 38 }, castLayoutSignature: { castIds: ["lead", "reviewer"], avgScreenXByChar: { lead: 0.38, reviewer: 0.67 } } },
  ]);
  if (variedDioramaActsRun.ok !== true || variedDioramaActsRun.violations.length !== 0) {
    throw new Error("Shot-scale/staging positive self-check FAILED: varied multi-Act diorama staging should pass cleanly: " + JSON.stringify(variedDioramaActsRun));
  }

  // Unit self-check for Discrete 3D Diorama Act-shift dissolves (not penalized by maxNonHandoffSeams=0; intra-Act handoffs still enforced!)
  const actDissolveAudit = validateCrossSceneSeams(
    [
      { id: "act1-s01", act: 1, exitTransition: "handoff" },
      { id: "act1-s02", act: 1, exitTransition: "dissolve", transitionSec: 0.4, seamReason: "Act 1 workshop -> Act 2 control room" },
      { id: "act2-s03", act: 2, exitTransition: "handoff" },
      { id: "act2-s04", act: 2 },
    ],
    [
      { id: "act1-s01", endPose: { pos: [0, 1.8, 4.5], look: [0, 0.6, 0], fov: 38 } },
      { id: "act1-s02", startPose: { pos: [0, 1.8, 4.5], look: [0, 0.6, 0], fov: 38 }, endPose: { pos: [0.4, 1.5, 3.2], look: [0, 0.7, 0], fov: 34 } },
      { id: "act2-s03", startPose: { pos: [-1.2, 2.0, 5.2], look: [0, 0.5, 0], fov: 40 }, endPose: { pos: [-0.2, 1.7, 4.2], look: [0, 0.6, 0], fov: 36 } },
      { id: "act2-s04", startPose: { pos: [-0.2, 1.7, 4.2], look: [0, 0.6, 0], fov: 36 } },
    ],
    { maxNonHandoffSeams: 0 }
  );
  if (actDissolveAudit.totalSeamFailures !== 0 || actDissolveAudit.plannedActDissolveCount !== 1) {
    throw new Error("Act-shift dissolve positive self-check FAILED: planned Act dissolve should pass even with maxNonHandoffSeams=0: " + JSON.stringify(actDissolveAudit));
  }

  // Real raea close-up offscreen freedom positive check (off-focus character cleanly outside close-up frame must produce 0 edge-margin & 0 characterVanish)
  const closeupOkPath = path.join(tmpDir, "scene-closeup-offscreen-ok.tsx");
  const closeupOkTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot, staticFile } from "raea";
import { CutoutRig, ShotSpec, StageThree, evalShotCamera } from "./stage3d-lib";
const CU_SHOTS: ShotSpec[] = [
  { t0: 0.0, t1: 1.0, framing: "wide", pos0: [0.10, 1.50, 5.40], pos1: [0.10, 1.50, 5.20], look0: [0.10, 0.60, 0], fov0: 40 },
  { t0: 1.0, t1: 2.0, framing: "close-up", pos0: [-0.36, 1.15, 2.75], pos1: [-0.36, 1.12, 2.68], look0: [-0.36, 0.65, 0], fov0: 34 },
];
function CloseUpOkScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(staticFile("tex/frame-00007.png"));
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f5efe0");
    const camera = new THREE.PerspectiveCamera(40, 1080 / 1920, 0.1, 100);
    scene.add(new THREE.HemisphereLight("#ffffff", "#dfd3be", 0.9));
    const focusChar = new CutoutRig(tex, 0.76, 0.78, "#ddd", { name: "focusHero" });
    focusChar.setGroundedMotion(-0.36, 0.30, 0.0, 0);
    scene.add(focusChar.root);
    const offscreenChar = new CutoutRig(tex, 0.76, 0.78, "#ddd", { name: "offFocusPartner" });
    offscreenChar.setGroundedMotion(0.56, 0.30, 0.0, 0);
    scene.add(offscreenChar.root);
    renderer.setAnimationLoop((timeMs: number) => {
      evalShotCamera(CU_SHOTS, timeMs / 1000, { fps: 30, scene, camera });
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} diagnostics={{ shots: CU_SHOTS }} /></AbsoluteFill>;
}
registerRoot(() => <Composition id="closeup-offscreen-ok" component={CloseUpOkScene} width={1080} height={1920} fps={30} durationInFrames={60} />);
`;
  fs.writeFileSync(closeupOkPath, closeupOkTsx, "utf8");

  // Real raea tight chest/face close-up positive check (lower legs/waist intentionally cropped through lower caption band + below frame must produce 0 caption-band-overlap & 0 edge-margin false positives)
  const closeupCaptionOkPath = path.join(tmpDir, "scene-closeup-caption-ok.tsx");
  const closeupCaptionOkTsx = `import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Composition, registerRoot, staticFile } from "raea";
import { CutoutRig, ShotSpec, StageThree, evalShotCamera } from "./stage3d-lib";
const TIGHT_SHOTS: ShotSpec[] = [
  { t0: 0.0, t1: 1.0, framing: "close-up", pos0: [0, 0.96, 2.98], pos1: [0, 0.94, 2.92], look0: [0, 0.64, 0], fov0: 36 },
];
function CloseUpCaptionOkScene() {
  const program = useMemo(() => (canvas: HTMLCanvasElement) => {
    const loader = new THREE.TextureLoader();
    const tex = loader.load(staticFile("tex/frame-00007.png"));
    const renderer = new THREE.WebGLRenderer({ canvas });
    renderer.setSize(1080, 1920, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f5efe0");
    const camera = new THREE.PerspectiveCamera(36, 1080 / 1920, 0.1, 100);
    scene.add(new THREE.HemisphereLight("#ffffff", "#dfd3be", 0.9));
    // Face & upper chest sit cleanly above caption band while lower body extends across bottom-420px band (allowed on framing="close-up")
    const tightChar = new CutoutRig(tex, 0.76, 0.90, "#ddd", { name: "tightCloseUpHero" });
    tightChar.setGroundedMotion(0.0, 0.0, 0.0, 0);
    scene.add(tightChar.root);
    renderer.setAnimationLoop((timeMs: number) => {
      evalShotCamera(TIGHT_SHOTS, timeMs / 1000, { fps: 30, scene, camera });
      renderer.render(scene, camera);
    });
  }, []);
  return <AbsoluteFill><StageThree program={program} diagnostics={{ shots: TIGHT_SHOTS }} /></AbsoluteFill>;
}
registerRoot(() => <Composition id="closeup-caption-ok" component={CloseUpCaptionOkScene} width={1080} height={1920} fps={30} durationInFrames={30} />);
`;
  fs.writeFileSync(closeupCaptionOkPath, closeupCaptionOkTsx, "utf8");
  const closeupManifest = path.join(tmpDir, "closeup-ok.json");
  fs.writeFileSync(
    closeupManifest,
    JSON.stringify({
      scenes: [
        { id: "closeup-offscreen-ok", entry: "scene-closeup-offscreen-ok.tsx", frames: [10, 45, 52], probeOut: "preview-cu/closeup-offscreen-ok", exitTransition: "dissolve", allowNonHandoffSeam: true, seamReason: "Standalone close-up fixture separation" },
        { id: "closeup-caption-ok", entry: "scene-closeup-caption-ok.tsx", frames: [5, 18], probeOut: "preview-cu/closeup-caption-ok" },
      ],
    }),
    "utf8"
  );
  const closeupReportPath = path.join(tmpDir, "closeup-ok-report.json");
  runNode("render-queue-kit.mjs", ["--manifest", closeupManifest, "--mode", "probe", "--out-report", closeupReportPath]);
  const closeupRep = JSON.parse(fs.readFileSync(closeupReportPath, "utf8"));
  if (
    !closeupRep.allPassed ||
    closeupRep.totalEdgeMarginViolations !== 0 ||
    closeupRep.totalCharacterVanishes !== 0 ||
    closeupRep.totalCaptionOverlapFailures !== 0 ||
    closeupRep.totalCharacterAspectDistortions !== 0
  ) {
    throw new Error("Close-up offscreen & tight-caption freedom self-check FAILED: " + JSON.stringify(closeupRep));
  }

  if (rep.totalEdgeMarginViolations < 1) {
    throw new Error("Negative self-check FAILED: checkViewportEdgeMargins did not catch deliberate off-edge character!");
  }
  if (rep.totalCharacterVanishes < 1) {
    throw new Error("Negative self-check FAILED: checkCharacterContinuity did not catch deliberate mid-shot character vanish!");
  }
  if (rep.totalHas3dFailures < 1) {
    throw new Error("Negative self-check FAILED: render-queue-kit.mjs did not fail loudly on has3d=false scene!");
  }
  if (rep.totalHardCutFailures < 1) {
    throw new Error("Negative self-check FAILED: render-queue-kit.mjs did not fail loudly on unmotivated hard cut (cut: true)!");
  }
  if (rep.totalZFightingFailures < 1) {
    throw new Error("Negative self-check FAILED: checkHorizontalZFighting did not catch coplanar slabs 5mm apart (upperDeck 0.550 vs deckTrim 0.555)!");
  }
  if (rep.totalLongShots < 1) {
    throw new Error("Negative self-check FAILED: longShots gate did not catch 9.0s single shot!");
  }
  if (rep.totalStaticShotPairs < 2) {
    throw new Error("Negative self-check FAILED: staticShotPairs gate did not catch 3-shot 14-21cm fake micro-drift sequence! got=" + rep.totalStaticShotPairs);
  }
  if (rep.totalShadowMapFailures < 1) {
    throw new Error("Negative self-check FAILED: maxShadowMapSize cap did not catch 4096x4096 shadow map!");
  }
  if (rep.totalSeamFailures < 2) {
    throw new Error("Negative self-check FAILED: cross-scene seam gate did not catch BOTH camera teleport mismatch AND unapproved exitTransition: fade! seams=" + JSON.stringify(rep.seams));
  }
  const longShotRes = rep.scenes.find((s) => s.id === "longshot-neg");
  if (!longShotRes || longShotRes.longShotCount < 1 || !String(longShotRes.longShotError || "").includes("9s")) {
    throw new Error("Negative self-check FAILED: longShot error details missing: " + JSON.stringify(longShotRes));
  }
  const microDriftRes = rep.scenes.find((s) => s.id === "microdrift-neg");
  if (!microDriftRes || microDriftRes.staticShotPairCount < 2 || !String(microDriftRes.staticShotError || "").includes("micro-drift")) {
    throw new Error("Negative self-check FAILED: staticShotPairs error details missing: " + JSON.stringify(microDriftRes));
  }
  const shadowCapRes = rep.scenes.find((s) => s.id === "shadowcap-neg");
  if (!shadowCapRes || shadowCapRes.maxShadowMapSize !== 4096 || !String(shadowCapRes.shadowMapError || "").includes("4096")) {
    throw new Error("Negative self-check FAILED: shadowMap error details missing: " + JSON.stringify(shadowCapRes));
  }
  const teleportSeam = rep.seams?.find((s) => s.from === "seam-a-neg" && s.to === "seam-b-neg");
  const fadeSeam = rep.seams?.find((s) => s.from === "seam-b-neg" && s.to === "seam-c-neg");
  if (!teleportSeam || teleportSeam.ok !== false || !String(teleportSeam.error || "").includes("teleport")) {
    throw new Error("Negative self-check FAILED: mismatched handoff seam not caught: " + JSON.stringify(teleportSeam));
  }
  if (!fadeSeam || fadeSeam.ok !== false || !String(fadeSeam.error || "").includes("allowNonHandoffSeam")) {
    throw new Error("Negative self-check FAILED: unapproved exitTransition: fade not caught: " + JSON.stringify(fadeSeam));
  }
  const blankSceneRes = rep.scenes.find((s) => s.id === "has3d-false-neg");
  if (!blankSceneRes || blankSceneRes.has3d !== false || !String(blankSceneRes.has3dError || "").includes("has3d=false")) {
    throw new Error("Negative self-check FAILED: has3d=false error details missing: " + JSON.stringify(blankSceneRes));
  }
  const hardCutRes = rep.scenes.find((s) => s.id === "hardcut-neg");
  if (!hardCutRes || hardCutRes.hardCutCount !== 1 || !String(hardCutRes.hardCutError || "").includes("evalShotCamera")) {
    throw new Error("Negative self-check FAILED: hard-cut error details missing: " + JSON.stringify(hardCutRes));
  }
  const zFightRes = rep.scenes.find((s) => s.id === "zfight-neg");
  if (
    !zFightRes ||
    zFightRes.zFightingCount < 1 ||
    !zFightRes.zFightingFindings?.some((z) => z.meshA === "upperDeck" && z.meshB === "deckTrim" && Math.abs(z.yGap - 0.005) < 0.001)
  ) {
    throw new Error("Negative self-check FAILED: z-fighting details missing upperDeck vs deckTrim 0.005: " + JSON.stringify(zFightRes));
  }
  if (!negErrorOutput.includes("has3d=false") || !negErrorOutput.includes("upperDeck")) {
    throw new Error("Negative self-check FAILED: stderr/stdout did not print loud has3d=false & z-fighting errors!");
  }

  return {
    exitedNonZero,
    caughtFaceOcclusions: rep.totalFaceOcclusions,
    caughtFocalPropOcclusions: rep.totalFocalPropOcclusions,
    intentionalFocalOcclusionsLogged: focalPropRes.intentionalFocalOcclusionCount,
    poseVarietyMonotonyCaught: monotonousRun.violations.length,
    poseVarietyVariedPassed: variedRun.ok,
    poseVarietyIntentionalMotifPassed: motifRun.ok,
    shotScaleFlatSideScrollerCaught: [...flatTypes],
    shotScaleVariedDioramaPassed: variedDioramaActsRun.ok,
    actShiftDissolveVerified: actDissolveAudit.totalSeamFailures === 0 && actDissolveAudit.plannedActDissolveCount === 1,
    closeUpOffscreenFreedomVerified: closeupRep.allPassed && closeupRep.totalEdgeMarginViolations === 0,
    tightCloseUpCaptionClearanceVerified: closeupRep.allPassed && closeupRep.totalCaptionOverlapFailures === 0,
    caughtCharacterAspectDistortions: rep.totalCharacterAspectDistortions,
    caughtLowerBodyCaptionOverlap: captionLowerRes.captionOverlapCount,
    caughtOcclusionBypasses: rep.totalOcclusionBypassFailures,
    caughtSmallSubjects: rep.totalSmallSubjectFailures,
    caughtCaptionOverlaps: rep.totalCaptionOverlapFailures,
    caughtEdgeMargins: rep.totalEdgeMarginViolations,
    caughtCharacterVanishes: rep.totalCharacterVanishes,
    caughtHas3dFalse: rep.totalHas3dFailures,
    caughtHardCuts: rep.totalHardCutFailures,
    caughtZFighting: rep.totalZFightingFailures,
    caughtLongShots: rep.totalLongShots,
    caughtStaticShotPairs: rep.totalStaticShotPairs,
    caughtShadowMapFailures: rep.totalShadowMapFailures,
    caughtSeamFailures: rep.totalSeamFailures,
    zFightingFinding: zFightRes.zFightingFindings[0],
    has3dFalseMessage: blankSceneRes.has3dError,
    hardCutMessage: hardCutRes.hardCutError,
    longShotMessage: longShotRes.longShotError,
    staticShotMessage: microDriftRes.staticShotError,
    shadowMapMessage: shadowCapRes.shadowMapError,
  };
}

function main() {
  const t0 = Date.now();
  let summary = null;
  const tmpNodeModules = path.join(TMP_DIR, "node_modules");
  try {
    if (fs.existsSync(tmpNodeModules)) fs.unlinkSync(tmpNodeModules);
    if (fs.existsSync(TMP_DIR)) fs.rmSync(TMP_DIR, { recursive: true, force: true });
    fs.mkdirSync(path.join(TMP_DIR, "media", "tex"), { recursive: true });

    fs.copyFileSync(path.join(KIT_DIR, "stage3d-lib.tsx"), path.join(TMP_DIR, "stage3d-lib.tsx"));
    fs.copyFileSync(path.join(KIT_DIR, "brand-theme.example.json"), path.join(TMP_DIR, "brand-theme.example.json"));
    if (fs.existsSync(path.join(KIT_DIR, "package.json"))) {
      fs.copyFileSync(path.join(KIT_DIR, "package.json"), path.join(TMP_DIR, "package.json"));
    }
    if (fs.existsSync(path.join(KIT_DIR, "node_modules"))) {
      fs.symlinkSync(path.join(KIT_DIR, "node_modules"), tmpNodeModules, "junction");
    }

    const srcTexDir = path.join(KIT_DIR, "media", "tex");
    if (!fs.existsSync(path.join(srcTexDir, "frame-00007.png"))) {
      execFileSync("raea", ["render", path.join(KIT_DIR, "assets-raster.tsx"), "--alpha", "-o", srcTexDir], {
        cwd: KIT_DIR,
        stdio: "inherit",
      });
    }
    for (const f of fs.readdirSync(srcTexDir).filter((n) => n.endsWith(".png"))) {
      fs.copyFileSync(path.join(srcTexDir, f), path.join(TMP_DIR, "media", "tex", f));
    }

    const negCheck = runNegativeDiagnosticSelfChecks(TMP_DIR);

    // Scene 1: 2.0s (60 frames), Scene 2: 2.0s (60 frames)
    // Shared connected world with exact 3D camera handoff (Scene 1 end pose === Scene 2 start pose!)
    // Distinct Wide -> Push-In Medium/Close-Up -> Lateral Pan reframing (zero static micro-drift, <= 5.2s per shot!)
    // Default lossless `handoff` concat total = 2.0 + 2.0 = 4.0s exact match to 4.0s audio (durationDeltaSec <= 0.05s)!
    const scene1Shots = [
      {
        t0: 0.0,
        t1: 1.0,
        framing: "wide-establishing",
        pos0: [-0.95, 1.88, 5.15],
        pos1: [-0.55, 1.78, 4.95],
        look0: [0.0, 0.56, -0.05],
        look1: [0.04, 0.58, -0.05],
        fov0: 38.0,
        fov1: 37.4,
      },
      {
        t0: 1.0,
        t1: 2.0,
        framing: "lateral-medium",
        pos0: [0.15, 1.78, 5.05],
        pos1: [0.42, 1.74, 5.08],
        look0: [-0.04, 0.56, -0.05],
        look1: [-0.06, 0.56, -0.05],
        fov0: 37.6,
        fov1: 37.6,
      },
    ];
    const scene2Shots = [
      {
        // Exact camera handoff from Scene 1 end pose!
        t0: 0.0,
        t1: 1.0,
        framing: "handoff-orbit",
        pos0: [0.42, 1.74, 5.08],
        pos1: [0.18, 1.84, 4.95],
        look0: [-0.06, 0.56, -0.05],
        look1: [-0.02, 0.56, -0.05],
        fov0: 37.6,
        fov1: 37.2,
      },
      {
        t0: 1.0,
        t1: 2.0,
        framing: "push-in-closeup",
        pos0: [-0.25, 1.85, 4.45],
        pos1: [-0.55, 1.78, 4.35],
        look0: [0.02, 0.56, -0.05],
        look1: [0.0, 0.58, -0.05],
        fov0: 36.0,
        fov1: 35.6,
      },
    ];
    fs.writeFileSync(
      path.join(TMP_DIR, "scene-01.tsx"),
      buildSceneTsx(
        1,
        "daylight",
        scene1Shots,
        60,
        0.0,
        2.0,
        "Scene one shows bright daylight craft.",
        [{ lineIndex: 0, accent: "neutral" }]
      ),
      "utf8"
    );
    fs.writeFileSync(
      path.join(TMP_DIR, "scene-02.tsx"),
      buildSceneTsx(
        2,
        "daylight",
        scene2Shots,
        60,
        2.0,
        4.0,
        "Scene two switches to night studio verified.",
        [{ match: "verified", accent: "resolved" }]
      ),
      "utf8"
    );

    const voiceWav = path.join(TMP_DIR, "audio", "voice.wav");
    const musicWav = path.join(TMP_DIR, "audio", "music.wav");
    const mixWav = path.join(TMP_DIR, "audio", "mix-studio.wav");
    writeSyntheticVoiceWav(voiceWav, 4.0);
    runNode("compose-music-kit.mjs", ["--style", "acoustic-strings", "--bpm", "124", "--duration", "4.0", "--out", musicWav]);
    runNode("mix-studio-kit.mjs", ["--voice", voiceWav, "--music", musicWav, "--out", mixWav, "--ceiling", "-1.8"]);

    const mixAudioInfo = probeAudioStream(mixWav);
    if (mixAudioInfo.sampleRateHz !== 48000) {
      throw new Error(`mix-studio-kit.mjs WAV sample rate gate failed: expected 48000 Hz, got ${mixAudioInfo.sampleRateHz} Hz`);
    }

    const manifestPath = path.join(TMP_DIR, "scenes.json");
    fs.writeFileSync(
      manifestPath,
      JSON.stringify(
        {
          scenes: [
            {
              id: "scene-01",
              entry: "scene-01.tsx",
              frames: [15, 50],
              probeOut: "preview/scene-01",
              out: "out/scene-01.mp4",
              kbps: 5000,
            },
            {
              id: "scene-02",
              entry: "scene-02.tsx",
              frames: [15, 45],
              probeOut: "preview/scene-02",
              out: "out/scene-02.mp4",
              kbps: 5000,
            },
          ],
        },
        null,
        2
      ),
      "utf8"
    );

    const probeReportPath = path.join(TMP_DIR, "probe-report.json");
    runNode("render-queue-kit.mjs", ["--manifest", manifestPath, "--mode", "probe", "--out-report", probeReportPath]);
    const probeReport = JSON.parse(fs.readFileSync(probeReportPath, "utf8"));
    const allHas3dTrue = probeReport.scenes.every((s) => s.has3d === true);
    const allZeroHardCuts = probeReport.scenes.every((s) => s.hardCutCount === 0);
    const probeSheetPath = probeReport.probeSheetPath;
    const probeSheetSizeBytes =
      probeSheetPath && fs.existsSync(probeSheetPath) ? fs.statSync(probeSheetPath).size : 0;
    if (
      !probeReport.allPassed ||
      !allHas3dTrue ||
      !allZeroHardCuts ||
      probeReport.totalErrors !== 0 ||
      probeReport.totalSafeAreaWarnings !== 0 ||
      probeReport.totalFaceOcclusions !== 0 ||
      probeReport.totalFocalPropOcclusions !== 0 ||
      probeReport.totalPoseRepetitionFailures !== 0 ||
      !probeReport.scenes?.[0]?.characterPoseTelemetry?.smokehero?.includes("smokeHeroInspect") ||
      probeReport.scenes?.[0]?.openingPoses?.smokehero !== "smokeHeroInspect" ||
      probeReport.totalOcclusionBypassFailures !== 0 ||
      probeReport.totalSmallSubjectFailures !== 0 ||
      probeReport.totalCaptionOverlapFailures !== 0 ||
      probeReport.totalCharacterAspectDistortions !== 0 ||
      probeReport.totalEdgeMarginViolations !== 0 ||
      probeReport.totalZFightingFailures !== 0 ||
      probeReport.totalCharacterVanishes !== 0 ||
      probeReport.totalHas3dFailures !== 0 ||
      probeReport.totalHardCutFailures !== 0 ||
      probeReport.totalLongShots !== 0 ||
      probeReport.totalStaticShotPairs !== 0 ||
      probeReport.totalShadowMapFailures !== 0 ||
      probeReport.totalSeamFailures !== 0 ||
      !probeSheetPath ||
      probeSheetSizeBytes <= 10240
    ) {
      throw new Error(
        `Probe gate failed (probeSheetSizeBytes=${probeSheetSizeBytes}): ` + JSON.stringify(probeReport)
      );
    }

    const renderReportPath = path.join(TMP_DIR, "render-report.json");
    runNode("render-queue-kit.mjs", ["--manifest", manifestPath, "--mode", "render", "--out-report", renderReportPath]);
    const renderReport = JSON.parse(fs.readFileSync(renderReportPath, "utf8"));
    if (
      !renderReport.allPassed ||
      renderReport.totalZFightingFailures !== 0 ||
      renderReport.totalFaceOcclusions !== 0 ||
      renderReport.totalFocalPropOcclusions !== 0 ||
      renderReport.totalPoseRepetitionFailures !== 0 ||
      renderReport.totalOcclusionBypassFailures !== 0 ||
      renderReport.totalSmallSubjectFailures !== 0 ||
      renderReport.totalCaptionOverlapFailures !== 0 ||
      renderReport.totalCharacterAspectDistortions !== 0 ||
      renderReport.totalCharacterVanishes !== 0 ||
      renderReport.totalHas3dFailures !== 0 ||
      renderReport.totalHardCutFailures !== 0 ||
      renderReport.totalLongShots !== 0 ||
      renderReport.totalStaticShotPairs !== 0 ||
      renderReport.totalShadowMapFailures !== 0 ||
      renderReport.totalSeamFailures !== 0
    ) {
      throw new Error("Render gate failed: " + JSON.stringify(renderReport));
    }

    const finalMp4 = path.join(TMP_DIR, "out", "final-smoke.mp4");
    const sheetJpg = path.join(TMP_DIR, "out", "contact-sheet.jpg");
    const proxiesDir = path.join(TMP_DIR, "out", "proxies");
    const stitchReportPath = path.join(TMP_DIR, "stitch-report.json");

    // Default lossless camera-handoff stitch (transition: "handoff", 0ms wipe, durationDeltaSec <= 0.05s!)
    runNode("stitch-scenes-kit.mjs", [
      "--manifest",
      manifestPath,
      "--audio",
      mixWav,
      "--max-duration-delta",
      "0.05",
      "--out",
      finalMp4,
      "--report",
      stitchReportPath,
      "--sheet-out",
      sheetJpg,
      "--cols",
      "4",
      "--rows",
      "2",
      "--proxies-dir",
      proxiesDir,
      "--width",
      "540",
    ]);
    const stitchReport = JSON.parse(fs.readFileSync(stitchReportPath, "utf8"));
    if (
      !stitchReport.ok ||
      stitchReport.stitchMode !== "lossless-concat" ||
      stitchReport.seams?.[0]?.transition !== "handoff" ||
      stitchReport.durationDeltaSec > 0.05 ||
      !stitchReport.truePeakPassed ||
      !stitchReport.durationParityPassed ||
      !stitchReport.zeroBlackFramesPassed ||
      !stitchReport.splice.passed
    ) {
      throw new Error("Default lossless handoff stitch/verification gate failed: " + JSON.stringify(stitchReport));
    }
    if (!stitchReport.proxies?.clips?.length || stitchReport.proxies.clips[0].width !== 540) {
      throw new Error("540p proxy verification failed: " + JSON.stringify(stitchReport.proxies));
    }

    // Verify stitch-scenes-kit.mjs REJECTS unapproved `--transition fade` fast
    let unapprovedFadeRejected = false;
    let unapprovedFadeMsg = "";
    try {
      runNode("stitch-scenes-kit.mjs", [
        "--manifest",
        manifestPath,
        "--transition",
        "fade",
        "--transition-sec",
        "0.4",
        "--out",
        path.join(TMP_DIR, "out", "should-fail-fade.mp4"),
      ]);
    } catch (err) {
      unapprovedFadeRejected = true;
      unapprovedFadeMsg = `${err.stdout || ""}\n${err.stderr || ""}\n${err.message || ""}`;
    }
    if (!unapprovedFadeRejected || !unapprovedFadeMsg.includes("handoffShotFrom")) {
      throw new Error("stitch-scenes-kit.mjs failed to reject unapproved fade seam: " + unapprovedFadeMsg);
    }

    // Verify optional explicitly-approved `--transition fade --transition-sec 0.4 --allow-non-handoff-seam --seam-reason ...` xfade path too
    const fadeMp4 = path.join(TMP_DIR, "out", "final-smoke-fade.mp4");
    const fadeReportPath = path.join(TMP_DIR, "stitch-fade-report.json");
    runNode("stitch-scenes-kit.mjs", [
      "--manifest",
      manifestPath,
      "--transition",
      "fade",
      "--transition-sec",
      "0.4",
      "--allow-non-handoff-seam",
      "--seam-reason",
      "Deliberate day-to-night time jump in smoke test",
      "--out",
      fadeMp4,
      "--report",
      fadeReportPath,
    ]);
    const fadeReport = JSON.parse(fs.readFileSync(fadeReportPath, "utf8"));
    if (!fadeReport.ok || fadeReport.stitchMode !== "xfade" || fadeReport.seams?.[0]?.transition !== "fade") {
      throw new Error("Optional --transition fade xfade check failed: " + JSON.stringify(fadeReport));
    }

    summary = {
      ok: true,
      totalElapsedSec: +((Date.now() - t0) / 1000).toFixed(2),
      negativeDiagnosticSelfCheck: negCheck,
      smoothShotGlideVerified: true,
      cameraHandoffContinuityVerified: true,
      autoTextureAspectLockVerified: true,
      fullBodySubtitleClearanceVerified: true,
      studioLightingV6Verified: true,
      mountOnFloorVerified: true,
      evalPropTransitionVerified: true,
      dioramaCraftBuildersVerified: true,
      buildCaptionsFromTimingsVerified: true,
      mountOnWallVerified: true,
      mixWavSampleRateHz: mixAudioInfo.sampleRateHz,
      hardware: probeReport.hardware,
      maxParallelRendersUsed: probeReport.initialCap,
      probe: {
        allPassed: probeReport.allPassed,
        allHas3dTrue,
        allZeroHardCuts,
        totalErrors: probeReport.totalErrors,
        totalSafeAreaWarnings: probeReport.totalSafeAreaWarnings,
        totalFaceOcclusions: probeReport.totalFaceOcclusions,
        totalFocalPropOcclusions: probeReport.totalFocalPropOcclusions,
        totalPoseRepetitionFailures: probeReport.totalPoseRepetitionFailures,
        totalOcclusionBypassFailures: probeReport.totalOcclusionBypassFailures,
        totalSmallSubjectFailures: probeReport.totalSmallSubjectFailures,
        totalCaptionOverlapFailures: probeReport.totalCaptionOverlapFailures,
        totalCharacterAspectDistortions: probeReport.totalCharacterAspectDistortions,
        totalEdgeMarginViolations: probeReport.totalEdgeMarginViolations,
        totalZFightingFailures: probeReport.totalZFightingFailures,
        totalCharacterVanishes: probeReport.totalCharacterVanishes,
        totalHas3dFailures: probeReport.totalHas3dFailures,
        totalHardCutFailures: probeReport.totalHardCutFailures,
        totalLongShots: probeReport.totalLongShots,
        totalStaticShotPairs: probeReport.totalStaticShotPairs,
        totalShadowMapFailures: probeReport.totalShadowMapFailures,
        totalSeamFailures: probeReport.totalSeamFailures,
        seams: probeReport.seams,
        probeSheetPath,
        probeSheetSizeBytes,
        probeSheetTileCount: probeReport.probeSheet?.tileCount ?? 0,
        elapsedSec: probeReport.elapsedSec,
      },
      render: {
        allPassed: renderReport.allPassed,
        sceneCount: renderReport.sceneCount,
        totalZFightingFailures: renderReport.totalZFightingFailures,
        totalFaceOcclusions: renderReport.totalFaceOcclusions,
        totalFocalPropOcclusions: renderReport.totalFocalPropOcclusions,
        totalPoseRepetitionFailures: renderReport.totalPoseRepetitionFailures,
        totalOcclusionBypassFailures: renderReport.totalOcclusionBypassFailures,
        totalSmallSubjectFailures: renderReport.totalSmallSubjectFailures,
        totalCaptionOverlapFailures: renderReport.totalCaptionOverlapFailures,
        totalCharacterAspectDistortions: renderReport.totalCharacterAspectDistortions,
        totalCharacterVanishes: renderReport.totalCharacterVanishes,
        totalHas3dFailures: renderReport.totalHas3dFailures,
        totalHardCutFailures: renderReport.totalHardCutFailures,
        totalLongShots: renderReport.totalLongShots,
        totalStaticShotPairs: renderReport.totalStaticShotPairs,
        totalShadowMapFailures: renderReport.totalShadowMapFailures,
        totalSeamFailures: renderReport.totalSeamFailures,
        elapsedSec: renderReport.elapsedSec,
      },
      stitch: {
        ok: stitchReport.ok,
        stitchMode: stitchReport.stitchMode,
        seams: stitchReport.seams,
        stitchElapsedSec: stitchReport.stitchElapsedSec,
        durationSec: stitchReport.finalMedia.durationSec,
        audioDurationSec: stitchReport.audioDurationSec,
        durationDeltaSec: stitchReport.durationDeltaSec,
        durationParityPassed: stitchReport.durationParityPassed,
        zeroBlackFramesPassed: stitchReport.zeroBlackFramesPassed,
        resolution: `${stitchReport.finalMedia.width}x${stitchReport.finalMedia.height}`,
        fps: stitchReport.finalMedia.fps,
        bitrateMbps: stitchReport.finalMedia.bitrateMbps,
        audioCodec: stitchReport.finalMedia.audioCodec,
        lufs: stitchReport.loudness.lufs,
        truePeakDbtp: stitchReport.loudness.truePeakDbtp,
        truePeakPassed: stitchReport.truePeakPassed,
        splicePassed: stitchReport.splice.passed,
        contactSheetElapsedSec: stitchReport.sheet?.elapsedSec,
        proxyWidth: stitchReport.proxies?.clips?.[0]?.width,
        proxyHeight: stitchReport.proxies?.clips?.[0]?.height,
        unapprovedFadeRejected,
        optionalFadeXfadeVerified: fadeReport.ok && fadeReport.stitchMode === "xfade",
      },
    };
  } finally {
    if (!KEEP_TMP) {
      if (fs.existsSync(tmpNodeModules)) {
        try { fs.unlinkSync(tmpNodeModules); } catch { /* ignore */ }
      }
      if (fs.existsSync(TMP_DIR)) {
        fs.rmSync(TMP_DIR, { recursive: true, force: true });
      }
    }
  }

  const cleanedUp = KEEP_TMP ? false : !fs.existsSync(TMP_DIR);
  if (!KEEP_TMP && !cleanedUp) {
    throw new Error("Failed to clean up temporary directory: " + TMP_DIR);
  }
  if (summary) {
    summary.cleanupVerified = cleanedUp;
    console.log("\n=== SMOKE TEST PASSED (100%) ===");
    console.log(JSON.stringify(summary, null, 2));
  }
}

try {
  main();
} catch (err) {
  console.error("\n=== SMOKE TEST FAILED ===");
  console.error(err.stack || err.message || err);
  process.exit(1);
}
