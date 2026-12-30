import React from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "raea";
import { Three } from "raea/r3f";
import defaultTheme from "./brand-theme.example.json";
export const DEFAULT_MIX_CEILING=-1.8;
export const CAPTION_SAFE_BOTTOM_PX=420;
export const WALL_MOUNT_MIN_Z_OFFSET=0.02;
export const FLOOR_LAYER_MIN_Y_OFFSET=0.015;
export const DEFAULT_SHOT_TRANSITION_SEC=0.65;
export const MAX_SHOT_DURATION_SEC=5.2;
export const MAX_SHADOW_MAP_SIZE=2048;
export const ALLOW_OVERLAP_TAG="__allowOverlap";
type S=string;type N=number;type B=boolean;type V3=[N,N,N];type B4=[N,N,N,N];
type Obj=THREE.Object3D;type Grp=THREE.Group;type Msh=THREE.Mesh;type Mat=THREE.Material;type Scn=THREE.Scene;type Cam=THREE.Camera;type DT=THREE.DataTexture;type Vec3=THREE.Vector3;type PC=THREE.PerspectiveCamera;type B3=THREE.Box3;type MSM=THREE.MeshStandardMaterial;type Tex=THREE.Texture;
export interface CamKey{t:N;eye:V3;tgt:V3;fov:N;}
export type CaptionAccent="problem"|"orange"|"resolved"|"blue"|"neutral"|"";
export interface CaptionItem{t0:N;t1:N;text:S;accent?:CaptionAccent;frameStart?:N;frameEnd?:N;}
export interface TimingWordInput{t?:S;word?:S;text?:S;s?:N;start?:N;startSec?:N;e?:N;end?:N;endSec?:N;}
export interface TimingSegmentInput{text?:S;t?:S;start?:N;s?:N;startSec?:N;end?:N;e?:N;endSec?:N;words?:TimingWordInput[];accent?:CaptionAccent;}
export type WordTimingsInput=TimingWordInput[]|{words?:TimingWordInput[];segments?:TimingSegmentInput[]};
export interface CaptionAccentRule{lineIndex?:N;match?:S|RegExp;t0?:N;t1?:N;accent:CaptionAccent;}
export interface BuildCaptionsOptions{fps?:N;minWords?:N;maxWords?:N;maxChars?:N;pauseSplitSec?:N;tailHoldSec?:N;accents?:CaptionAccent[]|CaptionAccentRule[]|((l:{index:N;text:S;t0:N;t1:N;frameStart:N;frameEnd:N})=>CaptionAccent|undefined);}
export interface MoodLighting{preset?:S;exposure?:N;ambientIntensity?:N;sunIntensity?:N;sunPosition?:V3;sunColor?:S;rimColor?:S;rimIntensity?:N;lightTint?:V3;ambientTint?:V3;}
export interface MoodPalette{name?:S;description?:S;isNight?:B;stars?:B;moon?:B;halo?:N;poolAlpha?:N;skyTop?:S;skyBottom?:S;floor?:S;road?:S;surface?:S;surfaceAlt?:S;blocks?:S[];park?:S;water?:S;bridge?:S;dash?:S;wave?:S;tint?:S;walls?:S[];roofs?:S[];doors?:S[];windowGlow?:S;trees?:[S,S][];tufts?:[S,S][];lighting?:MoodLighting;}
export interface BrandTheme{
owner?:S;styleSkin?:"paper-craft"|"clay-3d"|"glass-ui"|"wooden-block"|S;
palette:{background:S;floor:S;surface:S;surfaceAlt:S;ink:S;edge?:S;gold?:S;accentProblem:S;accentResolved:S;highlight:S;skyTop:S;skyBottom:S;woodTop?:S;woodSide?:S;woodDark?:S;};
typography:{fontFamily:S;fontMono?:S;fontFiles?:{weight:N;path:S}[];captionBg:S;captionText:S;captionBorder:S;captionAccentProblem:S;captionAccentResolved:S;};
lighting:{preset?:S;exposure:N;ambientIntensity:N;sunIntensity:N;sunPosition:V3;sunColor?:S;rimColor?:S;rimIntensity?:N;};
moodPalettes?:Record<S,MoodPalette>;
}
export interface ResolvedMood{moodName:S;isNight:B;stars:B;moon:B;halo:N;poolAlpha:N;palette:BrandTheme["palette"];lighting:Required<Pick<BrandTheme["lighting"],"exposure"|"ambientIntensity"|"sunIntensity"|"sunPosition">>&{preset:S;sunColor:S;rimColor:S;rimIntensity:N;};raw?:MoodPalette;}
export interface SceneConfig{meta?:{title?:S;width?:N;height?:N;fps?:N;totalFrames?:N};mood?:S;audioFile?:S;theme?:Partial<BrandTheme>;beats?:Record<S,N>;cameraKeys?:CamKey[];captions?:CaptionItem[];}
export interface ShotSpec{t0:N;t1:N;pos0:V3;pos1?:V3;look0:V3;look1?:V3;fov0?:N;fov1?:N;cut?:B;transitionSec?:N;driftEase?:"linear"|"smoothstep"|"smootherstep"|"easeInOutCubic";framing?:S;allowLongHold?:B;longHoldReason?:S;allowIntentionalOffscreen?:B;allowBottomCrop?:B;}
export interface CameraDistanceRange{minDist:N;maxDist:N;minFov:N;maxFov:N;}
export interface CastLayoutSignature{castIds:S[];avgScreenXByChar:Record<S,N>;sampleCount?:N;}
export interface ShotScaleStagingSceneInput{id?:S;cameraDistanceRange?:CameraDistanceRange|null;castLayoutSignature?:CastLayoutSignature|null;}
export interface ShotScaleStagingViolation{type:"flat-camera-distance"|"glued-cast-lineup";message:S;details:Record<S,unknown>;}
export interface ShotScaleStagingOptions{minEnforcedScenes?:N;minDistRatio?:N;minFovSpan?:N;minFlatRunScenes?:N;minGluedCastSize?:N;maxSlotSpread?:N;minGluedSceneShare?:N;allowFlatCameraDistanceReason?:S;allowGluedCastLineupReason?:S;}
export interface ShotScaleStagingResult{evaluated:B;enforced:B;sceneCount:N;cameraDistanceSummary:{scenesWithTelemetry:N;minDist:N|null;maxDist:N|null;distRatio:N|null;minFov:N|null;maxFov:N|null;fovSpan:N|null;maxFlatRunScenes:N;flatRunSceneIds:S[]};castLayoutSummary:{scenesWithTelemetry:N;dominantSignature:S|null;dominantCastIds:S[];matchingScenes:N;matchShare:N;maxSlotSpread:N|null;slotSpreadsByChar:Record<S,N>};violations:ShotScaleStagingViolation[];ok:B;}
export interface CameraPose{pos:V3;look:V3;fov?:N;}
export interface CameraSeamResult{from:S;to:S;posDelta:N;lookDelta:N;fovDelta:N;ok:B;}
export interface LongShotFinding{shotIndex:N;t0:N;t1:N;durationSec:N;maxAllowedSec:N;framing?:S;}
export interface StaticShotPairFinding{fromIndex:N;toIndex:N;posDelta:N;relPosDelta:N;lookDelta:N;angleDeltaDeg:N;fovDelta:N;reason:"static-micro-drift";}
export interface ShotCameraTelemetry{hardCutCount:N;hardCutFrames:N[];shotCount:N;maxShotDurationSec:N;longShots:LongShotFinding[];staticShotPairs:StaticShotPairFinding[];startPose:CameraPose|null;endPose:CameraPose|null;maxShadowMapSize?:N;cameraDistanceRange?:CameraDistanceRange|null;}
export interface EvalShotCameraResult{pos:V3;look:V3;fov:N;eye:V3;tgt:V3;shotIndex:N;inTransition:B;isCutFrame:B;hardCutCount:N;hardCutFrames:N[];framing?:S;allowIntentionalOffscreen?:B;allowBottomCrop?:B;}
export interface EvalShotCameraOptions{defaultTransitionSec?:N;fps?:N;scene?:Scn;camera?:PC;}
export interface PropTransitionOptions{enterDur?:N;exitDur?:N;mode?:"pop"|"slideX"|"slideY"|"fold";distance?:N;direction?:1|-1;}
export interface PropTransitionState{visible:B;scale:N;offsetY:N;offsetX:N;rotX:N;}
export interface CompositeProp{group:Grp;addBody<T extends Obj>(o:T,n?:S):T;addJoint<T extends Obj>(o:T,n?:S):T;}
export interface MountOnFloorOptions{isEnvironmentSurface?:B;polygonOffset?:B;polygonOffsetFactor?:N;polygonOffsetUnits?:N;allowCoplanar?:B;}
export interface StageLightingOptions{practicalLight?:B;practicalPos?:V3;practicalColor?:S;practicalIntensity?:N;practicalDistance?:N;shadowMapSize?:N;shadowFrustum?:N;shadowNormalBias?:N;shadowBias?:N;skyColor?:S;hemiIntensity?:N;sunIntensity?:N;sunColor?:S;}
export interface StageLightingRig{hemi:THREE.HemisphereLight;key:THREE.DirectionalLight;rim:THREE.DirectionalLight;practical:THREE.PointLight|null;}
export interface CraftedRoomWindowOptions{x?:N;y?:N;w?:N;h?:N;skyTop?:S;skyBottom?:S;silhouettes?:B;lightShaft?:B;lightShaftColor?:S;lightShaftOpacity?:N;}
export interface CraftedRoomOptions{name?:S;theme?:BrandTheme;mood?:ResolvedMood;width?:N;height?:N;depth?:N;wallColor?:S;floorColor?:S;trimColor?:S;rugColor?:S;rugSize?:[N,N];window?:CraftedRoomWindowOptions|false;sideWalls?:B;}
export interface CraftedRoomResult{group:Grp;backWall:Grp;floor:Msh;rug:Msh;windowGroup:Grp|null;lightShaft:Msh|null;}
export interface CraftedDeskOptions{name?:S;theme?:BrandTheme;mood?:ResolvedMood;width?:N;depth?:N;height?:N;woodTopHex?:S;woodBodyHex?:S;woodDarkHex?:S;blotterHex?:S;brassHex?:S;drawerCount?:N;contactShadow?:B;}
export interface CraftedDeskResult{group:Grp;surfaceY:N;composite:CompositeProp;}
export interface CraftedBookshelfOptions{name?:S;theme?:BrandTheme;mood?:ResolvedMood;width?:N;height?:N;depth?:N;shelves?:N;woodHex?:S;bookColors?:S[];seed?:N;includeAccent?:"plant"|"bookend"|"none";contactShadow?:B;}
export interface CraftedBookshelfResult{group:Grp;composite:CompositeProp;}
export interface PaperStackOptions{name?:S;sheets?:N;width?:N;depth?:N;sheetHeight?:N;paperHex?:S;accentTopHex?:S;seed?:N;contactShadow?:B;}
export interface PaperStackResult{group:Grp;height:N;composite:CompositeProp;}
export interface FaceRegionSpec{yMin:N;yMax:N;xPad:N;}
export interface ScreenBox2D{xMin:N;yMin:N;xMax:N;yMax:N;nearestDepth:N;centerDepth:N;}
export interface FaceOcclusionFinding{character:S;occluder:S;overlapRatio:N;faceBoxPx:B4;occluderBoxPx:B4;faceDepth:N;occluderDepth:N;region?:"face"|"body-buried";}
export interface FocalPropOcclusionFinding{propName:S;occluderName:S;blockedRatio:N;blockedSamples:N;visibleSamples:N;intentional?:B;reason?:S;}
export interface CharacterPoseTelemetry{poses:Record<S,S[]>;poseCounts:Record<S,Record<S,N>>;intentionalMotifReasons:Record<S,S>;}
export interface OcclusionBypassFinding{mesh:S;maxY:N;}
export interface SmallSubjectFinding{character:S;heightPx:N;heightRatio:N;minHeightRatio:N;boxPx:B4;depth:N;}
export interface CaptionBandOverlapFinding{character:S;overlapRatio:N;upperBoxPx:B4;captionBandPx:B4;}
export interface CharacterAspectDistortionFinding{character:S;renderedAspect:N;textureAspect:N;distortionPct:N;maxTolerancePct:N;texWidth:N;texHeight:N;texSrc?:S;}
export interface CharacterAspectTelemetryEntry{character:S;renderedAspect:N;texSrc:S;texWidth:N;texHeight:N;allowNonNativeAspect:B;}
export interface EdgeMarginFinding{character:S;violations:("left"|"right"|"top"|"bottom")[];boxPx:B4;marginPx:N;overflowPx:N;}
export interface ZFightingFinding{meshA:S;meshB:S;face:"top"|"bottom";yA:N;yB:N;yGap:N;xzOverlapRatio:N;}
export interface CharacterVanishFinding{character:S;prevFrame:N;frame:N;reason:"visibility-off"|"scale-collapsed";prevBoxPx:B4;currentScale:N;}
export interface CharacterContinuityState{visible:B;inInnerViewport:B;boxPx:B4|null;}
export interface CharacterContinuityTracker{lastFrame:N|null;lastCamPos:Vec3|null;lastCamDir:Vec3|null;lastFov:N|null;characters:Map<S,CharacterContinuityState>;}
export interface StageDiagnosticsOptions{width?:N;height?:N;marginPx?:N;minOcclusionRatio?:N;minBodyOcclusionRatio?:N;depthEpsilon?:N;cameraCutFrames?:N[];shots?:ShotSpec[];enabled?:B;checkZFighting?:B;checkOcclusionBypass?:B;checkMinScreenHeight?:B;minCharacterHeightRatio?:N;checkCaptionOverlap?:B;captionBottomPx?:N;minCaptionOverlapRatio?:N;captionUpperFraction?:N;allowBottomCrop?:B;checkCharacterAspect?:B;maxAspectTolerance?:N;checkFocalPropOcclusion?:B;focalPropDepthEpsilon?:N;focalPropGridSize?:N;focalPropInset?:N;focalPropMinBlockedSamples?:N;focalPropMinBlockedRatio?:N;checkPoseTelemetry?:B;framing?:S;allowIntentionalOffscreen?:B;}
export interface StageDiagnosticsResult{ok:B;faceOcclusions:FaceOcclusionFinding[];focalPropOcclusions?:FocalPropOcclusionFinding[];intentionalFocalOcclusions?:FocalPropOcclusionFinding[];edgeMargins:EdgeMarginFinding[];zFightingFindings:ZFightingFinding[];characterVanishes?:CharacterVanishFinding[];occlusionBypasses?:OcclusionBypassFinding[];smallSubjects?:SmallSubjectFinding[];captionBandOverlaps?:CaptionBandOverlapFinding[];characterAspectDistortions?:CharacterAspectDistortionFinding[];}
export interface CutoutRigOptions{name?:S;faceRegion?:Partial<FaceRegionSpec>;contactShadow?:B;allowNonNativeAspect?:B;}
const T=THREE,{min,max,abs,round,floor,ceil,sin,cos,pow,hypot,acos,PI}=Math,isA=Array.isArray,isF=Number.isFinite,isN=(v:unknown):v is N=>typeof v==="number";
const cl=(x:N,a=0,b=1)=>min(b,max(a,x)),lr=(a:N,b:N,u:N)=>a+(b-a)*u,u8=(v:N)=>cl(round(v),0,255),fx=(v:N,d=3)=>+v.toFixed(d),f1=(v:N)=>fx(v,1),c255=(h:S)=>{const c=col(h);return[c.r*255,c.g*255,c.b*255];};
export function hexToSrgbBytes(hex:S):V3{
const s=hex.trim().replace(/^#/,"");
if(/^[0-9a-f]{3}$/i.test(s))return[parseInt(s[0]+s[0],16),parseInt(s[1]+s[1],16),parseInt(s[2]+s[2],16)];
if(/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(s))return[parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4,6),16)];
const c=col(hex),l2s=(v:N)=>u8((v<=0.0031308?v*12.92:1.055*pow(max(0,v),1/2.4)-0.055)*255);return[l2s(c.r),l2s(c.g),l2s(c.b)];
}
const v3=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),col=(h:S)=>new T.Color(h),std=(o:THREE.MeshStandardMaterialParameters)=>new T.MeshStandardMaterial(o),bas=(o:THREE.MeshBasicMaterialParameters)=>new T.MeshBasicMaterial(o);
const grp=()=>new T.Group(),msh=(g:THREE.BufferGeometry,m:Mat|Mat[])=>new T.Mesh(g,m),cyl=(a:N,b:N,h:N,s=8)=>new T.CylinderGeometry(a,b,h,s);
const boxM=(w:N,h:N,d:N,m:Mat|Mat[])=>msh(new T.BoxGeometry(w,h,d),m),pln=(w:N,h:N,m:Mat)=>msh(new T.PlaneGeometry(w,h),m);
const setP=<X extends Obj>(o:X,x:N,y:N,z:N)=>{o.position.set(x,y,z);return o;},envTag=<X extends Obj>(o:X)=>{o.userData.isEnvironmentSurface=true;return o;};
const umw=(o:Obj)=>o.updateMatrixWorld(true),addJ=(cp:CompositeProp,o:Obj,x:N,y:N,z:N,n?:S)=>cp.addJoint(setP(o,x,y,z),n),b3Of=(o:Obj)=>new T.Box3().setFromObject(o);
export const StageMath={clamp:cl,lerp:lr,smoothstep:(u:N)=>{const x=cl(u);return x*x*(3-2*x);},smootherstep:(u:N)=>{const x=cl(u);return x*x*x*(x*(x*6-15)+10);},easeOutCubic:(u:N)=>1-pow(1-cl(u),3),easeInOutCubic:(u:N)=>{const x=cl(u);return x<0.5?4*x*x*x:1-pow(-2*x+2,3)/2;},easeOutBack:(u:N,c=1.15)=>{const x=cl(u)-1;return 1+(c+1)*x*x*x+c*x*x;},seg:(t:N,t0:N,d:N)=>cl((t-t0)/max(1e-4,d)),smoothPulse:(t:N,t0:N,p=1.2)=>t<t0?0:sin(PI*(((t-t0)%p)/p))};
const SM=StageMath;
export function mergeTheme(o?:Partial<BrandTheme>,base?:BrandTheme):BrandTheme{
const b=base||(defaultTheme as unknown as BrandTheme);
return o?{...b,...o,palette:{...b.palette,...o.palette},typography:{...b.typography,...o.typography},lighting:{...b.lighting,...o.lighting},moodPalettes:{...b.moodPalettes,...o.moodPalettes}}:b;
}
export function buildFontCss(t:BrandTheme):S{
const f=t.typography.fontFiles||[];if(!f.length)return "";
const fam=t.typography.fontFamily.split(",")[0].replace(/['"]/g,"").trim();
return f.map(x=>`@font-face{font-family:"${fam}";font-style:normal;font-weight:${x.weight};src:url("${x.path}") format("woff2");}`).join("\n");
}
const nKey=(k:S)=>k.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const rgbHex=(rgb?:V3,fb="#fffaf0")=>{if(!rgb||rgb.length<3)return fb;const m=max(1,rgb[0],rgb[1],rgb[2]);return `#${((1<<24)|(u8((rgb[0]/m)*255)<<16)|(u8((rgb[1]/m)*255)<<8)|u8((rgb[2]/m)*255)).toString(16).slice(1)}`;};
export function resolveMoodPalette(t:BrandTheme,mn?:S):ResolvedMood{
const ms=t.moodPalettes||{};let mk="",m:MoodPalette|undefined;
if(mn){if(ms[mn]){mk=mn;m=ms[mn];}else{const k0=nKey(mn);for(const [k,v] of Object.entries(ms))if(nKey(k)===k0||(v?.name&&nKey(v.name)===k0)){mk=k;m=v;break;}}}
const bp=t.palette,bl=t.lighting,ml=m?.lighting||{},n=!!m?.isNight,palette:BrandTheme["palette"]={...bp,skyTop:m?.skyTop||bp.skyTop,skyBottom:m?.skyBottom||bp.skyBottom,floor:m?.floor||bp.floor,surface:m?.surface||bp.surface,surfaceAlt:m?.surfaceAlt||bp.surfaceAlt};
return{moodName:mk||mn||bl.preset||"default",isNight:n,stars:!!m?.stars,moon:!!m?.moon,halo:m?.halo??(n?0.75:0),poolAlpha:m?.poolAlpha??(n?0.7:0),palette,raw:m,lighting:{preset:ml.preset||mk||bl.preset||"default",exposure:ml.exposure??bl.exposure??(n?1.1:1.34),ambientIntensity:ml.ambientIntensity??bl.ambientIntensity??(n?0.32:0.34),sunIntensity:ml.sunIntensity??bl.sunIntensity??(n?1.35:2.25),sunPosition:ml.sunPosition||bl.sunPosition||[-4.2,8.4,5.6],sunColor:ml.sunColor||(!n?bl.sunColor:undefined)||(ml.lightTint?rgbHex(ml.lightTint):n?"#ffe4b5":"#fff0ce"),rimColor:ml.rimColor||m?.tint||bl.rimColor||palette.skyTop,rimIntensity:ml.rimIntensity??bl.rimIntensity??(n?0.55:0.42)}};
}
export function evalCameraSpline(keys:CamKey[],t:N){
const n=keys.length;if(!n)return{eye:[0,2,5.8],tgt:[0,0.55,0],fov:38};
if(t<=keys[0].t)return{eye:keys[0].eye.slice(),tgt:keys[0].tgt.slice(),fov:keys[0].fov};
if(t>=keys[n-1].t)return{eye:keys[n-1].eye.slice(),tgt:keys[n-1].tgt.slice(),fov:keys[n-1].fov};
let i=0;while(i<n-2&&t>=keys[i+1].t)i++;
const k0=keys[max(0,i-1)],k1=keys[i],k2=keys[i+1],k3=keys[min(n-1,i+2)],dt=max(1e-4,k2.t-k1.t),u=cl((t-k1.t)/dt),u2=u*u,u3=u2*u,h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
const it=(a:N,b:N,c:N,d:N)=>h00*b+h10*(i===0?(c-b)*0.65:0.5*((c-b)/dt+(b-a)/max(1e-4,k1.t-k0.t))*dt*0.85)+h01*c+h11*(i+1===n-1?(c-b)*0.65:0.5*((d-c)/max(1e-4,k3.t-k2.t)+(c-b)/dt)*dt*0.85);
return{eye:[0,1,2].map(a=>it(k0.eye[a],k1.eye[a],k2.eye[a],k3.eye[a])),tgt:[0,1,2].map(a=>it(k0.tgt[a],k1.tgt[a],k2.tgt[a],k3.tgt[a])),fov:it(k0.fov,k1.fov,k2.fov,k3.fov)};
}
const d3v=(a:V3,b:V3)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const vAng=(a:CameraPose,b:CameraPose)=>{const p=v3(a.look[0]-a.pos[0],a.look[1]-a.pos[1],a.look[2]-a.pos[2]),q=v3(b.look[0]-b.pos[0],b.look[1]-b.pos[1],b.look[2]-b.pos[2]);return p.lengthSq()<1e-8||q.lengthSq()<1e-8?0:acos(cl(p.normalize().dot(q.normalize()),-1,1))*(180/PI);};
export function getMaxShadowMapSize(s:Scn):N{let mx=0;s.traverse(o=>{const l=o as THREE.Light&{shadow?:{mapSize?:{width?:N;height?:N}}};if(l.isLight&&l.shadow?.mapSize)mx=max(mx,l.shadow.mapSize.width||0,l.shadow.mapSize.height||0);});return mx;}
export const getCameraCutFrames=(sh:ShotSpec[],fps=30):N[]=>sh.reduce<N[]>((f,s,i)=>(i>0&&s?.cut===true&&f.push(max(0,round(s.t0*fps))),f),[]);
export const getShotStartPose=(s:ShotSpec):CameraPose=>({pos:[...s.pos0] as V3,look:[...s.look0] as V3,fov:s.fov0??38});
export const getShotEndPose=(s:ShotSpec):CameraPose=>({pos:[...(s.pos1??s.pos0)] as V3,look:[...(s.look1??s.look0)] as V3,fov:s.fov1??s.fov0??38});
export function getShotTelemetry(sh:ShotSpec[],fps=30,o:{maxShotDurationSec?:N;scene?:Scn}={}):ShotCameraTelemetry{
const hcf=getCameraCutFrames(sh,fps),ml=o.maxShotDurationSec??MAX_SHOT_DURATION_SEC,ls:LongShotFinding[]=[],sp:StaticShotPairFinding[]=[];let md=0,mnD=Infinity,mxD=0,mnF=Infinity,mxF=-Infinity;
for(let i=0;i<sh.length;i++){
const s=sh[i],d=fx(max(0,(s?.t1??0)-(s?.t0??0)));if(d>md)md=d;
if(s){
const stP=getShotStartPose(s),enP=getShotEndPose(s);
for(const p of[stP,enP]){const dst=d3v(p.pos,p.look),fv=p.fov??38;if(isF(dst)&&dst>0){if(dst<mnD)mnD=dst;if(dst>mxD)mxD=dst;}if(isF(fv)){if(fv<mnF)mnF=fv;if(fv>mxF)mxF=fv;}}
}
if(d>ml&&s?.allowLongHold!==true)ls.push({shotIndex:i,t0:s.t0,t1:s.t1,durationSec:d,maxAllowedSec:ml,...(s.framing?{framing:s.framing}:{})});
if(i<sh.length-1){
const ae=getShotEndPose(s),bs=getShotStartPose(sh[i+1]),be=getShotEndPose(sh[i+1]),pd=max(d3v(ae.pos,bs.pos),d3v(ae.pos,be.pos)),ds=max(1,d3v(ae.pos,ae.look)),rp=pd/ds,ld=max(d3v(ae.look,bs.look),d3v(ae.look,be.look)),ag=max(vAng(ae,bs),vAng(ae,be)),af=ae.fov??38,fd=max(abs(af-(bs.fov??38)),abs(af-(be.fov??38)));
if(rp<0.1&&pd<max(0.55,ds*0.1)&&ld<0.4&&ag<7&&fd<4.5)sp.push({fromIndex:i,toIndex:i+1,posDelta:fx(pd,4),relPosDelta:fx(rp,4),lookDelta:fx(ld,4),angleDeltaDeg:fx(ag,2),fovDelta:fx(fd,2),reason:"static-micro-drift"});
}
}
const cdr:CameraDistanceRange|null=sh.length&&isF(mnD)&&mxD>0&&isF(mnF)&&isF(mxF)?{minDist:fx(mnD,3),maxDist:fx(mxD,3),minFov:fx(mnF,2),maxFov:fx(mxF,2)}:null;
const tel:ShotCameraTelemetry={hardCutCount:hcf.length,hardCutFrames:hcf,shotCount:sh.length,maxShotDurationSec:md,longShots:ls,staticShotPairs:sp,startPose:sh.length?getShotStartPose(sh[0]):null,endPose:sh.length?getShotEndPose(sh[sh.length-1]):null,cameraDistanceRange:cdr};
if(o.scene)tel.maxShadowMapSize=getMaxShadowMapSize(o.scene);return tel;
}
export function handoffShotFrom(prev:CameraPose|ShotSpec,tgt:{pos:V3;look:V3;fov?:N;pos1?:V3;look1?:V3;fov1?:N},t0:N,t1:N,o:{driftEase?:ShotSpec["driftEase"];transitionSec?:N}={}):ShotSpec{
const p="pos0" in prev?getShotEndPose(prev):prev,pf=p.fov??38;
return{t0,t1,pos0:[...p.pos] as V3,pos1:[...(tgt.pos1??tgt.pos)] as V3,look0:[...p.look] as V3,look1:[...(tgt.look1??tgt.look)] as V3,fov0:pf,fov1:tgt.fov1??tgt.fov??pf,driftEase:o.driftEase??"smoothstep",...(o.transitionSec!==undefined?{transitionSec:o.transitionSec}:{})};
}
export function validateCameraSeamHandoff(scenes:{id:S;shots:ShotSpec[]}[],o:{posEps?:N;lookEps?:N;fovEps?:N}={}):{ok:B;seams:CameraSeamResult[]}{
const pe=o.posEps??0.02,le=o.lookEps??0.02,fe=o.fovEps??0.25,seams:CameraSeamResult[]=[];
for(let i=0;i<scenes.length-1;i++){
const sa=scenes[i],sb=scenes[i+1];if(!sa.shots.length||!sb.shots.length)continue;
const ep=getShotEndPose(sa.shots[sa.shots.length-1]),sp=getShotStartPose(sb.shots[0]),pd=fx(d3v(ep.pos,sp.pos),4),ld=fx(d3v(ep.look,sp.look),4),fd=fx(abs((ep.fov??38)-(sp.fov??38)),4);
seams.push({from:sa.id,to:sb.id,posDelta:pd,lookDelta:ld,fovDelta:fd,ok:pd<=pe&&ld<=le&&fd<=fe});
}
return{ok:seams.every(s=>s.ok),seams};
}
let activeTel:ShotCameraTelemetry|null=null,activeCut=false,activeFraming="",activeAllowOffscreen=false,activeAllowBottomCrop=false;
const l3=(a:V3,b:V3,u:N):V3=>[lr(a[0],b[0],u),lr(a[1],b[1],u),lr(a[2],b[2],u)];
const dEase=(u:N,m:ShotSpec["driftEase"]="smoothstep")=>m==="linear"?cl(u):m==="smootherstep"?SM.smootherstep(u):m==="easeInOutCubic"?SM.easeInOutCubic(u):SM.smoothstep(u);
export function evalShotCamera(sh:ShotSpec[],t:N,opts:EvalShotCameraOptions={}):EvalShotCameraResult{
const fps=max(1,opts.fps??30),defT=opts.defaultTransitionSec??DEFAULT_SHOT_TRANSITION_SEC,tel=getShotTelemetry(sh,fps,{scene:opts.scene});activeTel=tel;
if(!sh.length){const pos:V3=[0,2,5.8],look:V3=[0,0.55,0];activeCut=false;activeFraming="";activeAllowOffscreen=false;activeAllowBottomCrop=false;return{pos,look,fov:38,eye:pos,tgt:look,shotIndex:0,inTransition:false,isCutFrame:false,hardCutCount:0,hardCutFrames:[]};}
let idx=sh.length-1;if(t<=sh[0].t0)idx=0;else for(let i=0;i<sh.length;i++)if((t>=sh[i].t0&&t<sh[i].t1)||(i<sh.length-1&&t>=sh[i].t1&&t<sh[i+1].t0)){idx=i;break;}
const s=sh[idx],pr=idx>0?sh[idx-1]:null,dur=max(1e-4,s.t1-s.t0),lt=cl(t-s.t0,0,dur),p0=s.pos0,p1=s.pos1??p0,lo0=s.look0,lo1=s.look1??lo0,f0=s.fov0??38,fv1=s.fov1??f0;
let pos:V3,look:V3,fov:N,inT=false,isC=false;
if(pr&&s.cut!==true){
const td=cl(s.transitionSec??defT,0,dur*0.35);
if(td>1e-4&&lt<td){inT=true;const u=SM.smootherstep(lt/td);pos=l3(pr.pos1??pr.pos0,p0,u);look=l3(pr.look1??pr.look0,lo0,u);fov=lr(pr.fov1??pr.fov0??38,f0,u);}
else{const du=dEase((lt-td)/max(1e-4,dur-td),s.driftEase);pos=l3(p0,p1,du);look=l3(lo0,lo1,du);fov=lr(f0,fv1,du);}
}else{if(pr&&s.cut===true&&lt<(1/fps)*1.1)isC=true;const du=dEase(lt/dur,s.driftEase);pos=l3(p0,p1,du);look=l3(lo0,lo1,du);fov=lr(f0,fv1,du);}
activeCut=isC;activeFraming=s.framing||"";activeAllowOffscreen=s.allowIntentionalOffscreen===true;activeAllowBottomCrop=s.allowBottomCrop===true;if(opts.scene){opts.scene.userData.cameraTelemetry=tel;opts.scene.userData.cameraCutFrame=isC;opts.scene.userData.activeShotFraming=activeFraming;opts.scene.userData.activeShotAllowOffscreen=activeAllowOffscreen;opts.scene.userData.activeShotAllowBottomCrop=activeAllowBottomCrop;}
if(opts.camera){opts.camera.position.set(...pos);opts.camera.fov=fov;opts.camera.updateProjectionMatrix();opts.camera.lookAt(...look);}
return{pos,look,fov,eye:pos,tgt:look,shotIndex:idx,inTransition:inT,isCutFrame:isC,hardCutCount:tel.hardCutCount,hardCutFrames:tel.hardCutFrames,...(s.framing?{framing:s.framing}:{}),...(s.allowIntentionalOffscreen?{allowIntentionalOffscreen:true}:{}),...(s.allowBottomCrop?{allowBottomCrop:true}:{})};
}
export function evalPropTransition(t:N,tEnter:N,tExit?:N,opts:PropTransitionOptions={}):PropTransitionState{
const ed=max(0.05,opts.enterDur??0.4),xd=max(0.05,opts.exitDur??0.38),m=opts.mode??"pop",dist=opts.distance??0.65,dir=opts.direction??1,hid=(ex:B):PropTransitionState=>({visible:false,scale:0.001,offsetY:m==="slideY"?dist*dir:0,offsetX:m==="slideX"?dist*(ex?-dir:dir):0,rotX:m==="fold"?-PI*0.5:0});
if(t<tEnter)return hid(false);let u=1,ex=false;
if(t<tEnter+ed)u=SM.easeOutCubic((t-tEnter)/ed);else if(isN(tExit)&&t>=tExit){ex=true;const r=(t-tExit)/xd;if(r>=1)return hid(true);u=1-SM.easeInOutCubic(r);}
const inv=1-u;return{visible:u>0.004,scale:m==="pop"?max(0.001,u):cl(u*3,0.001,1),offsetX:m==="slideX"?inv*dist*(ex?-dir:dir):0,offsetY:m==="slideY"?inv*dist*dir:m==="pop"?inv*-0.06:0,rotX:m==="fold"?-PI*0.5*inv:0};
}
const texCache=new Map<S,DT>();
const prng=(s0:N)=>{let s=abs(floor(s0))%2147483647||4219;return()=>((s=(s*16807)%2147483647)-1)/2147483646;};
function genTex(key:S|null,sz:N,rep:N|null,srgb:B,fill:(d:Uint8Array)=>void):DT{
if(key){const h=texCache.get(key);if(h)return h;}
const data=new Uint8Array(sz*sz*4);fill(data);
const t=new T.DataTexture(data,sz,sz,T.RGBAFormat);
if(srgb)t.colorSpace=T.SRGBColorSpace;t.magFilter=t.minFilter=T.LinearFilter;t.anisotropy=4;
if(rep!==null){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rep,rep);}else t.wrapS=t.wrapT=T.ClampToEdgeWrapping;
t.needsUpdate=true;if(key)texCache.set(key,t);return t;
}
export const makeSurfaceGrainTexture=(hex:S,gs=0.015,rep=24)=>makeCottonPaperTexture(hex,{grainStrength:gs,fiberStrength:0.008,repeat:rep});
export function makeCottonPaperTexture(hex:S,o:{grainStrength?:N;fiberStrength?:N;repeat?:N;seed?:N;size?:N}={}):DT{
const sz=min(256,o.size||256),gs=o.grainStrength??0.02,fs=o.fiberStrength??0.014,rep=o.repeat??20,sd=o.seed||4219;
return genTex(`cp|${hex}|${gs}|${fs}|${rep}|${sd}|${sz}`,sz,rep,true,d=>{
const [br,bg,bb]=hexToSrgbBytes(hex),rn=prng(sd),rb=new Float32Array(sz),cb=new Float32Array(sz);
for(let i=0;i<sz;i++){rb[i]=(rn()-0.5)*0.55+sin((i/sz)*PI*12)*0.22;cb[i]=(rn()-0.5)*0.55+cos((i/sz)*PI*10)*0.22;}
for(let y=0;y<sz;y++)for(let x=0;x<sz;x++){const dl=(rn()-0.5)*510*gs+(rb[y]+cb[x])*127.5*fs+(rn()>0.992?-fs*370:0),i=(y*sz+x)*4;d[i]=u8(br+dl);d[i+1]=u8(bg+dl*0.94);d[i+2]=u8(bb+dl*0.86);d[i+3]=255;}
});
}
export function makePaperGrainTexture(hex:S,o:{grainStrength?:N;fiberStrength?:N;repeat?:N;seed?:N;size?:N}={}):DT{
const sz=o.size??256,gs=o.grainStrength??0.024,fs=o.fiberStrength??0.018,rep=o.repeat??12,sd=o.seed??4219,k=`p|${hex}|${gs}|${fs}|${rep}|${sd}|${sz}`,hit=texCache.get(k);
if(hit)return hit;const t=makeCottonPaperTexture(hex,{grainStrength:gs,fiberStrength:fs,repeat:rep,seed:sd,size:sz});texCache.set(k,t);return t;
}
export function makeWoodGrainTexture(hex:S,o:{contrast?:N;plankLines?:N;repeat?:N;seed?:N;size?:N}={}):DT{
const sz=o.size??256,ct=o.contrast??0.075,pl=o.plankLines??0,rep=o.repeat??3,sd=o.seed??7131;
return genTex(`w|${hex}|${ct}|${pl}|${rep}|${sd}|${sz}`,sz,rep,true,d=>{
const rn=prng(sd),[br,bg,bb]=hexToSrgbBytes(hex),rj=new Float32Array(sz);for(let y=0;y<sz;y++)rj[y]=(rn()-0.5)*0.45;
for(let y=0;y<sz;y++){const ny=y/sz,sm=pl>0&&abs(((ny*pl)%1)-0.5)>0.475?-ct*1.45:0;for(let x=0;x<sz;x++){const nx=x/sz,wp=sin(nx*PI*2+sin(ny*PI*4)*0.4)*0.14,sh=(sin((ny*18+wp*4)*PI*2)*0.55+sin((ny*74+nx*2)*PI*2)*0.25+rj[y]*0.35+(rn()-0.5)*0.18)*ct+sm,i=(y*sz+x)*4;d[i]=u8(br+sh*255);d[i+1]=u8(bg+sh*232);d[i+2]=u8(bb+sh*198);d[i+3]=255;}}
});
}
export function makePageEdgeTexture(o:{paperHex?:S;lineHex?:S;lineCount?:N;repeat?:N;size?:N}={}):DT{
const ph=o.paperHex??"#f6efe0",lh=o.lineHex??"#c7baa2",lc=o.lineCount??26,rep=o.repeat??1,sz=o.size??128;
return genTex(`pe|${ph}|${lh}|${lc}|${rep}|${sz}`,sz,rep,true,d=>{
const rn=prng(3109),[pr,pg,pb]=hexToSrgbBytes(ph),[lr0,lg0,lb0]=hexToSrgbBytes(lh);
for(let y=0;y<sz;y++){const phs=((y/sz)*lc)%1,b=phs<0.22?0.65+(0.22-phs)*1.1:0,tn=(rn()-0.5)*15.3;for(let x=0;x<sz;x++){const g=(rn()-0.5)*6.375,i=(y*sz+x)*4;d[i]=u8(lr(pr,lr0,b)+tn+g);d[i+1]=u8(lr(pg,lg0,b)+tn+g*0.9);d[i+2]=u8(lr(pb,lb0,b)+tn+g*0.8);d[i+3]=255;}}
});
}
export function makeContactShadowTexture(o:{colorHex?:S;falloff?:N;size?:N}={}):DT{
const ch=o.colorHex??"#0d1324",fo=o.falloff??1.85,sz=o.size??128;
return genTex(`cs|${ch}|${fo}|${sz}`,sz,null,false,d=>{
const [cr,cg,cb]=c255(ch).map(u8),hf=(sz-1)*0.5;
for(let y=0;y<sz;y++)for(let x=0;x<sz;x++){const ds=hypot((x-hf)/hf,(y-hf)/hf),i=(y*sz+x)*4;d[i]=cr;d[i+1]=cg;d[i+2]=cb;d[i+3]=u8((ds>=1?0:pow(max(0,1-ds),fo))*255);}
});
}
export function makeLightBeamTexture(hex="#ffe6b0",o:{intensity?:N;size?:N}={}):DT{
const inten=o.intensity??0.55,sz=o.size??128;
return genTex(`lb|${hex}|${inten}|${sz}`,sz,null,false,d=>{
const [cr,cg,cb]=c255(hex).map(u8);
for(let y=0;y<sz;y++){const v=y/(sz-1),lf=pow(SM.smoothstep(v),1.35)*(1-SM.smoothstep(max(0,(v-0.92)/0.08))*0.25);for(let x=0;x<sz;x++){const bp=pow(max(0,1-abs(x/(sz-1)-0.5)*2),1.65),i=(y*sz+x)*4;d[i]=cr;d[i+1]=cg;d[i+2]=cb;d[i+3]=u8(cl(lf*bp*inten)*255);}}
});
}
export function makeExteriorSkyBackdropTexture(topHex:S,botHex:S,o:{isNight?:B;silhouettes?:B;silhouetteHex?:S;size?:N}={}):DT{
const n=!!o.isNight,sil=o.silhouettes!==false,sh=o.silhouetteHex??(n?"#1a233a":"#7c8bb0"),sz=o.size??128;
return genTex(`es|${topHex}|${botHex}|${n}|${sil}|${sh}|${sz}`,sz,null,true,d=>{
const s01=(h:S)=>{const [r,g,b]=hexToSrgbBytes(h);return{r:r/255,g:g/255,b:b/255};};
const tc=s01(topHex),bc=s01(botHex),sc=s01(sh),wc=s01("#f7d472"),rn=prng(9021),rp=new Float32Array(sz),bs:B4[]=[[0.04,0.22,0.28,1],[0.2,0.36,0.21,0],[0.38,0.56,0.32,1],[0.58,0.76,0.24,0],[0.74,0.94,0.29,1]];
for(let x=0;x<sz;x++){const u=x/(sz-1);let h=0.11+sin(u*PI*3)*0.02;for(const [u0,u1,bh,g] of bs)if(u>=u0&&u<=u1)h=max(h,bh+(g?max(0,1-abs(u-(u0+u1)*0.5)/((u1-u0)*0.5))*0.08:0));rp[x]=h;}
for(let y=0;y<sz;y++){const v=y/(sz-1),tg=SM.smoothstep(v);for(let x=0;x<sz;x++){let r=lr(bc.r,tc.r,tg),g=lr(bc.g,tc.g,tg),b=lr(bc.b,tc.b,tg);if(n&&v>0.45&&rn()>0.994){r=lr(r,1,0.85);g=lr(g,0.97,0.85);b=lr(b,0.86,0.85);}if(sil&&v<rp[x]){r=sc.r;g=sc.g;b=sc.b;if(n&&v>0.06&&v<rp[x]-0.06&&x%14>=4&&x%14<=7&&y%12>=3&&y%12<=6&&(x*7+y*13)%5!==0){r=wc.r;g=wc.g;b=wc.b;}}const i=(y*sz+x)*4;d[i]=u8(r*255);d[i+1]=u8(g*255);d[i+2]=u8(b*255);d[i+3]=255;}}
});
}
export function addContactShadow(p:Obj,w:N,d:N,op=0.34,o:{x?:N;y?:N;z?:N;colorHex?:S;name?:S}={}):Msh{
const m=pln(max(0.05,w),max(0.05,d),bas({map:makeContactShadowTexture({colorHex:o.colorHex}),transparent:true,opacity:cl(op),depthWrite:false}));
m.name=o.name||"contactShadow";m.rotation.x=-PI/2;setP(m,o.x??0,o.y??0.003,o.z??0);
envTag(m);markInternalJointsAllowOverlap(m);p.add(m);return m;
}
export function makeSkinMaterial(skin:S,hex:S,o:Record<S,unknown>={}){
const color=col(hex);
return skin==="glass-ui"?new T.MeshPhysicalMaterial({color,roughness:0.18,metalness:0.08,transmission:0.32,thickness:0.25,...o}):std({color,roughness:skin==="clay-3d"?0.72:skin==="wooden-block"?0.62:0.86,metalness:skin==="wooden-block"?0.04:0.02,...o});
}
export function makeFoldPivot(x:N,z:N,rotY=0){const anchor=setP(grp(),x,0,z),hinge=grp();anchor.rotation.y=rotY;anchor.add(hinge);return{anchor,hinge};}
export function setFoldState(p:{anchor:Grp;hinge:Grp},u:N,ov=1.15){if(u<=0.001){p.anchor.visible=false;p.hinge.rotation.x=-PI/2;return;}p.anchor.visible=true;p.hinge.rotation.x=-PI*0.5*(1-SM.easeOutBack(u,ov));p.hinge.scale.set(1,cl(u*4,0.01,1),1);}
export function buildCaptionsFromTimings(wt:WordTimingsInput,s0:N,s1:N,o:BuildCaptionsOptions={}):CaptionItem[]{
const fps=max(1,o.fps??30),mnW=max(1,floor(o.minWords??4)),mxW=max(mnW,floor(o.maxWords??8)),mxC=max(16,floor(o.maxChars??46)),pS=o.pauseSplitSec??0.3,tS=o.tailHoldSec??0.08,dur=max(1/fps,s1-s0),totF=max(1,round(dur*fps));
type NW={text:S;s:N;e:N;sa?:CaptionAccent};
const nm=(ls:TimingWordInput[],sa?:CaptionAccent):NW[]=>ls.reduce<NW[]>((out,r)=>{if(!r)return out;const text=String(r.t??r.word??r.text??"").trim(),s=r.s??r.start??r.startSec,e=r.e??r.end??r.endSec;if(text&&isN(s)&&isF(s))out.push({text,s,e:isN(e)&&isF(e)&&e>=s?e:s+0.15,sa});return out;},[]);
let all:NW[]=[];
if(isA(wt))all=nm(wt);
else if(wt&&typeof wt==="object"){
if(wt.words?.length)all=nm(wt.words);
else if(wt.segments?.length)for(const sg of wt.segments){
if(!sg)continue;if(sg.words?.length){all.push(...nm(sg.words,sg.accent));continue;}
const st=String(sg.text??sg.t??"").trim(),a=sg.start??sg.s??sg.startSec,b=sg.end??sg.e??sg.endSec;if(!st||!isN(a)||!isN(b))continue;
const tks=st.split(/\s+/).filter(Boolean),tw=tks.reduce((ac,k)=>ac+max(1,k.length),0),sp=max(0.05,b-a);
let cur=a;for(const tk of tks){const wd=(max(1,tk.length)/tw)*sp;all.push({text:tk,s:cur,e:cur+wd,sa:sg.accent});cur+=wd;}
}
}
all.sort((a,b)=>a.s-b.s);
const sw=all.filter(w=>{const m=(w.s+w.e)*0.5;return m>=s0-1e-4&&m<s1-1e-4;});if(!sw.length)return[];
const chks:NW[][]=[];let buf:NW[]=[],bc=0;
for(let i=0;i<sw.length;i++){
const w=sw[i],nx=sw[i+1];buf.push(w);bc+=(buf.length>1?1:0)+w.text.length;
if(!nx||buf.length>=mxW||(buf.length>=mnW&&(/[.!?]["')\]]*$/.test(w.text)||nx.s-w.e>=pS||bc+1+nx.text.length>mxC))||(buf.length>=max(mnW,5)&&/[;:,—–-]["')\]]*$/.test(w.text))){chks.push(buf);buf=[];bc=0;}
}
if(buf.length)chks.push(buf);
if(chks.length>=2){
const la=chks[chks.length-1],pr=chks[chks.length-2];
if(la.length<mnW){if(pr.length+la.length<=mxW){pr.push(...la);chks.pop();}else if(pr.length>mnW&&!/[.!?]["')\]]*$/.test(pr[pr.length-1].text)&&la.length<min(3,mnW)){const nd=min(mnW-la.length,pr.length-mnW);if(nd>0)la.unshift(...pr.splice(pr.length-nd,nd));}}
}
const accOf=(idx:N,text:S,t0:N,t1:N,fs:N,fe:N,fb?:CaptionAccent):CaptionAccent|undefined=>{
const a=o.accents;if(typeof a==="function")return a({index:idx,text,t0,t1,frameStart:fs,frameEnd:fe})??fb;
if(isA(a)&&a.length){
if(typeof a[0]==="string")return(a as CaptionAccent[])[idx]??fb;
for(const r of a as CaptionAccentRule[])if(r.lineIndex===idx||(typeof r.match==="string"&&text.toLowerCase().includes(r.match.toLowerCase()))||(r.match instanceof RegExp&&r.match.test(text))||(isN(r.t0)&&isN(r.t1)&&(t0+t1)*0.5>=r.t0&&(t0+t1)*0.5<=r.t1))return r.accent;
}
return fb;
};
const items:CaptionItem[]=[];
for(let i=0;i<chks.length;i++){
const ch=chks[i],nx=chks[i+1],ls=max(0,ch[0].s-s0);let le=min(dur,ch[ch.length-1].e-s0+tS);
if(nx){const ns=max(0,nx[0].s-s0);if(le>ns)le=max(ch[ch.length-1].e-s0,ns);}
let fs=cl(floor(ls*fps),0,max(0,totF-1));
if(items.length){const pr=items[items.length-1];if(isN(pr.frameEnd)&&fs<pr.frameEnd){if(fs>(pr.frameStart??0)){pr.frameEnd=fs;pr.t1=fx(pr.frameEnd/fps,4);}else fs=min(totF-1,pr.frameEnd);}}
const fe=min(totF,max(fs+1,cl(ceil(le*fps),fs+1,totF))),t0=fx(fs/fps,4),t1=fx(fe/fps,4),text=ch.map(w=>w.text).join(" "),accent=accOf(i,text,t0,t1,fs,fe,ch.find(w=>w.sa)?.sa);
items.push(accent?{t0,t1,text,accent,frameStart:fs,frameEnd:fe}:{t0,t1,text,frameStart:fs,frameEnd:fe});
}
return items;
}
export function mountOnWall<X extends Obj>(o:X,wallZ:N,dir:1|-1=1,off=0.025,opts:{isEnvironmentSurface?:B}={}):X{
o.position.z=wallZ+(dir>=0?1:-1)*max(WALL_MOUNT_MIN_Z_OFFSET,abs(off));
if(opts.isEnvironmentSurface){envTag(o);o.traverse(c=>envTag(c));}return o;
}
export function mountOnFloor<X extends Obj>(o:X,by:N,lo=0.018,opts:MountOnFloorOptions={}):X{
const off=max(FLOOR_LAYER_MIN_Y_OFFSET,abs(lo));umw(o);
const b=b3Of(o),h=b.isEmpty()?0:b.max.y-b.min.y,rb=b.isEmpty()?0:b.min.y-o.position.y;
o.position.y=(h>=off?by:by+off)-rb;
if(opts.polygonOffset!==false){const pf=opts.polygonOffsetFactor??-1,pu=opts.polygonOffsetUnits??-1;o.traverse(c=>{const m=(c as Msh).material;if(!m)return;for(const mt of isA(m)?m:[m]){mt.polygonOffset=true;mt.polygonOffsetFactor=pf;mt.polygonOffsetUnits=pu;mt.needsUpdate=true;}});}
if(opts.isEnvironmentSurface)o.traverse(c=>envTag(c));
if(opts.allowCoplanar)o.traverse(c=>{c.userData.allowCoplanar=true;});
return o;
}
export function applyWingGlide(o:Obj,t:N,ts:N,d:N,fx0:N,tx:N){const u=SM.easeOutCubic(SM.seg(t,ts,d));o.visible=u>0.001;o.position.x=lr(fx0,tx,u);}
export function applyTopDrop(o:Obj,t:N,ts:N,d:N,fy:N,ty:N){const u=SM.easeOutBack(SM.seg(t,ts,d),0.9);o.visible=u>0.001;o.position.y=lr(fy,ty,u);}
export function markInternalJointsAllowOverlap<X extends Obj>(o:X):X{
const tg=(n:Obj)=>{n.userData.allowOverlap=true;const b=n.name||"joint";if(!b.includes(ALLOW_OVERLAP_TAG))n.name=`${b}${ALLOW_OVERLAP_TAG}`;};
tg(o);o.traverse(c=>{if((c as Msh).isMesh)tg(c);});return o;
}
export function createCompositeProp(name:S):CompositeProp{
const group=grp();group.name=name;group.userData.compositeProp=true;
return{group,addBody<X extends Obj>(o:X,n?:S):X{if(n)o.name=n;group.add(o);return o;},addJoint<X extends Obj>(o:X,n?:S):X{if(n)o.name=n;markInternalJointsAllowOverlap(o);group.add(o);return o;}};
}
const pMat=(h:S,gs=0.022,rep=6,seed?:N,r=0.88)=>std({map:makePaperGrainTexture(h,{grainStrength:gs,repeat:rep,seed}),roughness:r});
const wMat=(h:S,ct=0.07,rep=2,seed?:N,r=0.78,pl=0)=>std({map:makeWoodGrainTexture(h,{contrast:ct,repeat:rep,seed,plankLines:pl}),roughness:r,metalness:0.02});
export function setupStageLighting(sc:Scn,md:ResolvedMood,o:StageLightingOptions={}):StageLightingRig{
const l=md.lighting,sz=o.shadowMapSize??1536,fr=o.shadowFrustum??4,n=md.isNight;
const hemi=new T.HemisphereLight(o.skyColor??(n?"#8ea6d8":"#d6e4ff"),n?"#4a3b30":"#dfd3be",o.hemiIntensity??(n?0.32:0.34));
const key=new T.DirectionalLight(o.sunColor??l.sunColor??(n?"#ffe4b5":"#fff0ce"),o.sunIntensity??max(l.sunIntensity,n?1.35:2.25));
key.position.set(...l.sunPosition);key.castShadow=true;key.shadow.mapSize.set(sz,sz);key.shadow.bias=o.shadowBias??-0.0003;key.shadow.normalBias=o.shadowNormalBias??0.025;
Object.assign(key.shadow.camera,{near:0.5,far:26,left:-fr,right:fr,top:fr,bottom:-fr});
const rim=new T.DirectionalLight(l.rimColor,max(l.rimIntensity,n?0.55:0.42));rim.position.set(4.8,4.2,-4.6);sc.add(hemi,key,key.target,rim);
let practical:THREE.PointLight|null=null;
if(o.practicalLight??n){practical=new T.PointLight(o.practicalColor??"#ffd494",o.practicalIntensity??(n?2.4:0.9),o.practicalDistance??6.5,1.6);practical.position.set(...(o.practicalPos??[-0.45,1.35,0.35]));sc.add(practical);}
return{hemi,key,rim,practical};
}
export function buildCraftedRoom(o:CraftedRoomOptions={}):CraftedRoomResult{
const md=o.mood||resolveMoodPalette(o.theme||mergeTheme()),pal=md.palette,w=o.width??4.2,h=o.height??2.35,d=o.depth??3.4,g=grp(),mi=markInternalJointsAllowOverlap,es={isEnvironmentSurface:true},ni=md.isNight;g.name=o.name||"craftedRoom";
const wH=o.wallColor??(ni?"#2b334b":pal.surface),tH=o.trimColor??(ni?"#3a425c":pal.surfaceAlt),fH=o.floorColor??(ni?"#4b3b30":pal.woodSide||"#c29b6c"),rH=o.rugColor??(ni?"#4c4252":pal.surfaceAlt);
const floor=envTag(pln(w+4,d+4,wMat(fH,0.065,4,7131,0.86,6)));floor.name="craftedFloor";floor.rotation.x=-PI/2;floor.receiveShadow=true;g.add(floor);
const [rw,rd]=o.rugSize??[w*0.72,d*0.68],rug=setP(boxM(rw,0.018,rd,pMat(rH,0.028,10,4219,0.94)),0,0,0.25);rug.name="craftedRug";rug.receiveShadow=true;mountOnFloor(rug,0,0.018,{...es,polygonOffset:true});mi(rug);g.add(rug);
const wp=createCompositeProp(`${g.name}_backWall`),wz=0.06,body=envTag(setP(boxM(w,h,wz*2,pMat(wH,0.026,8,4219,0.9)),0,h*0.5,0));body.receiveShadow=true;wp.addBody(body,"roomWallBody");
const tm=pMat(tH,0.018,6,4219,0.84),wm=wMat(pal.woodDark||"#6b5038",0.06,2),wh=min(0.68,h*0.3),addW=(m:Obj,y:N,off:N,n:S,x=0)=>{mountOnWall(setP(m,x,y,0),wz,1,off,es);wp.addJoint(m,n);},pw=(w-0.46)/4;
addW(boxM(w-0.04,wh,0.016,tm),wh*0.5,0.022,"roomWainscotBand");
for(let i=0;i<4;i++)addW(boxM(pw*0.78,wh*0.58,0.012,pMat(wH,0.02,4,4219+i*37)),wh*0.52,0.032,`roomWainscotPanel_${i}`,-w*0.5+0.23+pw*(i+0.5));
addW(boxM(w,0.09,0.022,wm),0.045,0.028,"roomBaseboard");addW(boxM(w,0.048,0.028,wm),wh+0.02,0.032,"roomChairRail");
let windowGroup:Grp|null=null,lightShaft:Msh|null=null;
if(o.window!==false){
const wc=o.window||{},wx=wc.x??-0.78,wy=wc.y??1.44,ww=wc.w??1.02,wht=wc.h??0.92,ft=0.052,fd=0.042;
windowGroup=setP(grp(),wx,wy,0);windowGroup.name="craftedWindow";mountOnWall(windowGroup,wz,1,0.026,es);
windowGroup.add(mi(envTag(pln(ww,wht,bas({map:makeExteriorSkyBackdropTexture(wc.skyTop??pal.skyTop,wc.skyBottom??pal.skyBottom,{isNight:ni,silhouettes:wc.silhouettes!==false})})))));
[[0,wht*0.5+ft*0.4,ww+ft*2,ft,fd],[0,-wht*0.5-ft*0.45,ww+ft*2.4,ft*1.1,fd*1.45],[-ww*0.5-ft*0.4,0,ft,wht,fd],[ww*0.5+ft*0.4,0,ft,wht,fd],[0,0,ww,0.026,0.022],[0,0,0.026,wht,0.022]].forEach(([a,b,c,e,f],i)=>{const m=mi(envTag(setP(boxM(c,e,f,wm),a,b,0.015)));m.name=`winFrame_${i}`;windowGroup!.add(m);});
wp.addJoint(windowGroup,"roomWindowGroup");
if(wc.lightShaft!==false){lightShaft=envTag(setP(pln(ww*1.25,1.85,bas({map:makeLightBeamTexture(wc.lightShaftColor??(ni?"#9ab6f2":"#ffe7b3"),{intensity:0.72}),transparent:true,opacity:wc.lightShaftOpacity??(ni?0.24:0.34),depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})),wx+0.34,wy-0.62,wz+0.46));lightShaft.name="windowLightShaft";lightShaft.rotation.set(-0.34,0.18,-0.26);wp.addJoint(lightShaft,"roomLightShaft");}
}
setP(wp.group,0,0,-d*0.42);g.add(wp.group);
if(o.sideWalls){const sm=pMat(wH,0.024,6,5521,0.9);for(const sx of[-1,1]){const sw=mi(envTag(setP(boxM(0.1,h,d,sm),sx*w*0.5,h*0.5,0)));sw.receiveShadow=true;g.add(sw);}}
return{group:g,backWall:wp.group,floor,rug,windowGroup,lightShaft};
}
export const buildRoom=buildCraftedRoom;
export function buildCraftedDesk(o:CraftedDeskOptions={}):CraftedDeskResult{
const pal=o.mood?.palette||(o.theme||mergeTheme()).palette,w=o.width??1.18,d=o.depth??0.58,h=o.height??0.46,th=0.048,cp=createCompositeProp(o.name||"craftedDesk");
const tm=wMat(o.woodTopHex??pal.woodTop??"#c99f6d",0.08,2,7131,0.72),bm=wMat(o.woodBodyHex??pal.woodSide??"#a87e4f",0.07,2,8011,0.78),dm=wMat(o.woodDarkHex??pal.woodDark??"#735334",0.06,2,8423,0.8),br=std({color:col(o.brassHex??pal.gold??"#d4ad55"),roughness:0.32,metalness:0.68}),top=setP(boxM(w,th,d,tm),0,h-th*0.5,0);
top.castShadow=top.receiveShadow=true;cp.addBody(top,"deskTop");addJ(cp,boxM(w+0.024,0.016,d+0.024,dm),0,h-th-0.008,0,"deskBevelTrim").userData.allowCoplanar=true;
const bl=addJ(cp,boxM(w*0.46,0.006,d*0.6,pMat(o.blotterHex??(o.mood?.isNight?"#26344d":"#3a4d6e"),0.02,6,4219,0.9)),0,h+0.003,0.02,"deskBlotter"),ah=0.115,dc=max(1,min(3,o.drawerCount??2)),dw=(w-0.18)/dc-0.03,lh=h-th,lg=cyl(0.028,0.02,lh,8),fg=cyl(0.022,0.021,0.042,8);
bl.receiveShadow=true;mountOnFloor(bl,h,0.016,{polygonOffset:true,allowCoplanar:true});bl.position.y=h+0.003;addJ(cp,boxM(w-0.1,ah,d-0.1,bm),0,h-th-ah*0.5,0,"deskApron").castShadow=true;
for(let i=0;i<dc;i++){const dx=-((dc-1)*0.5)*(dw+0.03)+i*(dw+0.03),dy=h-th-ah*0.5,dz=(d-0.1)*0.5;addJ(cp,boxM(dw,ah*0.72,0.016,tm),dx,dy,dz+0.008,`drawerFace_${i}`);addJ(cp,boxM(0.065,0.014,0.016,br),dx,dy,dz+0.022,`drawerHandle_${i}`);}
for(const sx of[-1,1])for(const sz of[-1,1]){const lx=sx*(w*0.5-0.075),lz=sz*(d*0.5-0.075),tg=`${sx>0?"R":"L"}_${sz>0?"F":"B"}`;addJ(cp,msh(lg,dm),lx,lh*0.5,lz,`deskLeg_${tg}`).castShadow=true;addJ(cp,msh(fg,br),lx,0.021,lz,`deskFerrule_${tg}`);}
if(o.contactShadow!==false)addContactShadow(cp.group,w*1.18,d*1.24,0.36);return{group:cp.group,surfaceY:h,composite:cp};
}
export const buildDesk=buildCraftedDesk;
export function buildCraftedBookshelf(o:CraftedBookshelfOptions={}):CraftedBookshelfResult{
const pal=o.mood?.palette||(o.theme||mergeTheme()).palette,w=o.width??0.92,h=o.height??1.18,d=o.depth??0.28,sc=max(2,min(5,o.shelves??3)),rn=prng(o.seed??6143),wh=o.woodHex??pal.woodDark??"#7c5a38",cp=createCompositeProp(o.name||"craftedBookshelf"),bp=o.bookColors?.length?o.bookColors:["#324a78","#b85a3a","#4b6b58","#8c6d46","#5c4a72","#c48c3e","#2b3c5c"];
const wm=wMat(wh,0.08,2),bm=std({map:makeWoodGrainTexture(wh,{contrast:0.05,repeat:2,seed:9101}),color:col("#d9cdb8"),roughness:0.88}),pg=std({map:makePageEdgeTexture({lineCount:16}),roughness:0.9}),br=std({color:col(pal.gold||"#d4ad55"),roughness:0.34,metalness:0.64}),iw=w-0.09,bh=(h-0.08)/sc;
cp.addBody(setP(boxM(w-0.04,h-0.02,0.018,bm),0,h*0.5,-d*0.5+0.01),"shelfBack");
for(const sx of[-1,1])addJ(cp,boxM(0.036,h,d,wm),sx*(w*0.5-0.018),h*0.5,0,`shelfSide_${sx>0?"R":"L"}`).castShadow=true;
addJ(cp,boxM(w+0.04,0.04,d+0.03,wm),0,h+0.01,0.01,"shelfCrown").castShadow=true;
for(let s=0;s<=sc;s++){const sy=0.03+s*bh;addJ(cp,boxM(w-0.04,0.028,d-0.01,wm),0,sy,0,`shelfPlank_${s}`).receiveShadow=true;if(s>0&&s<sc)for(const sx of[-1,1])addJ(cp,boxM(0.018,0.055,0.075,br),sx*(iw*0.5-0.02),sy-0.035,0.02,`shelfBracket_${s}_${sx>0?"R":"L"}`);}
for(let s=0;s<sc;s++){
const by=0.044+s*bh,rl=iw*0.5-(s===sc-1&&o.includeAccent!=="none"?0.22:0.08);let cx=-iw*0.5+0.02,bi=0;
while(cx<rl-0.055){
const bw=0.034+rn()*0.032,bht=bh*(0.62+rn()*0.23),bd=d*(0.64+rn()*0.16),cm=pMat(bp[floor(rn()*bp.length)],0.022,3,3000+s*100+bi,0.84),bg=grp(),cv=setP(boxM(bw,bht,bd,[cm,cm,pg,cm,cm,pg]),0,bht*0.5,0);cv.castShadow=true;bg.add(cv);
for(const [ry,hh] of[[0.74,0.014],[0.24,0.01]])bg.add(setP(boxM(bw+0.002,hh,0.006,br),0,bht*ry,bd*0.5+0.001));
if(cx+bw+0.09>=rl&&s<sc-1){bg.rotation.z=0.22;addJ(cp,bg,cx+bw*0.5+0.035,by,0.01,`book_${s}_${bi}`);break;}
addJ(cp,bg,cx+bw*0.5,by,(rn()-0.5)*0.018,`book_${s}_${bi}`);cx+=bw+0.005;bi++;
}
if(s===sc-1&&o.includeAccent!=="none"){
if((o.includeAccent??"plant")==="bookend")addJ(cp,boxM(0.06,0.14,0.12,br),rl+0.05,by+0.07,0.02,"shelfBookend");
else{const pt=grp(),lm=pMat("#537d5d",0.02,3,4219,0.85);pt.userData.allowCoplanar=true;pt.add(setP(msh(cyl(0.052,0.038,0.075,10),pMat("#c6784e",0.024,3)),0,0.038,0));for(let lf=0;lf<5;lf++){const a=(lf/5)*PI*2,m=setP(msh(new T.ConeGeometry(0.028,0.09,5),lm),cos(a)*0.026,0.098,sin(a)*0.026);m.rotation.set(sin(a)*0.45,a,-cos(a)*0.45);pt.add(m);}addJ(cp,pt,rl+0.09,by,0.02,"shelfPottedPlant");}
}
}
if(o.contactShadow!==false)addContactShadow(cp.group,w*1.15,d*1.45,0.35);return{group:cp.group,composite:cp};
}
export const buildBookshelf=buildCraftedBookshelf;
export function buildPaperStack(o:PaperStackOptions={}):PaperStackResult{
const n=max(3,min(14,o.sheets??7)),w=o.width??0.24,d=o.depth??0.31,sh=o.sheetHeight??0.012,ph=o.paperHex??"#f8f3e8",rn=prng(o.seed??2207),cp=createCompositeProp(o.name||"craftedPaperStack");cp.group.userData.allowCoplanar=true;
const tm=pMat(ph,0.02,4),sm=std({map:makePageEdgeTexture({paperHex:ph,lineCount:8}),roughness:0.9}),geo=new T.BoxGeometry(w,sh,d);
for(let i=0;i<n;i++){const top=i===n-1,ft=top&&o.accentTopHex?pMat(o.accentTopHex,0.018,4,4219,0.86):tm,m=setP(msh(geo,[sm,sm,ft,tm,sm,sm]),(rn()-0.5)*0.01,sh*0.5+i*(sh+0.0012),(rn()-0.5)*0.01);m.rotation.y=(((rn()-0.5)*7.2)*PI)/180;m.castShadow=i===0||top;m.receiveShadow=true;if(sh<0.012)m.userData.allowCoplanar=true;if(i===0)cp.addBody(m,"paperStackBase");else cp.addJoint(m,`paperSheet_${i}`);}
if(o.contactShadow!==false)addContactShadow(cp.group,w*1.24,d*1.22,0.28);return{group:cp.group,height:n*(sh+0.0012),composite:cp};
}
export function buildProbeFrames(tot:N,beats?:Record<S,N>,fps=30,maxF=12):N[]{
const la=max(0,tot-1),raw=new Set<N>([min(la,round(fps*0.5)),floor(la*0.5),max(0,la-round(fps*0.3))]);
if(beats)for(const s of Object.values(beats))if(Number.isFinite(s))raw.add(cl(round((s+0.35)*fps),0,la));
const srt=[...raw].sort((a,b)=>a-b);return srt.length<=maxF?srt:[...new Set(Array.from({length:maxF},(_,i)=>srt[round((i*(srt.length-1))/(maxF-1))]))];
}
export function checkOuterPropClearance(items:{name:S;object:Obj}[],minPen=0.015):{a:S;b:S;overlapDepth:N}[]{
const bxs=items.map(it=>{it.object.updateWorldMatrix(true,true);const box=new T.Box3();it.object.traverse(c=>{if((c as Msh).isMesh&&c.visible&&!c.userData?.allowOverlap)box.expandByObject(c);});return{name:it.name,box};}),out:{a:S;b:S;overlapDepth:N}[]=[],sz=v3();
for(let i=0;i<bxs.length;i++)if(!bxs[i].box.isEmpty())for(let j=i+1;j<bxs.length;j++){if(bxs[j].box.isEmpty()||!bxs[i].box.intersectsBox(bxs[j].box))continue;bxs[i].box.clone().intersect(bxs[j].box).getSize(sz);const dp=min(sz.x,sz.y,sz.z);if(dp>=minPen)out.push({a:bxs[i].name,b:bxs[j].name,overlapDepth:fx(dp,4)});}
return out;
}
const effVis=(o:Obj)=>{for(let c:Obj|null=o;c;c=c.parent)if(!c.visible)return false;return true;};
const isDesc=(c:Obj,a:Obj)=>{for(let k:Obj|null=c;k;k=k.parent)if(k===a)return true;return false;};
const hasTag=(o:Obj,k:S)=>{for(let c:Obj|null=o;c;c=c.parent)if(c.userData?.[k])return true;return false;};
const minS=(o:Obj)=>{const p=v3(),q=new T.Quaternion(),s=v3();o.matrixWorld.decompose(p,q,s);return min(abs(s.x),abs(s.y),abs(s.z));};
const corners=(b:B3)=>[0,1,2,3,4,5,6,7].map(i=>v3(i&4?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&1?b.max.z:b.min.z));
function projPts(pts:Vec3[],cam:Cam,w:N,h:N):ScreenBox2D|null{
let xMin=Infinity,yMin=Infinity,xMax=-Infinity,yMax=-Infinity,nd=Infinity,ds=0,inf=0;const cs=v3(),ndc=v3();
for(const p of pts){cs.copy(p).applyMatrix4(cam.matrixWorldInverse);const dp=-cs.z;if(dp>0.05){inf++;if(dp<nd)nd=dp;ds+=dp;}ndc.copy(p).project(cam);const sx=(ndc.x*0.5+0.5)*w,sy=(-ndc.y*0.5+0.5)*h;if(sx<xMin)xMin=sx;if(sx>xMax)xMax=sx;if(sy<yMin)yMin=sy;if(sy>yMax)yMax=sy;}
return !inf||!isF(xMin)?null:{xMin,yMin,xMax,yMax,nearestDepth:nd,centerDepth:ds/inf};
}
const bPx=(s:ScreenBox2D):B4=>[f1(s.xMin),f1(s.yMin),f1(s.xMax),f1(s.yMax)],cNm=(m:Msh,fb="mesh")=>(m.name||m.parent?.name||fb).replace(ALLOW_OVERLAP_TAG,"");
const ovR=(ax1:N,ay1:N,ax2:N,ay2:N,bx1:N,by1:N,bx2:N,by2:N)=>{const ox=min(ax2,bx2)-max(ax1,bx1),oy=min(ay2,by2)-max(ay1,by1);return ox<=0||oy<=0?0:(ox*oy)/(max(1e-3,ax2-ax1)*max(1e-3,ay2-ay1));};
function getChars(sc:Scn){
const out:{name:S;root:Obj;mesh:Msh;fr:FaceRegionSpec}[]=[];
sc.traverse(o=>{const m=o as Msh,u=m.userData;if(!m.isMesh||u?.allowOverlap||!u?.isCharacter||!effVis(m))return;const rt=(u.characterRoot as Obj)||m.parent||m,fr=u.faceRegion as Partial<FaceRegionSpec>|undefined;out.push({name:String(u.characterName||rt.name||m.name||"character"),root:rt,mesh:m,fr:{yMin:fr?.yMin??0.58,yMax:fr?.yMax??0.96,xPad:fr?.xPad??0.16}});});
return out;
}
const fChars=(sc:Scn)=>getChars(sc).filter(c=>!hasTag(c.mesh,"isBackgroundExtra")&&!c.root.userData?.isBackgroundExtra&&minS(c.root)>=0.05);
const pObj=(o:Obj,cam:Cam,w:N,h:N)=>{const b=b3Of(o);return b.isEmpty()?null:projPts(corners(b),cam,w,h);};
function skipOcc(m:Msh,b?:B3,sz?:Vec3):B{
if(/^(sky|skydome|floor|stagefloor|stagemat|ground|groundplane)$/i.test(m.name||"")||/^skypanel/i.test(m.name||""))return true;
const mt=(isA(m.material)?m.material[0]:m.material) as (Mat&{transparent?:B;opacity?:N;depthWrite?:B;blending?:N})|undefined;
return !!(mt?.transparent&&((mt.opacity??1)<=0.08||(mt.depthWrite===false&&((mt.opacity??1)<=0.5||mt.blending===T.AdditiveBlending))))||!!(b&&sz&&sz.y<=0.08&&b.max.y<=0.12);
}
export function checkOcclusionBypass(sc:Scn):OcclusionBypassFinding[]{
umw(sc);const out:OcclusionBypassFinding[]=[],sz=v3(),seen=new Set<S>();
sc.traverse(ob=>{const m=ob as Msh;if(!m.isMesh||!effVis(m)||!hasTag(m,"ignoreOcclusionCheck"))return;const b=b3Of(m);if(b.isEmpty())return;b.getSize(sz);if(skipOcc(m,b,sz)||b.max.y<=0.15)return;const nm=cNm(m);if(!seen.has(nm)){seen.add(nm);out.push({mesh:nm,maxY:fx(b.max.y)});}});
return out;
}
export function checkFaceOcclusion2D(sc:Scn,cam:Cam,w=1080,h=1920,o:{minOverlapRatio?:N;minBodyOverlapRatio?:N;depthEpsilon?:N}={}):FaceOcclusionFinding[]{
umw(sc);umw(cam);const minR=o.minOverlapRatio??0.08,bodyR=o.minBodyOverlapRatio??0.35,eps=o.depthEpsilon??0.04,chars=getChars(sc);if(!chars.length)return[];
const cands:{mesh:Msh;name:S;s:ScreenBox2D}[]=[],sz=v3(),out:FaceOcclusionFinding[]=[];
sc.traverse(ob=>{const m=ob as Msh;if(!m.isMesh||!effVis(m))return;const b=b3Of(m);if(b.isEmpty())return;b.getSize(sz);if(skipOcc(m,b,sz)||(sz.x>18&&sz.z>18&&b.max.y<=0.15))return;const s=projPts(corners(b),cam,w,h);if(s)cands.push({mesh:m,name:cNm(m,"prop"),s});});
const hit=(n:S,bx:ScreenBox2D|null,cd:{name:S;s:ScreenBox2D},th:N,region:"face"|"body-buried")=>{if(!bx||cd.s.nearestDepth>=bx.centerDepth-eps)return false;const r=ovR(bx.xMin,bx.yMin,bx.xMax,bx.yMax,cd.s.xMin,cd.s.yMin,cd.s.xMax,cd.s.yMax);if(r<th)return false;out.push({character:n,occluder:cd.name,overlapRatio:fx(r),faceBoxPx:bPx(bx),occluderBoxPx:bPx(cd.s),faceDepth:fx(bx.centerDepth),occluderDepth:fx(cd.s.nearestDepth),region});return true;};
for(const ch of chars){
const fb=b3Of(ch.mesh);if(fb.isEmpty())continue;fb.getSize(sz);
const pS=(y0:N)=>projPts(corners(new T.Box3(v3(fb.min.x+sz.x*ch.fr.xPad,fb.min.y+sz.y*y0,fb.min.z),v3(fb.max.x-sz.x*ch.fr.xPad,fb.min.y+sz.y*ch.fr.yMax,fb.max.z))),cam,w,h),fs=pS(ch.fr.yMin),bs=pS(0.25);
if(fs||bs)for(const cd of cands)if(cd.mesh!==ch.mesh&&!isDesc(cd.mesh,ch.root)&&!hit(ch.name,fs,cd,minR,"face"))hit(ch.name,bs,cd,bodyR,"body-buried");
}
return out;
}
const FP_EXCL_RX=/^(sky|skydome|skypanel|floor|stagefloor|stagemat|ground|groundplane|contactshadow|windowlightshaft|craftedfloor|craftedrug|craftedwindow|quietinteriorwall|wall|backwall|sidewall|roomwall|bookshelf|shelf|door|window|hills|plinth|medallion|rug|backdrop)/i;
const FP_EXCL_END_RX=/(contactshadow|_cs|_back|lightshaft|skydome|stagefloor|backdrop|bookshelf|hills|plinth|rug)$/i;
const FP_NAME_RX=/(card|sign|board|screen|plaque|banner|checklist|laptopscreen|notice|slate|poster|chart|ticket|memo|plate)/i;
const FP_NON_FACE_RX=/(body|frame|post|leg|stand|base|trim|bevel|border|rack|stack|shelf|desk|table|wall|floor|arch|door|window|cab|cabinet|podium|pedestal|switchboard|baseboard|keyboard|cupboard|sideboard|console)/i;
const FP_WORLD_ROOT_RX=/^(craftedroom|scene|root|world|stage|environment|backdrop)/i;
const hasReadableTex=(m:Msh)=>{const ms=isA(m.material)?m.material:[m.material];for(const mt of ms){const mp=(mt as (Mat&{map?:Tex&{isCanvasTexture?:B;isDataTexture?:B}})|undefined)?.map;if(mp&&(mp.isCanvasTexture||(mp.isTexture&&!mp.isDataTexture)))return true;}return false;};
function fpRoot(m:Msh,sc:Scn):Obj{
for(let c:Obj|null=m;c&&c!==sc;c=c.parent)if(c.userData?.isFocalProp)return c;
const p=m.parent;
if(p&&p!==sc&&!(p as Scn).isScene&&p.children.length<=6&&!FP_WORLD_ROOT_RX.test((p.name||"").replace(ALLOW_OVERLAP_TAG,""))&&p.children.every(ch=>(ch as Msh).isMesh||/contactshadow|_cs/i.test(ch.name||"")))return p;
return m;
}
function fpName(m:Msh,rt:Obj):S{
const mn=(m.name||"").replace(ALLOW_OVERLAP_TAG,""),rn=(rt.name||"").replace(ALLOW_OVERLAP_TAG,""),pn=(m.parent?.name||"").replace(ALLOW_OVERLAP_TAG,"");
if(rt!==m&&rt.userData?.isFocalProp&&rn&&rn!=="joint")return rn;
if(mn&&mn!=="joint"&&!/(?:_front|_face)$/i.test(mn))return mn;
if(rn&&rn!=="joint")return rn;
if(pn&&pn!=="joint")return pn;
for(let c:Obj|null=m.parent;c&&!(c as Scn).isScene;c=c.parent){const cn=(c.name||"").replace(ALLOW_OVERLAP_TAG,"");if(cn&&cn!=="joint"&&!FP_WORLD_ROOT_RX.test(cn))return cn;}
return "focalProp";
}
function fpIntentReason(m:Msh,rt:Obj):S{
for(let c:Obj|null=m;c;c=c.parent){const r=c.userData?.intentionalOcclusionReason;if(typeof r==="string"&&r.trim().length>=10)return r.trim();if(c===rt)break;}
const r2=rt.userData?.intentionalOcclusionReason;return typeof r2==="string"&&r2.trim().length>=10?r2.trim():"";
}
function isFocalPropMesh(m:Msh,sc:Scn):B{
if(!m.isMesh||!effVis(m)||!m.geometry)return false;
if(hasTag(m,"isCharacter")||hasTag(m,"isFloor")||hasTag(m,"isBackdropWall")||hasTag(m,"isBackgroundExtra")||hasTag(m,"isBackgroundProp"))return false;
const exp=hasTag(m,"isFocalProp");
if(!exp&&hasTag(m,"isEnvironmentSurface"))return false;
const mt=(isA(m.material)?m.material[0]:m.material) as (Mat&{transparent?:B;opacity?:N;depthWrite?:B;blending?:N})|undefined;
if(mt?.transparent&&((mt.opacity??1)<=0.15||(mt.depthWrite===false&&((mt.opacity??1)<=0.5||mt.blending===T.AdditiveBlending))))return false;
const rt=fpRoot(m,sc),nm=fpName(m,rt),mn=(m.name||"").replace(ALLOW_OVERLAP_TAG,"");
if(!exp&&(FP_EXCL_RX.test(nm)||FP_EXCL_END_RX.test(nm)||FP_EXCL_END_RX.test(mn)))return false;
const hasTex=hasReadableTex(m);
if(hasTex)return true;
if(exp){let sibTex=false;if(rt!==m)rt.traverse(c=>{if(c!==m&&(c as Msh).isMesh&&effVis(c)&&hasReadableTex(c as Msh))sibTex=true;});return !sibTex;}
if(FP_NAME_RX.test(nm)&&!FP_NON_FACE_RX.test(mn)&&!FP_NON_FACE_RX.test(nm)){
const scope=rt!==m?rt:(m.parent&&m.parent!==sc&&!(m.parent as Scn).isScene&&!FP_WORLD_ROOT_RX.test((m.parent.name||"").replace(ALLOW_OVERLAP_TAG,""))?m.parent:null);
let sibTex=false;if(scope)scope.traverse(c=>{if(c!==m&&(c as Msh).isMesh&&effVis(c)&&hasReadableTex(c as Msh))sibTex=true;});
return !sibTex;
}
return false;
}
function sampleFacePts(m:Msh,camPos:Vec3,grid:N,ins:N):Vec3[]{
const g=m.geometry;if(!g.boundingBox)g.computeBoundingBox();const lb=g.boundingBox;if(!lb||lb.isEmpty())return[];
const ls=v3();lb.getSize(ls);const mt=(isA(m.material)?m.material[0]:m.material) as (Mat&{side?:N})|undefined;
const inv=new T.Matrix4().copy(m.matrixWorld).invert(),cloc=camPos.clone().applyMatrix4(inv),pts:Vec3[]=[];
const gN=max(2,round(grid)),us=Array.from({length:gN},(_,i)=>lr(ins,1-ins,gN===1?0.5:i/(gN-1)));
if(ls.z<=ls.x&&ls.z<=ls.y){
const cz=(lb.min.z+lb.max.z)*0.5,fs=cloc.z>=cz?1:-1;if(mt&&mt.side===T.FrontSide&&fs<0)return[];
const fz=fs>0?lb.max.z:lb.min.z;for(const u of us)for(const v of us)pts.push(v3(lr(lb.min.x,lb.max.x,u),lr(lb.min.y,lb.max.y,v),fz).applyMatrix4(m.matrixWorld));
}else if(ls.x<=ls.y&&ls.x<=ls.z){
const cx=(lb.min.x+lb.max.x)*0.5,fx0=cloc.x>=cx?lb.max.x:lb.min.x;for(const u of us)for(const v of us)pts.push(v3(fx0,lr(lb.min.y,lb.max.y,u),lr(lb.min.z,lb.max.z,v)).applyMatrix4(m.matrixWorld));
}else{
const cy=(lb.min.y+lb.max.y)*0.5,fy0=cloc.y>=cy?lb.max.y:lb.min.y;for(const u of us)for(const v of us)pts.push(v3(lr(lb.min.x,lb.max.x,u),fy0,lr(lb.min.z,lb.max.z,v)).applyMatrix4(m.matrixWorld));
}
return pts;
}
export function checkFocalPropOcclusion2D(sc:Scn,cam:Cam,w=1080,h=1920,o:{depthEpsilon?:N;gridSize?:N;inset?:N;minBlockedSamples?:N;minBlockedRatio?:N}={}):FocalPropOcclusionFinding[]{
umw(sc);umw(cam);
const eps=o.depthEpsilon??0.02,grid=o.gridSize??5,ins=o.inset??0.05,minBlk=o.minBlockedSamples??1,minR=o.minBlockedRatio??0.04;
const camPos=v3();cam.getWorldPosition(camPos);
const props:{mesh:Msh;root:Obj;name:S;b:B3;s:ScreenBox2D}[]=[],occs:{mesh:Msh;name:S;s:ScreenBox2D;isChar:B}[]=[],sz=v3(),out:FocalPropOcclusionFinding[]=[];
sc.traverse(ob=>{
const m=ob as Msh;if(!m.isMesh||!effVis(m)||!m.geometry)return;
const b=b3Of(m);if(b.isEmpty())return;b.getSize(sz);
const s=projPts(corners(b),cam,w,h);if(!s)return;
if(isFocalPropMesh(m,sc)){
if(max(sz.x,sz.y,sz.z)>=0.08&&s.xMax>0&&s.xMin<w&&s.yMax>0&&s.yMin<h){const rt=fpRoot(m,sc);props.push({mesh:m,root:rt,name:fpName(m,rt),b,s});}
}
if(!hasTag(m,"isFloor")&&!hasTag(m,"isBackdropWall")&&!skipOcc(m,b,sz)&&!(sz.x>18&&sz.z>18&&b.max.y<=0.15)){
const onm=fpName(m,m.parent&&m.parent!==sc&&!(m.parent as Scn).isScene?m.parent:m);
occs.push({mesh:m,name:onm,s,isChar:hasTag(m,"isCharacter")});
}
});
if(!props.length||!occs.length)return out;
const rc=new T.Raycaster(),dir=v3(),ndc=v3();
for(const pr of props){
const pts=sampleFacePts(pr.mesh,camPos,grid,ins);if(!pts.length)continue;
let maxD=0;for(const p of pts){const d=camPos.distanceTo(p);if(d>maxD)maxD=d;}
const local=occs.filter(oc=>oc.mesh!==pr.mesh&&!isDesc(oc.mesh,pr.root)&&oc.s.nearestDepth<maxD-eps&&oc.s.xMax>pr.s.xMin&&oc.s.xMin<pr.s.xMax&&oc.s.yMax>pr.s.yMin&&oc.s.yMin<pr.s.yMax).sort((a,b)=>a.s.nearestDepth-b.s.nearestDepth);
if(!local.length)continue;
let vis=0,blk=0;const hitsByName=new Map<S,N>();
for(const p of pts){
ndc.copy(p).project(cam);if(ndc.z<-1||ndc.z>1||abs(ndc.x)>1||abs(ndc.y)>1)continue;
vis++;dir.copy(p).sub(camPos);const dist=dir.length();if(dist<=eps+0.05)continue;
dir.divideScalar(dist);rc.set(camPos,dir);rc.near=0.05;rc.far=dist-eps;
for(const oc of local){
const hs=rc.intersectObject(oc.mesh,false);if(!hs.length)continue;
if(oc.isChar&&hs[0].uv&&(hs[0].uv.x<0.14||hs[0].uv.x>0.86||hs[0].uv.y<0.04||hs[0].uv.y>0.96))continue;
blk++;hitsByName.set(oc.name,(hitsByName.get(oc.name)||0)+1);break;
}
}
if(vis>0&&blk>=minBlk){
const br=blk/vis;if(br<minR)continue;
let topN="",topC=0;for(const [k,v] of hitsByName.entries())if(v>topC){topN=k;topC=v;}
const reason=fpIntentReason(pr.mesh,pr.root);
out.push({propName:pr.name,occluderName:topN||"prop",blockedRatio:fx(br),blockedSamples:blk,visibleSamples:vis,...(reason?{intentional:true,reason}:{})});
}
}
return out;
}
const POSE_SRC_RX=/^(?:.*[\\/])?([^\\/?#]+?)(?:\.(?:png|jpe?g|webp|svg))?(?:[?#].*)?$/i;
function extractCharPose(m:Msh,rt:Obj,charName:S):{charKey:S;poseName:S;motifReason:S}{
const u=m.userData||{},ru=rt.userData||{};
let raw=String(ru.poseName||u.poseName||ru.currentSprite||u.currentSprite||"").trim();
if(!raw){
const mt=(isA(m.material)?m.material[0]:m.material) as (Mat&{map?:Tex&{image?:{src?:S;currentSrc?:S};source?:{data?:{src?:S}}}}) |undefined;
const mp=mt?.map;
raw=String(mp?.userData?.poseName||mp?.userData?.spriteName||mp?.name||mp?.image?.currentSrc||mp?.image?.src||mp?.source?.data?.src||"").trim();
}
const sm=raw.match(POSE_SRC_RX),poseName=(sm?sm[1]:raw)||"defaultPose";
let charKey=String(ru.characterId||u.characterId||"").trim().toLowerCase();
if(!charKey){
const pm=poseName.match(/^([a-z]+)(?:[A-Z]|[-_])/);
if(pm&&!/^(frame|sprite|tex|img|pose|char)$/i.test(pm[1]))charKey=pm[1].toLowerCase();
else charKey=charName.replace(/(?:[_\-\s]*[Aa]?\d+)+$/,"").trim().toLowerCase()||charName.toLowerCase();
}
const mr=ru.allowIntentionalMotifReason||u.allowIntentionalMotifReason;
const motifReason=typeof mr==="string"&&mr.trim().length>=10?mr.trim():"";
return{charKey,poseName,motifReason};
}
export function collectCharacterPoseTelemetry(sc:Scn):CharacterPoseTelemetry{
const poses:Record<S,S[]>={},poseCounts:Record<S,Record<S,N>>={},intentionalMotifReasons:Record<S,S>={};
for(const ch of getChars(sc)){
const {charKey,poseName,motifReason}=extractCharPose(ch.mesh,ch.root,ch.name);
if(!poses[charKey])poses[charKey]=[];if(!poses[charKey].includes(poseName))poses[charKey].push(poseName);
if(!poseCounts[charKey])poseCounts[charKey]={};poseCounts[charKey][poseName]=(poseCounts[charKey][poseName]||0)+1;
if(motifReason&&!intentionalMotifReasons[charKey])intentionalMotifReasons[charKey]=motifReason;
}
return{poses,poseCounts,intentionalMotifReasons};
}
export function checkCharacterMinScreenHeight(sc:Scn,cam:Cam,w=1080,h=1920,minR=0.15):SmallSubjectFinding[]{
umw(sc);umw(cam);const out:SmallSubjectFinding[]=[];
for(const ch of fChars(sc)){const s=pObj(ch.mesh,cam,w,h);if(!s)continue;const cx=(s.xMin+s.xMax)*0.5,cy=(s.yMin+s.yMax)*0.5,hp=max(0,s.yMax-s.yMin),hr=hp/max(1,h);if(cx>=0&&cx<=w&&cy>=0&&cy<=h&&hr<minR)out.push({character:ch.name,heightPx:f1(hp),heightRatio:fx(hr),minHeightRatio:minR,boxPx:bPx(s),depth:fx(s.centerDepth)});}
return out;
}
export function checkCaptionBandOverlap(sc:Scn,cam:Cam,w=1080,h=1920,o:{bottomPx?:N;bandHeightPx?:N;minOverlapRatio?:N;upperFraction?:N;framing?:S;allowBottomCrop?:B;closeUpperFraction?:N;closeMinOverlapRatio?:N}={}):CaptionBandOverlapFinding[]{
umw(sc);umw(cam);const sy=h/1920,by2=h-((o.bottomPx??CAPTION_SAFE_BOTTOM_PX)-10)*sy,by1=by2-(o.bandHeightPx??180)*sy,bx1=w*(110/1080),bx2=w*(970/1080),bp:B4=[f1(bx1),f1(by1),f1(bx2),f1(by2)],fr=String(o.framing??sc.userData?.activeShotFraming??""),isClose=CLOSE_FRAMING_RX.test(fr),shotAllowBottom=o.allowBottomCrop===true||sc.userData?.activeShotAllowBottomCrop===true||sc.userData?.allowBottomCrop===true,baseMinR=o.minOverlapRatio??0.06,baseUf=o.upperFraction??0.96,closeMinR=o.closeMinOverlapRatio??0.15,closeUf=o.closeUpperFraction??0.65,out:CaptionBandOverlapFinding[]=[];
for(const ch of fChars(sc)){const s=pObj(ch.mesh,cam,w,h);if(!s||s.xMax<=0||s.xMin>=w||s.yMax<=0||s.yMin>=h)continue;const allowCrop=isClose||shotAllowBottom||hasTag(ch.mesh,"allowBottomCrop")||ch.root.userData?.allowBottomCrop===true,uf=allowCrop?min(baseUf,closeUf):baseUf,minR=allowCrop?max(baseMinR,closeMinR):baseMinR,uy2=s.yMin+uf*(s.yMax-s.yMin),r=ovR(s.xMin,s.yMin,s.xMax,uy2,bx1,by1,bx2,by2);if(r>=minR)out.push({character:ch.name,overlapRatio:fx(r),upperBoxPx:[f1(s.xMin),f1(s.yMin),f1(s.xMax),f1(uy2)],captionBandPx:bp});}
return out;
}
type TexImgLike={naturalWidth?:N;naturalHeight?:N;width?:N;height?:N;src?:S;currentSrc?:S;addEventListener?:(ev:S,fn:()=>void,o?:{once?:B})=>void};
function getTexDims(tex?:Tex|null):{w:N;h:N;src?:S}|null{
if(!tex)return null;const t=tex as Tex&{image?:TexImgLike;source?:{data?:TexImgLike}},im=t.image||t.source?.data;if(!im)return null;
const w=Number(im.naturalWidth||im.width||0),h=Number(im.naturalHeight||im.height||0),src=String(im.currentSrc||im.src||"").trim()||undefined;
return isF(w)&&isF(h)&&w>0&&h>0?{w,h,src}:null;
}
const texAspectWatchers=new WeakMap<Tex,Set<()=>void>>();
function watchTexAspect(tex:Tex|null|undefined,cb:()=>void){
if(!tex||getTexDims(tex))return;
let ws=texAspectWatchers.get(tex);
if(!ws){
ws=new Set();texAspectWatchers.set(tex,ws);
const fire=()=>{for(const fn of[...ws!])try{fn();}catch{}};
const bindImg=(im:TexImgLike|null|undefined)=>{if(im&&typeof im.addEventListener==="function")im.addEventListener("load",fire,{once:true});if(getTexDims(tex))fire();};
const src=(tex as Tex&{source?:{data?:TexImgLike}}).source;
if(src&&typeof src==="object"){
const desc=Object.getOwnPropertyDescriptor(src,"data");
if(!desc||desc.configurable){
let cur=src.data;
Object.defineProperty(src,"data",{configurable:true,enumerable:true,get(){return cur;},set(v:TexImgLike){cur=v;bindImg(v);}});
}
bindImg(src.data);
}
const prevOnUp=tex.onUpdate;
tex.onUpdate=function(this:Tex,t:Tex){if(prevOnUp)prevOnUp.call(this,t);if(getTexDims(t))fire();};
}
ws.add(cb);
}
export function checkCharacterAspectIntegrity(sc:Scn,o:{maxTolerance?:N}={}):CharacterAspectDistortionFinding[]{
umw(sc);const tol=o.maxTolerance??0.02,out:CharacterAspectDistortionFinding[]=[];
for(const ch of getChars(sc)){
if(hasTag(ch.mesh,"allowNonNativeAspect"))continue;
const rig=ch.mesh.userData?.cutoutRig as CutoutRig|undefined;
if(rig&&!rig.allowNonNativeAspect&&!rig.aspectSyncedFromTexture)rig.syncAspectFromTexture();
const mt=(isA(ch.mesh.material)?ch.mesh.material[0]:ch.mesh.material) as (Mat&{map?:Tex})|undefined,dims=getTexDims(mt?.map);if(!dims)continue;
const g=ch.mesh.geometry;if(!g)continue;if(!g.boundingBox)g.computeBoundingBox();const lb=g.boundingBox;if(!lb||lb.isEmpty())continue;
const gw=lb.max.x-lb.min.x,gh=lb.max.y-lb.min.y;if(gw<=1e-5||gh<=1e-5)continue;
umw(ch.mesh);const p0=v3(0,0,0).applyMatrix4(ch.mesh.matrixWorld),ww=v3(gw,0,0).applyMatrix4(ch.mesh.matrixWorld).sub(p0).length(),wh=v3(0,gh,0).applyMatrix4(ch.mesh.matrixWorld).sub(p0).length();
if(wh<=1e-5)continue;
const ra=ww/wh,ta=dims.w/dims.h,err=abs(ra-ta)/ta;
if(err>tol)out.push({character:ch.name,renderedAspect:fx(ra,4),textureAspect:fx(ta,4),distortionPct:fx(err*100,2),maxTolerancePct:fx(tol*100,2),texWidth:dims.w,texHeight:dims.h,...(dims.src?{texSrc:dims.src}:{})});
}
return out;
}
export function collectCharacterAspectTelemetry(sc:Scn):CharacterAspectTelemetryEntry[]{
umw(sc);const out:CharacterAspectTelemetryEntry[]=[];
for(const ch of getChars(sc)){
const rig=ch.mesh.userData?.cutoutRig as CutoutRig|undefined;
if(rig&&!rig.allowNonNativeAspect&&!rig.aspectSyncedFromTexture)rig.syncAspectFromTexture();
const mt=(isA(ch.mesh.material)?ch.mesh.material[0]:ch.mesh.material) as (Mat&{map?:Tex})|undefined,dims=getTexDims(mt?.map);if(!dims||!dims.src)continue;
const g=ch.mesh.geometry;if(!g)continue;if(!g.boundingBox)g.computeBoundingBox();const lb=g.boundingBox;if(!lb||lb.isEmpty())continue;
const gw=lb.max.x-lb.min.x,gh=lb.max.y-lb.min.y;if(gw<=1e-5||gh<=1e-5)continue;
umw(ch.mesh);const p0=v3(0,0,0).applyMatrix4(ch.mesh.matrixWorld),ww=v3(gw,0,0).applyMatrix4(ch.mesh.matrixWorld).sub(p0).length(),wh=v3(0,gh,0).applyMatrix4(ch.mesh.matrixWorld).sub(p0).length();
if(wh<=1e-5)continue;
out.push({character:ch.name,renderedAspect:fx(ww/wh,4),texSrc:dims.src,texWidth:dims.w,texHeight:dims.h,allowNonNativeAspect:hasTag(ch.mesh,"allowNonNativeAspect")});
}
return out;
}
const CLOSE_FRAMING_RX=/(close|detail|insert|macro|tight)/i;
const FOCUSED_FRAMING_RX=/(close|detail|insert|macro|tight|medium|two[-_\s]?shot|over[-_\s]?shoulder|ots|card|diagram)/i;
export function checkViewportEdgeMargins(sc:Scn,cam:Cam,w=1080,h=1920,mp=36,o:{framing?:S;allowIntentionalOffscreen?:B}={}):EdgeMarginFinding[]{
umw(sc);umw(cam);const out:EdgeMarginFinding[]=[],fr=String(o.framing??sc.userData?.activeShotFraming??""),isClose=CLOSE_FRAMING_RX.test(fr),isFocused=FOCUSED_FRAMING_RX.test(fr),shotAllow=o.allowIntentionalOffscreen===true||sc.userData?.activeShotAllowOffscreen===true||sc.userData?.allowIntentionalOffscreen===true;
for(const ch of getChars(sc)){
const s=pObj(ch.mesh,cam,w,h);if(!s)continue;
const charAllow=hasTag(ch.mesh,"allowOffscreenInCloseUp")||hasTag(ch.mesh,"allowIntentionalOffscreen")||ch.root.userData?.allowOffscreenInCloseUp===true||ch.root.userData?.allowIntentionalOffscreen===true;
const completelyOff=s.xMax<=0||s.xMin>=w||s.yMax<=0||s.yMin>=h;
if(completelyOff&&(isFocused||shotAllow||charAllow))continue;
if(charAllow&&(isFocused||shotAllow))continue;
const v:("left"|"right"|"top"|"bottom")[]=[];let ov=0;
if(s.xMin<mp){v.push("left");ov=max(ov,mp-s.xMin);}
if(s.xMax>w-mp){v.push("right");ov=max(ov,s.xMax-(w-mp));}
if(s.yMin<0){v.push("top");ov=max(ov,-s.yMin);}
const allowBottomCrop=(isClose||shotAllow)&&s.yMin>=0&&s.xMin>=mp&&s.xMax<=w-mp;
if(s.yMax>h&&!allowBottomCrop){v.push("bottom");ov=max(ov,s.yMax-h);}
if(v.length)out.push({character:ch.name,violations:v,boxPx:bPx(s),marginPx:mp,overflowPx:f1(ov)});
}
return out;
}
export const createCharacterContinuityTracker=():CharacterContinuityTracker=>({lastFrame:null,lastCamPos:null,lastCamDir:null,lastFov:null,characters:new Map()});
export function checkCharacterContinuity(sc:Scn,cam:Cam,fr:N,tr:CharacterContinuityTracker,w=1080,h=1920,o:{edgePadPx?:N;cameraCutFrame?:B;framing?:S;allowIntentionalOffscreen?:B}={}):CharacterVanishFinding[]{
const pad=o.edgePadPx??32;umw(sc);umw(cam);
const cp=v3(),cd=v3(),fov=(cam as PC).isPerspectiveCamera?(cam as PC).fov:null;cam.getWorldPosition(cp);cam.getWorldDirection(cd);
if(tr.lastFrame!==null&&fr<=tr.lastFrame){tr.lastFrame=tr.lastCamPos=tr.lastCamDir=tr.lastFov=null;tr.characters.clear();}
const df=tr.lastFrame===null?0:fr-tr.lastFrame;
let cut=!!(o.cameraCutFrame||sc.userData?.cameraCutFrame||cam.userData?.cameraCutFrame);
if(!cut&&tr.lastCamPos&&tr.lastCamDir&&df>0&&(cp.distanceTo(tr.lastCamPos)>(df===1?1:max(1.5,0.35*df))||cd.angleTo(tr.lastCamDir)>(df===1?0.35:0.65)||(fov!==null&&tr.lastFov!==null&&abs(fov-tr.lastFov)>8)))cut=true;
const shotFr=String(o.framing??sc.userData?.activeShotFraming??""),isFocused=FOCUSED_FRAMING_RX.test(shotFr),isClose=CLOSE_FRAMING_RX.test(shotFr),shotAllow=o.allowIntentionalOffscreen===true||sc.userData?.activeShotAllowOffscreen===true||sc.userData?.allowIntentionalOffscreen===true;
const trk:{id:S;name:S;root:Obj;tgt:Obj}[]=[],seen=new Set<Obj>(),out:CharacterVanishFinding[]=[];
sc.traverse(ob=>{const m=ob as Msh,u=m.userData;if(!m.isMesh||u?.allowOverlap||!u?.isCharacter)return;const rt=(u.characterRoot as Obj)||m.parent||m;if(seen.has(rt))return;seen.add(rt);const nm=String(u.characterName||rt.name||m.name||"character");trk.push({id:`${nm}#${rt.uuid}`,name:nm,root:rt,tgt:m});});
sc.traverse(ob=>{if((ob as Msh).isMesh||!ob.userData?.isCharacter||seen.has(ob))return;seen.add(ob);const nm=String(ob.userData.characterName||ob.name||"character");trk.push({id:`${nm}#${ob.uuid}`,name:nm,root:ob,tgt:ob});});
for(const ch of trk){
const ev=effVis(ch.tgt)&&effVis(ch.root),ms=min(minS(ch.root),minS(ch.tgt)),clp=ms<0.01,vis=ev&&!clp;
let s=clp?null:pObj(ch.tgt,cam,w,h);if(!s){const p=v3();ch.root.getWorldPosition(p);s=projPts([p],cam,w,h);}
const cx=s?(s.xMin+s.xMax)*0.5:-1,cy=s?(s.yMin+s.yMax)*0.5:-1,inn=!!(s&&cx>=pad&&cx<=w-pad&&cy>=pad&&cy<=h-pad),bp:B4|null=s?bPx(s):null,prev=tr.characters.get(ch.id);
const charAllow=hasTag(ch.tgt,"allowOffscreenInCloseUp")||hasTag(ch.tgt,"allowIntentionalOffscreen")||ch.root.userData?.allowOffscreenInCloseUp===true||ch.root.userData?.allowIntentionalOffscreen===true;
const skipVanish=(charAllow&&(isFocused||shotAllow))||(shotAllow&&!inn)||(isClose&&!inn);
if(prev&&tr.lastFrame!==null&&!cut&&!skipVanish&&prev.visible&&prev.inInnerViewport&&!vis&&(inn||clp))out.push({character:ch.name,prevFrame:tr.lastFrame,frame:fr,reason:!ev?"visibility-off":"scale-collapsed",prevBoxPx:prev.boxPx||[0,0,0,0],currentScale:fx(ms,4)});
tr.characters.set(ch.id,{visible:vis,inInnerViewport:inn,boxPx:bp});
}
tr.lastFrame=fr;tr.lastCamPos=cp;tr.lastCamDir=cd;tr.lastFov=fov;return out;
}
export function collectCastLayoutSnapshot(sc:Scn,cam:Cam,w=1080,h=1920):CastLayoutSignature{
umw(sc);umw(cam);const sumX=new Map<S,N>(),cnt=new Map<S,N>();
for(const ch of fChars(sc)){
const s=pObj(ch.mesh,cam,w,h);if(!s||s.xMax<=0||s.xMin>=w||s.yMax<=0||s.yMin>=h)continue;
const {charKey}=extractCharPose(ch.mesh,ch.root,ch.name),nx=cl(((s.xMin+s.xMax)*0.5)/max(1,w),0,1);
sumX.set(charKey,(sumX.get(charKey)||0)+nx);cnt.set(charKey,(cnt.get(charKey)||0)+1);
}
const avgScreenXByChar:Record<S,N>={};
for(const [k,v] of sumX.entries())avgScreenXByChar[k]=fx(v/(cnt.get(k)||1),4);
const castIds=Object.keys(avgScreenXByChar).sort((a,b)=>(avgScreenXByChar[a]-avgScreenXByChar[b])||a.localeCompare(b));
return{castIds,avgScreenXByChar,sampleCount:castIds.length?1:0};
}
export function evaluateShotScaleAndStagingVariety(sceneResults:ShotScaleStagingSceneInput[],opts:ShotScaleStagingOptions={}):ShotScaleStagingResult{
const list=isA(sceneResults)?sceneResults:[],sceneCount=list.length,minEnf=isF(opts.minEnforcedScenes)?opts.minEnforcedScenes!:6,minRatio=isF(opts.minDistRatio)?opts.minDistRatio!:1.25,minFovSpan=isF(opts.minFovSpan)?opts.minFovSpan!:4,minFlatRun=isF(opts.minFlatRunScenes)?opts.minFlatRunScenes!:6,minCast=isF(opts.minGluedCastSize)?opts.minGluedCastSize!:3,maxSpread=isF(opts.maxSlotSpread)?opts.maxSlotSpread!:0.08,minShare=isF(opts.minGluedSceneShare)?opts.minGluedSceneShare!:0.8;
const flatOverride=typeof opts.allowFlatCameraDistanceReason==="string"&&opts.allowFlatCameraDistanceReason.trim().length>=10?opts.allowFlatCameraDistanceReason.trim():"";
const gluedOverride=typeof opts.allowGluedCastLineupReason==="string"&&opts.allowGluedCastLineupReason.trim().length>=10?opts.allowGluedCastLineupReason.trim():"";
const enforced=sceneCount>=minEnf,evaluated=sceneCount>=minEnf,violations:ShotScaleStagingViolation[]=[];
const camRows:{id:S;minDist:N;maxDist:N;minFov:N;maxFov:N}[]=[];
for(let i=0;i<list.length;i++){
const r=list[i]||{},c=r.cameraDistanceRange;
if(c&&isF(c.minDist)&&isF(c.maxDist)&&c.minDist>0&&c.maxDist>=c.minDist&&isF(c.minFov)&&isF(c.maxFov))camRows.push({id:r.id||`scene-${i+1}`,minDist:c.minDist,maxDist:c.maxDist,minFov:c.minFov,maxFov:c.maxFov});
}
let gMinD:N|null=null,gMaxD:N|null=null,gRatio:N|null=null,gMinF:N|null=null,gMaxF:N|null=null,gFovSpan:N|null=null,maxFlatRun=0,flatRunIds:S[]=[];
if(camRows.length){
gMinD=fx(min(...camRows.map(x=>x.minDist)),3);gMaxD=fx(max(...camRows.map(x=>x.maxDist)),3);gRatio=fx(gMaxD/max(1e-4,gMinD),3);
gMinF=fx(min(...camRows.map(x=>x.minFov)),2);gMaxF=fx(max(...camRows.map(x=>x.maxFov)),2);gFovSpan=fx(gMaxF-gMinF,2);
for(let i=0;i<camRows.length;i++){
let mnD=camRows[i].minDist,mxD=camRows[i].maxDist,mnF=camRows[i].minFov,mxF=camRows[i].maxFov;
for(let j=i;j<camRows.length;j++){
mnD=min(mnD,camRows[j].minDist);mxD=max(mxD,camRows[j].maxDist);mnF=min(mnF,camRows[j].minFov);mxF=max(mxF,camRows[j].maxFov);
if(mxD/max(1e-4,mnD)<minRatio&&mxF-mnF<minFovSpan){const ln=j-i+1;if(ln>maxFlatRun){maxFlatRun=ln;flatRunIds=camRows.slice(i,j+1).map(x=>x.id);}}else break;
}
}
}
const globalFlat=camRows.length>=minFlatRun&&gRatio!==null&&gFovSpan!==null&&gRatio<minRatio&&gFovSpan<minFovSpan;
if(enforced&&!flatOverride&&camRows.length>=minFlatRun&&(globalFlat||maxFlatRun>=minFlatRun)){
violations.push({type:"flat-camera-distance",message:`Flat single-distance camera conveyor belt detected across ${maxFlatRun}/${sceneCount} consecutive scenes (dist ${gMinD}..${gMaxD}, ratio=${gRatio} < ${minRatio}; fov ${gMinF}..${gMaxF}, span=${gFovSpan}deg < ${minFovSpan}deg). Vary real camera distance and lens framing across Wide, Medium, and Close-Up/Detail beats instead of y-bobbing at one fixed wide distance.`,details:{scenesWithTelemetry:camRows.length,minDist:gMinD,maxDist:gMaxD,distRatio:gRatio,minFov:gMinF,maxFov:gMaxF,fovSpan:gFovSpan,maxFlatRunScenes:maxFlatRun,flatRunSceneIds:flatRunIds}});
}
const castRows:{id:S;castIds:S[];avgX:Record<S,N>}[]=[],bySig=new Map<S,{castIds:S[];rows:{id:S;avgX:Record<S,N>}[]}>();
for(let i=0;i<list.length;i++){
const r=list[i]||{},clg=r.castLayoutSignature;
if(!clg||!isA(clg.castIds)||!clg.avgScreenXByChar)continue;
const ids=clg.castIds.map(String).filter(Boolean);if(!ids.length)continue;
castRows.push({id:r.id||`scene-${i+1}`,castIds:ids,avgX:clg.avgScreenXByChar});
if(ids.length>=minCast){const sig=ids.join("|");let b=bySig.get(sig);if(!b){b={castIds:ids,rows:[]};bySig.set(sig,b);}b.rows.push({id:r.id||`scene-${i+1}`,avgX:clg.avgScreenXByChar});}
}
let domSig:S|null=null,domIds:S[]=[],domRows:{id:S;avgX:Record<S,N>}[]=[];
for(const [sig,b] of bySig.entries())if(b.rows.length>domRows.length){domSig=sig;domIds=b.castIds;domRows=b.rows;}
const matchShare=sceneCount>0?fx(domRows.length/sceneCount,3):0,slotSpreads:Record<S,N>={};let maxSlotSpread:N|null=null;
if(domRows.length>=2){
let mxS=0;
for(const cid of domIds){const xs=domRows.map(r=>Number(r.avgX[cid])).filter(isF);if(xs.length>=2){const sp=fx(max(...xs)-min(...xs),4);slotSpreads[cid]=sp;if(sp>mxS)mxS=sp;}}
maxSlotSpread=fx(mxS,4);
}
let gluedHit=false,coreCount=domRows.length,coreSpread=maxSlotSpread;
const needed=ceil(sceneCount*minShare);
if(domRows.length>=needed&&domIds.length>=minCast){
const calcSp=(rows:{id:S;avgX:Record<S,N>}[])=>{let mx=0;const sp:Record<S,N>={};for(const cid of domIds){const xs=rows.map(r=>Number(r.avgX[cid])).filter(isF);const s=xs.length>=2?max(...xs)-min(...xs):0;sp[cid]=fx(s,4);if(s>mx)mx=s;}return{mx:fx(mx,4),sp};};
let cur=domRows.slice(),st=calcSp(cur);
if(st.mx<maxSpread){gluedHit=true;coreCount=cur.length;coreSpread=st.mx;Object.assign(slotSpreads,st.sp);}
else{
while(cur.length>needed){
const mid:Record<S,N>={};for(const cid of domIds){const xs=cur.map(r=>Number(r.avgX[cid])).filter(isF);mid[cid]=(min(...xs)+max(...xs))*0.5;}
let worstIdx=0,worstD=-1;
for(let k=0;k<cur.length;k++){let d=0;for(const cid of domIds)d=max(d,abs(Number(cur[k].avgX[cid])-mid[cid]));if(d>worstD){worstD=d;worstIdx=k;}}
cur.splice(worstIdx,1);st=calcSp(cur);
if(st.mx<maxSpread){gluedHit=true;coreCount=cur.length;coreSpread=st.mx;Object.assign(slotSpreads,st.sp);break;}
}
}
}
if(enforced&&!gluedOverride&&gluedHit){
violations.push({type:"glued-cast-lineup",message:`Glued cast-lineup stickers detected: identical ${domIds.length}-character left-to-right lineup [${domIds.join(" -> ")}] pinned to nearly identical screen-X slots (maxSpread=${coreSpread} < ${maxSpread}) across ${coreCount}/${sceneCount} scenes (${round((coreCount/sceneCount)*100)}% >= ${round(minShare*100)}%). Vary cast size per beat (1, 2, or 3 characters) and stage distinct 3D diorama angles/compositions per Act.`,details:{dominantSignature:domSig,dominantCastIds:domIds,matchingScenes:coreCount,sceneCount,matchShare:fx(coreCount/sceneCount,3),maxSlotSpread:coreSpread,slotSpreadsByChar:slotSpreads}});
}
return{evaluated,enforced,sceneCount,cameraDistanceSummary:{scenesWithTelemetry:camRows.length,minDist:gMinD,maxDist:gMaxD,distRatio:gRatio,minFov:gMinF,maxFov:gMaxF,fovSpan:gFovSpan,maxFlatRunScenes:maxFlatRun,flatRunSceneIds:flatRunIds},castLayoutSummary:{scenesWithTelemetry:castRows.length,dominantSignature:domSig,dominantCastIds:domIds,matchingScenes:coreCount,matchShare,maxSlotSpread:coreSpread,slotSpreadsByChar:slotSpreads},violations,ok:violations.length===0};
}
export function checkHorizontalZFighting(sc:Scn,o:{minOverlapRatio?:N;minGap?:N;maxThinHeight?:N}={}):ZFightingFinding[]{
const minOv=o.minOverlapRatio??0.15,minG=o.minGap??0.012,thinH=o.maxThinHeight??0.15;umw(sc);
const cands:{name:S;b:B3;h:N;area:N;po:B}[]=[],sz=v3(),out:ZFightingFinding[]=[];
sc.traverse(ob=>{
const m=ob as Msh;if(!m.isMesh||!effVis(m)||hasTag(m,"allowCoplanar")||hasTag(m,"isCharacter")||/^(sky|skydome)/i.test(m.name||""))return;
const ms=isA(m.material)?m.material:[m.material];let po=false,sh=false;
for(const mt of ms){if(!mt)continue;if(mt.polygonOffset)po=true;const a=mt as Mat&{depthWrite?:B;transparent?:B;opacity?:N};if(a.depthWrite===false||(a.transparent&&(a.opacity??1)<0.5))sh=true;}
if(sh)return;const b=b3Of(m);if(b.isEmpty())return;b.getSize(sz);if(sz.x<0.06||sz.z<0.06||sz.y>min(sz.x,sz.z)*1.5)return;
cands.push({name:cNm(m),b,h:sz.y,area:sz.x*sz.z,po});
});
for(let i=0;i<cands.length;i++)for(let j=i+1;j<cands.length;j++){
const A=cands[i],B=cands[j],ox=min(A.b.max.x,B.b.max.x)-max(A.b.min.x,B.b.min.x),oz=min(A.b.max.z,B.b.max.z)-max(A.b.min.z,B.b.min.z);if(ox<=0||oz<=0)continue;
const ov=(ox*oz)/max(1e-6,min(A.area,B.area));if(ov<minOv)continue;
const chk=(face:"top"|"bottom",yA:N,yB:N)=>{const g=abs(yA-yB);if((g>1e-4&&g<minG)||(g<=1e-4&&A.h<thinH&&B.h<thinH&&!A.po&&!B.po)){out.push({meshA:A.name,meshB:B.name,face,yA:fx(yA,4),yB:fx(yB,4),yGap:fx(g,4),xzOverlapRatio:fx(ov)});return true;}return false;};
if(!chk("top",A.b.max.y,B.b.max.y))chk("bottom",A.b.min.y,B.b.min.y);
}
return out;
}
export function runStageDiagnostics(sc:Scn,cam:Cam,w=1080,h=1920,o:StageDiagnosticsOptions={}):StageDiagnosticsResult{
const faceOcclusions=checkFaceOcclusion2D(sc,cam,w,h,{minOverlapRatio:o.minOcclusionRatio,minBodyOverlapRatio:o.minBodyOcclusionRatio,depthEpsilon:o.depthEpsilon}),allFocal=o.checkFocalPropOcclusion===false?[]:checkFocalPropOcclusion2D(sc,cam,w,h,{depthEpsilon:o.focalPropDepthEpsilon,gridSize:o.focalPropGridSize,inset:o.focalPropInset,minBlockedSamples:o.focalPropMinBlockedSamples,minBlockedRatio:o.focalPropMinBlockedRatio}),focalPropOcclusions=allFocal.filter(f=>!f.intentional),intentionalFocalOcclusions=allFocal.filter(f=>!!f.intentional),edgeMargins=checkViewportEdgeMargins(sc,cam,w,h,o.marginPx??36,{framing:o.framing,allowIntentionalOffscreen:o.allowIntentionalOffscreen}),zFightingFindings=o.checkZFighting===false?[]:checkHorizontalZFighting(sc),occlusionBypasses=o.checkOcclusionBypass===false?[]:checkOcclusionBypass(sc),smallSubjects=o.checkMinScreenHeight===false?[]:checkCharacterMinScreenHeight(sc,cam,w,h,o.minCharacterHeightRatio??0.15),captionBandOverlaps=o.checkCaptionOverlap===false?[]:checkCaptionBandOverlap(sc,cam,w,h,{bottomPx:o.captionBottomPx,minOverlapRatio:o.minCaptionOverlapRatio,upperFraction:o.captionUpperFraction,framing:o.framing,allowBottomCrop:o.allowBottomCrop}),characterAspectDistortions=o.checkCharacterAspect===false?[]:checkCharacterAspectIntegrity(sc,{maxTolerance:o.maxAspectTolerance});
return{ok:!faceOcclusions.length&&!focalPropOcclusions.length&&!edgeMargins.length&&!zFightingFindings.length&&!occlusionBypasses.length&&!smallSubjects.length&&!captionBandOverlaps.length&&!characterAspectDistortions.length,faceOcclusions,focalPropOcclusions,intentionalFocalOcclusions,edgeMargins,zFightingFindings,occlusionBypasses,smallSubjects,captionBandOverlaps,characterAspectDistortions};
}
export class CutoutRig{
root=grp();body=grp();frontMat:MSM;backMat:MSM;mesh:Msh;backMesh:Msh;height:N;aspect:N;allowNonNativeAspect:B;aspectSyncedFromTexture:B=false;
private _tex:Tex;private _csMesh:Msh|null=null;private _csBaseW=1;private _csBaseD=1;
constructor(tex:Tex,aspect:N,height:N,backHex="#cfd6e4",o:CutoutRigOptions={}){
this.height=height;this.allowNonNativeAspect=o.allowNonNativeAspect===true;this._tex=tex;
const dims=this.allowNonNativeAspect?null:getTexDims(tex);
this.aspect=dims?dims.w/dims.h:aspect;this.aspectSyncedFromTexture=!!dims;
const nm=o.name||"standee",W=height*this.aspect;this.root.name=nm;this.root.userData.isCharacter=true;this.root.userData.allowNonNativeAspect=this.allowNonNativeAspect;this.root.add(this.body);
this.frontMat=std({map:tex,transparent:true,alphaTest:0.42,roughness:0.8,metalness:0.02,side:T.DoubleSide});this.backMat=std({map:tex,color:col(backHex),transparent:true,alphaTest:0.42,roughness:0.9,side:T.DoubleSide});
this.mesh=setP(pln(1,1,this.frontMat),0,height*0.5,0);this.mesh.name=`${nm}_front`;this.mesh.scale.set(W,height,1);this.mesh.castShadow=this.mesh.receiveShadow=true;
Object.assign(this.mesh.userData,{isCharacter:true,characterName:nm,characterRoot:this.root,cutoutRig:this,allowNonNativeAspect:this.allowNonNativeAspect,faceRegion:{yMin:o.faceRegion?.yMin??0.58,yMax:o.faceRegion?.yMax??0.96,xPad:o.faceRegion?.xPad??0.16}});
this.mesh.onBeforeRender=()=>{if(!this.allowNonNativeAspect&&!this.aspectSyncedFromTexture)this.syncAspectFromTexture();};
this.backMesh=setP(pln(1,1,this.backMat),0,height*0.5,-0.015);this.backMesh.scale.set(W,height,1);this.backMesh.name=`${nm}_back`;
markInternalJointsAllowOverlap(this.backMesh);this.body.add(this.mesh,this.backMesh);
if(o.contactShadow!==false){this._csBaseW=max(0.28,W*0.95);this._csBaseD=max(0.18,W*0.55);this._csMesh=addContactShadow(this.root,this._csBaseW,this._csBaseD,0.34,{name:`${nm}_contactShadow`});}
if(!this.allowNonNativeAspect&&!this.aspectSyncedFromTexture)watchTexAspect(tex,()=>this.syncAspectFromTexture());
}
syncAspectFromTexture():N{
if(this.allowNonNativeAspect)return this.aspect;
const dims=getTexDims(this._tex);if(!dims)return this.aspect;
const nat=dims.w/dims.h;this.aspectSyncedFromTexture=true;
if(abs(nat-this.aspect)>1e-4||abs(this.mesh.scale.x-this.height*nat)>1e-4){
this.aspect=nat;const W=this.height*nat;
for(const m of[this.mesh,this.backMesh]){m.scale.set(W,this.height,1);m.position.y=this.height*0.5;m.updateMatrixWorld(true);}
if(this._csMesh){this._csMesh.scale.set(max(0.28,W*0.95)/this._csBaseW,max(0.18,W*0.55)/this._csBaseD,1);this._csMesh.updateMatrixWorld(true);}
}
return this.aspect;
}
setTexture(tex:Tex,aspect=this.aspect,height=this.height,o?:{allowNonNativeAspect?:B}){
if(o?.allowNonNativeAspect!==undefined){this.allowNonNativeAspect=o.allowNonNativeAspect;this.root.userData.allowNonNativeAspect=this.mesh.userData.allowNonNativeAspect=this.allowNonNativeAspect;}
this._tex=tex;this.height=height;
const dims=this.allowNonNativeAspect?null:getTexDims(tex);
this.aspect=dims?dims.w/dims.h:aspect;this.aspectSyncedFromTexture=!!dims;
const W=height*this.aspect;this.frontMat.map=this.backMat.map=tex;this.frontMat.needsUpdate=this.backMat.needsUpdate=true;
for(const m of[this.mesh,this.backMesh]){m.scale.set(W,height,1);m.position.y=height*0.5;}
if(this._csMesh)this._csMesh.scale.set(max(0.28,W*0.95)/this._csBaseW,max(0.18,W*0.55)/this._csBaseD,1);
if(!this.allowNonNativeAspect&&!this.aspectSyncedFromTexture)watchTexAspect(tex,()=>this.syncAspectFromTexture());
}
setGroundedMotion(x:N,y:N,z:N,rotY:N,wp=0,wa=0,idleT=0){if(!this.allowNonNativeAspect&&!this.aspectSyncedFromTexture)this.syncAspectFromTexture();setP(this.root,x,y,z);this.root.rotation.y=rotY;this.body.rotation.z=sin(wp)*0.04*wa+sin(idleT*1.8)*0.01*(1-wa*0.7);this.body.position.y=abs(sin(wp))*0.012*wa;}
}
function fwdOverlap(node:React.ReactNode):React.ReactNode{
if(isA(node))return node.map(fwdOverlap);if(!React.isValidElement(node))return node;
const p=node.props as Record<S,unknown>,nm=typeof p?.name==="string"?p.name:"",ch=p?.children!==undefined?fwdOverlap(p.children as React.ReactNode):undefined;
if(nm.includes(ALLOW_OVERLAP_TAG))return React.cloneElement(node as React.ReactElement<Record<S,unknown>>,{allowOverlap:true},ch);
return ch!==p?.children?React.cloneElement(node as React.ReactElement<Record<S,unknown>>,undefined,ch):node;
}
const CAP_SYM=Symbol.for("stage3d.captureInstalled"),progCache=new WeakMap<object,{scene?:Scn;camera?:Cam}>(),contCache=new WeakMap<Scn,CharacterContinuityTracker>(),poseCache=new WeakMap<Scn,{poses:Map<S,Set<S>>;counts:Map<S,Map<S,N>>;lastByInst:Map<S,S>;motifs:Map<S,S>;sig:S}>(),castCache=new WeakMap<Scn,{sumX:Map<S,N>;cnt:Map<S,N>;frames:N;sig:S}>(),telSent=new WeakSet<Scn>(),zfSent=new WeakMap<Scn,Set<S>>(),obSent=new WeakMap<Scn,Set<S>>(),aspSent=new WeakMap<Scn,Set<S>>(),aspTelSent=new WeakMap<Scn,Set<S>>();
let curCap:{scene?:Scn;camera?:Cam}|null=null;
function installCap(){
const op=T.Object3D.prototype as unknown as Record<symbol|S,unknown>;if(op[CAP_SYM])return;
const oa=T.Object3D.prototype.add,ou=T.PerspectiveCamera.prototype.updateProjectionMatrix,ol=T.Object3D.prototype.lookAt;
T.Object3D.prototype.add=function(this:Obj,...objs:Obj[]){if(curCap&&(this as Scn).isScene)curCap.scene=this as Scn;return oa.apply(this,objs);};
T.PerspectiveCamera.prototype.updateProjectionMatrix=function(this:PC){if(curCap)curCap.camera=this;return ou.call(this);};
T.Object3D.prototype.lookAt=function(this:Obj,x:N|Vec3,y?:N,z?:N){if(curCap&&(this as Cam).isCamera)curCap.camera=this as Cam;return isN(x)?ol.call(this,x,y as N,z as N):ol.call(this,x);};
op[CAP_SYM]=true;
}
export function StageThree({program,name,diagnostics:d}:{program:Parameters<typeof Three>[0]["program"];name?:S;diagnostics?:StageDiagnosticsOptions|false}){
const frame=useCurrentFrame(),{width,height,fps}=useVideoConfig();installCap();
const c=progCache.get(program)||{},box:{scene?:Scn;camera?:Cam}={scene:c.scene,camera:c.camera};curCap=box;activeTel=null;activeCut=false;activeFraming="";activeAllowOffscreen=false;activeAllowBottomCrop=false;
let tree:React.ReactNode;try{tree=Three({program,name});}finally{curCap=null;}
if(box.scene||box.camera)progCache.set(program,box);
if(d!==false&&d?.enabled!==false&&box.scene&&box.camera){
try{
const dw=d?.width||width||1080,dh=d?.height||height||1920,df=fps||30,sc=box.scene,cam=box.camera,emit=(o:object)=>console.warn(`[STAGE3D_DIAG] ${JSON.stringify(o)}`);
const bt=(d?.shots?getShotTelemetry(d.shots,df,{scene:sc}):null)||(sc.userData?.cameraTelemetry as ShotCameraTelemetry|undefined)||activeTel,shSz=getMaxShadowMapSize(sc);
const tel:ShotCameraTelemetry=bt?{...bt,maxShadowMapSize:max(bt.maxShadowMapSize||0,shSz)}:{hardCutCount:0,hardCutFrames:[],shotCount:0,maxShotDurationSec:0,longShots:[],staticShotPairs:[],startPose:null,endPose:null,maxShadowMapSize:shSz,cameraDistanceRange:null};
sc.userData.cameraTelemetry=tel;if(!telSent.has(sc)){telSent.add(sc);emit({type:"camera-telemetry",...tel});}
const effFraming=d?.framing??(sc.userData?.activeShotFraming as S|undefined)??activeFraming,effAllowOff=d?.allowIntentionalOffscreen===true||sc.userData?.activeShotAllowOffscreen===true||activeAllowOffscreen,effAllowBottom=d?.allowBottomCrop===true||sc.userData?.activeShotAllowBottomCrop===true||activeAllowBottomCrop;
const diag=runStageDiagnostics(sc,cam,dw,dh,{...d,framing:effFraming,allowIntentionalOffscreen:effAllowOff,allowBottomCrop:effAllowBottom});let tr=contCache.get(sc);if(!tr){tr=createCharacterContinuityTracker();contCache.set(sc,tr);}
const vans=checkCharacterContinuity(sc,cam,frame,tr,dw,dh,{cameraCutFrame:!!(activeCut||d?.cameraCutFrames?.includes(frame)||tel.hardCutFrames.includes(frame)),framing:effFraming,allowIntentionalOffscreen:effAllowOff});
const once=(mp:WeakMap<Scn,Set<S>>,k:S)=>{let s=mp.get(sc);if(!s){s=new Set();mp.set(sc,s);}if(s.has(k))return false;s.add(k);return true;};
for(const f of diag.faceOcclusions)emit({frame,type:f.region==="body-buried"?"body-buried-occlusion":"face-occlusion",...f});
for(const fp of diag.focalPropOcclusions||[])emit({frame,type:"focal-prop-occlusion",...fp});
for(const ifp of diag.intentionalFocalOcclusions||[])emit({frame,type:"intentional-focal-occlusion",...ifp});
for(const e of diag.edgeMargins)emit({frame,type:"edge-margin",...e});
for(const z of diag.zFightingFindings)if(once(zfSent,`${z.meshA}|${z.meshB}|${z.face}|${z.yGap}`))emit({frame,type:"z-fighting",...z});
for(const ob of diag.occlusionBypasses||[])if(once(obSent,ob.mesh))emit({frame,type:"occlusion-bypass",...ob});
for(const ss of diag.smallSubjects||[])emit({frame,type:"small-subject",...ss});
for(const cb of diag.captionBandOverlaps||[])emit({frame,type:"caption-band-overlap",...cb});
for(const ad of diag.characterAspectDistortions||[])if(once(aspSent,`${ad.character}|${ad.renderedAspect}|${ad.textureAspect}`))emit({frame,type:"character-aspect-distortion",...ad});
if(d?.checkCharacterAspect!==false)for(const at of collectCharacterAspectTelemetry(sc))if(once(aspTelSent,`${at.character}|${at.renderedAspect}|${at.texSrc}|${at.allowNonNativeAspect}`))emit({frame,type:"character-aspect-telemetry",...at});
for(const v of vans)emit({frame,type:"characterVanish",...v});
if(d?.checkPoseTelemetry!==false){
let pt=poseCache.get(sc);if(!pt){pt={poses:new Map(),counts:new Map(),lastByInst:new Map(),motifs:new Map(),sig:""};poseCache.set(sc,pt);}
for(const ch of getChars(sc)){
const {charKey,poseName,motifReason}=extractCharPose(ch.mesh,ch.root,ch.name),inst=`${charKey}#${ch.root.uuid}`;
let ps=pt.poses.get(charKey);if(!ps){ps=new Set();pt.poses.set(charKey,ps);}ps.add(poseName);
if(pt.lastByInst.get(inst)!==poseName){pt.lastByInst.set(inst,poseName);let cm=pt.counts.get(charKey);if(!cm){cm=new Map();pt.counts.set(charKey,cm);}cm.set(poseName,(cm.get(poseName)||0)+1);}
if(motifReason&&!pt.motifs.has(charKey))pt.motifs.set(charKey,motifReason);
}
if(pt.poses.size){
const characterPoseTelemetry:Record<S,S[]>={},characterPoseBeatCounts:Record<S,Record<S,N>>={},openingPoses:Record<S,S>={},intentionalMotifReasons:Record<S,S>={};
for(const [k,s] of pt.poses.entries()){const arr=[...s];characterPoseTelemetry[k]=arr;if(arr.length)openingPoses[k]=arr[0];}
for(const [k,m] of pt.counts.entries()){characterPoseBeatCounts[k]={};for(const [p,c] of m.entries())characterPoseBeatCounts[k][p]=c;}
for(const [k,r] of pt.motifs.entries())intentionalMotifReasons[k]=r;
const sig=JSON.stringify({characterPoseTelemetry,characterPoseBeatCounts,openingPoses,intentionalMotifReasons});
if(sig!==pt.sig){pt.sig=sig;emit({frame,type:"character-pose-telemetry",characterPoseTelemetry,characterPoseBeatCounts,openingPoses,intentionalMotifReasons});}
}
}
{
let cc=castCache.get(sc);if(!cc){cc={sumX:new Map(),cnt:new Map(),frames:0,sig:""};castCache.set(sc,cc);}
const snap=collectCastLayoutSnapshot(sc,cam,dw,dh);
if(snap.castIds.length){
cc.frames++;
for(const ck of snap.castIds){cc.sumX.set(ck,(cc.sumX.get(ck)||0)+snap.avgScreenXByChar[ck]);cc.cnt.set(ck,(cc.cnt.get(ck)||0)+1);}
const avgScreenXByChar:Record<S,N>={};
for(const [k,v] of cc.sumX.entries())avgScreenXByChar[k]=fx(v/(cc.cnt.get(k)||1),4);
const castIds=Object.keys(avgScreenXByChar).sort((a,b)=>(avgScreenXByChar[a]-avgScreenXByChar[b])||a.localeCompare(b));
const castLayoutSignature:CastLayoutSignature={castIds,avgScreenXByChar,sampleCount:cc.frames};
const cSig=JSON.stringify({castIds,avgScreenXByChar});
if(cSig!==cc.sig){cc.sig=cSig;emit({frame,type:"cast-layout-telemetry",castLayoutSignature});}
}
}
}catch{}
}
return <>{fwdOverlap(tree)}</>;
}
export function CaptionOverlay({theme:th,captions:cs,bottomPx=CAPTION_SAFE_BOTTOM_PX}:{theme:BrandTheme;captions:CaptionItem[];bottomPx?:N}){
const f=useCurrentFrame(),{fps}=useVideoConfig(),t=f/fps,a=cs.find(c=>t>=c.t0&&t<c.t1);if(!a)return null;
const u=SM.easeOutCubic(SM.seg(t,a.t0,0.16)),op=cl(u*(1-SM.seg(t,a.t1-0.12,0.12))),ty=th.typography;
const bg=a.accent==="problem"||a.accent==="orange"?ty.captionAccentProblem:a.accent==="resolved"||a.accent==="blue"?ty.captionAccentResolved:ty.captionBg;
return(<div data-allow-overlap style={{position:"absolute",left:110,width:860,bottom:bottomPx,display:"flex",justifyContent:"center",alignItems:"center",pointerEvents:"none",zIndex:10}}><div data-allow-overlap style={{display:"inline-block",maxWidth:860,padding:"20px 36px 22px",borderRadius:26,background:bg,border:`3px solid ${ty.captionBorder}`,boxShadow:"0 14px 34px rgba(15,23,42,0.24)",color:ty.captionText,fontFamily:ty.fontFamily,fontWeight:700,fontSize:60,lineHeight:1.15,letterSpacing:"-0.02em",textAlign:"center",opacity:op,transform:`translateY(${((1-u)*14).toFixed(1)}px)`}}>{a.text}</div></div>);
}
