import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, Composition, Mix, Sequence, registerRoot, staticFile } from "raea";
import {
  BrandTheme,
  CamKey,
  CaptionItem,
  CaptionOverlay,
  CutoutRig,
  DEFAULT_MIX_CEILING,
  SceneConfig,
  StageMath,
  StageThree,
  applyTopDrop,
  applyWingGlide,
  buildFontCss,
  createCompositeProp,
  evalCameraSpline,
  makeCottonPaperTexture,
  makeFoldPivot,
  makeSkinMaterial,
  mergeTheme,
  mountOnFloor,
  resolveMoodPalette,
  setFoldState,
  setupStageLighting,
} from "./stage3d-lib";

/* ============================================================================
   BRAND-NEUTRAL NATIVE RAEA 3D POP-UP STAGE ENTRY COMPOSITION (`stage3d-raea.tsx`)
   Thin composition + `registerRoot()` entry point.
   All reusable helpers live in `./stage3d-lib.tsx` so per-scene `.tsx` files can
   import cleanly without triggering `registerRoot was already called`.
   ============================================================================ */

const DEFAULT_CAMERA_KEYS: CamKey[] = [
  { t: 0.0, eye: [-1.15, 2.02, 5.70], tgt: [-0.08, 0.58, -0.05], fov: 38.5 },
  { t: 1.8, eye: [0.15, 1.78, 5.30], tgt: [0.05, 0.62, -0.05], fov: 37.5 },
  { t: 3.4, eye: [1.05, 1.72, 5.15], tgt: [0.08, 0.64, -0.05], fov: 37.0 },
  { t: 5.0, eye: [0.35, 1.95, 5.55], tgt: [0.0, 0.60, -0.05], fov: 38.0 },
];

const DEFAULT_CAPTIONS: CaptionItem[] = [
  { t0: 0.15, t1: 1.75, text: "Real 3D pop-up stage." },
  { t0: 1.85, t1: 3.35, text: "Alert state detected.", accent: "problem" },
  { t0: 3.45, t1: 4.85, text: "Verified and ready.", accent: "resolved" },
];

