# 3D Diorama Rendering Kit (`nlc-3d-diorama-kit` v6.4.1)

100% brand-neutral native `raea` + Three.js (`@react-three/fiber`) 3D Pop-Up Stage rendering engine, procedural music & studio audio pipeline, hardware-capped parallel render queue, seamless camera-handoff stitcher, and mechanical QA toolkit.

This repository holds **only the runnable starter kit and rendering engine**. Filmmaking craft, story structure, directing, art, motion, and critique guidance live in the companion **3D Pop-Up Stage Explainer Playbook** (`playbook-video-tactile-popup-3d`). Brand skins (characters, custom props, fonts, color themes, voice IDs) live strictly in each owner's own Video Setup Pack.

---

## Prerequisites

- **Node.js** `>= 18`
- **FFmpeg** & **FFprobe** on `PATH` (for audio mixing, pitch verification, contact sheets, and scene stitching)
- **`raea`** CLI on `PATH` (native GPU `<StageThree>` renderer for `.tsx` scenes and texture rasterization)
- Optional: `ELEVENLABS_API_KEY` environment variable (only when running Stage 5 locked-script voiceover via `narrate-verify-kit.mjs`)

---

## Install (Pinned Release)

Clone the exact release tag onto your rendering machine and install Three.js / R3F dependencies:

```bash
git clone --branch v6.4.1 --depth 1 https://github.com/getnlc/nlc-3d-diorama-kit.git kit-3d
cd kit-3d
npm install
```

### Scaffold Your Local Asset Folder (1 Command, Non-Destructive)

Create an organized brand-owned asset workspace anywhere on your rendering machine (safe to re-run — never overwrites existing files):

```bash
npm run init-assets -- /path/to/my-brand-assets
```

This creates:
- `characters/` (with starter `CATALOG.md` template)
- `props/`
- `renders/`
- `work/`
- `brand-theme.json` (copied from `brand-theme.example.json` if not already present)

### Update an Existing Clone

```bash
cd kit-3d
git fetch --tags
git checkout v6.4.1
npm install
```

---

## What's Inside

