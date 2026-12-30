import type { ReactNode } from "react";
import { AbsoluteFill, Composition, Img, registerRoot, useCurrentFrame } from "raea";
import defaultTheme from "./brand-theme.example.json";

/* ============================================================================
   BRAND-NEUTRAL NATIVE RAEA TEXTURE RASTERIZER (Playbook Starter Kit)
   Run once (or whenever new cast cutouts / 3D prop cards are added):
     raea render assets-raster.tsx --alpha -o media/tex/
   Produces crisp 1024x1024 transparent PNGs:
     media/tex/frame-00000.png .. frame-00007.png

   RAEA / R3F GUARDRAIL #3:
   Every non-square SVG MUST include `preserveAspectRatio="none"` so the vector
   fills the full 1024x1024 UV square without letterboxing; the 3D PlaneGeometry
   mesh then restores the exact physical aspect ratio via `scale.set(H * aspect, H, 1)`.
   ============================================================================ */

const P = defaultTheme.palette;
const FONT_FAMILY = defaultTheme.typography.fontFamily || "system-ui, -apple-system, 'Segoe UI', sans-serif";

export function svgDataUrl(svgInner: string, viewBox: [number, number, number, number]): string {
  const [x, y, w, h] = viewBox;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" preserveAspectRatio="none" viewBox="${x} ${y} ${w} ${h}">${svgInner}</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

export function ScaledCard({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  return (
    <div style={{
      width: w,
      height: h,
      position: "relative",
      overflow: "hidden",
      transform: `scale(${1024 / w}, ${1024 / h})`,
      transformOrigin: "0 0",
      fontFamily: FONT_FAMILY,
    }}>
      {children}
    </div>
  );
}

function MonitorCard({ alert }: { alert: boolean }) {
  const accent = alert ? P.accentProblem : P.accentResolved;
  const bg = alert ? "#fff3ec" : "#f4f7ff";
  return (
    <ScaledCard w={360} h={240}>
      <div style={{ width: 360, height: 240, background: bg, position: "relative" }}>
        <div style={{ width: 360, height: 40, background: accent, display: "flex", alignItems: "center", gap: 8, paddingLeft: 18 }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{ width: 12, height: 12, borderRadius: 6, background: P.surface }} />
          ))}
        </div>
        {alert ? (
          <>
            <div style={{ position: "absolute", left: 136, top: 86, width: 30, height: 96, borderRadius: 8, background: accent }} />
            <div style={{ position: "absolute", left: 194, top: 86, width: 30, height: 96, borderRadius: 8, background: accent }} />
          </>
        ) : (
          <>
            <div style={{ position: "absolute", left: 28, top: 68, width: 175, height: 22, borderRadius: 6, background: P.ink }} />
            <div style={{ position: "absolute", left: 28, top: 110, width: 290, height: 16, borderRadius: 6, background: "rgba(20,29,51,0.30)" }} />
            <div style={{ position: "absolute", left: 28, top: 144, width: 235, height: 16, borderRadius: 6, background: "rgba(20,29,51,0.30)" }} />
            <div style={{ position: "absolute", left: 28, top: 184, width: 150, height: 20, borderRadius: 10, background: accent }} />
          </>
        )}
      </div>
    </ScaledCard>
  );
}

function SignResolved() {
  const checkSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><circle cx="64" cy="64" r="64" fill="${P.accentResolved}"/><path d="M34 68 L56 90 L98 42" stroke="#ffffff" stroke-width="18" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return (
    <ScaledCard w={512} h={260}>
      <div style={{ width: 512, height: 260, padding: 8, background: P.ink, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 496, height: 244, borderRadius: 30, background: P.surface, border: `14px solid ${P.ink}`, position: "relative", display: "flex", alignItems: "center" }}>
          <Img src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(checkSvg)} style={{ position: "absolute", left: 26, top: 44, width: 128, height: 128 }} />
          <div style={{ position: "absolute", left: 174, fontSize: 78, fontWeight: 800, color: P.ink, lineHeight: 1 }}>READY</div>
        </div>
      </div>
    </ScaledCard>
  );
}

