import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

export type RealmAtmosphere = 'day' | 'night';

export interface SongAtmosphereHandle {
  getCanvas: () => HTMLCanvasElement | null;
}

export interface SongAtmosphereGLProps {
  atmosphere: RealmAtmosphere;
  act?: number; // 0..4 subtle depth/mist breathing
}

const VERTEX_SHADER_SRC = `
precision highp float;
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform float uNightMix;
uniform float uAct;

const mat2 FBM_ROT = mat2(0.80, -0.60, 0.60, 0.80);

// Trig-free Dave Hoskins hashes: zero diagonal GPU banding across Metal / ANGLE / GL
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float noise1D(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(hash11(i), hash11(i + 1.0), u);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float amp = 0.55;
  for (int i = 0; i < 2; i++) {
    v += amp * noise2D(p);
    p = FBM_ROT * p * 2.05 + vec2(11.7, 7.3);
    amp *= 0.45;
  }
  return v;
}

float fbm3(vec2 p) {
  float v = 0.0;
  float amp = 0.52;
  for (int i = 0; i < 3; i++) {
    v += amp * noise2D(p);
    p = FBM_ROT * p * 2.03 + vec2(13.4, 9.1);
    amp *= 0.48;
  }
  return v;
}

float fbm4(vec2 p) {
  float v = 0.0;
  float amp = 0.50;
  for (int i = 0; i < 4; i++) {
    v += amp * noise2D(p);
    p = FBM_ROT * p * 2.02 + vec2(17.1, 11.8);
    amp *= 0.50;
  }
  return v;
}

// Broad noble Song-Dynasty mountain ridge silhouette:
// Soft sweeping geological shoulders (low freq) + refined craggy granite ledges (high freq),
// ZERO unnatural needle spikes!
float songMacroNoise(float x, float seed) {
  float wx = x + (noise1D(x * 0.85 + seed * 2.1) - 0.5) * 0.35;
  float n1 = noise1D(wx * 1.0 + seed);
  float n2 = noise1D(wx * 2.05 + seed + 13.7);
  float r2 = 1.0 - abs(n2 * 2.0 - 1.0);
  float n3 = noise1D(wx * 4.2 + seed + 29.1);
  float r3 = 1.0 - abs(n3 * 2.0 - 1.0);
  return n1 * 0.52 + mix(n2, r2 * r2, 0.52) * 0.32 + r3 * 0.16;
}

// Fine serrated craggy granite teeth & rocky shoulders along ridge crests
float songCragDetail(float x, float seed) {
  float sum = 0.0;
  float amp = 0.52;
  float freq = 1.0;
  for (int i = 0; i < 4; i++) {
    float n = noise1D(x * freq + seed + float(i) * 17.93);
    float r = 1.0 - abs(n * 2.0 - 1.0);
    sum += r * amp;
    freq *= 2.15;
    amp *= 0.48;
  }
  return sum;
}

// Anisotropic Song-Dynasty ink-wash cliff brushwork (披麻皴 / 斧劈皴):
// Long, sweeping vertical/diagonal rock ribs & soft wash folds — ZERO cellular/worm-loop artifacts!
float songCliffBrush(vec2 p) {
  // Stretch vertically so ridges form authentic steep granite cliff ribs & water-worn gullies
  vec2 sp = vec2(p.x * 1.45, p.y * 0.42);
  float softWash = fbm3(sp);
  // Subtle directional ink-brush rib creases
  vec2 ribP = vec2(p.x * 2.2 + softWash * 0.95, p.y * 0.58);
  float r1 = 1.0 - abs(noise2D(ribP) * 2.0 - 1.0);
  float r2 = 1.0 - abs(noise2D(FBM_ROT * ribP * 1.9 + vec2(7.4, 11.2)) * 2.0 - 1.0);
  float ribs = r1 * 0.65 + r2 * 0.35;
  return clamp(softWash * 0.68 + ribs * ribs * 0.32, 0.0, 1.0);
}

// Broad noble mountain massif bell (gentler cubic-like shoulder profile than narrow spikes)
float peakMassif(float x, float center, float width) {
  float d = abs(x - center) / max(width, 0.001);
  return exp(-pow(d, 1.80));
}

// 4-Layer asymmetric Song-Dynasty mountain height profiles calibrated directly to both master benchmarks:
// - Day: misty elevated left & right mountain ranges framing 80% pure open center sky
// - Night: steep dark flanking Song crags rising cleanly out of lower silver cloud sea
// - Portrait mobile (aspect < 1.0): broadens massif shoulders without stacking spikes & scales height cleanly
//   so portrait mobile peaks keep graceful ~35-45 deg Song slopes (zero stalagmites)!
float getMountainHeight(int layer, float ux, float mx, float nightMix, float actShift, float portraitFactor) {
  float nightH = mix(1.0, 0.64, nightMix);
  float nightVal = mix(1.0, 0.42, nightMix);
  float wScale = mix(1.0, 1.95, portraitFactor);
  // Portrait height normalization prevents stacked broadened bells from shooting into tall stalagmites
  float hScale = mix(1.0, 0.35, portraitFactor);
  float flankBlend = mix(1.0, 0.65, portraitFactor);

  if (layer == 0) {
    // Layer 0 (Far Ghost Peaks - 远山如黛): broad sweeping distant ranges framing upper-left & upper-right
    float massif =
        peakMassif(ux, 0.04, 0.24 * wScale) * 0.43
      + peakMassif(ux, 0.19, 0.15 * wScale) * 0.24 * flankBlend
      + peakMassif(ux, 0.90, 0.25 * wScale) * 0.43
      + peakMassif(ux, 0.76, 0.15 * wScale) * 0.22 * flankBlend;
    float macro = songMacroNoise(mx * 3.1 + 1.4, 4.1);
    float crag = songCragDetail(mx * 11.5 + 3.2, 8.7);
    float valley = 0.070 * nightVal * (0.55 + 0.45 * noise1D(mx * 2.4 + 5.1));
    float h = (valley + massif * (0.74 + 0.42 * macro) + massif * 0.080 * crag) * nightH * hScale;
    return h + actShift * 0.30;
  }
  if (layer == 1) {
    // Layer 1 (Mid-Far Song Ranges - 青岚叠嶂): noble terraced flanks with asymmetric twin crests
    float massif =
        peakMassif(ux, 0.02, 0.19 * wScale) * 0.37
      + peakMassif(ux, 0.17, 0.12 * wScale) * 0.34 * flankBlend
      + peakMassif(ux, 0.96, 0.21 * wScale) * 0.41
      + peakMassif(ux, 0.85, 0.13 * wScale) * 0.31 * flankBlend
      + peakMassif(ux, 0.72, 0.09 * wScale) * 0.13 * flankBlend;
    float macro = songMacroNoise(mx * 4.2 + 9.3, 13.7);
    float crag = songCragDetail(mx * 15.0 + 6.4, 21.3);
    float valley = 0.040 * nightVal * (0.45 + 0.55 * noise1D(mx * 3.2 + 11.8));
    float h = (valley + massif * (0.70 + 0.44 * macro) + massif * 0.090 * crag) * mix(1.0, 0.72, nightMix) * hScale;
    return h + actShift * 0.55;
  }
  if (layer == 2) {
    // Layer 2 (Mid-Near Dramatic Song Crags + Pines - 苍松险峰): crisp sculpted precipices on left & right
    float massif =
        peakMassif(ux, 0.085, 0.11 * wScale) * mix(0.32, 0.30, nightMix)
      + peakMassif(ux, 0.00, 0.11 * wScale) * mix(0.26, 0.24, nightMix) * flankBlend
      + peakMassif(ux, 0.20, 0.068 * wScale) * mix(0.18, 0.15, nightMix) * flankBlend
      + peakMassif(ux, 0.94, 0.11 * wScale) * mix(0.35, 0.36, nightMix)
      + peakMassif(ux, 0.85, 0.074 * wScale) * mix(0.21, 0.22, nightMix) * flankBlend
      + peakMassif(ux, 0.77, 0.056 * wScale) * mix(0.12, 0.16, nightMix) * flankBlend;
    float macro = songMacroNoise(mx * 5.6 + 21.7, 29.3);
    float crag = songCragDetail(mx * 19.5 + 12.1, 37.9);
    float valley = 0.014 * noise1D(mx * 4.1 + 19.2);
    float h = (valley + massif * (0.68 + 0.46 * macro) + massif * 0.105 * crag) * mix(1.0, 0.38, portraitFactor);
    return h + actShift * 0.82;
  }
  // Layer 3 (Foreground Mist-Cradled Crag Outcrops + Lone Pines): evocative close crags at lower corners
  float massif =
      peakMassif(ux, 0.055, 0.085 * wScale) * mix(0.17, 0.22, nightMix)
    + peakMassif(ux, 0.175, 0.055 * wScale) * mix(0.12, 0.16, nightMix) * flankBlend
    + peakMassif(ux, 0.96, 0.090 * wScale) * mix(0.20, 0.25, nightMix)
    + peakMassif(ux, 0.805, 0.052 * wScale) * mix(0.11, 0.16, nightMix) * flankBlend;
  float macro = songMacroNoise(mx * 6.8 + 38.4, 51.9);
  float crag = songCragDetail(mx * 23.0 + 18.6, 61.1);
  float h = (massif * (0.66 + 0.46 * macro) + massif * 0.10 * crag) * mix(1.0, 0.42, portraitFactor);
  return h + actShift * 1.05;
}

// Plumb-vertical procedural Song-Dynasty gnarled pine silhouettes perched ONLY on visible crags above mist
float evaluateSongPines(
  int layer,
  float ux,
  float mx,
  float horizScale,
  float portraitFactor,
  float y,
  float ridgeY,
  float fogFloor,
  float nightMix,
  float actShift,
  float flankMask,
  float density,
  float scaleH,
  float seed
) {
  if (y < ridgeY - 0.014 || y > ridgeY + scaleH * 1.85 || flankMask < 0.34 || ridgeY < fogFloor) {
    return 0.0;
  }

  // Natural asymmetric pine groves (clusters perched on rocky crests, never an even hedge)
  float effDensity = density * mix(1.0, 1.75, portraitFactor);
  float grove = smoothstep(0.46, 0.80, noise1D(mx * (effDensity * 0.20) + seed * 1.7));
  if (grove < 0.04) return 0.0;

  float u = mx * effDensity;
  float cell = floor(u);
  float pineAlpha = 0.0;

  for (int o = -1; o <= 1; o++) {
    float cId = cell + float(o);
    float rnd = hash11(cId * 1.37 + seed);
    if (rnd < 0.48) continue;

    float rnd2 = hash11(cId * 2.91 + seed + 7.1);
    float rnd3 = hash11(cId * 4.13 + seed + 13.7);

    float treeMx = (cId + 0.5 + (rnd2 - 0.5) * 0.40) / effDensity;
    float treeUx = (treeMx - 0.5) / max(horizScale, 0.12) + 0.5;
    float dx = (mx - treeMx) * effDensity;
    if (abs(dx) > 0.78) continue;

    float treeBaseY = getMountainHeight(layer, treeUx, treeMx, nightMix, actShift, portraitFactor);
    // Keep pines strictly on crags emerging clearly above valley mist (zero ghost pines in fog!)
    float mistClearance = smoothstep(fogFloor, fogFloor + 0.055, treeBaseY);
    if (mistClearance < 0.05) continue;

    // Only perch pines on summits & rock ledges (aspect-invariant physical slope check!)
    float tEps = 0.004 / max(horizScale, 0.28);
    float tSlope = abs(
      getMountainHeight(layer, treeUx + tEps, treeMx + tEps * horizScale, nightMix, actShift, portraitFactor) - treeBaseY
    ) / max(tEps * horizScale, 0.001);
    if (tSlope > 2.15) continue;

    float dy = y - treeBaseY;
    float treeH = scaleH * mix(1.0, 0.52, portraitFactor) * (0.64 + 0.58 * rnd3) * (0.76 + 0.24 * grove);
    if (dy < -0.003 || dy > treeH * 1.28) continue;

    float hNorm = clamp(dy / max(treeH, 0.0005), 0.0, 1.25);
    float lean = (rnd2 - 0.5) * 0.22 * hNorm * hNorm;
    float trunkW = mix(0.054, 0.024, clamp(hNorm, 0.0, 1.0));
    float trunk = (1.0 - smoothstep(trunkW * 0.35, trunkW * 1.30, abs(dx - lean)))
                * smoothstep(-0.0025, 0.001, dy)
                * (1.0 - smoothstep(0.64, 0.86, hNorm));

    // Painterly ink-dab ragged Song pine foliage clusters (点叶松 — soft organic bough domes)
    float dabNoise = (noise2D(vec2(dx * 9.5 + cId * 5.7, hNorm * 13.0 + seed)) - 0.5) * 0.48
                   + (noise2D(vec2(dx * 21.0 + cId * 2.1, hNorm * 28.0)) - 0.5) * 0.24;

    float crown = 0.0;
    vec2 p1 = vec2((dx - lean) / (0.36 + 0.14 * rnd3), (hNorm - 0.86) / 0.24);
    crown = max(crown, 1.0 - smoothstep(0.56, 1.04, length(p1) + dabNoise));

    float side = rnd2 > 0.5 ? 1.0 : -1.0;
    vec2 p2 = vec2((dx - lean - side * 0.25) / 0.28, (hNorm - 0.60) / 0.19);
    crown = max(crown, 1.0 - smoothstep(0.54, 1.02, length(p2) + dabNoise * 1.05));

    vec2 p3 = vec2((dx - lean + side * 0.17) / 0.22, (hNorm - 0.43) / 0.16);
    crown = max(crown, 1.0 - smoothstep(0.54, 1.00, length(p3) + dabNoise));

    pineAlpha = max(pineAlpha, max(trunk * 0.86, crown) * mistClearance);
  }

  return clamp(pineAlpha * grove * smoothstep(0.34, 0.56, flankMask), 0.0, 1.0);
}

// Render one sculptural Song-Dynasty ink-wash mountain layer:
// - Anisotropic sweeping Song cliff brushwork (披麻皴 / 斧劈皴 — ZERO worm loops, ZERO vertical stripes!)
// - Aspect-invariant physical slope & portrait-aware proportions
// - TRUE world-altitude valley fog dissolution + airy Daylight ink restraint
vec3 compositeMountainLayer(
  vec3 bgCol,
  int layer,
  vec2 uv,
  float mx,
  float horizScale,
  float portraitFactor,
  float nightMix,
  float actShift,
  float time,
  vec3 dayInkCol,
  vec3 dayLitCol,
  vec3 dayMistCol,
  vec3 nightInkCol,
  vec3 nightLitCol,
  vec3 nightMistCol,
  vec3 nightRimCol,
  float fogLow,
  float fogHigh,
  float edgeFeather,
  float pineStrength,
  float pineDensity,
  float pineScale,
  float seed
) {
  float h = getMountainHeight(layer, uv.x, mx, nightMix, actShift, portraitFactor);
  if (uv.y > h + pineScale * 1.9 + edgeFeather) {
    return bgCol;
  }

  float eps = 0.0032;
  float hL = getMountainHeight(layer, uv.x - eps, mx - eps * horizScale, nightMix, actShift, portraitFactor);
  float hR = getMountainHeight(layer, uv.x + eps, mx + eps * horizScale, nightMix, actShift, portraitFactor);
  // True physical screen-space slope so desktop & portrait mobile share identical lighting response
  float slope = clamp((hR - hL) / max(2.0 * eps * horizScale, 0.001), -3.5, 3.5);

  float flankMask = smoothstep(0.18, 0.54, abs(uv.x - 0.5) * 2.0);
  float mtnMask = 1.0 - smoothstep(h - edgeFeather, h + edgeFeather, uv.y);

  // Proportionally scale mist band altitude on portrait mobile to cradle lower mobile peaks cleanly
  float fLow = fogLow * mix(1.0, 0.44, portraitFactor);
  float fHigh = fogHigh * mix(1.0, 0.44, portraitFactor);

  float pineMask = 0.0;
  if (pineStrength > 0.01) {
    pineMask = evaluateSongPines(
      layer, uv.x, mx, horizScale, portraitFactor, uv.y, h, mix(fLow, fHigh, 0.35),
      nightMix, actShift, flankMask, pineDensity, pineScale, seed
    ) * pineStrength;
  }

  float shapeMask = max(mtnMask, pineMask);
  if (shapeMask < 0.002) {
    return bgCol;
  }

  float depth = max(0.0, h - uv.y);

  // Sweeping anisotropic Song granite cliff brushwork (zero circular cellular blobs!)
  float cliffScaleX = 6.2 + float(layer) * 2.2;
  float cliffScaleY = 9.0 + float(layer) * 2.6;
  float strataTilt = (mx - 0.5) * 3.0;
  vec2 rockP = vec2(mx * cliffScaleX + uv.y * strataTilt + seed * 0.7, uv.y * cliffScaleY + seed * 0.43);

  float topoC = songCliffBrush(rockP);
  float topoDx = songCliffBrush(rockP + vec2(0.11, 0.0)) - topoC;
  float topoDy = songCliffBrush(rockP + vec2(0.0, 0.11)) - topoC;

  // Macro ridge slope localized near upper crest band (ZERO vertical striping!)
  float crestBand = exp(-depth * 22.0);

  // Day directional light (top-left morning sun)
  float dayMacro = smoothstep(-1.5, 1.8, slope);
  float dayFacet = smoothstep(-0.18, 0.20, -topoDx * 1.65 + topoDy * 0.75);
  float dayLit = clamp(mix(dayFacet, dayMacro * 0.55 + dayFacet * 0.45, crestBand), 0.0, 1.0);

  // Night directional light (overhead center full moon)
  float towardCenter = smoothstep(-0.14, 0.14, 0.5 - uv.x) * 2.0 - 1.0;
  float nightMacro = smoothstep(-1.4, 1.8, -slope * towardCenter);
  float nightFacet = smoothstep(-0.16, 0.20, topoDx * towardCenter * 1.65 + topoDy * 0.85);
  float nightLit = clamp(mix(nightFacet, nightMacro * 0.52 + nightFacet * 0.48, crestBand), 0.0, 1.0);

  // TRUE WORLD-ALTITUDE VALLEY MIST DISSOLUTION
  float mistWisp = fbm3(vec2(mx * 2.4 - time * (0.008 + float(layer) * 0.004) + seed, uv.y * 4.6));
  float mistY = uv.y + (mistWisp - 0.5) * 0.13;
  float altFog = 1.0 - smoothstep(fLow, fHigh, mistY);
  // Subtle Song upper-crest ink concentration (上重下轻)
  float summitInk = exp(-depth * (14.5 - float(layer) * 1.5)) * (1.0 - altFog * 0.78);
  float softWash = clamp(altFog * 0.92 + smoothstep(0.04, 0.30, depth) * 0.28, 0.0, 0.97);

  // Daylight ethereal Song celadon-ink wash (airy, soft museum mist restraint matching final-a-celadon-mist.png!)
  vec3 dayBody = mix(dayInkCol, dayLitCol, dayLit * 0.56 + topoC * 0.24);
  dayBody = mix(dayBody, dayInkCol * 0.91, summitInk * (0.28 - dayLit * 0.10));
  dayBody = mix(dayBody, dayInkCol * 0.94, (1.0 - topoC) * 0.16 * (1.0 - altFog));
  vec3 dayFinal = mix(dayBody, dayMistCol, softWash);

  // Night Song ink-obsidian granite + moon-silvered rocky ledges
  vec3 nightBody = mix(nightInkCol, nightLitCol, nightLit * 0.66 + topoC * 0.24);
  nightBody = mix(nightBody, nightInkCol * 0.68, (1.0 - topoC) * 0.30 * (1.0 - altFog));
  vec3 nightFinal = mix(nightBody, nightMistCol, clamp(altFog * 0.74 + smoothstep(0.08, 0.34, depth) * 0.18, 0.0, 0.86));

  // Delicate broken moonlight edge gleam ONLY on moon-facing rocky crests
  float moonProximity = exp(-abs(uv.x - 0.5) * 1.45);
  float cragRim = exp(-depth * (105.0 - float(layer) * 12.0))
                * smoothstep(0.36, 0.88, nightLit)
                * smoothstep(0.30, 0.80, topoC)
                * (0.45 + 0.55 * moonProximity)
                * mtnMask;
  nightFinal += nightRimCol * cragRim * (0.30 + 0.10 * float(layer));

  vec3 mtnColor = mix(dayFinal, nightFinal, nightMix);

  // Crisp yet airy Song ink for pine silhouettes (gentler misty celadon in Day, deep ink in Night)
  if (pineMask > 0.01) {
    vec3 dayPine = mix(dayInkCol * 0.86, dayMistCol, 0.24);
    vec3 nightPine = mix(nightInkCol * 0.50, nightLitCol * 0.36, 0.14 * nightLit);
    vec3 pineCol = mix(dayPine, nightPine, nightMix);
    float pineBlend = smoothstep(0.06, 0.52, pineMask) * (1.0 - mtnMask * 0.82);
    mtnColor = mix(mtnColor, pineCol, pineBlend);
  }

  // Smooth aerial opacity fade as mountain roots sink into valley mist (extra airy veil in Daylight!)
  float baseVis = 1.0 - smoothstep(fHigh * 0.94, fLow * 0.35, mistY);
  float dayAlpha = shapeMask * (0.16 + 0.66 * baseVis);
  float nightAlpha = shapeMask * (0.54 + 0.42 * baseVis);
  float alpha = mix(dayAlpha, nightAlpha, nightMix);
  alpha = max(alpha, pineMask * mix(0.68, 0.86, nightMix) * mix(0.62, 1.0, baseVis));
  float centerVeil = mix(0.28, 1.0, smoothstep(0.14, 0.50, abs(uv.x - 0.5) * 2.0));
  alpha *= mix(centerVeil, 1.0, float(layer) * 0.15);

  return mix(bgCol, mtnColor, clamp(alpha, 0.0, mix(0.84, 0.96, nightMix)));
}

// Living Volumetric Domain-Warped Cloud Sea Bank: FBM(p + FBM(p + t)) with sculptural cumulus relief
vec3 compositeCloudBank(
  vec3 bgCol,
  vec2 uv,
  float aspect,
  float nightMix,
  float time,
  float yLow,
  float yHigh,
  float scaleX,
  float scaleY,
  float driftSpeed,
  float densityThreshold,
  float opacityDay,
  float opacityNight,
  float seed
) {
  if (uv.y > yHigh + 0.05 || uv.y < yLow - 0.05) {
    return bgCol;
  }

  float vIn = smoothstep(yLow, mix(yLow, yHigh, 0.26), uv.y);
  float vOut = 1.0 - smoothstep(mix(yLow, yHigh, 0.46), yHigh, uv.y);
  float vertEnv = vIn * vOut;
  if (vertEnv < 0.004) return bgCol;

  float horizScale = max(aspect, 0.35) / 1.55;
  vec2 p = vec2((uv.x - 0.5) * horizScale * scaleX + seed, uv.y * scaleY);
  vec2 flow = vec2(time * driftSpeed, -time * driftSpeed * 0.09);

  // Two-stage fluid domain warp: organic billowing cloud heads & silk mist eddies
  vec2 q = vec2(
    fbm3(p * 0.92 + flow * 0.58 + vec2(3.1, 1.7)),
    fbm3(p * 0.92 - flow * 0.40 + vec2(8.4, 5.2))
  );
  vec2 warpedP = p + (q - 0.5) * 1.62 + flow;
  float rawCloud = fbm4(warpedP);
  float puff = smoothstep(densityThreshold, 0.76, rawCloud);
  float flankFullness = 0.88 + 0.28 * smoothstep(0.20, 0.90, abs(uv.x - 0.5) * 2.0);
  float cloud = clamp(puff * vertEnv * flankFullness, 0.0, 1.0);
  if (cloud < 0.004) return bgCol;

  // Directional volumetric top-rim lighting (sculptural painterly cloud puffs!)
  vec2 dayLightStep = vec2(-0.16, 0.22);
  vec2 nightLightStep = vec2((0.5 - uv.x) * 0.24, 0.25);
  vec2 lightStep = mix(dayLightStep, nightLightStep, nightMix);
  float lightSample = fbm2(warpedP + lightStep);
  float topLight = clamp((rawCloud - lightSample) * 3.1 + 0.52, 0.0, 1.0);
  topLight = smoothstep(0.08, 0.92, topLight);

  // Daylight painterly clouds: rich sage-alabaster shadow bellies (#D1D0C7) -> crisp cream-white crests (#FDFCF7)
  vec3 dayShadow = vec3(0.818, 0.815, 0.784);
  vec3 dayMid = vec3(0.910, 0.906, 0.880);
  vec3 dayLit = vec3(0.994, 0.991, 0.978);
  float sunKiss = smoothstep(0.75, 0.04, uv.x) * smoothstep(0.06, 0.42, uv.y);
  vec3 dayCloudCol = mix(dayShadow, dayMid, smoothstep(0.10, 0.54, topLight));
  dayCloudCol = mix(dayCloudCol, dayLit, smoothstep(0.44, 0.94, topLight) * 0.94 + sunKiss * 0.14);

  // Night painterly moonlit clouds: deep ink-slate troughs (#0D1119) -> luminous silver-pearl billow tops (#909AA8)
  float moonPool = exp(-pow((uv.x - 0.5) * 1.75, 2.0));
  vec3 nightShadow = vec3(0.056, 0.068, 0.094);
  vec3 nightMid = vec3(0.215, 0.246, 0.292);
  vec3 nightLit = mix(vec3(0.52, 0.56, 0.62), vec3(0.76, 0.76, 0.74), moonPool * 0.58);
  vec3 nightCloudCol = mix(nightShadow, nightMid, smoothstep(0.10, 0.54, topLight));
  nightCloudCol = mix(nightCloudCol, nightLit, smoothstep(0.44, 0.94, topLight) * (0.64 + 0.36 * moonPool));

  vec3 cloudCol = mix(dayCloudCol, nightCloudCol, nightMix);
  float alpha = cloud * mix(opacityDay, opacityNight, nightMix);
  return mix(bgCol, cloudCol, clamp(alpha, 0.0, 0.94));
}

// Sparse serene floating bokeh gold-leaf / mist motes (single-cell jittered grid)
float evaluateDustMotes(vec2 p, float time, float gridScale, float driftX, float driftY, float seed) {
  vec2 q = p * gridScale + vec2(-time * driftX, -time * driftY);
  q.x += sin(q.y * 0.65 + time * 0.24 + seed) * 0.26;
  vec2 cell = floor(q);
  vec2 f = fract(q) - 0.5;

  vec2 rnd = hash22(cell + seed);
  if (rnd.x < 0.88) return 0.0;

  float phase = hash12(cell * 1.9 + seed * 3.3) * 6.28318;
  vec2 offset = (rnd - 0.5) * 0.56 + vec2(sin(time * 0.35 + phase), cos(time * 0.29 + phase)) * 0.08;
  float dist = length(f - offset);
  float radius = mix(0.030, 0.082, fract(rnd.y * 7.31));
  float twinkle = 0.40 + 0.60 * sin(time * (0.52 + fract(rnd.x * 13.7) * 0.62) + phase);

  float bokeh = (1.0 - smoothstep(radius * 0.16, radius, dist)) * 0.62
              + exp(-dist * dist / max(radius * radius * 0.20, 0.0001)) * 0.55;
  return bokeh * twinkle;
}

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 pAspect = vec2((uv.x - 0.5) * aspect, uv.y);

  // True aspect-isotropic horizontal noise scale: portrait mobile (390x844) & desktop (1440x900)
  // share identical pixel proportions — ZERO vertically stretched stalagmite mountains!
  float horizScale = max(aspect, 0.35) / 1.55;
  float mx = (uv.x - 0.5) * horizScale + 0.5;
  float portraitFactor = smoothstep(1.15, 0.50, aspect);

  float nm = clamp(uNightMix, 0.0, 1.0);
  float twilight = 4.0 * nm * (1.0 - nm);
  float actShift = (uAct - 2.0) * 0.007 + sin(uTime * 0.22) * 0.002;

  // =========================================================================
  // 1. MUSEUM SKY DOME (Warm Alabaster-Celadon Dawn <-> Deep Obsidian Ink)
  // =========================================================================
  // Calibrated to final-a-celadon-mist.png (#EAE8DF ambient silk sky so #FFFDF4 sunbeams & cream clouds pop!)
  vec3 daySkyTop = vec3(0.908, 0.902, 0.870);     // #E8E6DE
  vec3 daySkyMid = vec3(0.916, 0.910, 0.878);     // #EAE8E0
  vec3 daySkyLow = vec3(0.876, 0.873, 0.844);     // #E0DFD7
  vec3 daySky = mix(daySkyLow, daySkyMid, smoothstep(0.06, 0.52, uv.y));
  daySky = mix(daySky, daySkyTop, smoothstep(0.50, 0.98, uv.y));
  // Very subtle warm air glow in upper-left without washing out sunbeam shaft contrast
  float softDawn = exp(-length((uv - vec2(0.02, 1.00)) * vec2(1.25, 1.55)) * 2.2);
  daySky += vec3(0.024, 0.020, 0.012) * softDawn;

  // Calibrated to final-b-moonlit-ink.png (velvety abyssal ink upper sky -> cool slate lower horizon)
  vec3 nightSkyTop = vec3(0.014, 0.017, 0.026);   // #040407
  vec3 nightSkyMid = vec3(0.022, 0.028, 0.040);   // #06070A
  vec3 nightSkyLow = vec3(0.064, 0.078, 0.104);   // #10141B
  vec3 nightSky = mix(nightSkyLow, nightSkyMid, smoothstep(0.04, 0.42, uv.y));
  nightSky = mix(nightSky, nightSkyTop, smoothstep(0.38, 0.92, uv.y));
  float skyHaze = fbm2(vec2(pAspect.x * 1.1 + uTime * 0.004, uv.y * 2.0)) - 0.5;
  nightSky += vec3(0.009, 0.011, 0.016) * skyHaze * smoothstep(0.16, 0.68, uv.y);

  vec3 col = mix(daySky, nightSky, nm);
  col = mix(col, vec3(0.22, 0.27, 0.32), twilight * 0.14 * smoothstep(0.12, 0.85, uv.y));

  // =========================================================================
  // 2. PROCEDURAL LUMINOUS FULL MOON + VELVETY LUNAR MARE + MIE CORONA + VEIL
  // =========================================================================
  float moonVis = smoothstep(0.04, 0.96, nm);
  float moonRayMask = 0.0;
  if (moonVis > 0.002) {
    vec2 moonCenter = vec2(0.50, mix(0.84, 0.915, moonVis));
    vec2 mDelta = (uv - moonCenter) * vec2(aspect, 1.0);
    float mDist = length(mDelta);
    float moonR = min(0.044, 0.068 * aspect);

    float wideDome = exp(-mDist * 2.35);
    float mieMid = exp(-mDist * 7.2);
    float mieTight = exp(-max(mDist - moonR * 0.86, 0.0) * 28.0);

    vec3 coronaCol = vec3(0.20, 0.18, 0.15) * wideDome * 0.30
                   + vec3(0.76, 0.68, 0.54) * mieMid * 0.38
                   + vec3(1.00, 0.96, 0.86) * mieTight * 0.56;
    col += coronaCol * moonVis;

    // Silky downward moonlight god-ray curtain
    float belowMoon = smoothstep(moonCenter.y + 0.01, moonCenter.y - 0.06, uv.y);
    float curtainDrop = max(moonCenter.y - uv.y, 0.0);
    float curtainFalloff = exp(-curtainDrop * 1.90);
    float lateralSpread = 0.088 + curtainDrop * 0.35;
    float curtainEnv = exp(-pow((uv.x - moonCenter.x) * aspect / lateralSpread, 2.0));
    float rayAngle = atan(mDelta.x, max(-mDelta.y, 0.04));
    float raySilk = 0.74
                  + 0.16 * noise1D(rayAngle * 3.8 + uTime * 0.035 + 1.4)
                  + 0.10 * noise1D(rayAngle * 7.6 - uTime * 0.025 + 6.2);
    float moonCurtain = belowMoon * curtainFalloff * curtainEnv * raySilk;
    moonRayMask = moonCurtain * moonVis;
    col += vec3(0.90, 0.83, 0.70) * moonCurtain * 0.21 * moonVis;

    // Detailed procedural Full Moon surface (ONLY evaluated inside moon disc pixels!)
    if (mDist < moonR * 1.15) {
      float discEdge = 1.0 - smoothstep(moonR * 0.96, moonR * 1.015, mDist);
      vec2 mUv = mDelta / moonR;
      float r2 = dot(mUv, mUv);
      float nz = sqrt(max(0.0, 1.0 - min(r2, 1.0)));

      vec2 mareP = mUv * 2.05 + vec2(0.38, -0.18);
      vec2 mareWarp = vec2(fbm2(mareP + vec2(1.4, 2.7)), fbm2(mareP + vec2(5.1, 0.9)));
      float mareFbm = fbm4(mareP + (mareWarp - 0.5) * 0.88);
      float mareBias = smoothstep(-0.75, 0.65, mUv.y * 0.45 - mUv.x * 0.35);
      float mareMask = smoothstep(0.38, 0.74, mareFbm + mareBias * 0.14);

      float craterFine = fbm3(mUv * 7.8 + vec2(3.7, 8.2));
      float limb = 0.80 + 0.20 * pow(max(nz, 0.001), 0.38);

      vec3 highlandCol = vec3(1.00, 0.992, 0.958);
      vec3 mariaCol = vec3(0.80, 0.755, 0.675);
      vec3 moonSurf = mix(highlandCol, mariaCol, mareMask * 0.56 + (craterFine - 0.35) * 0.18);
      moonSurf *= limb;
      moonSurf += vec3(0.045, 0.038, 0.022) * (1.0 - nz) * 0.48;

      col = mix(col, moonSurf, discEdge * moonVis);
    }
  }

  // =========================================================================
  // 3. 4-LAYER SCULPTURAL SONG-DYNASTY FBM MOUNTAINS + INTERLEAVED CLOUD SEA
  // =========================================================================

  // --- Mountain Layer 1: Far Ethereal Ghost Peaks (远山如黛) ---
  col = compositeMountainLayer(
    col, 0, uv, mx, horizScale, portraitFactor, nm, actShift, uTime,
    vec3(0.830, 0.850, 0.838), // dayInkCol (whisper-airy distant celadon mist)
    vec3(0.888, 0.898, 0.880), // dayLitCol
    vec3(0.916, 0.914, 0.888), // dayMistCol
    vec3(0.116, 0.138, 0.178), // nightInkCol
    vec3(0.198, 0.226, 0.274), // nightLitCol
    vec3(0.068, 0.082, 0.110), // nightMistCol
    vec3(0.32, 0.35, 0.40),    // nightRimCol
    mix(0.28, 0.14, nm), mix(0.60, 0.38, nm), 0.0052,
    0.0, 38.0, 0.011, 4.1
  );

  // --- Interleaved Cloud Bank A: High Valley Veil (weaving between Far & Mid-Far peaks) ---
  float bankAHigh = mix(0.54, 0.35, nm) * mix(1.0, 0.68, portraitFactor);
  col = compositeCloudBank(
    col, uv, aspect, nm, uTime,
    0.08 * mix(1.0, 0.65, portraitFactor), bankAHigh,
    2.55, 5.4,
    0.012, 0.38,
    0.78, 0.36,
    1.7
  );

  // --- Mountain Layer 2: Mid-Far Sculpted Song Crags (青岚叠嶂) + Distant Pines ---
  col = compositeMountainLayer(
    col, 1, uv, mx, horizScale, portraitFactor, nm, actShift, uTime,
    vec3(0.768, 0.798, 0.782), // dayInkCol (~20% softer ethereal Song celadon wash)
    vec3(0.860, 0.874, 0.856), // dayLitCol
    vec3(0.914, 0.912, 0.886), // dayMistCol
    vec3(0.084, 0.102, 0.134), // nightInkCol
    vec3(0.188, 0.218, 0.266), // nightLitCol
    vec3(0.092, 0.110, 0.144), // nightMistCol
    vec3(0.46, 0.49, 0.54),    // nightRimCol
    mix(0.22, 0.10, nm), mix(0.52, 0.34, nm), 0.0034,
    0.62, 32.0, 0.015, 13.7
  );

  // --- Interleaved Cloud Bank B: Main Billowing Cloud Sea (weaving behind Near Crags) ---
  float bankBHigh = mix(0.46, 0.32, nm) * mix(1.0, 0.68, portraitFactor);
  col = compositeCloudBank(
    col, uv, aspect, nm, uTime,
    -0.01, bankBHigh,
    3.15, 6.4,
    0.019, 0.33,
    0.92, 0.76,
    6.3
  );

  // --- Mountain Layer 3: Mid-Near Dramatic Crags + Crisp Song Pine Silhouettes (苍松险峰) ---
  col = compositeMountainLayer(
    col, 2, uv, mx, horizScale, portraitFactor, nm, actShift, uTime,
    vec3(0.718, 0.752, 0.735), // dayInkCol (~20% softer celadon ink so Xuan paper commands center stage)
    vec3(0.834, 0.852, 0.834), // dayLitCol
    vec3(0.914, 0.912, 0.886), // dayMistCol
    vec3(0.056, 0.070, 0.096), // nightInkCol
    vec3(0.175, 0.204, 0.250), // nightLitCol
    vec3(0.105, 0.125, 0.160), // nightMistCol
    vec3(0.58, 0.61, 0.64),    // nightRimCol
    mix(0.16, 0.06, nm), mix(0.41, 0.28, nm), 0.0024,
    0.88, 24.0, 0.021, 29.3
  );

  // --- Mountain Layer 4: Foreground Low Rocky Crags + Lone Pines ---
  col = compositeMountainLayer(
    col, 3, uv, mx, horizScale, portraitFactor, nm, actShift, uTime,
    vec3(0.754, 0.784, 0.768), // dayInkCol (soft mist-immersed foreground crags)
    vec3(0.852, 0.868, 0.850), // dayLitCol
    vec3(0.918, 0.916, 0.892), // dayMistCol
    vec3(0.044, 0.056, 0.076), // nightInkCol
    vec3(0.158, 0.186, 0.228), // nightLitCol
    vec3(0.088, 0.106, 0.138), // nightMistCol
    vec3(0.50, 0.53, 0.57),    // nightRimCol
    mix(0.09, 0.02, nm), mix(0.29, 0.20, nm), 0.0020,
    0.84, 20.0, 0.024, 51.9
  );

  // --- Interleaved Cloud Bank C: Foreground Sculptural Mist Ribbons Cradling Mountain Roots ---
  float bankCHigh = mix(0.33, 0.29, nm) * mix(1.0, 0.72, portraitFactor);
  col = compositeCloudBank(
    col, uv, aspect, nm, uTime,
    -0.06, bankCHigh,
    2.55, 6.8,
    0.026, 0.29,
    0.94, 0.88,
    14.9
  );

  // Soft airy lower daylight mist lift (enhances gallery serenity below floating Xuan paper)
  float dayMistLift = (1.0 - smoothstep(0.04, mix(0.34, 0.24, portraitFactor), uv.y)) * (1.0 - nm);
  col = mix(col, vec3(0.936, 0.932, 0.908), dayMistLift * 0.22);

  // Subtle calm cushion at bottom center ONLY so whisper-quiet ink dock icons always have crisp legibility
  float floorCalm = (1.0 - smoothstep(0.0, 0.09, uv.y)) * exp(-pow((uv.x - 0.5) * 2.4, 2.0));
  vec3 dayFloorMist = vec3(0.922, 0.918, 0.892);
  vec3 nightFloorMist = vec3(0.082, 0.096, 0.122);
  col = mix(col, mix(dayFloorMist, nightFloorMist, nm), floorCalm * 0.26);

  // =========================================================================
  // 4. DAYLIGHT VOLUMETRIC DIAGONAL SUNBEAMS (Top-Left Warm Morning God-Rays)
  // =========================================================================
  float dayVis = 1.0 - nm;
  float sunRayMask = 0.0;
  if (dayVis > 0.002) {
    vec2 sunOrigin = vec2(-0.02, 1.06);
    vec2 toFrag = (uv - sunOrigin) * vec2(aspect, 1.0);
    // Diagonal beam angled gracefully from top-left down-right (~-40 deg, matching final-a-celadon-mist.png)
    vec2 rayAxis = normalize(vec2(0.76, -0.65));
    float along = dot(toFrag, rayAxis);
    float perp = dot(toFrag, vec2(-rayAxis.y, rayAxis.x));

    if (along > 0.0) {
      float fan = perp / (0.14 + along * 0.44);
      float envelope = exp(-fan * fan * 1.65) * exp(-along * 1.42) * smoothstep(0.0, 0.06, along);

      // 3 distinct poetic breathing morning sunbeams + soft outer shimmer (like final-a-celadon-mist.png)
      float breath = uTime * 0.14;
      float s1 = exp(-pow((fan - 0.02) * 9.5, 2.0)) * (0.88 + 0.12 * sin(breath + 0.4));
      float s2 = exp(-pow((fan + 0.30) * 8.2, 2.0)) * (0.86 + 0.14 * sin(breath * 0.85 + 2.2));
      float s3 = exp(-pow((fan - 0.34) * 8.8, 2.0)) * (0.84 + 0.16 * sin(breath * 1.1 + 4.1));
      float s4 = exp(-pow((fan + 0.62) * 7.4, 2.0)) * (0.80 + 0.20 * sin(breath * 0.72 + 5.3));
      float rayNoise = 0.86 + 0.14 * noise1D(fan * 4.5 + uTime * 0.04);

      float beams = envelope * (0.14 + (s1 * 0.86 + s2 * 0.76 + s3 * 0.68 + s4 * 0.44) * rayNoise);
      sunRayMask = beams * dayVis;

      // Luminous warm alabaster-gold shafts softly illuminating the celadon dawn sky
      vec3 sunCol = vec3(1.00, 0.992, 0.952);
      col = mix(col, sunCol, clamp(beams * 0.90 * dayVis, 0.0, 0.94));
      col += vec3(0.064, 0.050, 0.024) * beams * dayVis;
    }
  }

  // Subtle moonlight downward pool illuminating the central cloud sea softly
  if (moonVis > 0.002) {
    float lowScatter = exp(-pow((uv.x - 0.5) * 1.95, 2.0)) * smoothstep(0.42, 0.06, uv.y) * smoothstep(0.0, 0.12, uv.y);
    col += vec3(0.11, 0.115, 0.125) * lowScatter * 0.42 * moonVis;
  }

  // =========================================================================
  // 5. SERENE DRIFTING GOLD-LEAF / MIST BOKEH MOTES (Ultra-Restrained)
  // =========================================================================
  float mote1 = evaluateDustMotes(pAspect, uTime, 9.5, 0.024, 0.038, 3.7);
  float mote2 = evaluateDustMotes(pAspect, uTime, 15.5, 0.015, 0.026, 19.1);
  float motes = mote1 * 0.72 + mote2 * 0.48;

  float dayMoteEnv = clamp(sunRayMask * 2.8 + smoothstep(0.42, 0.12, uv.y) * 0.12, 0.0, 1.0);
  float nightMoteEnv = clamp(moonRayMask * 2.8 + exp(-pow((uv.x - 0.5) * 2.4, 2.0)) * 0.22, 0.0, 1.0);
  float moteEnv = mix(dayMoteEnv, nightMoteEnv, nm);

  vec3 dayMoteCol = vec3(0.86, 0.76, 0.54);
  vec3 nightMoteCol = vec3(0.96, 0.89, 0.71);
  col += mix(dayMoteCol, nightMoteCol, nm) * motes * moteEnv * mix(0.16, 0.24, nm);

  // =========================================================================
  // 6. GALLERY VIGNETTE, SILKY HIGHLIGHT ROLL-OFF & ANTI-BANDING MICRO-DITHER
  // =========================================================================
  vec2 vigUv = (uv - 0.5) * vec2(1.12, 1.04);
  float vigDist = dot(vigUv, vigUv);
  vec3 dayVigTint = vec3(0.942, 0.935, 0.912);
  vec3 nightVigTint = vec3(0.66, 0.70, 0.76);
  col *= mix(vec3(1.0), mix(dayVigTint, nightVigTint, nm), smoothstep(0.14, 0.68, vigDist));

  // Gentle highlight roll-off (preserves sunbeam luminance contrast while keeping moon core silky!)
  col = col / (1.0 + max(col - vec3(0.95), vec3(0.0)) * 0.30);

  // Ultra-fine triangular micro-dither (zero 8-bit sky banding)
  float dither = (hash12(gl_FragCoord.xy + fract(uTime * 0.13) * 17.0)
                + hash12(gl_FragCoord.xy + vec2(37.1, 19.7)) - 1.0) / 255.0;
  col = clamp(col + vec3(dither), 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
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
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r}, ${g}, ${bl})`;
}