| File | Purpose |
|---|---|
| `stage3d-lib.tsx` | Pure reusable 3D Pop-Up Stage library (**never** calls `registerRoot()`): `StageThree`, `evalShotCamera`, `handoffShotFrom`, `validateCameraSeamHandoff`, `setupStageLighting`, `mountOnFloor`, `mountOnWall`, `CutoutRig` (auto native pixel aspect lock), `CaptionOverlay` (`bottom: 420px`), `buildCaptionsFromTimings`, procedural textures, diorama builders, and live mechanical/directing diagnostics. |
| `stage3d-raea.tsx` | Standalone brand-neutral native `raea` demo composition (`registerRoot()`). |
| `assets-raster.tsx` | Native `raea` `1024×1024` transparent PNG texture rasterizer (`raea render assets-raster.tsx --alpha -o media/tex/`). |
| `brand-theme.example.json` | Brand-neutral theme schema (`palette`, `typography`, `lighting`, `moodPalettes`, `cast`, `voice`, `music`, `cta`). Copy and customize in your own Setup Pack (or auto-scaffold via `npm run init-assets`). |
| `init-assets.mjs` | Non-destructive 1-command Local Asset Folder scaffolder (`npm run init-assets -- <target-dir>`): creates `characters/` (with starter `CATALOG.md`), `props/`, `renders/`, `work/`, and copies `brand-theme.example.json` -> `brand-theme.json` without overwriting existing files. |
| `narrate-verify-kit.mjs` | ElevenLabs TTS generator with API-verified model selection, word timestamps, objective F0 Hz pitch-fidelity verification, and a **hard Paid-TTS Circuit Breaker** (blocks Stage 3 scratch/draft renders, blocks duplicate script re-renders, and caps paid renders per folder unless `--owner-approved-rerender` is explicitly passed). |
| `compose-music-kit.mjs` | 4/4 bar-locked procedural music engine (`acoustic-strings`, `modern-tech`, `hybrid-drive`). |
| `mix-studio-kit.mjs` | Zero-pump Mid-Side studio audio mixer with two-pass linear `loudnorm`, `15 ms` SOF/EOF micro-fades, `48000 Hz` scratch WAV output, and `-1.8 dBTP` pre-AAC headroom ceiling. |
| `render-queue-kit.mjs` | Hardware-capped parallel probe & render runner (`--mode probe|render`) with automatic VRAM/RAM throttling, single-pass batched `probe-sheet.png` compositing, and hard mechanical/directing gates (hard cuts, long shots, static pairs, shadow map cap, seam handoffs, z-fighting, face/focal-prop occlusion, aspect integrity, caption-band overlap, and cross-scene shot-scale/cast-lineup variety). |
| `stitch-scenes-kit.mjs` | Lossless `0ms` camera-handoff scene concat (`transition: "handoff"`) + intentional Act-shift dissolves, continuous Stage 5 audio mux (AAC 192k, `48000 Hz`, `+faststart`), seam MAE/PSNR check, dialogue-to-music SNR check, audio edge-chop check, contact sheet (`--sheet-out`), and `540p` QC proxies (`--proxies-dir`). |
| `generate-kit-catalog.mjs` | Regenerates compact machine-readable `kit-catalog.json` indexing `stage3d-lib.tsx` exports, `SYMPTOM-FIX.md`, and optionally your owner skin's `--catalog <path/to/CATALOG.md>`. |
| `kit-catalog.json` | Pre-generated machine-readable index of `stage3d-lib.tsx` exports and symptom-fix entries. |
| `SYMPTOM-FIX.md` | Quick-reference table mapping mechanical/probe failures to exact fixes. |
| `test-video-stack-upgrades.mjs` | Standalone automated verification suite for linear audio mixing, edge-chop & SNR checks, seam frame diffs, and catalog generation (`npm run test:upgrades`). |
| `smoke-test-kit.mjs` | Full multi-scene native `raea` smoke test suite (run when modifying shared rendering/audio code in this kit: `npm run smoke-test`). |

---

## Quick Verification After Cloning

```bash
# Verify Node syntax & standalone audio/seam/catalog unit tests (requires ffmpeg):
npm run test:upgrades

# Optional: inspect or regenerate stage3d-lib.tsx export index:
npm run catalog

# Optional: run full multi-scene native raea smoke test (requires raea + ffmpeg):
npm run smoke-test
```

---

## Release Highlights (`v6.4.1`)

- **1-Command Local Asset Folder Scaffolder (`init-assets.mjs` / `npm run init-assets -- <target-dir>`):** Non-destructively initializes `characters/` (with starter `CATALOG.md`), `props/`, `renders/`, `work/`, and `brand-theme.json` on any user's machine without ever overwriting existing user files.
- **Paid-TTS Circuit Breaker (`narrate-verify-kit.mjs`):** Blocks scratch/draft Stage 3 paid TTS calls, prevents duplicate paid renders of an identical script hash via `.elevenlabs-paid-ledger.json`, and caps paid renders per output folder at `2` unless `--owner-approved-rerender` is explicitly supplied.
- **Automatic Cutout Aspect-Ratio Lock (`stage3d-lib.tsx` + `render-queue-kit.mjs`):** `CutoutRig` auto-locks to native texture pixel aspect ratio (`±2%` verified by `checkCharacterAspectIntegrity`).
- **Full-Body Subtitle Clearance (`checkCaptionBandOverlap`):** Protects full character bodies above the reserved `bottom: 420px` caption band on wide/medium/establishing shots while honoring `framing: "close-up"` / `allowBottomCrop: true`.
- **Discrete 3D Diorama Acts & Cross-Scene Directing Guards (`v6.3`+):** Native planned Act-shift dissolves (`actShift: true` / distinct `act` IDs), close-up offscreen freedom, `flat-camera-distance` & `glued-cast-lineup` guards, and two-pass linear `loudnorm` + `15 ms` micro-fade mastering.