function SignProblem() {
  return (
    <ScaledCard w={512} h={260}>
      <div style={{ width: 512, height: 260, padding: 8, background: P.ink, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 496, height: 244, borderRadius: 30, background: P.accentProblem, border: `14px solid ${P.ink}`, position: "relative", display: "flex", alignItems: "center" }}>
          <div style={{ position: "absolute", left: 24, top: 46, width: 124, height: 124, borderRadius: 62, background: P.surface, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10 }}>
            <div style={{ width: 20, height: 50, borderRadius: 8, background: P.accentProblem }} />
            <div style={{ width: 22, height: 22, borderRadius: 11, background: P.accentProblem }} />
          </div>
          <div style={{ position: "absolute", left: 174, fontSize: 74, fontWeight: 800, color: "#ffffff", lineHeight: 1 }}>ALERT</div>
        </div>
      </div>
    </ScaledCard>
  );
}

function DocumentCard() {
  return (
    <ScaledCard w={256} h={340}>
      <div style={{ width: 256, height: 340, background: P.surface, border: `10px solid ${P.ink}`, position: "relative" }}>
        <div style={{ width: "100%", height: 42, background: P.highlight }} />
        {[0, 1, 2, 3].map(i => (
          <div key={i} style={{
            position: "absolute", left: 18, top: 72 + i * 52,
            width: 220 - (i % 2) * 32, height: 18, borderRadius: 6,
            background: "rgba(20,29,51,0.42)",
          }} />
        ))}
      </div>
    </ScaledCard>
  );
}

function EnvelopeCard() {
  const inner = `<rect width="360" height="240" fill="${P.surface}"/><rect x="6" y="6" width="348" height="228" fill="none" stroke="${P.ink}" stroke-width="12"/><path d="M12 12 L180 134 L348 12" fill="none" stroke="${P.ink}" stroke-width="12" stroke-linejoin="round"/><path d="M12 228 L137 115 M348 228 L223 115" stroke="rgba(20,29,51,0.28)" stroke-width="6"/><circle cx="180" cy="132" r="34" fill="${P.accentResolved}" stroke="${P.surface}" stroke-width="6"/>`;
  return <Img src={svgDataUrl(inner, [0, 0, 360, 240])} style={{ width: 1024, height: 1024 }} />;
}

function SkyWindowCard() {
  const inner = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${P.skyTop}"/><stop offset="100%" stop-color="${P.skyBottom}"/></linearGradient></defs><rect width="256" height="256" fill="url(#g)"/><g fill="#ffffff" opacity="0.9"><circle cx="96" cy="128" r="36"/><circle cx="144" cy="118" r="46"/><circle cx="192" cy="132" r="32"/></g>`;
  return <Img src={svgDataUrl(inner, [0, 0, 256, 256])} style={{ width: 1024, height: 1024 }} />;
}

function GenericStandeeCutout() {
  // Brand-neutral abstract geometric token demonstrating non-square SVG with preserveAspectRatio="none"
  const inner = `
    <defs>
      <filter id="rim" x="-14%" y="-14%" width="128%" height="128%">
        <feMorphology in="SourceAlpha" operator="dilate" radius="10" result="d"/>
        <feFlood flood-color="${P.surface}"/>
        <feComposite in2="d" operator="in" result="o"/>
        <feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <g filter="url(#rim)">
      <path d="M70 430 L110 210 L210 210 L250 430 Z" fill="${P.accentResolved}" stroke="${P.ink}" stroke-width="10" stroke-linejoin="round"/>
      <circle cx="160" cy="130" r="64" fill="${P.highlight}" stroke="${P.ink}" stroke-width="10"/>
      <circle cx="138" cy="124" r="10" fill="${P.ink}"/>
      <circle cx="182" cy="124" r="10" fill="${P.ink}"/>
      <path d="M138 156 Q160 172 182 156" stroke="${P.ink}" stroke-width="8" fill="none" stroke-linecap="round"/>
    </g>`;
  return <Img src={svgDataUrl(inner, [20, 30, 280, 440])} style={{ width: 1024, height: 1024 }} />;
}

function AssetFrame() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: "transparent" }}>
      {f === 0 && <MonitorCard alert={false} />}
      {f === 1 && <MonitorCard alert={true} />}
      {f === 2 && <SignResolved />}
      {f === 3 && <SignProblem />}
      {f === 4 && <DocumentCard />}
      {f === 5 && <EnvelopeCard />}
      {f === 6 && <SkyWindowCard />}
      {f === 7 && <GenericStandeeCutout />}
    </AbsoluteFill>
  );
}

registerRoot(() => (
  <Composition id="assets" component={AssetFrame} width={1024} height={1024} fps={1} durationInFrames={8} />
));