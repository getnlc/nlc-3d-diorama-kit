/**
 * init-assets.mjs — Brand-Neutral 1-Command Local Asset Folder Scaffolder
 *
 * Scaffolds a clean, self-contained Local Asset Folder on any rendering machine
 * in under 1 second. Strictly non-destructive: NEVER overwrites existing files.
 *
 * Structure created:
 *   <target-dir>/
 *     characters/
 *       CATALOG.md       (starter character & asset catalog template)
 *     props/             (custom 3D/SVG story props)
 *     renders/           (rendered scenes, contact sheets, and final MP4s)
 *     work/              (per-video working scenes & world-set.tsx)
 *     brand-theme.json   (copied from brand-theme.example.json if absent)
 *
 * Usage:
 *   node init-assets.mjs <target-dir>
 *   npm run init-assets -- <target-dir>
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const STARTER_CATALOG_MD = `# Brand Character & Asset Catalog

Replace these placeholder rows as you build your own brand skin. Keep every character, prop, and environment 100% owned by your brand (never copy another creator's characters or voice).

Run \`node /path/to/kit-3d/generate-kit-catalog.mjs --catalog ./CATALOG.md --out ./kit-catalog.json\` after adding new assets to regenerate your machine-readable index.

## 1. Canonical Character Poses

List transparent PNG/SVG character poses (keep consistent native pixel aspect ratios; \`CutoutRig\` auto-locks to native texture dimensions):

- **Host (3):** \`hostIdle\`, \`hostPointing\`, \`hostCelebrating\`

## 2. Story & Business Cutout Props

\`propChecklist\`, \`propReceiptCard\`, \`propAlertBadge\`

## 3A. Core 3D Models

| Module | Builder | Meshes | Extra Exports |
|---|---|---|---|
| \`modelExampleDesk\` | \`buildExampleDesk(THREE)\` | 12 | — |

## 4. Pre-Dressed 3D Environments

| Module | Builder | Meshes | Camera Anchors | Actor Slots | Notes |
|---|---|---|---|---|---|
| \`envExampleStudio\` | \`buildEnvExampleStudio(THREE)\` | 36 | \`wide, medium, close\` | \`center, left, right\` | Replace with your own brand sets |

## 5. Reusable 3D Camera Moves

| Move | Description |
|---|---|
| \`pushIn\` | Smooth glide toward focal subject on key line |
| \`pullBackReveal\` | Pull back to reveal full tabletop context |
`;

function parseTargetDir(argv) {
  const args = argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    return { help: true, targetDir: "" };
  }
  const dirFlagIdx = args.indexOf("--dir");
  if (dirFlagIdx >= 0 && args[dirFlagIdx + 1] && !args[dirFlagIdx + 1].startsWith("-")) {
    return { help: false, targetDir: args[dirFlagIdx + 1] };
  }
  const positional = args.find((a) => a && !a.startsWith("-"));
  return { help: false, targetDir: positional || "" };
}

export function initAssetsFolder(targetDir, opts = {}) {
  if (!targetDir || !String(targetDir).trim()) {
    throw new Error("Missing <target-dir>. Usage: npm run init-assets -- <target-dir>");
  }
  const resolvedRoot = path.resolve(targetDir);
  const exampleThemePath = path.resolve(
    opts.exampleThemePath || path.join(__dirname, "brand-theme.example.json")
  );
  if (!fs.existsSync(exampleThemePath)) {
    throw new Error(`Missing brand-theme.example.json at ${exampleThemePath}`);
  }

  const dirs = ["characters", "props", "renders", "work"];
  const createdDirs = [];
  const existingDirs = [];

  if (!fs.existsSync(resolvedRoot)) {
    fs.mkdirSync(resolvedRoot, { recursive: true });
    createdDirs.push(".");
  } else {
    existingDirs.push(".");
  }

  for (const rel of dirs) {
    const full = path.join(resolvedRoot, rel);
    if (!fs.existsSync(full)) {
      fs.mkdirSync(full, { recursive: true });
      createdDirs.push(rel);
    } else {
      existingDirs.push(rel);
    }
  }

  const createdFiles = [];
  const skippedFiles = [];

  const catalogPath = path.join(resolvedRoot, "characters", "CATALOG.md");
  if (!fs.existsSync(catalogPath)) {
    fs.writeFileSync(catalogPath, STARTER_CATALOG_MD, "utf8");
    createdFiles.push("characters/CATALOG.md");
  } else {
    skippedFiles.push("characters/CATALOG.md");
  }

  const themeDestPath = path.join(resolvedRoot, "brand-theme.json");
  if (!fs.existsSync(themeDestPath)) {
    fs.copyFileSync(exampleThemePath, themeDestPath);
    createdFiles.push("brand-theme.json");
  } else {
    skippedFiles.push("brand-theme.json");
  }

  return {
    ok: true,
    targetDir: resolvedRoot,
    createdDirs,
    existingDirs,
    createdFiles,
    skippedFiles,
  };
}

function main() {
  const { help, targetDir } = parseTargetDir(process.argv);
  if (help || !targetDir) {
    console.log(
      [
        "init-assets.mjs — Brand-Neutral Local Asset Folder Scaffolder",
        "",
        "Usage:",
        "  npm run init-assets -- <target-dir>",
        "  node init-assets.mjs <target-dir>",
        "",
        "Creates (non-destructively; never overwrites existing files):",
        "  <target-dir>/characters/CATALOG.md",
        "  <target-dir>/props/",
        "  <target-dir>/renders/",
        "  <target-dir>/work/",
        "  <target-dir>/brand-theme.json",
      ].join("\n")
    );
    process.exit(help ? 0 : 1);
  }

  const result = initAssetsFolder(targetDir);
  console.log(JSON.stringify(result, null, 2));
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  main();
}
