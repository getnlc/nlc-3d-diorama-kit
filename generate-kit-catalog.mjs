/**
 * generate-kit-catalog.mjs — Compact Machine-Readable Kit & Asset Index Generator
 *
 * Indexes:
 *   1. Every exported function, const, class, interface, type, and enum in `stage3d-lib.tsx`
 *      with exact line number and compact signature so scene builders never guess API signatures.
 *   2. Optionally, every asset section in an owner skin's `CATALOG.md` (character poses, SVG props,
 *      3D models & builders, shared helper kits, custom story props + `set` controls, 3D environments
 *      with `cameraAnchors` & `actorSlots`, reusable camera moves, thumbnails, contact sheets,
 *      and printed face textures).
 *   3. Every symptom-to-fix row in `SYMPTOM-FIX.md`.
 *
 * Usage:
 *   node generate-kit-catalog.mjs
 *        [--lib ./stage3d-lib.tsx]
 *        [--catalog /path/to/your-skin/CATALOG.md]
 *        [--symptom ./SYMPTOM-FIX.md]
 *        [--out ./kit-catalog.json]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function getArg(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--")
    ? process.argv[i + 1]
    : fallback;
}

function cleanInlineCode(text) {
  return String(text || "").replace(/`/g, "").trim();
}

function extractBackticks(text) {
  return [...String(text || "").matchAll(/`([^`]+)`/g)].map((m) => m[1].trim());
}

export function parseStage3dExports(tsxPath) {
  const raw = fs.readFileSync(tsxPath, "utf8");
  const lines = raw.split(/\r?\n/);
  const exportsList = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(/^export\s+(async\s+)?(function|const|let|class|interface|type|enum)\s+([A-Za-z0-9_$]+)(.*)$/);
    if (!m) continue;
    const isAsync = Boolean(m[1]);
    const kind = m[2];
    const name = m[3];
    const rest = (m[4] || "").trim();

    let signature = "";
    if (kind === "function") {
      let buf = line.trim();
      let j = i;
      while (!buf.includes("{") && j + 1 < lines.length && j - i < 8) {
        j++;
        buf += " " + lines[j].trim();
      }
      const braceIdx = buf.indexOf("{");
      signature = (braceIdx >= 0 ? buf.slice(0, braceIdx) : buf)
        .replace(/^export\s+/, "")
        .replace(/\s+/g, " ")
        .trim();
    } else if (kind === "interface" || kind === "type") {
      let buf = line.trim();
      let j = i;
      let depth = (buf.match(/\{/g) || []).length - (buf.match(/\}/g) || []).length;
      while (depth > 0 && j + 1 < lines.length && j - i < 12) {
        j++;
        const nextLine = lines[j].trim();
        buf += " " + nextLine;
        depth += (nextLine.match(/\{/g) || []).length - (nextLine.match(/\}/g) || []).length;
      }
      signature = buf
        .replace(/^export\s+/, "")
        .replace(/\s+/g, " ")
        .trim();
      if (signature.length > 260) {
        signature = signature.slice(0, 257) + "...";
      }
    } else if (kind === "const" || kind === "let") {
      let sig = `${kind} ${name}`;
      if (rest.startsWith(":")) {
        const eqIdx = rest.indexOf("=");
        sig += eqIdx >= 0 ? rest.slice(0, eqIdx).trim() : rest.slice(0, 120).trim();
      } else if (rest.startsWith("=")) {
        const rhs = rest.slice(1).trim();
        if (rhs.startsWith("{")) {
          const keys = [...rhs.matchAll(/([A-Za-z0-9_$]+)\s*:/g)].map((k) => k[1]);
          sig += keys.length ? ` = { ${keys.slice(0, 14).join(", ")}${keys.length > 14 ? ", ..." : ""} }` : " = {...}";
        } else {
          sig += " = " + (rhs.length > 100 ? rhs.slice(0, 97) + "..." : rhs);
        }
      }
      signature = sig;
    } else {
      signature = `${isAsync ? "async " : ""}${kind} ${name} ${rest.slice(0, 100)}`.trim();
    }

    exportsList.push({
      name,
      kind,
      line: i + 1,
      signature,
    });
  }

  return {
    sourceFile: path.basename(tsxPath),
    lineCount: lines.length,
    exportCount: exportsList.length,
    functions: exportsList.filter((e) => e.kind === "function"),
    consts: exportsList.filter((e) => e.kind === "const" || e.kind === "let"),
    types: exportsList.filter((e) => e.kind === "interface" || e.kind === "type" || e.kind === "enum" || e.kind === "class"),
  };
}

function parseMarkdownTableRows(sectionLines) {
  const rows = [];
  let headers = null;
  for (const line of sectionLines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) {
      if (headers && rows.length) break;
      continue;
    }
    const cells = trimmed
      .slice(1, -1)
      .split("|")
      .map((c) => c.trim());
    if (!headers) {
      headers = cells;
      continue;
    }
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
    rows.push(cells);
  }
  return rows;
}

export function parseCatalogMd(catalogPath) {
  const raw = fs.readFileSync(catalogPath, "utf8");
  const lines = raw.split(/\r?\n/);

  const sections = {};
  let currentKey = "intro";
  sections[currentKey] = [];
  for (const line of lines) {
    const hm = line.match(/^#{2,3}\s+(.+)$/);
    if (hm) {
      currentKey = hm[1].trim();
      sections[currentKey] = [];
    } else {
      sections[currentKey].push(line);
    }
  }

  const findSec = (prefix) => {
    const key = Object.keys(sections).find((k) => k.startsWith(prefix));
    return key ? sections[key] : [];
  };

  // 1. Poses by character
  const posesSvg = {};
  for (const ln of findSec("1. Canonical Character Poses")) {
    const m = ln.match(/^\s*-\s+\*\*([A-Za-z0-9_ ]+)\s*\(\d+\):\*\*\s*(.+)$/);
    if (m) {
      posesSvg[m[1].trim().toLowerCase()] = extractBackticks(m[2]);
    }
  }

  // 2. Story & Business Cutout Props
  const propsSvg = [];
  for (const ln of findSec("2. Story & Business Cutout Props")) {
    if (ln.trim().startsWith("`prop")) {
      propsSvg.push(...extractBackticks(ln));
    }
  }

  // 3A. Core 3D Models
  const coreModels = parseMarkdownTableRows(findSec("3A.")).map((c) => {
    const extras = cleanInlineCode(c[3]);
    return {
      module: cleanInlineCode(c[0]),
      builder: cleanInlineCode(c[1]),
      meshes: parseInt(c[2], 10) || 0,
      ...(extras && extras !== "—" && extras !== "-" ? { extraExports: extractBackticks(c[3]) } : {}),
    };
  });

  // 3B. Shared Helper Kits
  const sharedKits = [];
  for (const ln of findSec("3B.")) {
    const m = ln.match(/^\s*-\s+`([^`]+)`[^—-]+(?:—|-)\s*(.+)$/);
    if (m) sharedKits.push({ module: m[1].trim(), note: m[2].trim() });
  }

  // Helper to parse `set`: controls from notes
  const parseStoryPropRows = (rows) =>
    rows.map((c) => {
      const notes = c[4] || "";
      const setMatch = notes.match(/\(`set`:\s*([^)]+)\)/);
      return {
        module: cleanInlineCode(c[0]),
        builder: cleanInlineCode(c[1]),
        meshes: parseInt(c[2], 10) || 0,
        size: cleanInlineCode(c[3]),
        ...(setMatch ? { setControls: setMatch[1].split(",").map((s) => s.trim()) } : {}),
        notes: notes.replace(/\(`set`:[^)]+\)/g, "").replace(/\s+/g, " ").trim(),
      };
    });

  const storySetC = parseStoryPropRows(parseMarkdownTableRows(findSec("3C.")));
  const storySetD = parseStoryPropRows(parseMarkdownTableRows(findSec("3D.")));

  // 4. Environments
  const environments3d = parseMarkdownTableRows(findSec("4. Pre-Dressed 3D Environments")).map((c) => {
    const anchors = cleanInlineCode(c[3])
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const slots = cleanInlineCode(c[4])
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const rawNotes = c[5] || "";
    const expMatch = rawNotes.match(/Exports:\s*(.+)$/);
    const extraExports = expMatch ? extractBackticks(expMatch[1]) : [];
    const notes = rawNotes.replace(/·?\s*Exports:.*$/, "").trim();
    return {
      module: cleanInlineCode(c[0]),
      builder: cleanInlineCode(c[1]),
      meshes: parseInt(c[2], 10) || 0,
      cameraAnchors: anchors,
      actorSlots: slots,
      ...(extraExports.length ? { extraExports } : {}),
      ...(notes && notes !== "—" && notes !== "-" ? { notes } : {}),
    };
  });

  // 5. Camera Moves
  const cameraMoves = parseMarkdownTableRows(findSec("5. Reusable 3D Camera Moves")).map((c) => ({
    move: cleanInlineCode(c[0]),
    description: c[1].trim(),
  }));

  // 6-8. Summary counts for thumbnails, contact sheets, prints
  const thumbnails = {};
  for (const ln of findSec("6. Canonical Thumbnails")) {
    const m = ln.match(/^\s*-\s+\*\*`([^`]+)`[^*]*\*\*\s*(.+)$/);
    if (m) thumbnails[m[1].trim()] = extractBackticks(m[2]);
  }

  const contactSheets = [];
  for (const ln of findSec("7. Contact Sheets")) {
    const m = ln.match(/`([^`]+\.(?:png|jpg))`/g);
    if (m) {
      for (const tok of m) contactSheets.push(tok.replace(/`/g, ""));
    }
  }

  const printsSummary = findSec("8. Printed Face Textures")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("---"))
    .slice(0, 6);

  const poseCount = Object.values(posesSvg).reduce((acc, arr) => acc + arr.length, 0);
  const relSource = `${path.basename(path.dirname(catalogPath))}/${path.basename(catalogPath)}`;

  return {
    sourceFile: relSource,
    counts: {
      posesSvg: poseCount,
      propsSvg: propsSvg.length,
      coreModels3d: coreModels.length,
      sharedKits: sharedKits.length,
      storySetCModels3d: storySetC.length,
      storySetDModels3d: storySetD.length,
      totalModels3d: coreModels.length + storySetC.length + storySetD.length,
      environments3d: environments3d.length,
      cameraMoves: cameraMoves.length,
      contactSheets: contactSheets.length,
    },
    raeaImportRule:
      "Use .js (not .mjs) inside raea. Call build<Name>(THREE) -> THREE.Group resting on y=0, front facing +z. For custom skin prop kits that accept a picture resolver pass { picture: (n) => staticFile('tex/' + n + '.png') } and drive articulated parts via group.userData.set({...}).",
    posesSvg,
    propsSvg,
    models3d: {
      sharedKits,
      core: coreModels,
      storySetC,
      storySetD,
    },
    environments3d,
    cameraMoves,
    thumbnails,
    contactSheets: [...new Set(contactSheets)],
    printsSummary,
  };
}

export function generateKitCatalog(opts = {}) {
  const libPath = path.resolve(opts.libPath || path.join(__dirname, "stage3d-lib.tsx"));
  const catalogPath = opts.catalogPath ? path.resolve(opts.catalogPath) : "";
  const symptomPath = path.resolve(opts.symptomPath || path.join(__dirname, "SYMPTOM-FIX.md"));
  const outPath = path.resolve(opts.outPath || path.join(__dirname, "kit-catalog.json"));

  if (!fs.existsSync(libPath)) throw new Error("Missing stage3d-lib.tsx: " + libPath);
  if (catalogPath && !fs.existsSync(catalogPath)) {
    throw new Error("Missing CATALOG.md: " + catalogPath);
  }

  const stage3dLib = parseStage3dExports(libPath);
  const assets = catalogPath ? parseCatalogMd(catalogPath) : null;
  const symptomFixes = fs.existsSync(symptomPath)
    ? parseMarkdownTableRows(fs.readFileSync(symptomPath, "utf8").split(/\r?\n/)).map((c) => ({
        symptom: c[0],
        fix: c[1],
      }))
    : [];

  const payload = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    generator: "generate-kit-catalog.mjs",
    stage3dLib,
    assets,
    symptomFixes,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  return { outPath, payload };
}

function main() {
  const libPath = getArg("lib", path.join(__dirname, "stage3d-lib.tsx"));
  const catalogPath = getArg("catalog", "");
  const symptomPath = getArg("symptom", path.join(__dirname, "SYMPTOM-FIX.md"));
  const outPath = getArg("out", path.join(__dirname, "kit-catalog.json"));

  const { outPath: written, payload } = generateKitCatalog({ libPath, catalogPath, symptomPath, outPath });
  const bytes = fs.statSync(written).size;
  console.log(
    JSON.stringify(
      {
        ok: true,
        outPath: written,
        sizeBytes: bytes,
        stage3dExports: payload.stage3dLib.exportCount,
        functions: payload.stage3dLib.functions.length,
        consts: payload.stage3dLib.consts.length,
        types: payload.stage3dLib.types.length,
        assetCounts: payload.assets ? payload.assets.counts : null,
      },
      null,
      2
    )
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  main();
}