function hash1DJs(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise1DJs(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  return lerp(hash1DJs(i), hash1DJs(i + 1), u);
}

function ridge1DJs(x: number, seed: number): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  let weight = 1;
  for (let i = 0; i < 4; i++) {
    const n = noise1DJs(x * freq + seed + i * 19.37);
    let r = 1 - Math.abs(n * 2 - 1);
    r = r * r * weight;
    weight = Math.max(0.24, Math.min(1, r * 1.75));
    sum += r * amp;
    freq *= 2.08;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Graceful procedural Canvas2D fallback when WebGL1 is unavailable.
 * Renders the same Song-Dynasty valley-framed mountains, full moon / diagonal sunbeams,
 * drifting layered mist clouds, and continuous day<->night morph.
 */
function renderCanvas2DFallback(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  nightMix: number,
  act: number,
) {
  // 1. Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, lerpRgb([248, 246, 238], [4, 5, 8], nightMix));
  sky.addColorStop(0.55, lerpRgb([241, 239, 231], [8, 10, 14], nightMix));
  sky.addColorStop(1, lerpRgb([232, 231, 224], [20, 25, 34], nightMix));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // 2. Full moon & moonlight curtain (Night)
  if (nightMix > 0.02) {
    const moonX = width * 0.5;
    const moonY = height * lerp(0.16, 0.095, nightMix);
    const moonR = Math.max(18, height * 0.044);

    const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, height * 0.42);
    halo.addColorStop(0, `rgba(255, 248, 225, ${(0.34 * nightMix).toFixed(3)})`);
    halo.addColorStop(0.28, `rgba(212, 194, 154, ${(0.14 * nightMix).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(8, 10, 14, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    const disc = ctx.createRadialGradient(
      moonX - moonR * 0.22,
      moonY - moonR * 0.2,
      moonR * 0.1,
      moonX,
      moonY,
      moonR,
    );
    disc.addColorStop(0, `rgba(255, 253, 245, ${nightMix.toFixed(3)})`);
    disc.addColorStop(0.72, `rgba(238, 226, 200, ${nightMix.toFixed(3)})`);
    disc.addColorStop(1, `rgba(202, 188, 160, ${(0.9 * nightMix).toFixed(3)})`);
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fillStyle = disc;
    ctx.fill();
  }

  // 3. 3 layered valley-framed ridged mountains
  const layers = [
    { seed: 4.1, base: 0.16, amp: 0.34, day: [195, 204, 199] as [number, number, number], night: [36, 43, 56] as [number, number, number], alpha: 0.55 },
    { seed: 13.7, base: 0.10, amp: 0.28, day: [158, 173, 166] as [number, number, number], night: [25, 31, 41] as [number, number, number], alpha: 0.72 },
    { seed: 29.3, base: 0.05, amp: 0.21, day: [132, 149, 141] as [number, number, number], night: [16, 20, 28] as [number, number, number], alpha: 0.86 },
  ];

  const actShift = (act - 2) * 0.008;
  const samples = 110;
  for (let li = 0; li < layers.length; li++) {
    const layer = layers[li];
    const nightScale = lerp(1, 0.74, nightMix);
    let minY = height;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i <= samples; i++) {
      const ux = i / samples;
      const distEdge = Math.abs(ux - 0.5) * 2;
      const valley = Math.pow(smoothstep01((distEdge - 0.28) / 0.72), 1.35);
      const r = ridge1DJs(ux * (2.6 + li * 0.9), layer.seed);
      const hNorm = (layer.base * lerp(1, 0.55, nightMix) + valley * (0.14 + r * layer.amp)) * nightScale + actShift;
      const py = height * (1 - hNorm);
      if (py < minY) minY = py;
      ctx.lineTo(ux * width, py);
    }
    ctx.lineTo(width, height);
    ctx.closePath();

    const mGrad = ctx.createLinearGradient(0, minY, 0, height);
    const col = lerpRgb(layer.day, layer.night, nightMix);
    const mist = lerpRgb([238, 237, 230], [22, 27, 36], nightMix);
    mGrad.addColorStop(0, col);
    mGrad.addColorStop(0.68, mist);
    mGrad.addColorStop(1, mist);
    ctx.save();
    ctx.globalAlpha = layer.alpha;
    ctx.fillStyle = mGrad;
    ctx.fill();
    ctx.restore();
  }

  // 4. Layered soft drifting cloud mist across lower third
  const cloudCount = 12;
  for (let i = 0; i < cloudCount; i++) {
    const speed = 6 + (i % 4) * 3.5;
    const cx = (((i / cloudCount) * (width + 420) + time * speed) % (width + 420)) - 210;
    const cy = height * (0.74 + (i % 4) * 0.065) + Math.sin(time * 0.35 + i * 1.4) * 7;
    const rx = Math.max(160, width * (0.16 + (i % 3) * 0.06));
    const ry = rx * 0.28;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
    const topAlpha = lerp(0.46, 0.16, nightMix);
    const cTop = lerpRgb([252, 251, 247], [148, 158, 170], nightMix);
    g.addColorStop(0, cTop.replace('rgb(', 'rgba(').replace(')', `, ${topAlpha.toFixed(3)})`));
    g.addColorStop(0.6, cTop.replace('rgb(', 'rgba(').replace(')', `, ${(topAlpha * 0.42).toFixed(3)})`));
    g.addColorStop(1, cTop.replace('rgb(', 'rgba(').replace(')', ', 0)'));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  // 5. Daylight diagonal morning sunbeams
  if (nightMix < 0.98) {
    const dayVis = 1 - nightMix;
    const beam = ctx.createLinearGradient(0, 0, width * 0.62, height * 0.72);
    beam.addColorStop(0, `rgba(255, 253, 244, ${(0.44 * dayVis).toFixed(3)})`);
    beam.addColorStop(0.48, `rgba(255, 251, 238, ${(0.14 * dayVis).toFixed(3)})`);
    beam.addColorStop(1, 'rgba(255, 251, 238, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width * 0.36, 0);
    ctx.lineTo(width * 0.76, height);
    ctx.lineTo(width * 0.12, height);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Full-screen (`100vw x 100dvh`) procedural WebGL1/GLSL Song-Dynasty Ink-Wash Landscape,
 * Volumetric Domain-Warped Cloud Sea, and Museum Day<->Night Atmosphere Shader.
 *
 * - Smooth continuous ~0.9s Day (`青岚昼`) <-> Night (`太虚夜`) morph with twilight inflection
 * - 4-layer Musgrave ridged-FBM shan-shui peaks with axe-cut rock shading, altitude ink dissolution & Song pines
 * - 3 interleaved domain-warped volumetric cloud banks (`FBM(p + FBM(p + t))`) with directional top-lighting
 * - Daylight diagonal morning god-rays; Moonlit procedural cratered full moon + Mie corona + moonlight curtain
 * - `preserveDrawingBuffer: true` + `getCanvas()` for crisp 2x Studio PNG compositing
 * - Graceful Canvas2D fallback if WebGL1 is unavailable; clean rAF pause on `document.hidden` & reduced motion
 */
export const SongAtmosphereGL = forwardRef<SongAtmosphereHandle, SongAtmosphereGLProps>(
  function SongAtmosphereGL({ atmosphere, act = 0 }, ref) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [useFallback2D, setUseFallback2D] = useState(false);

    // Live animation state stored in refs so prop updates never recreate the WebGL context
    const stateRef = useRef({
      targetNight: atmosphere === 'night' ? 1 : 0,
      currentNight: atmosphere === 'night' ? 1 : 0,
      morphStartNight: atmosphere === 'night' ? 1 : 0,
      morphElapsed: 1,
      targetAct: act,
      currentAct: act,
      elapsedTime: 0,
      prefersReduced: false,
      needsRender: true,
    });

    // Update targets smoothly whenever `atmosphere` or `act` changes
    const targetNight = atmosphere === 'night' ? 1 : 0;
    if (stateRef.current.targetNight !== targetNight) {
      stateRef.current.morphStartNight = stateRef.current.currentNight;
      stateRef.current.targetNight = targetNight;
      stateRef.current.morphElapsed = 0;
      stateRef.current.needsRender = true;
    }
    if (stateRef.current.targetAct !== act) {
      stateRef.current.targetAct = act;
      stateRef.current.needsRender = true;
    }

    // Trigger an immediate paint when reduced-motion is active and props change
    const paintOnceRef = useRef<(() => void) | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        getCanvas: () => canvasRef.current,
      }),
      [],
    );

    useEffect(() => {
      if (stateRef.current.prefersReduced) {
        stateRef.current.currentNight = stateRef.current.targetNight;
        stateRef.current.morphStartNight = stateRef.current.targetNight;
        stateRef.current.morphElapsed = 1;
        stateRef.current.currentAct = stateRef.current.targetAct;
      }
      stateRef.current.needsRender = true;
      paintOnceRef.current?.();
    }, [atmosphere, act]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const motionQuery =
        typeof window !== 'undefined' && window.matchMedia
          ? window.matchMedia('(prefers-reduced-motion: reduce)')
          : null;
      stateRef.current.prefersReduced = Boolean(motionQuery?.matches);

      let rafId = 0;
      let lastFrameMs = 0;
      let hidden = typeof document !== 'undefined' ? document.hidden : false;
      let disposed = false;

      // ---- Path A: Pure WebGL1 / GLSL Shader ----
      let gl: WebGLRenderingContext | null = null;
      let program: WebGLProgram | null = null;
      let quadBuffer: WebGLBuffer | null = null;
      let uResolution: WebGLUniformLocation | null = null;
      let uTime: WebGLUniformLocation | null = null;
      let uNightMix: WebGLUniformLocation | null = null;
      let uAct: WebGLUniformLocation | null = null;
      let ctx2d: CanvasRenderingContext2D | null = null;
      let cssWidth = 1;
      let cssHeight = 1;

      const initWebGLResources = (context: WebGLRenderingContext): boolean => {
        const prog = createProgram(context);
        if (!prog) return false;
        const buf = context.createBuffer();
        if (!buf) {
          context.deleteProgram(prog);
          return false;
        }
        context.bindBuffer(context.ARRAY_BUFFER, buf);
        // Full-screen triangle strip
        context.bufferData(
          context.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          context.STATIC_DRAW,
        );
        const posLoc = context.getAttribLocation(prog, 'aPosition');
        if (posLoc < 0) {
          context.deleteBuffer(buf);
          context.deleteProgram(prog);
          return false;
        }
        context.useProgram(prog);
        context.enableVertexAttribArray(posLoc);
        context.vertexAttribPointer(posLoc, 2, context.FLOAT, false, 0, 0);

        program = prog;
        quadBuffer = buf;
        uResolution = context.getUniformLocation(prog, 'uResolution');
        uTime = context.getUniformLocation(prog, 'uTime');
        uNightMix = context.getUniformLocation(prog, 'uNightMix');
        uAct = context.getUniformLocation(prog, 'uAct');
        return true;
      };

      if (!useFallback2D) {
        const attrs: WebGLContextAttributes = {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          premultipliedAlpha: false,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        };
        gl = (canvas.getContext('webgl', attrs) ||
          canvas.getContext('experimental-webgl', attrs)) as WebGLRenderingContext | null;

        if (!gl || !initWebGLResources(gl)) {
          // Mount a clean Canvas2D fallback element on next tick so getContext('2d') always succeeds
          setUseFallback2D(true);
          return;
        }
      } else {
        ctx2d = canvas.getContext('2d', { alpha: false });
      }

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        cssWidth = Math.max(1, window.innerWidth);
        cssHeight = Math.max(1, window.innerHeight);
        const physW = Math.max(1, Math.round(cssWidth * dpr));
        const physH = Math.max(1, Math.round(cssHeight * dpr));
        if (canvas.width !== physW || canvas.height !== physH) {
          canvas.width = physW;
          canvas.height = physH;
        }
        if (gl) {
          gl.viewport(0, 0, physW, physH);
        } else if (ctx2d) {
          ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        stateRef.current.needsRender = true;
      };

      const renderFrame = (dtSec: number) => {
        const st = stateRef.current;

        if (st.prefersReduced) {
          st.currentNight = st.targetNight;
          st.morphStartNight = st.targetNight;
          st.morphElapsed = 1;
          st.currentAct = st.targetAct;
        } else {
          st.elapsedTime += dtSec;
          // Smooth ~0.92s cubic-eased continuous Day <-> Night morph
          const MORPH_DURATION = 0.92;
          if (st.morphElapsed < MORPH_DURATION) {
            st.morphElapsed = Math.min(MORPH_DURATION, st.morphElapsed + dtSec);
            const t = smoothstep01(st.morphElapsed / MORPH_DURATION);
            st.currentNight = lerp(st.morphStartNight, st.targetNight, t);
          } else {
            st.currentNight = st.targetNight;
          }
          // Silky exponential act damping for subtle depth parallax
          const actBlend = 1 - Math.exp(-dtSec * 3.8);
          st.currentAct = lerp(st.currentAct, st.targetAct, actBlend);
        }

        if (gl && program && !gl.isContextLost()) {
          gl.useProgram(program);
          if (uResolution) gl.uniform2f(uResolution, canvas.width, canvas.height);
          if (uTime) gl.uniform1f(uTime, st.elapsedTime);
          if (uNightMix) gl.uniform1f(uNightMix, st.currentNight);
          if (uAct) gl.uniform1f(uAct, st.currentAct);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        } else if (ctx2d) {
          renderCanvas2DFallback(
            ctx2d,
            cssWidth,
            cssHeight,
            st.elapsedTime,
            st.currentNight,
            st.currentAct,
          );
        }
        st.needsRender = false;
      };

      const stopLoop = () => {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastFrameMs = 0;
      };

      const tick = (nowMs: number) => {
        rafId = 0;
        if (disposed || hidden || stateRef.current.prefersReduced) return;
        const dtSec = lastFrameMs > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000)) : 0.016;
        lastFrameMs = nowMs;
        renderFrame(dtSec);
        rafId = window.requestAnimationFrame(tick);
      };

      const startLoopIfAllowed = () => {
        if (disposed || hidden) return;
        if (stateRef.current.prefersReduced) {
          stopLoop();
          renderFrame(0);
          return;
        }
        if (!rafId) {
          lastFrameMs = 0;
          rafId = window.requestAnimationFrame(tick);
        }
      };

      paintOnceRef.current = () => {
        if (disposed || hidden) return;
        if (stateRef.current.prefersReduced) {
          renderFrame(0);
        } else if (!rafId) {
          startLoopIfAllowed();
        }
      };

      const onResize = () => {
        resize();
        if (!hidden) {
          renderFrame(0);
        }
      };

      const onVisibilityChange = () => {
        hidden = document.hidden;
        if (hidden) {
          stopLoop();
        } else {
          renderFrame(0);
          startLoopIfAllowed();
        }
      };

      const onMotionChange = (e: MediaQueryListEvent) => {
        stateRef.current.prefersReduced = e.matches;
        if (e.matches) {
          stopLoop();
          renderFrame(0);
        } else {
          startLoopIfAllowed();
        }
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        stopLoop();
      };

      const onContextRestored = () => {
        if (!gl) return;
        if (initWebGLResources(gl)) {
          resize();
          renderFrame(0);
          startLoopIfAllowed();
        } else {
          setUseFallback2D(true);
        }
      };

      resize();
      // Paint synchronously so there is zero blank flash on initial mount
      renderFrame(0);
      startLoopIfAllowed();

      window.addEventListener('resize', onResize);
      document.addEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.addEventListener?.('change', onMotionChange);
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);

      return () => {
        disposed = true;
        paintOnceRef.current = null;
        stopLoop();
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        motionQuery?.removeEventListener?.('change', onMotionChange);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        if (gl) {
          if (quadBuffer) gl.deleteBuffer(quadBuffer);
          if (program) gl.deleteProgram(program);
        }
      };
    }, [useFallback2D]);

    const isNight = atmosphere === 'night';

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-[100dvh] w-screen overflow-hidden transition-colors duration-900"
        style={{ backgroundColor: isNight ? '#06080D' : '#F2F0E8' }}
      >
        <canvas
          key={useFallback2D ? 'song-atmosphere-2d' : 'song-atmosphere-gl'}
          ref={canvasRef}
          className="block h-full w-full"
        />
      </div>
    );
  },
);
