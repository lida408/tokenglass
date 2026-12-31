import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { StoryInsightsBundle } from '@shared/core/storytelling';
import type { TokenReport } from '@shared/types/report';
import type { Lang } from '../../i18n/translations';
import { renderFluidPaperTextures } from './paperTextureRenderer';

export interface FluidPaperHandle {
  captureStudioPng: (backdropCanvas?: HTMLCanvasElement | null) => string | null;
}

export interface FluidPaperCanvasProps {
  report: TokenReport;
  story: StoryInsightsBundle;
  lang: Lang;
  atmosphere: 'day' | 'night';
  flipped: boolean;
  hideCost: boolean;
  sourceBadge: string;
  supplementNote?: string;
  onToggleFlip: () => void;
}

interface RenderedPaperTextures {
  frontCanvas: HTMLCanvasElement;
  backCanvas: HTMLCanvasElement;
  frontFoilCanvas?: HTMLCanvasElement;
  backFoilCanvas?: HTMLCanvasElement;
}

interface UploadedTexture {
  tex: WebGLTexture;
  scaleX: number;
  scaleY: number;
}

const VERT_SRC = `
precision highp float;

attribute vec2 aUv;

uniform float uTime;
uniform float uAspect;
uniform float uViewAspect;
uniform float uNightMix;
uniform float uFlip;
uniform float uFlipVel;
uniform float uTiltX;
uniform float uTiltY;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uPointerEnergy;
uniform vec2 uTrail1;
uniform float uTrailEnergy1;
uniform vec2 uTrail2;
uniform float uTrailEnergy2;
uniform float uReduced;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec3 vBitangent;
varying vec3 vWorldPos;
varying vec2 vSculpt; // x = crest height, y = corner curl factor

// Quintic C2-continuous 2D gradient noise for glass-smooth analytical silk normals
vec2 hash22(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float gnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float a = dot(hash22(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
  float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// Sculptural living silk/Xuan-paper displacement with domain-warped wind & readable center
vec3 displacePaper(vec2 uv, out float cornerFactor) {
  float nx = (uv.x - 0.5) * 2.0;
  float ny = (uv.y - 0.5) * 2.0;
  float x0 = nx * uAspect;
  float y0 = ny;

  // Radial envelopes keep central ~48% typography effortlessly readable while hems billow freely
  float radial = length(vec2(nx, ny));
  float readingClear = smoothstep(0.22, 0.94, radial);
  float marginMask = smoothstep(0.44, 1.16, radial);
  cornerFactor = smoothstep(0.54, 1.38, radial);

  // Smooth per-corner sculptural weights (strictly edge0 < edge1 for GLSL ES 1.00 compliance)
  float cTL = smoothstep(0.08, 1.0, -nx) * smoothstep(0.08, 1.0, ny);
  float cTR = smoothstep(0.08, 1.0, nx) * smoothstep(0.08, 1.0, ny);
  float cBL = smoothstep(0.08, 1.0, -nx) * smoothstep(0.08, 1.0, -ny);
  float cBR = smoothstep(0.08, 1.0, nx) * smoothstep(0.08, 1.0, -ny);

  // In reduced-motion mode keep an iconic sculptural still pose at t = 2.4
  float t = uReduced > 0.5 ? 2.4 : uTime;

  // True 2D domain-warped fluid mountain-wind field (~18% livelier silky drift cadence)
  vec2 wPos = vec2(x0 * 0.50 - t * 0.36, y0 * 0.60 + t * 0.22);
  vec2 qWarp = vec2(
    gnoise(wPos + vec2(1.7, 9.2)),
    gnoise(wPos + vec2(8.3, 2.8))
  );
  float f1 = gnoise(wPos + qWarp * 0.54);
  float f2 = gnoise(wPos * 1.92 - qWarp * 0.40 + vec2(-t * 0.52, t * 0.32));
  float windNoise = f1 * 0.70 + f2 * 0.30;

  // Continuous multi-octave traveling silk waves across the diagonal
  float waveA = sin(nx * 2.08 - ny * 0.74 - t * 1.00 + windNoise * 1.28);
  float waveB = cos(nx * 1.36 + ny * 1.56 - t * 0.72 + f1 * 0.94);
  float waveC = sin(nx * 3.80 - ny * 1.92 - t * 1.84 + f2 * 1.12);
  float waveD = sin(nx * 2.65 + ny * 2.05 - t * 1.26 + qWarp.y * 1.10);

  // Smoother multi-frequency corner breathing (dual incommensurate harmonics for living buoyancy)
  float bTL = 0.85 + 0.16 * sin(t * 0.90 + 0.35) + 0.075 * cos(t * 1.48 - 0.40) + 0.17 * f1;
  float bTR = 0.85 + 0.16 * cos(t * 0.82 - 0.55) + 0.075 * sin(t * 1.36 + 0.95) + 0.17 * f2;
  float bBL = 0.85 + 0.16 * sin(t * 0.78 + 2.05) + 0.075 * cos(t * 1.28 + 1.70) - 0.16 * f1;
  float bBR = 0.85 + 0.16 * cos(t * 0.94 + 1.05) + 0.075 * sin(t * 1.54 - 0.85) + 0.17 * f1;

  float edgeYMask = smoothstep(0.32, 1.0, abs(ny));
  float edgeXMask = smoothstep(0.36, 1.0, abs(nx));
  float topMask = smoothstep(0.24, 1.0, ny);
  float botMask = smoothstep(0.24, 1.0, -ny);
  float leftMask = smoothstep(0.30, 1.0, -nx);
  float rightMask = smoothstep(0.30, 1.0, nx);

  // Daylight sculptural poise (matching final-a-celadon-mist: sweeping top-left silk wing,
  // S-curved left/right hems, lush lower-center catenary bow, delicate floating bottom-right tail!)
  float cTLTip = cTL * cTL;
  float cTRTip = cTR * cTR;
  float cBLTip = cBL * cBL;
  float cBRTip = cBR * cBR;

  float dayTopWave =
    (sin(nx * 2.35 + 1.15 - t * 0.50 + f1 * 0.48) * 0.052 - 0.028 * nx) * topMask;
  float dayBotCatenary =
    -(0.145 * (1.0 - 0.62 * (nx + 0.14) * (nx + 0.14)) +
      sin(nx * 2.15 - 0.45 - t * 0.45) * 0.040) *
    botMask;
  float dayLeftS = (sin(ny * 2.45 + 0.55 - t * 0.52) * 0.082 + (0.095 - 0.175 * ny)) * leftMask;
  float dayRightS = (sin(ny * 2.25 - 0.65 - t * 0.48) * 0.068 - (0.020 + 0.135 * ny)) * rightMask;

  float dayZ =
    cTL * 0.40 * bTL -
    cTR * 0.26 * bTR -
    cBL * 0.16 * bBL +
    cBR * 0.34 * bBR +
    sin(nx * 1.95 - ny * 1.15 - t * 0.65) * 0.082 * readingClear;
  float dayX =
    -cTL * 0.185 * bTL +
    cBR * 0.180 * bBR +
    cBRTip * 0.065 * bBR -
    cTR * 0.070 * bTR +
    cBL * 0.095 * bBL +
    dayLeftS +
    dayRightS;
  float dayY =
    cTL * 0.175 * bTL +
    cTLTip * 0.045 * bTL -
    cTR * 0.055 * bTR +
    cBL * 0.035 * bBL -
    cBR * 0.022 * bBR +
    cBRTip * 0.045 * bBR +
    dayTopWave +
    dayBotCatenary;

  // Moonlit sculptural double-S banner poise (matching final-b-moonlit-ink: dramatic ~ double-S
  // top/bottom ribbon waves with a clear valley before whipping into the upturned top-right silk wing!)
  float topRightDip = -0.095 * exp(-((nx - 0.44) * 2.35) * ((nx - 0.44) * 2.35)) * topMask;
  float botRightBelly = -0.092 * exp(-((nx - 0.28) * 2.15) * ((nx - 0.28) * 2.15)) * botMask;
  float botLeftArch = 0.072 * exp(-((nx + 0.38) * 2.45) * ((nx + 0.38) * 2.45)) * botMask;

  float nightTopDoubleS =
    (sin(nx * 3.15 + 1.15 - t * 0.50 + f1 * 0.48) * 0.058 -
      cos(nx * 1.65 - 0.35 - t * 0.36) * 0.034) *
      topMask +
    topRightDip;
  float nightBotDoubleS =
    (sin(nx * 2.95 - 0.55 - t * 0.50 + f1 * 0.48) * 0.055) * botMask +
    botRightBelly +
    botLeftArch;
  float nightSideS =
    (sin(ny * 2.85 + 0.45 - t * 0.54 + nx * 1.15) * 0.082 +
      (ny * ny - 0.40) * nx * 0.075) *
    edgeXMask;

  float nightZ =
    cTL * 0.28 * bTL +
    cTR * 0.34 * bTR +
    cTRTip * 0.14 * bTR +
    cBL * 0.34 * bBL +
    cBLTip * 0.10 * bBL -
    cBR * 0.20 * bBR +
    sin(nx * 2.45 + ny * 0.85 - t * 0.62 + f1 * 0.68) * 0.122 * readingClear;
  float nightX =
    -cTL * 0.130 * bTL +
    cTR * 0.125 * bTR +
    cTRTip * 0.085 * bTR -
    cBL * 0.110 * bBL -
    cBLTip * 0.055 * bBL +
    cBR * 0.115 * bBR +
    nightSideS;
  float nightY =
    nightTopDoubleS +
    nightBotDoubleS +
    cTL * 0.115 * bTL +
    cTR * 0.095 * bTR +
    cTRTip * 0.165 * bTR -
    cBL * 0.125 * bBL -
    cBLTip * 0.085 * bBL +
    cBR * 0.048 * bBR;

  vec3 poise = mix(vec3(dayX, dayY, dayZ), vec3(nightX, nightY, nightZ), uNightMix);

  // Continuous traveling fluid cloth billows & margin sway
  float zFluid =
    (waveA * 0.184 + waveB * 0.124 + windNoise * 0.198 + waveD * 0.046) * (0.26 + 0.74 * readingClear) +
    waveC * 0.040 * marginMask;
  float yFluid =
    (sin(nx * 2.25 - t * 0.86 + windNoise * 0.92) * 0.060 +
      cos(nx * 3.35 - t * 1.28) * 0.017) *
    edgeYMask;
  float xFluid =
    sin(ny * 2.15 - t * 0.78 + nx * 0.78 + f1 * 0.84) * 0.052 * edgeXMask;

  // Responsive velocity-driven fluid wind wake + silky decaying multi-point ripple trail
  vec2 pPos = vec2(x0, y0);
  vec2 d0 = pPos - uPointer;
  float r2_0 = dot(d0, d0);
  float dist0 = sqrt(r2_0 + 0.0004);
  float velMag = length(uPointerVel);
  vec2 velDir = velMag > 0.001 ? (uPointerVel / velMag) : vec2(1.0, 0.0);
  float bowWave = dot(d0, velDir) * exp(-r2_0 * 2.35) * clamp(velMag * 0.28, 0.0, 0.22);
  float wake0 = exp(-r2_0 * 2.65) * sin(dist0 * 7.8 - t * 6.8) * 0.124 * uPointerEnergy;

  vec2 d1 = pPos - uTrail1;
  float r2_1 = dot(d1, d1);
  float wake1 =
    exp(-r2_1 * 2.15) *
    sin(sqrt(r2_1 + 0.0004) * 6.5 - t * 6.1 + 1.1) *
    0.088 *
    uTrailEnergy1;

  vec2 d2 = pPos - uTrail2;
  float r2_2 = dot(d2, d2);
  float wake2 =
    exp(-r2_2 * 1.75) *
    sin(sqrt(r2_2 + 0.0004) * 5.4 - t * 5.4 + 2.2) *
    0.058 *
    uTrailEnergy2;

  float zWake = (uReduced > 0.5 ? 0.0 : 1.0) * (bowWave + wake0 + wake1 + wake2);

  // Aerodynamic parabolic silk sail & trailing-edge lag during 180-deg flip
  float flipSin = sin(uFlip);
  float flipSail = flipSin * (0.38 * (1.0 - 0.52 * nx * nx) - 0.10 * ny * ny);
  float flipLag =
    clamp(-uFlipVel * 2.35, -0.34, 0.34) * nx * abs(nx) * (0.45 + 0.55 * marginMask);
  float flipFlutter = flipSin * sin(ny * 4.4 + t * 5.5) * 0.044 * marginMask;

  float zTotal = zFluid + poise.z + zWake + flipSail + flipLag + flipFlutter;

  // Authentic cloth length-conservation contraction under out-of-plane curvature
  float bendShrink = 1.0 - clamp(zTotal * zTotal * 0.082, 0.0, 0.08);
  float sx = x0 * bendShrink + poise.x + xFluid;
  float sy = y0 * bendShrink + poise.y + yFluid;

  return vec3(sx, sy, zTotal);
}

vec3 rotateY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

vec3 rotateX(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}

void main() {
  vUv = aUv;

  float cornerFactor = 0.0;
  vec3 pos = displacePaper(aUv, cornerFactor);

  // Analytical tangent frame & surface normal via centered finite differences
  float eps = 0.0085;
  float tmp = 0.0;
  vec3 posUPlus = displacePaper(aUv + vec2(eps, 0.0), tmp);
  vec3 posUMinus = displacePaper(aUv - vec2(eps, 0.0), tmp);
  vec3 posVPlus = displacePaper(aUv + vec2(0.0, eps), tmp);
  vec3 posVMinus = displacePaper(aUv - vec2(0.0, eps), tmp);

  vec3 tLocal = normalize(posUPlus - posUMinus);
  vec3 bLocal = normalize(posVPlus - posVMinus);
  vec3 nLocal = normalize(cross(tLocal, bLocal));

  vSculpt = vec2(pos.z, cornerFactor);

  float yaw = uFlip + uTiltY;
  float pitch = uTiltX;

  vec3 p = rotateX(rotateY(pos, yaw), pitch);
  vNormal = normalize(rotateX(rotateY(nLocal, yaw), pitch));
  vTangent = normalize(rotateX(rotateY(tLocal, yaw), pitch));
  vBitangent = normalize(rotateX(rotateY(bLocal, yaw), pitch));

  float driftAmp = uReduced > 0.5 ? 0.0 : 1.0;
  p.x += (sin(uTime * 0.52) * 0.044 + cos(uTime * 0.88) * 0.014) * driftAmp;
  p.y += (cos(uTime * 0.68) * 0.050 + sin(uTime * 1.12) * 0.014) * driftAmp;

  vWorldPos = p;

  // Responsive perspective camera: majestic presence on desktop, zero clipped corners on mobile
  float fovScale = 2.75;
  float baseDist = 3.55;
  float fitHeightDist = 3.98;
  float fitWidthDist = 0.46 + ((uAspect + 0.34) * fovScale) / (0.91 * max(0.45, uViewAspect));
  float flipPullback = abs(sin(uFlip)) * 0.48;
  float camZ = max(max(baseDist, fitHeightDist), fitWidthDist) + flipPullback;

  float zDist = camZ - p.z;
  float projX = (p.x * fovScale) / (zDist * uViewAspect);
  float projY = (p.y * fovScale) / zDist;
  float projZ = clamp((zDist - camZ) / 6.0, -0.95, 0.95);

  gl_Position = vec4(projX, projY, projZ, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;

uniform sampler2D uFrontTex;
uniform sampler2D uBackTex;
uniform sampler2D uFrontFoil;
uniform sampler2D uBackFoil;
uniform sampler2D uPrevFrontTex;
uniform sampler2D uPrevBackTex;
uniform vec2 uTexScale;
uniform vec2 uPrevTexScale;
uniform vec2 uFoilTexScale;
uniform float uAspect;
uniform float uNightMix;
uniform float uTexBlend;
uniform float uTime;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec3 vBitangent;
varying vec3 vWorldPos;
varying vec2 vSculpt;

// Smooth continuous 2D value noise (zero pixelated floor-aliasing artifacts!)
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

  float a = hash21(i + vec2(0.0, 0.0));
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec4 sampleFoil(vec2 uv) {
  vec2 sUv = clamp(uv, 0.0, 1.0) * uFoilTexScale;
  return gl_FrontFacing ? texture2D(uFrontFoil, sUv) : texture2D(uBackFoil, sUv);
}

void main() {
  // Flip texture U on back face so text always reads forward naturally
  vec2 uv = gl_FrontFacing ? vec2(vUv.x, 1.0 - vUv.y) : vec2(1.0 - vUv.x, 1.0 - vUv.y);

  // Smooth multi-octave organic handmade Xuan-paper deckled edge (NO blocky pixel stair-steps!)
  float ex = min(vUv.x, 1.0 - vUv.x) * uAspect;
  float ey = min(vUv.y, 1.0 - vUv.y);
  vec2 pUv = vec2(vUv.x * uAspect, vUv.y);
  float deckleLow = (vnoise(pUv * 12.5 + vec2(3.1, 7.4)) - 0.5) * 0.0064;
  float deckleMed = (vnoise(pUv * 36.0 + vec2(17.3, 29.1)) - 0.5) * 0.0029;
  float deckleFine = (vnoise(pUv * 108.0 + vec2(41.7, 13.8)) - 0.5) * 0.0012;
  float edgeDist = min(ex, ey) + deckleLow + deckleMed + deckleFine;

  // Razor-crisp silky anti-aliased handmade deckle silhouette
  float alpha = smoothstep(0.0038, 0.0095, edgeDist);
  if (alpha < 0.005) discard;

  // Separate horizontal top/bottom silk hems (1.0) from vertical left/right edges (0.0)
  float isHorizEdge = smoothstep(-0.018, 0.018, ex - ey);

  // Sample albedo with silky cross-fade when morphing Day <-> Night
  vec2 curUv = uv * uTexScale;
  vec3 curRgb = (gl_FrontFacing ? texture2D(uFrontTex, curUv) : texture2D(uBackTex, curUv)).rgb;
  vec3 albedo = curRgb;
  if (uTexBlend < 0.999) {
    vec2 prevUv = uv * uPrevTexScale;
    vec3 prevRgb = (gl_FrontFacing ? texture2D(uPrevFrontTex, prevUv) : texture2D(uPrevBackTex, prevUv)).rgb;
    albedo = mix(prevRgb, curRgb, uTexBlend);
  }

  // Sample foil & tactile mulberry fiber bump map (R = 24K gold mask, G = fiber height, B = ink wash)
  vec4 foil = sampleFoil(uv);
  float hC = foil.g;
  float hU = sampleFoil(uv + vec2(0.00095, 0.0)).g;
  float hV = sampleFoil(uv + vec2(0.0, 0.00145)).g;

  // Fine procedural mulberry pulp grain blends seamlessly with baked fiber bump
  float pGrainC = vnoise(uv * vec2(380.0, 255.0));
  float pGrainU = vnoise((uv + vec2(0.0012, 0.0)) * vec2(380.0, 255.0));
  float pGrainV = vnoise((uv + vec2(0.0, 0.0018)) * vec2(380.0, 255.0));

  float dHu = (hU - hC) * 1.18 + (pGrainU - pGrainC) * 0.13;
  float dHv = (hV - hC) * 1.18 + (pGrainV - pGrainC) * 0.13;

  vec3 geomN = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 T = normalize(vTangent);
  vec3 B = normalize(vBitangent);
  float uSign = gl_FrontFacing ? 1.0 : -1.0;
  float bumpGain = mix(0.95, 1.22, uNightMix);
  vec3 N = normalize(geomN - T * (dHu * uSign * bumpGain) + B * (dHv * bumpGain));

  vec3 V = normalize(vec3(0.0, 0.0, 4.6) - vWorldPos);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(max(1.0 - ndv, 0.0001), 2.35);

  float crest = vSculpt.x;
  float inkWashMatte = 1.0 - foil.b * 0.45;
  float albedoLuma = dot(albedo, vec3(0.299, 0.587, 0.114));

  // ==================== DAYLIGHT (青岚昼): Warm Dawn Chiaroscuro & Natural Parchment Edge ====================
  vec3 L_day = normalize(vec3(-0.55, 0.72, 0.78));
  vec3 H_day = normalize(L_day + V);
  float ndlDay = dot(N, L_day);
  float wrapDay = clamp(ndlDay * 0.60 + 0.40, 0.0, 1.0);

  // Diagonal morning sunbeam warmth grazing top-left crest
  float dawnBeam = smoothstep(-1.55, 1.35, -vWorldPos.x * 0.68 + vWorldPos.y * 0.72);
  // Sculptural warm-parchment trough chiaroscuro vs luminous sunlit alabaster crest (never chalky #FFFFFF!)
  vec3 dayShade = mix(vec3(0.768, 0.740, 0.688), vec3(1.028, 1.016, 0.986), wrapDay);
  dayShade *= (0.935 + 0.125 * clamp(crest * 1.48 + 0.14, -0.58, 0.90) + 0.032 * dawnBeam);
  vec3 dayColor = albedo * dayShade;

  // Keep dark pine-soot ink calligraphy crisp by concentrating silky sheen & SSS on paper fibers
  float paperFiberMask = smoothstep(0.24, 0.72, albedoLuma);

  // Velvety matte-satin mulberry fiber sheen (refined, never glossy vellum!)
  float daySheen = pow(max(dot(N, H_day), 0.0001), 26.0) * 0.048 * paperFiberMask * inkWashMatte;
  dayColor += vec3(1.0, 0.968, 0.895) * daySheen;

  // Directional sun-facing mask: strictly top-left sun-kissed curls vs shaded bottom/right parchment edge
  float sunEdgeDir = smoothstep(0.24, 0.94, (1.0 - vUv.x) * 0.68 + vUv.y * 0.56);
  float sunNormalAlign = clamp(ndlDay * 0.65 + 0.35, 0.0, 1.0);
  float sunCurlMask = sunEdgeDir * (0.45 + 0.55 * sunNormalAlign);

  // Subtle warm sunlit golden-cream translucency & hairline catchlight ONLY on sun-facing top-left curls
  float sssBack = clamp(dot(-N, L_day) * 0.55 + 0.45, 0.0, 1.0);
  float dayHairline = 1.0 - smoothstep(0.0082, 0.0155, edgeDist);
  float daySssBand = (1.0 - smoothstep(0.009, 0.058, edgeDist)) * sunCurlMask;
  dayColor +=
    vec3(1.0, 0.952, 0.835) *
    (dayHairline * 0.095 * sunCurlMask + daySssBand * 0.042 * (0.45 + 0.55 * sssBack)) *
    (0.35 + 0.65 * paperFiberMask);

  // Physical handmade parchment thickness edge-darkening on shaded bottom/right borders (kills white cutout halo!)
  float shadedBorderBand = (1.0 - smoothstep(0.0085, 0.032, edgeDist)) * (1.0 - sunEdgeDir * 0.88);
  float shadedHairline = (1.0 - smoothstep(0.0082, 0.016, edgeDist)) * (1.0 - sunEdgeDir * 0.85);
  float edgeDarken = clamp(shadedBorderBand * 0.52 + shadedHairline * 0.48, 0.0, 1.0);
  dayColor *= mix(vec3(1.0), vec3(0.942, 0.922, 0.885), edgeDarken);

  // ==================== MOONLIT NIGHT (太虚夜): Velvet Ink & Directional Razor-Thin Molten Rim ====================
  vec3 L_night = normalize(vec3(0.05, 0.88, 0.68));
  vec3 H_night = normalize(L_night + V);
  float ndlNight = dot(N, L_night);
  float wrapNight = clamp(ndlNight * 0.68 + 0.32, 0.0, 1.0);

  // Overhead full-moon shaft illumination falling gently across upper-center crest
  float moonColumn = exp(-vWorldPos.x * vWorldPos.x * 0.78) * smoothstep(-0.75, 1.05, vWorldPos.y);
  // Stronger velvety obsidian trough chiaroscuro vs moon-silvered silk folds
  vec3 nightShade = mix(vec3(0.64, 0.66, 0.71), vec3(1.22, 1.18, 1.11), wrapNight);
  nightShade *= (0.91 + 0.16 * clamp(crest * 1.55 + 0.14, -0.58, 0.98) + 0.095 * moonColumn);
  vec3 nightColor = albedo * nightShade;

  // Soft velvet moonlight sheen across curved obsidian crests + subtle cloud-sea bounce below
  float nightSheen = pow(max(dot(N, H_night), 0.0001), 22.0) * 0.165 * inkWashMatte;
  float mistBounce = clamp(dot(N, normalize(vec3(0.0, -0.68, 0.74))), 0.0, 1.0) * (1.0 - smoothstep(-0.95, 0.25, vWorldPos.y)) * 0.06;
  nightColor += vec3(0.95, 0.90, 0.77) * nightSheen + vec3(0.68, 0.74, 0.82) * mistBounce;

  // Razor-thin (2-4px) organic directional molten gold-silver rim fire (matching final-b-moonlit-ink!)
  // Strictly ZERO constant glow floor: upturned top crests & sweeping bottom flares burn molten gold,
  // while left/right vertical sides stay feathery, dark, gossamer-faint dusty gold (~0.10-0.20).
  float rimSharp = 1.0 - smoothstep(0.0085, 0.0150, edgeDist);
  float rimMid = 1.0 - smoothstep(0.0095, 0.0340, edgeDist);
  float rimInnerWash = 1.0 - smoothstep(0.0110, 0.0920, edgeDist);

  float moonCatch = clamp(dot(N, normalize(vec3(0.04, 0.86, 0.50))) * 0.65 + 0.35, 0.0, 1.0);
  float crestCatch = 0.64 + 0.56 * clamp(crest * 1.50 + 0.18, 0.0, 1.0);
  float fiberSpark =
    0.76 +
    0.38 * vnoise(pUv * 88.0 + vec2(5.2, 11.7)) +
    0.06 * sin(pUv.x * 11.0 - pUv.y * 7.0 - uTime * 0.80);

  // Directional moonlit flare hotspots tightly focused on upturned wing tips & horizontal crests
  float hotTR = smoothstep(0.56, 0.98, vUv.x) * smoothstep(0.74, 0.99, vUv.y);
  float hotTL = smoothstep(0.60, 0.98, 1.0 - vUv.x) * smoothstep(0.76, 0.99, vUv.y);
  float hotBL = smoothstep(0.56, 0.98, 1.0 - vUv.x) * smoothstep(0.72, 0.99, 1.0 - vUv.y);
  float hotBR = smoothstep(0.56, 0.98, vUv.x) * smoothstep(0.78, 0.99, 1.0 - vUv.y);
  float hotTopCenter = exp(-((vUv.x - 0.5) * 3.1) * ((vUv.x - 0.5) * 3.1)) * smoothstep(0.80, 0.99, vUv.y);
  float flareHotspot = hotTR * 1.25 + hotBL * 1.12 + hotTL * 0.62 + hotBR * 0.36 + hotTopCenter * 0.44;

  // Vertical sides stay feathery gossamer dusty gold (0.09-0.17); horizontal crests carry molten moonlight
  float sideBase = mix(0.095, 0.32, isHorizEdge) * (0.50 + 0.70 * moonCatch);
  float nightIgnition = smoothstep(0.18, 1.0, uNightMix);
  float rimEnergy = (sideBase + flareHotspot * (0.64 + 0.46 * moonCatch) * (0.35 + 0.65 * isHorizEdge)) * crestCatch * fiberSpark * nightIgnition;

  vec3 moltenCore = vec3(1.0, 0.968, 0.855) * rimSharp * (0.76 * rimEnergy);
  vec3 moltenGold = vec3(0.89, 0.71, 0.38) * rimMid * (0.38 * rimEnergy);
  vec3 moonTranslucency = vec3(0.60, 0.53, 0.40) * rimInnerWash * (0.16 * flareHotspot * crestCatch * nightIgnition);
  vec3 grazingSilver = vec3(0.86, 0.81, 0.68) * pow(max(fresnel, 0.0001), 2.5) * (0.10 + 0.12 * wrapNight);

  nightColor += moltenCore + moltenGold + moonTranslucency + grazingSilver;

  // Smooth continuous Day <-> Night morph
  vec3 color = mix(dayColor, nightColor, uNightMix);

  // ==================== 24K GOLD-LEAF SPECULAR GLINT (洒金 / Gilded 亿 / Mythic Seals) ====================
  float foilMask = smoothstep(0.05, 0.52, foil.r);
  if (foilMask > 0.001) {
    // Micro-facet cellular tilt makes each torn 24K gold flake twinkle independently in the wind!
    vec2 flakeCell = floor(uv * vec2(170.0, 115.0));
    float fAngX = (hash21(flakeCell + vec2(3.7, 1.9)) - 0.5) * 0.34;
    float fAngY = (hash21(flakeCell + vec2(9.1, 6.3)) - 0.5) * 0.34;
    vec3 goldN = normalize(N + T * fAngX + B * fAngY);

    vec3 L_goldKey = normalize(mix(L_day, L_night, uNightMix));
    vec3 H_goldKey = normalize(L_goldKey + V);
    vec3 L_goldFill = normalize(vec3(0.46, 0.34, 0.82));
    vec3 H_goldFill = normalize(L_goldFill + V);

    float gSpec1 = pow(max(dot(goldN, H_goldKey), 0.0001), 38.0);
    float gSparkle = pow(max(dot(goldN, H_goldKey), 0.0001), 108.0);
    float gFill = pow(max(dot(goldN, H_goldFill), 0.0001), 28.0);

    vec3 goldTint = mix(vec3(0.96, 0.79, 0.40), vec3(1.0, 0.945, 0.76), clamp(gSpec1 + gSparkle, 0.0, 1.0));
    float nightBoost = mix(1.0, 1.28, uNightMix);

    color += goldTint * foilMask * nightBoost * (gSpec1 * 0.96 + gSparkle * 1.48 + gFill * 0.48 + fresnel * 0.18);
  }

  // Gentle Filmic highlight shoulder so molten gold & dawn light glow creamy instead of harsh clipping
  float peakC = max(color.r, max(color.g, color.b));
  if (peakC > 1.0) {
    color = color * (1.0 + 0.18 * (peakC - 1.0)) / (1.0 + 0.58 * (peakC - 1.0));
  }
  color = clamp(color, 0.0, 1.0);

  float finalAlpha = alpha * mix(0.994, 0.988, uNightMix);
  // Premultiplied alpha output eliminates dark edge fringing; keep night rim bloom razor-subtle (<= 0.025)
  vec3 premulRgb = color * finalAlpha + moltenCore * (alpha * 0.025 * nightIgnition);
  gl_FragColor = vec4(min(premulRgb, vec3(1.0)), finalAlpha);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function buildPaperGrid(cols: number, rows: number) {
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      uvs.push(u, v);
    }
  }
  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }
  return {
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

function nextPow2(v: number): number {
  let p = 1;
  while (p < v) p <<= 1;
  return p;
}

function createNeutralFoilCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 4;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgb(0, 128, 0)';
    ctx.fillRect(0, 0, 4, 4);
  }
  return c;
}

/**
 * Uploads a Canvas2D texture into WebGL with lossless 1:1 POT staging for true
 * hardware LINEAR_MIPMAP_LINEAR + 8x Anisotropic Filtering (razor-sharp serif text at every curl angle!).
 */
function uploadCanvasTexture(
  gl: WebGLRenderingContext,
  existing: UploadedTexture | null,
  canvas: HTMLCanvasElement,
  stagingCanvas: HTMLCanvasElement | null,
): UploadedTexture | null {
  const tex = existing?.tex ?? gl.createTexture();
  if (!tex) return null;

  const maxTexSize = (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) || 2048;
  const potW = nextPow2(canvas.width);
  const potH = nextPow2(canvas.height);
  const canMipmap = Boolean(stagingCanvas) && potW <= maxTexSize && potH <= maxTexSize;

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const aniso =
    gl.getExtension('EXT_texture_filter_anisotropic') ??
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  if (aniso) {
    const maxAniso = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
    gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso || 4));
  }

  let scaleX = 1.0;
  let scaleY = 1.0;

  if (canMipmap && stagingCanvas) {
    if (stagingCanvas.width !== potW || stagingCanvas.height !== potH) {
      stagingCanvas.width = potW;
      stagingCanvas.height = potH;
    }
    const sctx = stagingCanvas.getContext('2d');
    if (sctx) {
      sctx.clearRect(0, 0, potW, potH);
      sctx.drawImage(canvas, 0, 0);
      // Pad bottom/right margin border pixels so deep mipmap levels never bleed transparent edge
      if (canvas.height < potH) {
        const padH = Math.min(48, potH - canvas.height);
        sctx.drawImage(canvas, 0, canvas.height - 1, canvas.width, 1, 0, canvas.height, canvas.width, padH);
      }
      if (canvas.width < potW) {
        const padW = Math.min(48, potW - canvas.width);
        sctx.drawImage(canvas, canvas.width - 1, 0, 1, canvas.height, canvas.width, 0, padW, canvas.height);
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, stagingCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      scaleX = canvas.width / potW;
      scaleY = canvas.height / potH;
      return { tex, scaleX, scaleY };
    }
  }

  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  return { tex, scaleX: 1.0, scaleY: 1.0 };
}

/**
 * Zero-dependency raw WebGL1 Fluid Silk / Xuan-Paper Cloth Engine (80x54 subdivided mesh).
 * - True 2D domain-warped fluid mountain-wind physics with sculpted S-curve corner unfurling
 * - Per-pixel mulberry fiber normal mapping + dynamic 24K gold-leaf specular twinkle
 * - Smooth organic handmade deckled edges + sunlit SSS (Day) & molten gold-silver rim fire (Night)
 * - Velocity-driven interactive fluid wind wake + aerodynamic silk sail 180-deg flip
 * - Smooth 0.85s Day<->Night alchemy morph + 2x Studio Gallery PNG compositing
 */
export const FluidPaperCanvas = forwardRef<FluidPaperHandle, FluidPaperCanvasProps>(
  function FluidPaperCanvas(
    {
      report,
      story,
      lang,
      atmosphere,
      flipped,
      hideCost,
      sourceBadge,
      supplementNote,
      onToggleFlip,
    },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const shadowOuterRef = useRef<HTMLDivElement | null>(null);
    const shadowCoreRef = useRef<HTMLDivElement | null>(null);
    const [webglFallback, setWebglFallback] = useState(false);

    // Live animation refs (ZERO React setState inside requestAnimationFrame!)
    const stateRef = useRef({
      targetNightMix: atmosphere === 'night' ? 1.0 : 0.0,
      curNightMix: atmosphere === 'night' ? 1.0 : 0.0,
      texBlend: 1.0,
      prevAtmosphere: atmosphere,
      targetFlip: flipped ? Math.PI : 0,
      curFlip: flipped ? Math.PI : 0,
      vFlip: 0,
      targetTiltX: 0,
      targetTiltY: 0,
      curTiltX: 0,
      curTiltY: 0,
      pointerX: 0,
      pointerY: 0,
      prevPointerX: 0,
      prevPointerY: 0,
      pointerInside: false,
      pointerVelX: 0,
      pointerVelY: 0,
      pointerEnergy: 0,
      trail1X: 0,
      trail1Y: 0,
      trailEnergy1: 0,
      trail2X: 0,
      trail2Y: 0,
      trailEnergy2: 0,
      paperAspect: 2048 / 1360,
      viewAspect: 1.77,
      camZ: 3.82,
      renderOnce: null as (() => void) | null,
      forceRedraw: null as (() => void) | null,
    });

    const texturesRef = useRef<{
      gl: WebGLRenderingContext | null;
      stagingCanvas: HTMLCanvasElement | null;
      neutralFoilCanvas: HTMLCanvasElement | null;
      frontTex: UploadedTexture | null;
      backTex: UploadedTexture | null;
      prevFrontTex: UploadedTexture | null;
      prevBackTex: UploadedTexture | null;
      frontFoilTex: UploadedTexture | null;
      backFoilTex: UploadedTexture | null;
      frontCanvas: HTMLCanvasElement | null;
      backCanvas: HTMLCanvasElement | null;
      frontFoilCanvas: HTMLCanvasElement | null;
      backFoilCanvas: HTMLCanvasElement | null;
    }>({
      gl: null,
      stagingCanvas: null,
      neutralFoilCanvas: null,
      frontTex: null,
      backTex: null,
      prevFrontTex: null,
      prevBackTex: null,
      frontFoilTex: null,
      backFoilTex: null,
      frontCanvas: null,
      backCanvas: null,
      frontFoilCanvas: null,
      backFoilCanvas: null,
    });

    // Keep live reactive targets synced without recreating WebGL context
    useEffect(() => {
      stateRef.current.targetNightMix = atmosphere === 'night' ? 1.0 : 0.0;
      stateRef.current.renderOnce?.();
    }, [atmosphere]);

    useEffect(() => {
      stateRef.current.targetFlip = flipped ? Math.PI : 0;
      stateRef.current.renderOnce?.();
    }, [flipped]);

    // Regenerate Retina Albedo & Foil/Bump textures when data, lang, atmosphere, or hideCost changes
    useEffect(() => {
      const rendered: RenderedPaperTextures = renderFluidPaperTextures({
        report,
        story,
        lang,
        atmosphere,
        hideCost,
        sourceBadge,
        supplementNote,
      });

      const t = texturesRef.current;
      const st = stateRef.current;
      const atmosphereChanged = st.prevAtmosphere !== atmosphere;
      st.prevAtmosphere = atmosphere;

      if (rendered.frontCanvas.width > 0 && rendered.frontCanvas.height > 0) {
        st.paperAspect = rendered.frontCanvas.width / rendered.frontCanvas.height;
      }

      const prevFrontCanvas = t.frontCanvas;
      const prevBackCanvas = t.backCanvas;

      t.frontCanvas = rendered.frontCanvas;
      t.backCanvas = rendered.backCanvas;
      t.frontFoilCanvas = rendered.frontFoilCanvas ?? null;
      t.backFoilCanvas = rendered.backFoilCanvas ?? null;

      if (t.gl) {
        const gl = t.gl;
        if (!t.stagingCanvas) t.stagingCanvas = document.createElement('canvas');
        if (!t.neutralFoilCanvas) t.neutralFoilCanvas = createNeutralFoilCanvas();

        if (atmosphereChanged && prevFrontCanvas && prevBackCanvas && t.frontTex && t.backTex) {
          // Swap current textures into prev slots for a seamless 0.85s Day<->Night cross-fade!
          const oldPrevFront = t.prevFrontTex;
          const oldPrevBack = t.prevBackTex;
          t.prevFrontTex = t.frontTex;
          t.prevBackTex = t.backTex;
          t.frontTex = uploadCanvasTexture(gl, oldPrevFront, rendered.frontCanvas, t.stagingCanvas);
          t.backTex = uploadCanvasTexture(gl, oldPrevBack, rendered.backCanvas, t.stagingCanvas);
          st.texBlend = 0.0;
        } else {
          t.frontTex = uploadCanvasTexture(gl, t.frontTex, rendered.frontCanvas, t.stagingCanvas);
          t.backTex = uploadCanvasTexture(gl, t.backTex, rendered.backCanvas, t.stagingCanvas);
          if (!t.prevFrontTex && t.frontTex) {
            t.prevFrontTex = uploadCanvasTexture(gl, null, rendered.frontCanvas, t.stagingCanvas);
          }
          if (!t.prevBackTex && t.backTex) {
            t.prevBackTex = uploadCanvasTexture(gl, null, rendered.backCanvas, t.stagingCanvas);
          }
          st.texBlend = 1.0;
        }

        const frontFoilSrc = t.frontFoilCanvas ?? t.neutralFoilCanvas;
        const backFoilSrc = t.backFoilCanvas ?? t.neutralFoilCanvas;
        t.frontFoilTex = uploadCanvasTexture(gl, t.frontFoilTex, frontFoilSrc, t.stagingCanvas);
        t.backFoilTex = uploadCanvasTexture(gl, t.backFoilTex, backFoilSrc, t.stagingCanvas);
        st.renderOnce?.();
      }
    }, [report, story, lang, atmosphere, hideCost, sourceBadge, supplementNote]);

    // Expose 2x Studio Gallery PNG export compositing live SongAtmosphereGL backdrop + curved WebGL paper
    useImperativeHandle(
      ref,
      () => ({
        captureStudioPng: (backdropCanvas?: HTMLCanvasElement | null) => {
          const glCanvas = canvasRef.current;
          const fallbackCanvas = flipped
            ? texturesRef.current.backCanvas
            : texturesRef.current.frontCanvas;
          const sourcePaper = glCanvas ?? fallbackCanvas;
          if (!sourcePaper) return null;

          // Guarantee the WebGL framebuffer holds an up-to-date frame even right after a prop change
          stateRef.current.forceRedraw?.();

          const outW = 1920;
          const outH = 1200;
          const out = document.createElement('canvas');
          out.width = outW;
          out.height = outH;
          const ctx = out.getContext('2d');
          if (!ctx) return null;

          const isDay = atmosphere === 'day';

          // 1. Live GLSL SongAtmosphereGL backdrop (cover-fit preserving exact moon/mountain proportions)
          if (backdropCanvas && backdropCanvas.width > 0 && backdropCanvas.height > 0) {
            const scale = Math.max(outW / backdropCanvas.width, outH / backdropCanvas.height);
            const dw = backdropCanvas.width * scale;
            const dh = backdropCanvas.height * scale;
            ctx.drawImage(backdropCanvas, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
          } else {
            // Graceful standalone studio backdrop fallback when called without backdropCanvas
            const sky = ctx.createRadialGradient(
              isDay ? outW * 0.22 : outW * 0.5,
              outH * 0.08,
              20,
              outW * 0.5,
              outH * 0.5,
              outW * 0.82,
            );
            if (isDay) {
              sky.addColorStop(0, '#FAF8F2');
              sky.addColorStop(0.55, '#F1EFE7');
              sky.addColorStop(1, '#E6E4DC');
            } else {
              sky.addColorStop(0, '#161922');
              sky.addColorStop(0.5, '#08090D');
              sky.addColorStop(1, '#040507');
            }
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, outW, outH);

            if (isDay) {
              const beam = ctx.createLinearGradient(0, 0, outW * 0.65, outH * 0.72);
              beam.addColorStop(0, 'rgba(255, 252, 240, 0.52)');
              beam.addColorStop(1, 'rgba(255, 250, 236, 0)');
              ctx.fillStyle = beam;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(outW * 0.36, 0);
              ctx.lineTo(outW * 0.76, outH);
              ctx.lineTo(outW * 0.16, outH);
              ctx.closePath();
              ctx.fill();
            } else {
              const moonHalo = ctx.createRadialGradient(outW * 0.5, 96, 18, outW * 0.5, 96, 360);
              moonHalo.addColorStop(0, 'rgba(246, 232, 196, 0.26)');
              moonHalo.addColorStop(1, 'rgba(6, 7, 10, 0)');
              ctx.fillStyle = moonHalo;
              ctx.fillRect(0, 0, outW, outH);

              ctx.fillStyle = '#F6ECCF';
              ctx.beginPath();
              ctx.arc(outW * 0.5, 96, 44, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // 2. Dreamy multi-layered diffused volumetric floor shadow beneath floating paper
          const shadowY = outH * 0.845;
          ctx.save();
          ctx.translate(outW * 0.5, shadowY);
          ctx.scale(1, 0.105);
          const outerShadow = ctx.createRadialGradient(0, 0, 12, 0, 0, 520);
          if (isDay) {
            outerShadow.addColorStop(0, 'rgba(66, 58, 44, 0.14)');
            outerShadow.addColorStop(0.55, 'rgba(84, 74, 58, 0.055)');
            outerShadow.addColorStop(1, 'rgba(84, 74, 58, 0)');
          } else {
            outerShadow.addColorStop(0, 'rgba(0, 0, 0, 0.84)');
            outerShadow.addColorStop(0.55, 'rgba(218, 188, 124, 0.075)');
            outerShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          }
          ctx.fillStyle = outerShadow;
          ctx.beginPath();
          ctx.arc(0, 0, 520, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 3. Composite the live curved WebGL fluid Xuan paper centered like a museum poster print
          const srcRatio = sourcePaper.width / Math.max(1, sourcePaper.height);
          let drawH = glCanvas ? outH * 0.88 : outH * 0.66;
          let drawW = drawH * srcRatio;
          if (drawW > outW * 0.94) {
            drawW = outW * 0.94;
            drawH = drawW / Math.max(0.1, srcRatio);
          }
          ctx.drawImage(
            sourcePaper,
            (outW - drawW) / 2,
            (outH - drawH) / 2 - 14,
            drawW,
            drawH,
          );

          return out.toDataURL('image/png');
        },
      }),
      [atmosphere, flipped],
    );

    // Initialize WebGL1 context, 80x54 fluid silk grid, and 60fps animation loop
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const gl = canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
      });

      if (!gl) {
        setWebglFallback(true);
        return;
      }

      const prog = createProgram(gl);
      if (!prog) {
        setWebglFallback(true);
        return;
      }

      const tRef = texturesRef.current;
      tRef.gl = gl;
      if (!tRef.stagingCanvas) tRef.stagingCanvas = document.createElement('canvas');
      if (!tRef.neutralFoilCanvas) tRef.neutralFoilCanvas = createNeutralFoilCanvas();

      // 80 x 54 ultra-smooth subdivided silk/Xuan-paper cloth mesh (4,455 verts, Uint16 native)
      const grid = buildPaperGrid(80, 54);

      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, grid.uvs, gl.STATIC_DRAW);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.indices, gl.STATIC_DRAW);

      gl.useProgram(prog);
      const aUv = gl.getAttribLocation(prog, 'aUv');
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

      const loc = {
        uTime: gl.getUniformLocation(prog, 'uTime'),
        uAspect: gl.getUniformLocation(prog, 'uAspect'),
        uViewAspect: gl.getUniformLocation(prog, 'uViewAspect'),
        uNightMix: gl.getUniformLocation(prog, 'uNightMix'),
        uFlip: gl.getUniformLocation(prog, 'uFlip'),
        uFlipVel: gl.getUniformLocation(prog, 'uFlipVel'),
        uTiltX: gl.getUniformLocation(prog, 'uTiltX'),
        uTiltY: gl.getUniformLocation(prog, 'uTiltY'),
        uPointer: gl.getUniformLocation(prog, 'uPointer'),
        uPointerVel: gl.getUniformLocation(prog, 'uPointerVel'),
        uPointerEnergy: gl.getUniformLocation(prog, 'uPointerEnergy'),
        uTrail1: gl.getUniformLocation(prog, 'uTrail1'),
        uTrailEnergy1: gl.getUniformLocation(prog, 'uTrailEnergy1'),
        uTrail2: gl.getUniformLocation(prog, 'uTrail2'),
        uTrailEnergy2: gl.getUniformLocation(prog, 'uTrailEnergy2'),
        uReduced: gl.getUniformLocation(prog, 'uReduced'),
        uFrontTex: gl.getUniformLocation(prog, 'uFrontTex'),
        uBackTex: gl.getUniformLocation(prog, 'uBackTex'),
        uFrontFoil: gl.getUniformLocation(prog, 'uFrontFoil'),
        uBackFoil: gl.getUniformLocation(prog, 'uBackFoil'),
        uPrevFrontTex: gl.getUniformLocation(prog, 'uPrevFrontTex'),
        uPrevBackTex: gl.getUniformLocation(prog, 'uPrevBackTex'),
        uTexScale: gl.getUniformLocation(prog, 'uTexScale'),
        uPrevTexScale: gl.getUniformLocation(prog, 'uPrevTexScale'),
        uFoilTexScale: gl.getUniformLocation(prog, 'uFoilTexScale'),
        uTexBlend: gl.getUniformLocation(prog, 'uTexBlend'),
      };

      // Upload any textures already prepared by the texture effect
      if (tRef.frontCanvas) {
        tRef.frontTex = uploadCanvasTexture(gl, tRef.frontTex, tRef.frontCanvas, tRef.stagingCanvas);
        tRef.prevFrontTex = uploadCanvasTexture(gl, tRef.prevFrontTex, tRef.frontCanvas, tRef.stagingCanvas);
      }
      if (tRef.backCanvas) {
        tRef.backTex = uploadCanvasTexture(gl, tRef.backTex, tRef.backCanvas, tRef.stagingCanvas);
        tRef.prevBackTex = uploadCanvasTexture(gl, tRef.prevBackTex, tRef.backCanvas, tRef.stagingCanvas);
      }
      tRef.frontFoilTex = uploadCanvasTexture(
        gl,
        tRef.frontFoilTex,
        tRef.frontFoilCanvas ?? tRef.neutralFoilCanvas,
        tRef.stagingCanvas,
      );
      tRef.backFoilTex = uploadCanvasTexture(
        gl,
        tRef.backFoilTex,
        tRef.backFoilCanvas ?? tRef.neutralFoilCanvas,
        tRef.stagingCanvas,
      );

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      // Premultiplied alpha blending prevents dark haloing along translucent handmade deckled borders
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, Math.floor(rect.width * dpr));
        const h = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
      };
      resize();

      const mql = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      let reduced = Boolean(mql?.matches);
      let hidden = document.hidden;
      let rafId = 0;
      let elapsed = 0;
      let lastNow = performance.now();

      const drawFrame = (dt: number) => {
        resize();
        const st = stateRef.current;

        if (reduced) {
          // Clean instant settle in reduced-motion mode (no continuous motion sickness!)
          st.curNightMix = st.targetNightMix;
          st.texBlend = 1.0;
          st.curFlip = st.targetFlip;
          st.vFlip = 0;
          st.curTiltX = 0;
          st.curTiltY = 0;
          st.pointerEnergy = 0;
          st.trailEnergy1 = 0;
          st.trailEnergy2 = 0;
          st.pointerVelX = 0;
          st.pointerVelY = 0;
        } else {
          elapsed += dt;
          const step60 = dt * 60;

          // Smooth ~0.85s Day <-> Night lighting & texture alchemy morph
          const morphAlpha = 1 - Math.exp(-dt * 4.4);
          st.curNightMix += (st.targetNightMix - st.curNightMix) * morphAlpha;
          if (Math.abs(st.targetNightMix - st.curNightMix) < 0.001) {
            st.curNightMix = st.targetNightMix;
          }
          if (st.texBlend < 1.0) {
            st.texBlend = Math.min(1.0, st.texBlend + dt / 0.85);
          }

          // Second-order aerodynamic spring for 180-deg silk flip (framerate-independent)
          const subSteps = Math.max(1, Math.min(4, Math.round(step60)));
          const subDt = step60 / subSteps;
          for (let s = 0; s < subSteps; s++) {
            const accel = (st.targetFlip - st.curFlip) * 0.088;
            st.vFlip = (st.vFlip + accel * subDt) * Math.pow(0.79, subDt);
            st.curFlip += st.vFlip * subDt;
          }

          // Weightless magnetic pointer tilt
          const tiltEase = 1 - Math.exp(-dt * 6.8);
          st.curTiltX += (st.targetTiltX - st.curTiltX) * tiltEase;
          st.curTiltY += (st.targetTiltY - st.curTiltY) * tiltEase;

          // Smooth pointer velocity & lingering silky multi-point fluid wake trail
          const velDecay = Math.exp(-dt * 5.6);
          st.pointerVelX *= velDecay;
          st.pointerVelY *= velDecay;
          st.pointerEnergy *= Math.exp(-dt * 2.25);

          const trail1Ease = 1 - Math.exp(-dt * 7.6);
          const trail2Ease = 1 - Math.exp(-dt * 3.8);
          st.trail1X += (st.pointerX - st.trail1X) * trail1Ease;
          st.trail1Y += (st.pointerY - st.trail1Y) * trail1Ease;
          st.trailEnergy1 += (st.pointerEnergy * 0.88 - st.trailEnergy1) * trail1Ease;

          st.trail2X += (st.trail1X - st.trail2X) * trail2Ease;
          st.trail2Y += (st.trail1Y - st.trail2Y) * trail2Ease;
          st.trailEnergy2 += (st.trailEnergy1 * 0.82 - st.trailEnergy2) * trail2Ease;
        }

        const viewAspect = canvas.width / Math.max(1, canvas.height);
        const fovScale = 2.75;
        const fitWidthDist = 0.46 + ((st.paperAspect + 0.34) * fovScale) / (0.91 * Math.max(0.45, viewAspect));
        st.viewAspect = viewAspect;
        st.camZ = Math.max(3.98, fitWidthDist) + Math.abs(Math.sin(st.curFlip)) * 0.48;

        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(prog);

        gl.uniform1f(loc.uTime, elapsed);
        gl.uniform1f(loc.uAspect, st.paperAspect);
        gl.uniform1f(loc.uViewAspect, viewAspect);
        gl.uniform1f(loc.uNightMix, st.curNightMix);
        gl.uniform1f(loc.uFlip, st.curFlip);
        gl.uniform1f(loc.uFlipVel, st.vFlip);
        gl.uniform1f(loc.uTiltX, st.curTiltX);
        gl.uniform1f(loc.uTiltY, st.curTiltY);
        gl.uniform2f(loc.uPointer, st.pointerX, st.pointerY);
        gl.uniform2f(loc.uPointerVel, st.pointerVelX, st.pointerVelY);
        gl.uniform1f(loc.uPointerEnergy, st.pointerEnergy);
        gl.uniform2f(loc.uTrail1, st.trail1X, st.trail1Y);
        gl.uniform1f(loc.uTrailEnergy1, st.trailEnergy1);
        gl.uniform2f(loc.uTrail2, st.trail2X, st.trail2Y);
        gl.uniform1f(loc.uTrailEnergy2, st.trailEnergy2);
        gl.uniform1f(loc.uReduced, reduced ? 1.0 : 0.0);
        gl.uniform1f(loc.uTexBlend, st.texBlend);

        if (tRef.frontTex) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tRef.frontTex.tex);
          gl.uniform1i(loc.uFrontTex, 0);
          gl.uniform2f(loc.uTexScale, tRef.frontTex.scaleX, tRef.frontTex.scaleY);
        }
        if (tRef.backTex) {
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, tRef.backTex.tex);
          gl.uniform1i(loc.uBackTex, 1);
        }
        if (tRef.frontFoilTex) {
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, tRef.frontFoilTex.tex);
          gl.uniform1i(loc.uFrontFoil, 2);
          gl.uniform2f(loc.uFoilTexScale, tRef.frontFoilTex.scaleX, tRef.frontFoilTex.scaleY);
        }
        if (tRef.backFoilTex) {
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, tRef.backFoilTex.tex);
          gl.uniform1i(loc.uBackFoil, 3);
        }
        const prevF = tRef.prevFrontTex ?? tRef.frontTex;
        if (prevF) {
          gl.activeTexture(gl.TEXTURE4);
          gl.bindTexture(gl.TEXTURE_2D, prevF.tex);
          gl.uniform1i(loc.uPrevFrontTex, 4);
          gl.uniform2f(loc.uPrevTexScale, prevF.scaleX, prevF.scaleY);
        }
        const prevB = tRef.prevBackTex ?? tRef.backTex;
        if (prevB) {
          gl.activeTexture(gl.TEXTURE5);
          gl.bindTexture(gl.TEXTURE_2D, prevB.tex);
          gl.uniform1i(loc.uPrevBackTex, 5);
        }

        gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);

        // Sync multi-layered volumetric breathing floor shadow directly via DOM refs (0 React renders!)
        const flipBroadness = 0.34 + 0.66 * Math.abs(Math.cos(st.curFlip));
        const windDriftX = reduced
          ? 0
          : (Math.sin(elapsed * 0.52) * 16.5 + Math.cos(elapsed * 0.88) * 5.2) + st.curTiltY * 44;
        const lift = reduced
          ? 0
          : Math.cos(elapsed * 0.68) * 0.84 + Math.sin(elapsed * 1.12) * 0.24;
        const outerScaleX = (0.94 - lift * 0.055) * flipBroadness;
        const coreScaleX = (0.90 - lift * 0.075) * flipBroadness;
        const breathOpacity = 0.88 - lift * 0.12;

        if (shadowOuterRef.current) {
          shadowOuterRef.current.style.transform = `translate3d(${windDriftX.toFixed(1)}px, 0, 0) scaleX(${outerScaleX.toFixed(3)})`;
          shadowOuterRef.current.style.opacity = breathOpacity.toFixed(3);
        }
        if (shadowCoreRef.current) {
          shadowCoreRef.current.style.transform = `translate3d(${(windDriftX * 0.75).toFixed(1)}px, 0, 0) scaleX(${coreScaleX.toFixed(3)})`;
          shadowCoreRef.current.style.opacity = Math.min(1, breathOpacity * 1.05).toFixed(3);
        }
      };

      const renderLoop = (now: number) => {
        rafId = 0;
        if (hidden || reduced) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
        lastNow = now;
        drawFrame(dt);
        rafId = window.requestAnimationFrame(renderLoop);
      };

      const startLoop = () => {
        if (hidden) return;
        if (reduced) {
          drawFrame(0);
          return;
        }
        if (!rafId) {
          lastNow = performance.now();
          rafId = window.requestAnimationFrame(renderLoop);
        }
      };

      const stopLoop = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      };

      stateRef.current.renderOnce = () => {
        if (reduced) {
          drawFrame(0);
        } else if (!hidden && !rafId) {
          startLoop();
        }
      };

      stateRef.current.forceRedraw = () => {
        drawFrame(0);
      };

      const onResize = () => {
        resize();
        if (reduced) drawFrame(0);
      };
      window.addEventListener('resize', onResize);

      const onReduceChange = (e: MediaQueryListEvent) => {
        reduced = e.matches;
        if (reduced) {
          stopLoop();
          drawFrame(0);
        } else {
          startLoop();
        }
      };
      mql?.addEventListener?.('change', onReduceChange);

      const onVisibility = () => {
        hidden = document.hidden;
        if (hidden) {
          stopLoop();
        } else {
          startLoop();
        }
      };
      document.addEventListener('visibilitychange', onVisibility);

      // Kick off first frame cleanly (or static sculptural frame under reduced motion)
      drawFrame(0.016);
      startLoop();

      return () => {
        stopLoop();
        stateRef.current.renderOnce = null;
        stateRef.current.forceRedraw = null;
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVisibility);
        mql?.removeEventListener?.('change', onReduceChange);

        if (tRef.frontTex) gl.deleteTexture(tRef.frontTex.tex);
        if (tRef.backTex) gl.deleteTexture(tRef.backTex.tex);
        if (tRef.prevFrontTex) gl.deleteTexture(tRef.prevFrontTex.tex);
        if (tRef.prevBackTex) gl.deleteTexture(tRef.prevBackTex.tex);
        if (tRef.frontFoilTex) gl.deleteTexture(tRef.frontFoilTex.tex);
        if (tRef.backFoilTex) gl.deleteTexture(tRef.backFoilTex.tex);
        gl.deleteBuffer(uvBuf);
        gl.deleteBuffer(idxBuf);
        gl.deleteProgram(prog);

        tRef.gl = null;
        tRef.frontTex = null;
        tRef.backTex = null;
        tRef.prevFrontTex = null;
        tRef.prevBackTex = null;
        tRef.frontFoilTex = null;
        tRef.backFoilTex = null;
      };
    }, []);

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = (0.5 - (e.clientY - rect.top) / rect.height) * 2;
      const st = stateRef.current;

      // Project screen cursor back into paper-plane world coordinates (tracks Front & Back accurately!)
      const fovScale = 2.75;
      const facingSign = Math.cos(st.curFlip) >= 0 ? 1 : -1;
      const worldX = ((nx * st.camZ * st.viewAspect) / fovScale) * facingSign;
      const worldY = (ny * st.camZ) / fovScale;

      if (!st.pointerInside) {
        st.pointerInside = true;
        st.prevPointerX = worldX;
        st.prevPointerY = worldY;
        st.pointerX = worldX;
        st.pointerY = worldY;
        st.trail1X = worldX;
        st.trail1Y = worldY;
        st.trail2X = worldX;
        st.trail2Y = worldY;
        // Immediate silky entry ripple the very instant the pointer brushes onto the paper
        st.pointerEnergy = Math.max(st.pointerEnergy, 0.72);
      } else {
        const dx = worldX - st.prevPointerX;
        const dy = worldY - st.prevPointerY;
        st.prevPointerX = worldX;
        st.prevPointerY = worldY;
        st.pointerX = worldX;
        st.pointerY = worldY;

        // Smoothed pointer velocity drives responsive directional liquid silk wake
        st.pointerVelX = st.pointerVelX * 0.50 + Math.max(-2.1, Math.min(2.1, dx * 9.5)) * 0.50;
        st.pointerVelY = st.pointerVelY * 0.50 + Math.max(-2.1, Math.min(2.1, dy * 9.5)) * 0.50;
        const speedBoost = Math.min(1.55, 0.72 + Math.hypot(dx, dy) * 4.8);
        st.pointerEnergy = Math.max(st.pointerEnergy, speedBoost);
      }

      // Weightless magnetic sculptural tilt
      st.targetTiltY = nx * 0.25;
      st.targetTiltX = -ny * 0.16;
    };

    const handlePointerLeave = () => {
      stateRef.current.pointerInside = false;
      stateRef.current.targetTiltX = 0;
      stateRef.current.targetTiltY = 0;
    };

    const isDay = atmosphere === 'day';

    if (webglFallback) {
      const fallbackUrl = (
        flipped ? texturesRef.current.backCanvas : texturesRef.current.frontCanvas
      )?.toDataURL();
      return (
        <div className="relative flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={onToggleFlip}
            className="cursor-pointer overflow-hidden rounded-xl shadow-2xl"
            style={{ width: 'min(760px, 92vw)' }}
          >
            {fallbackUrl && <img src={fallbackUrl} alt="TokenGlass Xuan Paper" className="w-full" />}
          </button>
        </div>
      );
    }

    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center select-none">
        <canvas
          ref={canvasRef}
          role="button"
          tabIndex={0}
          aria-label={
            lang === 'zh'
              ? '流体浮空宣纸仙笺 · 轻扫纸面生风，点击翻面查看明细'
              : 'Fluid floating Xuan paper scroll · glide pointer for silk breeze, click to flip'
          }
          onClick={onToggleFlip}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleFlip();
            }
          }}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="h-[min(46vh,350px)] w-[min(96vw,1180px)] cursor-pointer outline-none sm:h-[min(67vh,600px)]"
        />

        {/* Soft multi-layered volumetric breathing shadow synchronized to paper center-of-mass */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative -mt-4 flex w-full items-center justify-center sm:-mt-3"
        >
          <div
            ref={shadowOuterRef}
            className="h-6 w-[min(620px,74vw)] rounded-full transition-colors duration-700"
            style={{
              background: isDay
                ? 'radial-gradient(ellipse at center, rgba(72, 63, 49, 0.13) 0%, rgba(96, 86, 68, 0.05) 54%, transparent 78%)'
                : 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.84) 0%, rgba(224, 194, 130, 0.09) 48%, transparent 78%)',
              filter: 'blur(15px)',
            }}
          />
          <div
            ref={shadowCoreRef}
            className="absolute h-3 w-[min(360px,46vw)] rounded-full transition-colors duration-700"
            style={{
              background: isDay
                ? 'radial-gradient(ellipse at center, rgba(58, 50, 38, 0.15) 0%, rgba(72, 62, 48, 0.04) 60%, transparent 80%)'
                : 'radial-gradient(ellipse at center, rgba(0, 0, 0, 0.92) 0%, rgba(0, 0, 0, 0.4) 58%, transparent 82%)',
              filter: 'blur(8px)',
            }}
          />
        </div>
      </div>
    );
  },
);