function createStageProgram(theme: BrandTheme, sceneCfg: SceneConfig) {
  const mood = resolveMoodPalette(theme, sceneCfg.mood);
  const pal = mood.palette;
  const light = mood.lighting;
  const skin = theme.styleSkin || "clay-3d";
  const camKeys = sceneCfg.cameraKeys?.length ? sceneCfg.cameraKeys : DEFAULT_CAMERA_KEYS;
  const beats = {
    stageFoldIn: 0.08,
    signFlipProblem: 1.85,
    signFlipResolved: 3.40,
    envelopeDrop: 3.55,
    ...(sceneCfg.beats || {}),
  };

  return function stageProgram(canvas: HTMLCanvasElement) {
    const loader = new THREE.TextureLoader();
    const loadTex = (rel: string) => {
      const t = loader.load(staticFile(rel));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };

    const tex = {
      monWork: loadTex("tex/frame-00000.png"),
      monAlert: loadTex("tex/frame-00001.png"),
      signReady: loadTex("tex/frame-00002.png"),
      signAlert: loadTex("tex/frame-00003.png"),
      docCard: loadTex("tex/frame-00004.png"),
      envelope: loadTex("tex/frame-00005.png"),
      skyWin: loadTex("tex/frame-00006.png"),
      standee: loadTex("tex/frame-00007.png"),
    };

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(sceneCfg.meta?.width || 1080, sceneCfg.meta?.height || 1920, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = Math.max(1.08, Math.min(1.40, light.exposure < 1.05 ? 1.34 : light.exposure));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.skyBottom);
    scene.fog = new THREE.Fog(new THREE.Color(pal.skyBottom), 12, 30);

    // Smooth vertical gradient sky dome
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(pal.skyTop) },
        uBot: { value: new THREE.Color(pal.skyBottom) },
      },
      vertexShader: `varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uBot;
        varying vec3 vPos;
        void main() {
          float h = clamp((normalize(vPos).y + 0.05) * 2.1, 0.0, 1.0);
          gl_FragColor = vec4(mix(uBot, uTop, smoothstep(0.0, 1.0, h)), 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(28, 32, 20), skyMat);
    skyDome.name = "skyDome";
    skyDome.userData.isEnvironmentSurface = true;
    scene.add(skyDome);

    const camera = new THREE.PerspectiveCamera(
      38,
      (sceneCfg.meta?.width || 1080) / (sceneCfg.meta?.height || 1920),
      0.1,
      100
    );

    // Real 3D studio lighting rig driven by resolved mood palette (3:1 warm key-to-fill, warm ground bounce, 1536 shadow map)
    const { key: keyLight } = setupStageLighting(scene, mood);
    const sp = light.sunPosition;

    // Tactile cotton-paper 3D floor + stage mat (Guardrail #3: LinearFilter DataTexture; mountOnFloor prevents z-fighting)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({ map: makeCottonPaperTexture(pal.floor, { grainStrength: 0.018, repeat: 28 }), roughness: 0.90 })
    );
    floor.name = "stageFloor";
    floor.userData.isEnvironmentSurface = true;
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const stageMat = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.018, 2.7),
      new THREE.MeshStandardMaterial({ map: makeCottonPaperTexture(pal.surfaceAlt, { grainStrength: 0.014, repeat: 8 }), roughness: 0.88 })
    );
    stageMat.name = "stageMat";
    stageMat.position.set(0, 0, -0.15);
    mountOnFloor(stageMat, 0, 0.018, { isEnvironmentSurface: true, polygonOffset: true });
    stageMat.receiveShadow = true;
    scene.add(stageMat);

    // 1. Wing-glide backdrop wall with framed window + wainscoting detail (CompositeProp)
    const backWallProp = createCompositeProp("backWall");
    const backWall = backWallProp.group;
    const wallBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.95, 0.10),
      new THREE.MeshStandardMaterial({ map: makeCottonPaperTexture(pal.surface, { grainStrength: 0.012, repeat: 6 }), roughness: 0.88 })
    );
    wallBody.position.y = 0.975;
    wallBody.castShadow = true;
    wallBody.receiveShadow = true;
    backWallProp.addBody(wallBody, "wallBody");

    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.42, 0.112), makeSkinMaterial(skin, pal.surfaceAlt));
    wainscot.position.y = 0.21;
    backWallProp.addJoint(wainscot, "wallWainscot");

    const winPane = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.85), new THREE.MeshBasicMaterial({ map: tex.skyWin }));
    winPane.position.set(-0.55, 1.28, 0.058);
    backWallProp.addJoint(winPane, "winPane");

    const frameTrim = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.055, 0.07), makeSkinMaterial(skin, pal.ink));
    frameTrim.position.set(-0.55, 1.72, 0.06);
    backWallProp.addJoint(frameTrim, "frameTrim");

    const sillTrim = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.055, 0.085), makeSkinMaterial(skin, pal.ink));
    sillTrim.position.set(-0.55, 0.84, 0.065);
    backWallProp.addJoint(sillTrim, "sillTrim");

    backWall.position.set(0, 0, -1.45);
    scene.add(backWall);

    // 2. Real 3D ground fold-up desk + monitor (CompositeProp)
    const deskPivot = makeFoldPivot(0.10, -0.08);
    const deskProp = createCompositeProp("desk");
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.055, 0.54), makeSkinMaterial(skin, pal.woodTop || "#d4b082"));
    deskTop.position.y = 0.44;
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskProp.addBody(deskTop, "deskTop");
    const legGeo = new THREE.BoxGeometry(0.055, 0.42, 0.055);
    const legMat = makeSkinMaterial(skin, pal.woodDark || "#85623d");
    for (const sx of [-0.46, 0.46]) {
      for (const sz of [-0.20, 0.20]) {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(sx, 0.21, sz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        deskProp.addJoint(leg, `deskLeg_${sx > 0 ? "R" : "L"}_${sz > 0 ? "F" : "B"}`);
      }
    }
    const monFrame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.036), makeSkinMaterial(skin, pal.ink));
    monFrame.position.set(-0.24, 0.65, -0.06);
    monFrame.castShadow = true;
    deskProp.addBody(monFrame, "monFrame");
    const monScreenMat = new THREE.MeshStandardMaterial({
      map: tex.monWork,
      emissiveMap: tex.monWork,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.2,
      roughness: 0.5,
    });
    const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), monScreenMat);
    monScreen.position.set(-0.24, 0.65, -0.04);
    deskProp.addJoint(monScreen, "monScreen");

    const docMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.31), [
      makeSkinMaterial(skin, pal.edge || "#c6cfe0"),
      makeSkinMaterial(skin, pal.edge || "#c6cfe0"),
      new THREE.MeshStandardMaterial({ map: tex.docCard, roughness: 0.8 }),
      makeSkinMaterial(skin, pal.edge || "#c6cfe0"),
      makeSkinMaterial(skin, pal.edge || "#c6cfe0"),
      makeSkinMaterial(skin, pal.edge || "#c6cfe0"),
    ]);
    docMesh.position.set(0.24, 0.478, 0.04);
    docMesh.rotation.y = -0.12;
    docMesh.castShadow = true;
    deskProp.addBody(docMesh, "docCard");
    deskPivot.hinge.add(deskProp.group);
    scene.add(deskPivot.anchor);

    // 3. Real 3D flipping status sign (CompositeProp)
    const signPivot = makeFoldPivot(0.36, -0.22);
    const signProp = createCompositeProp("statusSign");
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.02, 0.42, 12),
      makeSkinMaterial(skin, pal.highlight, { metalness: 0.3, roughness: 0.4 })
    );
    post.position.y = 0.66;
    post.castShadow = true;
    signProp.addJoint(post, "signPost");
    const boardPivot = new THREE.Group();
    boardPivot.position.y = 1.00;
    const edgeMat = makeSkinMaterial(skin, pal.surface);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.31, 0.036), [
      edgeMat,
      edgeMat,
      edgeMat,
      edgeMat,
      new THREE.MeshStandardMaterial({ map: tex.signReady, roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ map: tex.signAlert, roughness: 0.7 }),
    ]);
    board.castShadow = true;
    board.name = "signBoard";
    boardPivot.add(board);
    signProp.addBody(boardPivot, "signBoardPivot");
    signPivot.hinge.add(signProp.group);
    scene.add(signPivot.anchor);

    // 4. Smooth pulse ring (Guardrail #2: zero modulo snap)
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.accentResolved),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.145, 32), ringMat);
    pulseRing.position.set(0.36, 1.24, -0.20);
    pulseRing.userData.ignoreOcclusionCheck = true;
    scene.add(pulseRing);

    // 5. Top-drop envelope prop
    const envSide = makeSkinMaterial(skin, pal.edge || "#c6cfe0");
    const envFace = new THREE.MeshStandardMaterial({ map: tex.envelope, roughness: 0.72 });
    const envelope = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.21, 0.028), [
      envSide,
      envSide,
      envSide,
      envSide,
      envFace,
      envFace,
    ]);
    envelope.name = "envelopeProp";
    envelope.position.set(0.76, 1.8, 0.22);
    envelope.castShadow = true;
    envelope.visible = false;
    scene.add(envelope);

    // 6. Upright 3D standee kept inside safe viewport margins across every pan
    const standee = new CutoutRig(tex.standee, 280 / 440, 0.88, pal.surfaceAlt, { name: "demoStandee" });
    scene.add(standee.root);

    renderer.setAnimationLoop((timeMs: number) => {
      const t = timeMs / 1000;
      const cam = evalCameraSpline(camKeys, t);
      camera.position.set(cam.eye[0], cam.eye[1], cam.eye[2]);
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(cam.tgt[0], cam.tgt[1], cam.tgt[2]);

      keyLight.position.set(cam.tgt[0] + sp[0], sp[1], sp[2]);
      keyLight.target.position.set(cam.tgt[0], 0.2, -0.1);
      keyLight.target.updateMatrixWorld();
      skyDome.position.set(cam.eye[0], 0, cam.eye[2]);

      applyWingGlide(backWall, t, 0.0, 0.45, -3.8, 0.0);
      setFoldState(deskPivot, StageMath.seg(t, beats.stageFoldIn, 0.40), 1.18);
      setFoldState(signPivot, StageMath.seg(t, beats.stageFoldIn + 0.18, 0.38), 1.22);

      const isAlert = t >= beats.signFlipProblem && t < beats.signFlipResolved;
      const targetScreen = isAlert ? tex.monAlert : tex.monWork;
      if (monScreenMat.map !== targetScreen) {
        monScreenMat.map = targetScreen;
        monScreenMat.emissiveMap = targetScreen;
        monScreenMat.needsUpdate = true;
      }

      const flipToAlert = StageMath.easeOutBack(StageMath.seg(t, beats.signFlipProblem, 0.34), 1.15);
      const flipToReady = StageMath.easeOutBack(StageMath.seg(t, beats.signFlipResolved, 0.34), 1.15);
      boardPivot.rotation.y = Math.PI * flipToAlert + Math.PI * flipToReady;

      const wave = StageMath.smoothPulse(t, beats.signFlipResolved, 1.15);
      pulseRing.visible = wave > 0.04;
      pulseRing.scale.setScalar(1.0 + wave * 1.35);
      ringMat.opacity = wave * 0.55;

      applyTopDrop(envelope, t, beats.envelopeDrop, 0.42, 2.2, 0.62);
      envelope.rotation.set(-0.18, -0.22, 0.08 * Math.sin(t * 2.0));

      const walkU = StageMath.easeInOutCubic(StageMath.seg(t, 0.35, 1.15));
      const sx = StageMath.lerp(-0.82, -0.58, walkU);
      standee.setGroundedMotion(sx, 0.016, 0.26, 0.24, t * 9.0, Math.sin(Math.PI * walkU), t);

      renderer.render(scene, camera);
    });
  };
}

function Stage3DKitComposition(props: SceneConfig) {
  const theme = useMemo(() => mergeTheme(props?.theme), [props?.theme]);
  const captions = props?.captions?.length ? props.captions : DEFAULT_CAPTIONS;
  const audioFile = props?.audioFile || "";
  const fontCss = useMemo(() => buildFontCss(theme), [theme]);
  const program = useMemo(() => createStageProgram(theme, props || {}), [theme, props]);

  return (
    <AbsoluteFill>
      {fontCss ? <style>{fontCss}</style> : null}
      <StageThree program={program} />
      <CaptionOverlay theme={theme} captions={captions} />
      {audioFile ? (
        <Sequence from={0} layout="none" name="studio-mix-1">
          <Audio src={staticFile(audioFile)} bus="music" />
        </Sequence>
      ) : null}
      <Mix lufs={-15} ceiling={DEFAULT_MIX_CEILING} />
    </AbsoluteFill>
  );
}

registerRoot(() => (
  <Composition
    id="stage-3d-popup"
    component={Stage3DKitComposition}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={150}
  />
));
