import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  DEFAULT_LAYER_EFFECTS,
  DEFAULT_WORLD_SETTINGS,
  computeShadowOffset,
  evaluateEffectiveBackground,
  evaluateEffectiveCamera,
  evaluateLayer,
  evaluateLayerEffects,
  evaluateLayerHierarchy,
  evaluateLighting,
  getStageDimensions,
} from '../engine/animation';
import {
  hasOpaquePixelNear,
  isCandidateVisiblyHit,
  pickTopmostLayerId,
  sortLayerHitsTopmost,
  uvToCanvasPixel,
  type LayerHitCandidate,
} from '../engine/hitTest';
import { wheelToRgbOffset } from '../engine/colorGrading';
import { isLayerEffectiveVisible } from '../engine/tracks';
import { evaluateLayerTransition } from '../engine/transitions';
import { resolveVideoSampleTime } from '../engine/timelineMath';
import type {
  AspectRatio,
  CompositionLayer,
  ImageLayer,
  Layer,
  LightingConfig,
  PreviewQuality,
  Project,
  ShapeLayer,
  StickmanLayer,
  TextLayer,
  VideoLayer,
} from '../engine/types';
import {
  buildBackgroundTexture,
  buildCompositionLayerTexture,
  buildImageLayerTexture,
  buildShapeLayerTexture,
  buildStickmanLayerTexture,
  buildTextLayerTexture,
  buildVideoLayerTexture,
  getCompositionSignature,
  getImageSignature,
  getShapeSignature,
  getStickmanSignature,
  getTextSignature,
  getVideoSignature,
  loadImageElement,
  paintVideoFrameToCanvas,
} from './layerTextures';

interface LayerShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uMap: THREE.IUniform<THREE.Texture>;
  uTexSize: THREE.IUniform<THREE.Vector2>;
  uOpacity: THREE.IUniform<number>;
  uBlur: THREE.IUniform<number>;
  uDofBlur: THREE.IUniform<number>;
  uMotionBlur: THREE.IUniform<number>;
  uMotionVel: THREE.IUniform<THREE.Vector2>;
  uFilmGrain: THREE.IUniform<number>;
  uFilmGrainSize: THREE.IUniform<number>;
  uChromatic: THREE.IUniform<number>;
  uChromaticAngle: THREE.IUniform<number>;
  uDistortion: THREE.IUniform<number>;
  uDistortionType: THREE.IUniform<number>;
  uDistortionScale: THREE.IUniform<number>;
  uBrightness: THREE.IUniform<number>;
  uContrast: THREE.IUniform<number>;
  uExposure: THREE.IUniform<number>;
  uSaturate: THREE.IUniform<number>;
  uVibrance: THREE.IUniform<number>;
  uTemperature: THREE.IUniform<number>;
  uTint: THREE.IUniform<number>;
  uHueRotate: THREE.IUniform<number>;
  uShadowsRgb: THREE.IUniform<THREE.Vector3>;
  uShadowsLum: THREE.IUniform<number>;
  uMidtonesRgb: THREE.IUniform<THREE.Vector3>;
  uMidtonesLum: THREE.IUniform<number>;
  uHighlightsRgb: THREE.IUniform<THREE.Vector3>;
  uHighlightsLum: THREE.IUniform<number>;
  uGrayscale: THREE.IUniform<number>;
  uSepia: THREE.IUniform<number>;
  uInvert: THREE.IUniform<number>;
  uGlow: THREE.IUniform<number>;
  uGlowColor: THREE.IUniform<THREE.Color>;
  uVignette: THREE.IUniform<number>;
  uLightActive: THREE.IUniform<number>;
  uAmbientColor: THREE.IUniform<THREE.Color>;
  uAmbientIntensity: THREE.IUniform<number>;
  uKeyColor: THREE.IUniform<THREE.Color>;
  uKeyIntensity: THREE.IUniform<number>;
  uKeyDir: THREE.IUniform<THREE.Vector3>;
  uRimColor: THREE.IUniform<THREE.Color>;
  uRimIntensity: THREE.IUniform<number>;
  uRimDir: THREE.IUniform<THREE.Vector3>;
  uSpotEnabled: THREE.IUniform<number>;
  uSpotColor: THREE.IUniform<THREE.Color>;
  uSpotIntensity: THREE.IUniform<number>;
  uSpotPos: THREE.IUniform<THREE.Vector2>;
  uSpotRadius: THREE.IUniform<number>;
  uSpotSoftness: THREE.IUniform<number>;
  uTransitionActive: THREE.IUniform<number>;
  uTransitionCode: THREE.IUniform<number>;
  uTransitionProgress: THREE.IUniform<number>;
  uTransitionDirection: THREE.IUniform<number>;
  uTransitionIntensity: THREE.IUniform<number>;
  uTransitionFlash: THREE.IUniform<number>;
  uTransitionLightLeak: THREE.IUniform<number>;
  uMaskEnabled: THREE.IUniform<number>;
  uMaskType: THREE.IUniform<number>;
  uMaskPos: THREE.IUniform<THREE.Vector2>;
  uMaskSize: THREE.IUniform<THREE.Vector2>;
  uMaskRot: THREE.IUniform<number>;
  uMaskFeather: THREE.IUniform<number>;
  uMaskExpansion: THREE.IUniform<number>;
  uMaskInvert: THREE.IUniform<number>;
  uMaskOpacity: THREE.IUniform<number>;
  uDepthEnabled: THREE.IUniform<number>;
  uDepthIntensity: THREE.IUniform<number>;
  uDepthBias: THREE.IUniform<number>;
  uMatLightingResponse: THREE.IUniform<number>;
  uMatRoughness: THREE.IUniform<number>;
  uMatSpecular: THREE.IUniform<number>;
  uWorldFog: THREE.IUniform<number>;
  uWorldFogColor: THREE.IUniform<THREE.Color>;
  uWorldDepthNear: THREE.IUniform<number>;
  uWorldDepthFar: THREE.IUniform<number>;
}

interface ShadowShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uMap: THREE.IUniform<THREE.Texture>;
  uTexSize: THREE.IUniform<THREE.Vector2>;
  uOpacity: THREE.IUniform<number>;
  uShadowColor: THREE.IUniform<THREE.Color>;
  uShadowOpacity: THREE.IUniform<number>;
  uShadowBlur: THREE.IUniform<number>;
  uTransitionActive: THREE.IUniform<number>;
  uTransitionCode: THREE.IUniform<number>;
  uTransitionProgress: THREE.IUniform<number>;
  uTransitionDirection: THREE.IUniform<number>;
  uMaskEnabled: THREE.IUniform<number>;
  uMaskType: THREE.IUniform<number>;
  uMaskPos: THREE.IUniform<THREE.Vector2>;
  uMaskSize: THREE.IUniform<THREE.Vector2>;
  uMaskRot: THREE.IUniform<number>;
  uMaskFeather: THREE.IUniform<number>;
  uMaskExpansion: THREE.IUniform<number>;
  uMaskInvert: THREE.IUniform<number>;
  uMaskOpacity: THREE.IUniform<number>;
}

const LAYER_VERTEX_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uDepthEnabled;
  uniform float uDepthIntensity;
  uniform float uDepthBias;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec3 localPos = position;
    vec3 localNormal = vec3(0.0, 0.0, 1.0);

    if (uDepthEnabled > 0.5) {
      vec4 c = texture2D(uMap, uv);
      float luma = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      float h = clamp((luma - 0.45 + uDepthBias) * c.a, -1.0, 1.0);
      localPos.z += h * uDepthIntensity * 0.65;

      vec2 st = vec2(0.012);
      float hx = dot(texture2D(uMap, clamp(uv + vec2(st.x, 0.0), 0.001, 0.999)).rgb, vec3(0.299, 0.587, 0.114));
      float hy = dot(texture2D(uMap, clamp(uv + vec2(0.0, st.y), 0.001, 0.999)).rgb, vec3(0.299, 0.587, 0.114));
      localNormal = normalize(vec3((luma - hx) * uDepthIntensity * 3.5, (luma - hy) * uDepthIntensity * 3.5, 1.0));
    }

    vec4 worldPosition = modelMatrix * vec4(localPos, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * localNormal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const LAYER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uMap;
  uniform vec2 uTexSize;
  uniform float uOpacity;
  uniform float uBlur;
  uniform float uDofBlur;
  uniform float uMotionBlur;
  uniform vec2 uMotionVel;
  uniform float uFilmGrain;
  uniform float uFilmGrainSize;
  uniform float uChromatic;
  uniform float uChromaticAngle;
  uniform float uDistortion;
  uniform float uDistortionType;
  uniform float uDistortionScale;
  uniform float uBrightness;
  uniform float uContrast;
  uniform float uExposure;
  uniform float uSaturate;
  uniform float uVibrance;
  uniform float uTemperature;
  uniform float uTint;
  uniform float uHueRotate;
  uniform vec3 uShadowsRgb;
  uniform float uShadowsLum;
  uniform vec3 uMidtonesRgb;
  uniform float uMidtonesLum;
  uniform vec3 uHighlightsRgb;
  uniform float uHighlightsLum;
  uniform float uGrayscale;
  uniform float uSepia;
  uniform float uInvert;
  uniform float uGlow;
  uniform vec3 uGlowColor;
  uniform float uVignette;

  uniform float uLightActive;
  uniform vec3 uAmbientColor;
  uniform float uAmbientIntensity;
  uniform vec3 uKeyColor;
  uniform float uKeyIntensity;
  uniform vec3 uKeyDir;
  uniform vec3 uRimColor;
  uniform float uRimIntensity;
  uniform vec3 uRimDir;
  uniform float uSpotEnabled;
  uniform vec3 uSpotColor;
  uniform float uSpotIntensity;
  uniform vec2 uSpotPos;
  uniform float uSpotRadius;
  uniform float uSpotSoftness;

  uniform float uTransitionActive;
  uniform float uTransitionCode;
  uniform float uTransitionProgress;
  uniform float uTransitionDirection;
  uniform float uTransitionIntensity;
  uniform float uTransitionFlash;
  uniform float uTransitionLightLeak;
  uniform float uMaskEnabled;
  uniform float uMaskType;
  uniform vec2 uMaskPos;
  uniform vec2 uMaskSize;
  uniform float uMaskRot;
  uniform float uMaskFeather;
  uniform float uMaskExpansion;
  uniform float uMaskInvert;
  uniform float uMaskOpacity;
  uniform float uDepthEnabled;
  uniform float uDepthIntensity;
  uniform float uDepthBias;
  uniform float uMatLightingResponse;
  uniform float uMatRoughness;
  uniform float uMatSpecular;
  uniform float uWorldFog;
  uniform vec3 uWorldFogColor;
  uniform float uWorldDepthNear;
  uniform float uWorldDepthFar;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  vec3 linearToSrgbApprox(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  }
  vec3 srgbToLinearApprox(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }

  vec3 rotateHue(vec3 col, float angleRad) {
    const vec3 k = vec3(0.57735, 0.57735, 0.57735);
    float cosA = cos(angleRad);
    return col * cosA + cross(k, col) * sin(angleRad) + k * dot(k, col) * (1.0 - cosA);
  }

  vec4 sampleBlurred(vec2 uv, float radiusPx) {
    if (radiusPx <= 0.15) {
      return texture2D(uMap, uv);
    }
    vec2 stepUv = radiusPx / max(uTexSize, vec2(64.0));
    vec4 acc = texture2D(uMap, uv) * 0.22;
    acc += texture2D(uMap, uv + vec2(stepUv.x, 0.0)) * 0.12;
    acc += texture2D(uMap, uv - vec2(stepUv.x, 0.0)) * 0.12;
    acc += texture2D(uMap, uv + vec2(0.0, stepUv.y)) * 0.12;
    acc += texture2D(uMap, uv - vec2(0.0, stepUv.y)) * 0.12;
    acc += texture2D(uMap, uv + stepUv * 0.72) * 0.075;
    acc += texture2D(uMap, uv - stepUv * 0.72) * 0.075;
    acc += texture2D(uMap, uv + vec2(stepUv.x, -stepUv.y) * 0.72) * 0.075;
    acc += texture2D(uMap, uv + vec2(-stepUv.x, stepUv.y) * 0.72) * 0.075;
    return acc;
  }

  void main() {
    // 0. UV Distortion (wave, bulge, ripple, twist)
    vec2 sUv = vUv;
    if (uDistortion > 0.002) {
      float dFreq = max(1.0, uDistortionScale);
      float dAmt = uDistortion * 0.075;
      if (uDistortionType < 0.5) {
        sUv.x += sin(sUv.y * dFreq * 2.4 + uTime * 2.4) * dAmt;
        sUv.y += cos(sUv.x * dFreq * 1.9 + uTime * 1.9) * dAmt * 0.55;
      } else if (uDistortionType < 1.5) {
        vec2 dv = sUv - 0.5;
        float r = length(dv);
        float k = 1.0 - (uDistortion * 0.65) * (1.0 - smoothstep(0.0, 0.58, r));
        sUv = 0.5 + dv * k;
      } else if (uDistortionType < 2.5) {
        vec2 dv = sUv - 0.5;
        float r = length(dv);
        float w = sin(r * dFreq * 6.5 - uTime * 4.2) * dAmt * (1.0 - smoothstep(0.0, 0.72, r));
        sUv += normalize(dv + vec2(0.0001)) * w;
      } else {
        vec2 dv = sUv - 0.5;
        float r = length(dv);
        float ang = uDistortion * 2.2 * (1.0 - smoothstep(0.0, 0.65, r));
        float cs = cos(ang);
        float sn = sin(ang);
        sUv = 0.5 + vec2(dv.x * cs - dv.y * sn, dv.x * sn + dv.y * cs);
      }
      sUv = clamp(sUv, 0.001, 0.999);
    }

    // 0b. Transition Glitch horizontal UV slicing + chromatic separation
    if (uTransitionActive > 0.5 && uTransitionCode > 14.5 && uTransitionCode < 15.5) {
      float remG = 1.0 - uTransitionProgress;
      float band = floor(sUv.y * 18.0 + floor(uTime * 28.0));
      float hVal = fract(sin(band * 91.7 + uTransitionProgress * 41.3) * 43758.5453) - 0.5;
      float sliceShift = hVal * remG * 0.22 * max(0.25, uTransitionIntensity);
      sUv.x = clamp(sUv.x + sliceShift, 0.001, 0.999);
    }

    float totalBlurPx = uBlur * 1.45 + uDofBlur;
    vec4 tex = sampleBlurred(sUv, totalBlurPx);

    // Directional Motion Blur trail
    if (uMotionBlur > 0.005) {
      vec2 mVec = uMotionVel * (0.015 + uMotionBlur * 0.07);
      vec4 mAcc = tex * 0.36;
      mAcc += texture2D(uMap, clamp(sUv - mVec * 0.8, 0.001, 0.999)) * 0.20;
      mAcc += texture2D(uMap, clamp(sUv - mVec * 0.4, 0.001, 0.999)) * 0.12;
      mAcc += texture2D(uMap, clamp(sUv + mVec * 0.4, 0.001, 0.999)) * 0.12;
      mAcc += texture2D(uMap, clamp(sUv + mVec * 0.8, 0.001, 0.999)) * 0.20;
      tex = mix(tex, mAcc, clamp(uMotionBlur * 1.15, 0.0, 1.0));
    }

    // Chromatic Aberration RGB Split (amplified during Glitch transitions)
    float glitchCa = (uTransitionActive > 0.5 && uTransitionCode > 14.5 && uTransitionCode < 15.5)
      ? (1.0 - uTransitionProgress) * 0.85 * max(0.3, uTransitionIntensity)
      : 0.0;
    float totalChromatic = uChromatic + glitchCa;
    if (totalChromatic > 0.005) {
      vec2 caShift = vec2(cos(uChromaticAngle), sin(uChromaticAngle)) * (totalChromatic * 0.022);
      vec4 texR = texture2D(uMap, clamp(sUv + caShift, 0.001, 0.999));
      vec4 texB = texture2D(uMap, clamp(sUv - caShift, 0.001, 0.999));
      tex.r = mix(tex.r, texR.r, clamp(totalChromatic * 1.4, 0.0, 1.0));
      tex.b = mix(tex.b, texB.b, clamp(totalChromatic * 1.4, 0.0, 1.0));
      tex.a = max(tex.a, max(texR.a, texB.a) * 0.55 * clamp(totalChromatic, 0.0, 1.0));
    }

    float alpha = tex.a * uOpacity;

    // Optional soft outer glow halo sampled from nearby alpha
    vec3 glowAccum = vec3(0.0);
    float glowAlpha = 0.0;
    if (uGlow > 0.005) {
      vec2 gStep = (6.0 + uGlow * 22.0) / max(uTexSize, vec2(64.0));
      float aSum = 0.0;
      aSum += texture2D(uMap, clamp(sUv + vec2(gStep.x, 0.0), 0.001, 0.999)).a;
      aSum += texture2D(uMap, clamp(sUv - vec2(gStep.x, 0.0), 0.001, 0.999)).a;
      aSum += texture2D(uMap, clamp(sUv + vec2(0.0, gStep.y), 0.001, 0.999)).a;
      aSum += texture2D(uMap, clamp(sUv - vec2(0.0, gStep.y), 0.001, 0.999)).a;
      aSum += texture2D(uMap, clamp(sUv + gStep * 0.7, 0.001, 0.999)).a;
      aSum += texture2D(uMap, clamp(sUv - gStep * 0.7, 0.001, 0.999)).a;
      aSum += texture2D(uMap, clamp(sUv + vec2(gStep.x, -gStep.y) * 0.7, 0.001, 0.999)).a;
      aSum += texture2D(uMap, clamp(sUv + vec2(-gStep.x, gStep.y) * 0.7, 0.001, 0.999)).a;
      float avgA = aSum / 8.0;
      glowAlpha = avgA * uGlow * 0.72 * uOpacity;
      glowAccum = uGlowColor * uGlow * 0.95 * avgA;
    }

    float outAlpha = max(alpha, glowAlpha);

    // Dynamic Layer Transitions (wipe, reveal, split, radial, iris, dissolve, glitch, fade/blur/flash/lightLeak)
    if (uTransitionActive > 0.5) {
      float p = clamp(uTransitionProgress, 0.0, 1.0);
      if (uTransitionCode > 3.5 && uTransitionCode < 5.5) {
        // 4 = Wipe, 5 = Reveal (directional linear sweep)
        float coord = vUv.x;
        if (uTransitionDirection > 0.5 && uTransitionDirection < 1.5) coord = 1.0 - vUv.x;
        else if (uTransitionDirection > 1.5 && uTransitionDirection < 2.5) coord = 1.0 - vUv.y;
        else if (uTransitionDirection > 2.5) coord = vUv.y;
        float softness = (uTransitionCode > 4.5) ? 0.08 : 0.03;
        float edge = smoothstep(p - softness, p + softness, coord);
        outAlpha *= (1.0 - edge);
      } else if (uTransitionCode > 5.5 && uTransitionCode < 6.5) {
        // 6 = Split dual-curtain from center
        float distC = (uTransitionDirection > 1.5 || (uTransitionDirection > 0.5 && uTransitionDirection < 1.5))
          ? abs(vUv.y - 0.5) * 2.0
          : abs(vUv.x - 0.5) * 2.0;
        float sEdge = smoothstep(p - 0.035, p + 0.035, distC);
        outAlpha *= (1.0 - sEdge);
      } else if (uTransitionCode > 6.5 && uTransitionCode < 7.5) {
        // 7 = Radial Wipe (CW/CCW)
        float ang = (atan(vUv.y - 0.5, vUv.x - 0.5) + 3.14159265) / 6.2831853;
        if (uTransitionDirection > 0.5) ang = 1.0 - ang;
        float rEdge = smoothstep(p - 0.03, p + 0.03, ang);
        outAlpha *= (1.0 - rEdge);
      } else if (uTransitionCode > 13.5 && uTransitionCode < 14.5) {
        // 14 = Iris Circle
        float d = distance(vUv, vec2(0.5)) * 1.4142;
        float irisEdge = smoothstep(p - 0.035, p + 0.035, d);
        outAlpha *= (1.0 - irisEdge);
      } else if (uTransitionCode > 15.5) {
        // 16 = Noise Dissolve
        float n = fract(sin(dot(floor(vUv * 120.0), vec2(12.9898, 78.233))) * 43758.5453);
        if (n > p) discard;
      }
    }

    // Dynamic Layer Masking (shapes, feather, expansion, invert)
    if (uMaskEnabled > 0.5) {
      vec2 mCenter = vec2(0.5 + uMaskPos.x * 0.5, 0.5 - uMaskPos.y * 0.5);
      vec2 dUv = (vUv - mCenter) * 2.0;
      float radM = uMaskRot;
      float cosM = cos(-radM);
      float sinM = sin(-radM);
      vec2 rUv = vec2(dUv.x * cosM - dUv.y * sinM, dUv.x * sinM + dUv.y * cosM);

      float expF = 1.0 + uMaskExpansion / 100.0;
      vec2 halfS = max(vec2(0.02), uMaskSize * expF);
      float fNorm = max(0.001, uMaskFeather / 100.0);

      float mDist = 0.0;
      if (uMaskType > 0.5 && uMaskType < 1.5) {
        mDist = length(rUv / halfS) - 1.0;
      } else if (uMaskType > 1.5 && uMaskType < 2.5) {
        vec2 q = max(vec2(0.0), abs(rUv) - halfS * 0.7);
        mDist = length(q) - halfS.x * 0.3;
      } else if (uMaskType > 2.5) {
        float rStar = length(rUv);
        float aStar = atan(rUv.y, rUv.x);
        float starMod = 0.7 + 0.3 * cos(aStar * 5.0);
        mDist = rStar / (halfS.x * starMod) - 1.0;
      } else {
        vec2 q = abs(rUv) - halfS;
        mDist = max(q.x, q.y);
      }

      float mCov = 1.0 - smoothstep(0.0, fNorm, mDist);
      if (uMaskInvert > 0.5) {
        mCov = 1.0 - mCov;
      }
      float mOp = clamp(uMaskOpacity / 100.0, 0.0, 1.0);
      outAlpha *= (1.0 - (1.0 - mCov) * mOp);
    }

    if (outAlpha < 0.003) discard;

    // Perform intuitive non-destructive color grading in sRGB perceptual space
    vec3 col = linearToSrgbApprox(tex.rgb);

    // 1. Exposure (-2..+2 stops scaled gently for perceptual grading)
    if (abs(uExposure) > 0.001) {
      col *= pow(2.0, uExposure * 1.4);
    }

    // 2. White Balance: Temperature (cool blue <-> warm amber) & Tint (green <-> magenta)
    if (abs(uTemperature) > 0.001 || abs(uTint) > 0.001) {
      col.r += uTemperature * 0.22 + uTint * 0.10;
      col.g += -uTint * 0.14;
      col.b += -uTemperature * 0.22 + uTint * 0.10;
    }

    // 3. Three-Way Color Wheels (Shadows / Midtones / Highlights)
    float lMask = clamp(dot(col, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    float wShadow = (1.0 - lMask) * (1.0 - lMask);
    float wMid = 4.0 * lMask * (1.0 - lMask);
    float wHigh = lMask * lMask;
    col += (uShadowsRgb * 0.52 + vec3(uShadowsLum * 0.35)) * wShadow;
    col += (uMidtonesRgb * 0.52 + vec3(uMidtonesLum * 0.35)) * wMid;
    col += (uHighlightsRgb * 0.52 + vec3(uHighlightsLum * 0.35)) * wHigh;

    // 4. Brightness & Contrast
    col *= uBrightness;
    col = (col - 0.5) * uContrast + 0.5;

    // 5. Vibrance (gently lifts muted tones while preserving saturated hues)
    if (abs(uVibrance) > 0.001) {
      float lumV = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float chroma = clamp(maxC - minC, 0.0, 1.0);
      col = mix(vec3(lumV), col, 1.0 + uVibrance * (1.0 - chroma * 0.75));
    }

    // 6. Saturation
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(lum), col, uSaturate);

    // 7. Hue Rotate
    if (abs(uHueRotate) > 0.001) {
      col = rotateHue(col, uHueRotate);
    }

    // Grayscale
    if (uGrayscale > 0.001) {
      float g = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(g), uGrayscale);
    }

    // Sepia
    if (uSepia > 0.001) {
      vec3 sep = vec3(
        dot(col, vec3(0.393, 0.769, 0.189)),
        dot(col, vec3(0.349, 0.686, 0.168)),
        dot(col, vec3(0.272, 0.534, 0.131))
      );
      col = mix(col, sep, uSepia);
    }

    // Invert
    if (uInvert > 0.001) {
      col = mix(col, vec3(1.0) - clamp(col, 0.0, 1.0), uInvert);
    }

    // Per-layer vignette
    if (uVignette > 0.001) {
      float d = length((vUv - 0.5) * 2.0);
      float vig = smoothstep(0.45, 1.45, d);
      col *= (1.0 - vig * uVignette * 0.85);
    }

    // Film Grain overlay in perceptual space
    if (uFilmGrain > 0.002) {
      vec2 grainCell = floor((vUv * max(uTexSize, vec2(64.0))) / max(0.5, uFilmGrainSize));
      float grainSeed = dot(grainCell, vec2(12.9898, 78.233)) + floor(uTime * 24.0) * 1.73;
      float gNoise = fract(sin(grainSeed) * 43758.5453) - 0.5;
      col += gNoise * uFilmGrain * 0.34;
    }

    col = clamp(col, 0.0, 1.6);

    // Convert back to linear for 2.5D lighting + final sRGB encoding
    vec3 lin = srgbToLinearApprox(col);

    // Add glow bloom (brighten edges + subtle tint over inner edge)
    if (uGlow > 0.005) {
      vec3 glowLin = uGlowColor;
      lin = mix(glowLin * uGlow * 1.1, lin + glowAccum * 0.45, clamp(alpha / max(outAlpha, 0.001), 0.0, 1.0));
    }

    // 2.5D Studio Lighting Rig & Surface Materials (ambient + directional key + specular + rim + spotlight)
    if (uLightActive > 0.5 || uMatLightingResponse > 1.02 || uMatSpecular > 0.05) {
      vec3 normal = normalize(length(vWorldNormal) > 0.01 ? vWorldNormal : vec3(0.0, 0.0, 1.0));
      vec3 keyDir = normalize(uKeyDir);
      vec3 lightSum = uAmbientColor * uAmbientIntensity;

      // Key light with 2.5D plane tilt & depth-map normal shading
      float keyNdotL = max(0.22, dot(normal, keyDir));
      float planeShade = clamp(0.85 + (vUv.x - 0.5) * keyDir.x * 0.32 + (vUv.y - 0.5) * keyDir.y * 0.32, 0.45, 1.25);
      lightSum += uKeyColor * max(uKeyIntensity, uMatLightingResponse * 0.25) * keyNdotL * planeShade;

      // Specular reflection highlight modulated by material Specular & Roughness
      if (uMatSpecular > 0.02) {
        vec3 viewDir = normalize(vec3(0.0, 0.0, 1.0));
        vec3 halfDir = normalize(keyDir + viewDir);
        float shininess = mix(48.0, 6.0, clamp(uMatRoughness, 0.0, 1.0));
        float spec = pow(max(0.0, dot(normal, halfDir)), shininess) * uMatSpecular;
        lin += uKeyColor * spec * max(0.35, uKeyIntensity) * 0.48;
      }

      // Rim edge highlight strongest toward light-facing layer rim
      float rimEdge = smoothstep(0.2, 0.96, length((vUv - 0.5) * 2.0));
      float rimSide = clamp(0.5 + dot(normalize(vUv - 0.5 + vec2(0.0001)), normalize(uRimDir.xy + vec2(0.0001))) * 0.5, 0.15, 1.0);
      lightSum += uRimColor * uRimIntensity * (0.35 + rimEdge * 0.95) * rimSide;

      // Radial world-space spotlight with configurable softness
      if (uSpotEnabled > 0.5) {
        float spotDist = length(vWorldPos.xy - uSpotPos);
        float outerR = max(0.5, uSpotRadius);
        float innerR = (1.0 - clamp(uSpotSoftness, 0.0, 1.0)) * outerR * 0.65;
        float spotFalloff = 1.0 - smoothstep(innerR, outerR, spotDist);
        lightSum += uSpotColor * uSpotIntensity * spotFalloff * spotFalloff;
      }

      vec3 litLin = lin * max(vec3(0.04), lightSum);
      lin = mix(lin, litLin, clamp(uMatLightingResponse, 0.0, 1.6));
    }

    // World Depth Fog & Near/Far soft depth blending
    if (uWorldFog > 0.005) {
      float depthNorm = clamp((0.5 - vWorldPos.z) / max(2.0, abs(uWorldDepthFar - uWorldDepthNear) * 0.65), 0.0, 1.0);
      lin = mix(lin, srgbToLinearApprox(uWorldFogColor), depthNorm * uWorldFog * 0.85);
    }

    // 2.6 Transition Flash & Cinematic Light Leak Overlay
    if (uTransitionFlash > 0.005) {
      lin = mix(lin, vec3(1.6), clamp(uTransitionFlash * 0.72, 0.0, 0.92));
    }
    if (uTransitionLightLeak > 0.005) {
      vec2 flareOrigin = (uTransitionDirection > 0.5 && uTransitionDirection < 1.5)
        ? vec2(0.88, 0.25)
        : (uTransitionDirection > 1.5)
          ? vec2(0.5, 0.15)
          : vec2(0.14, 0.78);
      float flareDist = length(vUv - flareOrigin);
      float flare = (1.0 - smoothstep(0.0, 0.92, flareDist)) * uTransitionLightLeak;
      vec3 warmAmber = vec3(1.0, 0.56, 0.14);
      vec3 hotGold = vec3(1.0, 0.88, 0.55);
      lin += mix(warmAmber, hotGold, clamp(1.0 - flareDist, 0.0, 1.0)) * flare * 0.85;
    }

    gl_FragColor = vec4(max(lin, vec3(0.0)), outAlpha);
    #include <colorspace_fragment>
  }
`;

const SHADOW_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uTexSize;
  uniform float uOpacity;
  uniform vec3 uShadowColor;
  uniform float uShadowOpacity;
  uniform float uShadowBlur;
  uniform float uTransitionActive;
  uniform float uTransitionCode;
  uniform float uTransitionProgress;
  uniform float uTransitionDirection;
  uniform float uMaskEnabled;
  uniform float uMaskType;
  uniform vec2 uMaskPos;
  uniform vec2 uMaskSize;
  uniform float uMaskRot;
  uniform float uMaskFeather;
  uniform float uMaskExpansion;
  uniform float uMaskInvert;
  uniform float uMaskOpacity;

  varying vec2 vUv;

  vec3 srgbToLinearApprox(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }

  void main() {
    float rPx = uShadowBlur * 24.0;
    float a = texture2D(uMap, vUv).a;
    if (rPx > 0.5) {
      vec2 st = rPx / max(uTexSize, vec2(64.0));
      a = a * 0.24;
      a += texture2D(uMap, clamp(vUv + vec2(st.x, 0.0), 0.001, 0.999)).a * 0.19;
      a += texture2D(uMap, clamp(vUv - vec2(st.x, 0.0), 0.001, 0.999)).a * 0.19;
      a += texture2D(uMap, clamp(vUv + vec2(0.0, st.y), 0.001, 0.999)).a * 0.19;
      a += texture2D(uMap, clamp(vUv - vec2(0.0, st.y), 0.001, 0.999)).a * 0.19;
    }

    float outAlpha = a * uOpacity * uShadowOpacity;
    if (uTransitionActive > 0.5) {
      float p = clamp(uTransitionProgress, 0.0, 1.0);
      if (uTransitionCode > 3.5 && uTransitionCode < 5.5) {
        float coord = vUv.x;
        if (uTransitionDirection > 0.5 && uTransitionDirection < 1.5) coord = 1.0 - vUv.x;
        else if (uTransitionDirection > 1.5 && uTransitionDirection < 2.5) coord = 1.0 - vUv.y;
        else if (uTransitionDirection > 2.5) coord = vUv.y;
        outAlpha *= (1.0 - smoothstep(p - 0.05, p + 0.05, coord));
      } else if (uTransitionCode > 5.5 && uTransitionCode < 6.5) {
        float distC = (uTransitionDirection > 1.5 || (uTransitionDirection > 0.5 && uTransitionDirection < 1.5))
          ? abs(vUv.y - 0.5) * 2.0
          : abs(vUv.x - 0.5) * 2.0;
        outAlpha *= (1.0 - smoothstep(p - 0.035, p + 0.035, distC));
      } else if (uTransitionCode > 13.5 && uTransitionCode < 14.5) {
        float d = distance(vUv, vec2(0.5)) * 1.4142;
        outAlpha *= (1.0 - smoothstep(p - 0.035, p + 0.035, d));
      } else {
        outAlpha *= p;
      }
    }
    if (uMaskEnabled > 0.5) {
      vec2 mCenter = vec2(0.5 + uMaskPos.x * 0.5, 0.5 - uMaskPos.y * 0.5);
      vec2 dUv = (vUv - mCenter) * 2.0;
      float cosM = cos(-uMaskRot);
      float sinM = sin(-uMaskRot);
      vec2 rUv = vec2(dUv.x * cosM - dUv.y * sinM, dUv.x * sinM + dUv.y * cosM);
      float expF = 1.0 + uMaskExpansion / 100.0;
      vec2 halfS = max(vec2(0.02), uMaskSize * expF);
      float fNorm = max(0.001, uMaskFeather / 100.0);
      float mDist = max(abs(rUv).x - halfS.x, abs(rUv).y - halfS.y);
      if (uMaskType > 0.5 && uMaskType < 1.5) mDist = length(rUv / halfS) - 1.0;
      float mCov = 1.0 - smoothstep(0.0, fNorm, mDist);
      if (uMaskInvert > 0.5) mCov = 1.0 - mCov;
      outAlpha *= (1.0 - (1.0 - mCov) * clamp(uMaskOpacity / 100.0, 0.0, 1.0));
    }
    if (outAlpha < 0.003) discard;
    gl_FragColor = vec4(srgbToLinearApprox(uShadowColor), outAlpha);
    #include <colorspace_fragment>
  }
`;

function buildShadowShaderMaterial(texture: THREE.CanvasTexture): THREE.ShaderMaterial {
  const img = texture.image as HTMLCanvasElement | undefined;
  const uniforms: ShadowShaderUniforms = {
    uMap: { value: texture },
    uTexSize: { value: new THREE.Vector2(img?.width || 512, img?.height || 512) },
    uOpacity: { value: 1 },
    uShadowColor: { value: new THREE.Color('#000000') },
    uShadowOpacity: { value: 0 },
    uShadowBlur: { value: 0.35 },
    uTransitionActive: { value: 0 },
    uTransitionCode: { value: 0 },
    uTransitionProgress: { value: 1 },
    uTransitionDirection: { value: 0 },
    uMaskEnabled: { value: 0 },
    uMaskType: { value: 0 },
    uMaskPos: { value: new THREE.Vector2(0, 0) },
    uMaskSize: { value: new THREE.Vector2(1, 1) },
    uMaskRot: { value: 0 },
    uMaskFeather: { value: 0 },
    uMaskExpansion: { value: 0 },
    uMaskInvert: { value: 0 },
    uMaskOpacity: { value: 100 },
  };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: LAYER_VERTEX_SHADER,
    fragmentShader: SHADOW_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

function buildLayerShaderMaterial(texture: THREE.CanvasTexture): THREE.ShaderMaterial {
  const img = texture.image as HTMLCanvasElement | undefined;
  const uniforms: LayerShaderUniforms = {
    uTime: { value: 0 },
    uMap: { value: texture },
    uTexSize: { value: new THREE.Vector2(img?.width || 512, img?.height || 512) },
    uOpacity: { value: 1 },
    uBlur: { value: 0 },
    uDofBlur: { value: 0 },
    uMotionBlur: { value: 0 },
    uMotionVel: { value: new THREE.Vector2(1, 0) },
    uFilmGrain: { value: 0 },
    uFilmGrainSize: { value: 1.4 },
    uChromatic: { value: 0 },
    uChromaticAngle: { value: 0 },
    uDistortion: { value: 0 },
    uDistortionType: { value: 0 },
    uDistortionScale: { value: 8 },
    uBrightness: { value: 1 },
    uContrast: { value: 1 },
    uExposure: { value: 0 },
    uSaturate: { value: 1 },
    uVibrance: { value: 0 },
    uTemperature: { value: 0 },
    uTint: { value: 0 },
    uHueRotate: { value: 0 },
    uShadowsRgb: { value: new THREE.Vector3(0, 0, 0) },
    uShadowsLum: { value: 0 },
    uMidtonesRgb: { value: new THREE.Vector3(0, 0, 0) },
    uMidtonesLum: { value: 0 },
    uHighlightsRgb: { value: new THREE.Vector3(0, 0, 0) },
    uHighlightsLum: { value: 0 },
    uGrayscale: { value: 0 },
    uSepia: { value: 0 },
    uInvert: { value: 0 },
    uGlow: { value: 0 },
    uGlowColor: { value: new THREE.Color(DEFAULT_LAYER_EFFECTS.glowColor) },
    uVignette: { value: 0 },
    uLightActive: { value: 0 },
    uAmbientColor: { value: new THREE.Color('#D9ECFF') },
    uAmbientIntensity: { value: 1 },
    uKeyColor: { value: new THREE.Color('#FFF1DC') },
    uKeyIntensity: { value: 0 },
    uKeyDir: { value: new THREE.Vector3(0.4, 0.5, 0.75) },
    uRimColor: { value: new THREE.Color('#23E2B8') },
    uRimIntensity: { value: 0 },
    uRimDir: { value: new THREE.Vector3(-0.7, -0.7, 0.2) },
    uSpotEnabled: { value: 0 },
    uSpotColor: { value: new THREE.Color('#FFFFFF') },
    uSpotIntensity: { value: 0 },
    uSpotPos: { value: new THREE.Vector2(0, 1) },
    uSpotRadius: { value: 7.5 },
    uSpotSoftness: { value: 0.65 },
    uTransitionActive: { value: 0 },
    uTransitionCode: { value: 0 },
    uTransitionProgress: { value: 1 },
    uTransitionDirection: { value: 0 },
    uTransitionIntensity: { value: 0.75 },
    uTransitionFlash: { value: 0 },
    uTransitionLightLeak: { value: 0 },
    uMaskEnabled: { value: 0 },
    uMaskType: { value: 0 },
    uMaskPos: { value: new THREE.Vector2(0, 0) },
    uMaskSize: { value: new THREE.Vector2(1, 1) },
    uMaskRot: { value: 0 },
    uMaskFeather: { value: 0 },
    uMaskExpansion: { value: 0 },
    uMaskInvert: { value: 0 },
    uMaskOpacity: { value: 100 },
    uDepthEnabled: { value: 0 },
    uDepthIntensity: { value: 0.45 },
    uDepthBias: { value: 0 },
    uMatLightingResponse: { value: 1 },
    uMatRoughness: { value: 0.55 },
    uMatSpecular: { value: 0.18 },
    uWorldFog: { value: 0 },
    uWorldFogColor: { value: new THREE.Color('#090D16') },
    uWorldDepthNear: { value: -12 },
    uWorldDepthFar: { value: 12 },
  };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: LAYER_VERTEX_SHADER,
    fragmentShader: LAYER_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

function applyBlendMode(mat: THREE.ShaderMaterial, mode: Layer['blendMode']): void {
  if (mode === 'additive') {
    mat.blending = THREE.AdditiveBlending;
  } else if (mode === 'multiply') {
    mat.blending = THREE.MultiplyBlending;
  } else if (mode === 'screen') {
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcColorFactor;
  } else {
    mat.blending = THREE.NormalBlending;
  }
}

function isCustomLightingActive(lighting: LightingConfig | undefined): boolean {
  if (!lighting || !lighting.enabled) return false;
  return (
    lighting.spotlightEnabled ||
    lighting.keyIntensity > 0.01 ||
    lighting.rimIntensity > 0.01 ||
    Boolean(lighting.shadowEnabled && (lighting.shadowIntensity ?? 0) > 0.5) ||
    Math.abs(lighting.ambientIntensity - 1.0) > 0.01 ||
    (lighting.ambientColor || '#D9ECFF').toUpperCase() !== '#D9ECFF'
  );
}

interface LayerNode {
  id: string;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  shadowMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  outline: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;
  signature: string;
  worldWidth: number;
  worldHeight: number;
  contentWidth: number;
  contentHeight: number;
  offsetX: number;
  offsetY: number;
  baseTexture: THREE.CanvasTexture;
  videoCanvas?: HTMLCanvasElement;
  videoCtx?: CanvasRenderingContext2D;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface LayerScreenGeometry {
  visible: boolean;
  center: ScreenPoint;
  corners: {
    nw: ScreenPoint;
    ne: ScreenPoint;
    se: ScreenPoint;
    sw: ScreenPoint;
  };
  edges: {
    n: ScreenPoint;
    e: ScreenPoint;
    s: ScreenPoint;
    w: ScreenPoint;
  };
  widthPx: number;
  heightPx: number;
  rotationDeg: number;
  zDepth: number;
  contentWidth: number;
  contentHeight: number;
  offsetX: number;
  offsetY: number;
}

interface VideoCacheEntry {
  el: HTMLVideoElement;
  src: string;
  ready: boolean;
  failed: boolean;
  lastTargetTime: number;
  lastPaintedTime: number;
  seekPending: boolean;
}

const _plane = new THREE.Plane();
const _normal = new THREE.Vector3(0, 0, 1);
const _point = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface RendererOptions {
  container?: HTMLElement;
  canvas?: HTMLCanvasElement;
  exportMode?: boolean;
  antialias?: boolean;
  onAssetReady?: () => void;
}

export interface SceneRenderOverride {
  width: number;
  height: number;
  aspectRatio: AspectRatio;
}

export class DesignocreateRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;
  public readonly canvas: HTMLCanvasElement;

  private readonly exportMode: boolean;
  private readonly maxAnisotropy: number;
  private readonly nodes = new Map<string, LayerNode>();
  private readonly videoCache = new Map<string, VideoCacheEntry>();
  private readonly bgMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly gridGroup: THREE.Group;
  private readonly raycaster = new THREE.Raycaster();
  private readonly onAssetReady?: () => void;

  private bgSignature = '';
  private bgImageCache = new Map<string, HTMLImageElement>();
  private bgImageLoadingSrc = '';
  private showGrid = false;
  private showWebglSelectionOutline = false;
  private selectedLayerId: string | null = null;
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;
  private hitScratchCanvas: HTMLCanvasElement | null = null;
  private hitScratchCtx: CanvasRenderingContext2D | null = null;

  private latestProject: Project | null = null;
  private latestTime = 0;
  private previewQuality: PreviewQuality = 'high';
  private stageCssWidth = 0;
  private stageCssHeight = 0;

  constructor(options: RendererOptions = {}) {
    this.exportMode = Boolean(options.exportMode);
    this.onAssetReady = options.onAssetReady;
    this.isSoftwareGl = detectSoftwareGl();

    const useAntialias =
      typeof options.antialias === 'boolean'
        ? options.antialias
        : !this.isSoftwareGl || this.exportMode;

    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: useAntialias,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.exportMode,
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.exportMode ? 1 : this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';

    if (options.container && !options.canvas) {
      options.container.innerHTML = '';
      options.container.appendChild(this.canvas);
    }

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#071126');

    // Studio environment reflection for depth materials & warm/cool lighting rig
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x0b1220, 0.9);
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
    keyLight.position.set(6, 8, 12);
    const rimLight = new THREE.DirectionalLight(0x23e2b8, 0.45);
    rimLight.position.set(-7, -3, -8);
    this.scene.add(hemiLight, keyLight, rimLight);

    this.camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
    this.camera.position.set(0, 0, 10.6);

    // Distant backdrop plane so camera parallax subtly moves the composition over depth
    const bgGeo = new THREE.PlaneGeometry(160, 160);
    const bgMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      depthWrite: false,
      toneMapped: false,
    });
    this.bgMesh = new THREE.Mesh(bgGeo, bgMat);
    this.bgMesh.position.set(0, 0, -18);
    this.bgMesh.renderOrder = -100;
    this.scene.add(this.bgMesh);

    // Optional preview alignment grid (never shown in export)
    this.gridGroup = this.buildGuideGrid();
    this.gridGroup.visible = false;
    this.scene.add(this.gridGroup);

    if (!this.exportMode && !this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildGuideGrid(): THREE.Group {
    const group = new THREE.Group();
    const grid = new THREE.GridHelper(24, 16, 0x23e2b8, 0x243652);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -5;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.25;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.25;
    }
    group.add(grid);

    // Rule-of-thirds center crosshair at z=0
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x23e2b8,
      transparent: true,
      opacity: 0.28,
      depthTest: false,
    });
    const crossGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.35, 0, 0),
      new THREE.Vector3(0.35, 0, 0),
      new THREE.Vector3(0, -0.35, 0),
      new THREE.Vector3(0, 0.35, 0),
    ]);
    const cross = new THREE.LineSegments(crossGeo, lineMat);
    cross.renderOrder = 999;
    group.add(cross);
    return group;
  }

  public getMaxRenderSize(): number {
    try {
      const gl = this.renderer.getContext();
      const maxRb = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096);
      const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
      return Math.max(512, Math.min(maxRb, maxTex));
    } catch {
      return 4096;
    }
  }

  public setPreviewQuality(quality: PreviewQuality): void {
    if (this.exportMode || this.previewQuality === quality) return;
    this.previewQuality = quality;
    const baseDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const nextDpr =
      quality === 'draft'
        ? 0.55
        : quality === 'balanced'
          ? 0.8
          : quality === 'high'
            ? 1.0
            : Math.max(1.25, baseDpr);
    this.renderer.setPixelRatio(nextDpr);
    if (this.stageCssWidth > 0 && this.stageCssHeight > 0) {
      this.renderer.setSize(this.stageCssWidth, this.stageCssHeight, false);
    }
    this.requestRender();
  }

  public setSize(width: number, height: number): void {
    const safeW = Math.max(2, Math.round(width));
    const safeH = Math.max(2, Math.round(height));
    this.stageCssWidth = safeW;
    this.stageCssHeight = safeH;
    const pixelRatio = this.renderer.getPixelRatio();
    const targetW = Math.round(safeW * pixelRatio);
    const targetH = Math.round(safeH * pixelRatio);
    if (this.canvas.width === targetW && this.canvas.height === targetH) return;
    this.camera.aspect = safeW / safeH;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(safeW, safeH, false);
    if (this.latestProject) {
      this.syncScene(this.latestProject, this.latestTime);
    }
    this.renderer.render(this.scene, this.camera);
  }

  public setShowGrid(show: boolean): void {
    this.showGrid = show && !this.exportMode;
    this.gridGroup.visible = this.showGrid;
    this.requestRender();
  }

  public setShowWebglSelectionOutline(show: boolean): void {
    this.showWebglSelectionOutline = show;
    for (const node of this.nodes.values()) {
      node.outline.visible =
        !this.exportMode && this.showWebglSelectionOutline && node.id === this.selectedLayerId && node.mesh.visible;
    }
    this.requestRender();
  }

  public setSelectedLayerId(layerId: string | null): void {
    this.selectedLayerId = layerId;
    for (const node of this.nodes.values()) {
      node.outline.visible =
        !this.exportMode && this.showWebglSelectionOutline && node.id === layerId && node.mesh.visible;
    }
    this.requestRender();
  }

  public captureThumbnail(maxWidth = 384): string | null {
    if (this.disposed) return null;
    try {
      const prevGrid = this.gridGroup.visible;
      const outlineStates = new Map<string, boolean>();
      for (const node of this.nodes.values()) {
        outlineStates.set(node.id, node.outline.visible);
        node.outline.visible = false;
      }
      this.gridGroup.visible = false;

      // Force synchronous frame so the thumbnail reflects the latest edit
      this.renderer.render(this.scene, this.camera);

      const srcW = Math.max(2, this.canvas.width);
      const srcH = Math.max(2, this.canvas.height);
      const scale = Math.min(1, maxWidth / srcW);
      const out = document.createElement('canvas');
      out.width = Math.max(16, Math.round(srcW * scale));
      out.height = Math.max(16, Math.round(srcH * scale));
      const ctx = out.getContext('2d');
      let dataUrl: string | null = null;
      if (ctx) {
        ctx.drawImage(this.canvas, 0, 0, out.width, out.height);
        dataUrl = out.toDataURL('image/jpeg', 0.78);
      }

      this.gridGroup.visible = prevGrid;
      for (const node of this.nodes.values()) {
        node.outline.visible = outlineStates.get(node.id) ?? false;
      }
      this.renderer.render(this.scene, this.camera);
      return dataUrl;
    } catch {
      return null;
    }
  }

  public syncScene(project: Project, time: number, override?: SceneRenderOverride): void {
    this.latestProject = project;
    this.latestTime = time;

    const effectiveRatio = override?.aspectRatio ?? project.aspectRatio;
    const baseDims = getStageDimensions(effectiveRatio);
    const maxTex = this.getMaxRenderSize();
    const bgW = override ? Math.min(maxTex, Math.max(2, Math.round(override.width))) : baseDims.width;
    const bgH = override ? Math.min(maxTex, Math.max(2, Math.round(override.height))) : baseDims.height;
    const bg = evaluateEffectiveBackground(project, time);
    const bgImgEl =
      bg.type === 'image' && bg.imageSrc ? this.bgImageCache.get(bg.imageSrc) ?? null : null;
    const bgSig = [
      bg.type,
      bg.colorA,
      bg.colorB,
      bg.colorC ?? '',
      bg.angle,
      bg.imageSrc ?? '',
      bg.imageFit ?? 'cover',
      bg.imageOpacity ?? 100,
      bg.imageBlur ?? 0,
      bg.overlayColor ?? '',
      bg.overlayOpacity ?? 0,
      bg.vignette ?? 0,
      bgImgEl ? 'imgOK' : 'noImg',
      effectiveRatio,
      `${bgW}x${bgH}`,
    ].join('|');

    if (bg.type === 'image' && bg.imageSrc && !bgImgEl && this.bgImageLoadingSrc !== bg.imageSrc) {
      const targetSrc = bg.imageSrc;
      this.bgImageLoadingSrc = targetSrc;
      loadImageElement(targetSrc)
        .then((img) => {
          if (this.disposed) return;
          this.bgImageCache.set(targetSrc, img);
          this.bgSignature = '';
          this.onAssetReady?.();
          this.requestRender();
        })
        .catch(() => {
          // Fallback color stays visible
        });
    }

    if (bgSig !== this.bgSignature) {
      this.bgSignature = bgSig;
      const prev = this.bgMesh.material.map;
      const next = buildBackgroundTexture(bg, bgW, bgH, this.maxAnisotropy, bgImgEl);
      this.bgMesh.material.map = next;
      this.bgMesh.material.needsUpdate = true;
      prev?.dispose();
    }

    // Evaluate lighting rig at current time
    const lighting = evaluateLighting(project.lighting, time);
    const lightActive = isCustomLightingActive(lighting);
    const exposure = lighting.enabled ? lighting.exposure : 1.04;
    this.renderer.toneMappingExposure = exposure;

    if (lightActive) {
      const amb = new THREE.Color(lighting.ambientColor || '#D9ECFF');
      const bgScale = Math.min(1.45, Math.max(0.25, lighting.ambientIntensity * 0.7 + lighting.keyIntensity * 0.3));
      this.bgMesh.material.color.copy(amb).multiplyScalar(bgScale);
    } else {
      this.bgMesh.material.color.setRGB(1, 1, 1);
    }

    const keyDirVec = lighting.useKeyPosition
      ? new THREE.Vector3(
          lighting.keyPosX ?? 4,
          lighting.keyPosY ?? 5,
          Math.max(0.5, lighting.keyPosZ ?? 8),
        ).normalize()
      : (() => {
          const keyRadX = THREE.MathUtils.degToRad(lighting.keyAngleX ?? 25);
          const keyRadY = THREE.MathUtils.degToRad(lighting.keyAngleY ?? 35);
          return new THREE.Vector3(
            Math.sin(keyRadX),
            Math.sin(keyRadY),
            Math.max(0.25, Math.cos(keyRadX) * Math.cos(keyRadY)),
          ).normalize();
        })();
    const rimRad = THREE.MathUtils.degToRad(lighting.rimAngle ?? -135);
    const rimDirVec = new THREE.Vector3(Math.cos(rimRad), Math.sin(rimRad), 0.25).normalize();

    // Evaluate effective camera (base camera/keyframes + active Director Shot camera override)
    const cam = evaluateEffectiveCamera(project, time);
    const world = project.world ?? DEFAULT_WORLD_SETTINGS;
    const parallaxMul = Math.max(0, Math.min(2.0, (world.parallaxStrength ?? 100) / 100));
    const aspect = this.camera.aspect || 16 / 9;
    const perspRatio = Math.max(0.05, Math.min(2.0, (cam.perspective ?? 100) / 100));
    const fovMul = 0.25 + 0.75 * perspRatio;
    const targetFovRaw = Math.max(10, Math.min(100, cam.fov * fovMul));
    const baseRad = THREE.MathUtils.degToRad(targetFovRaw);
    const origRad = THREE.MathUtils.degToRad(cam.fov);
    const dollyMul =
      Math.abs(perspRatio - 1) > 0.005
        ? Math.tan(origRad / 2) / Math.max(0.05, Math.tan(baseRad / 2))
        : 1;

    const targetZ = cam.targetZ ?? 0;
    const effCamPos = new THREE.Vector3(
      cam.targetX + (cam.x - cam.targetX) * dollyMul * parallaxMul,
      cam.targetY + (cam.y - cam.targetY) * dollyMul * parallaxMul,
      targetZ + (cam.z - targetZ) * dollyMul,
    );

    const effectiveFov =
      aspect < 16 / 9
        ? THREE.MathUtils.radToDeg(
            2 * Math.atan(Math.tan(baseRad / 2) * Math.min(2.15, (16 / 9) / aspect * 0.85)),
          )
        : targetFovRaw;
    this.camera.fov = Math.min(105, effectiveFov);
    this.camera.zoom = Math.max(0.2, Math.min(4.0, (cam.zoom ?? 100) / 100));
    this.camera.position.copy(effCamPos);

    const rollRad = THREE.MathUtils.degToRad(cam.roll ?? 0);
    const upVec = new THREE.Vector3(-Math.sin(rollRad), Math.cos(rollRad), 0).normalize();
    this.camera.up.copy(upVec);

    // Apply Pitch (rotX) & Yaw (rotY) to the look direction vector
    const lookDir = new THREE.Vector3(
      cam.targetX - effCamPos.x,
      cam.targetY - effCamPos.y,
      targetZ - effCamPos.z,
    );
    if (lookDir.lengthSq() < 0.0001) lookDir.set(0, 0, -1);
    const yawRad = THREE.MathUtils.degToRad(cam.rotY ?? 0);
    const pitchRad = THREE.MathUtils.degToRad(cam.rotX ?? 0);
    if (Math.abs(yawRad) > 0.0001) {
      lookDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yawRad);
    }
    if (Math.abs(pitchRad) > 0.0001) {
      const rightAxis = new THREE.Vector3().crossVectors(lookDir, upVec);
      if (rightAxis.lengthSq() > 0.0001) {
        rightAxis.normalize();
        lookDir.applyAxisAngle(rightAxis, pitchRad);
      }
    }
    this.camera.lookAt(effCamPos.x + lookDir.x, effCamPos.y + lookDir.y, effCamPos.z + lookDir.z);
    this.camera.updateProjectionMatrix();

    // Remove deleted layers and audio-only layers (audio has no stage mesh)
    const activeIds = new Set(project.layers.filter((l) => l.type !== 'audio').map((l) => l.id));
    for (const [id, node] of this.nodes.entries()) {
      if (!activeIds.has(id)) {
        this.disposeNode(node);
        this.nodes.delete(id);
      }
    }

    const distortionMap: Record<string, number> = { wave: 0, bulge: 1, ripple: 2, twist: 3 };
    const focusBlurAmount = cam.focusBlur ?? 0;
    const focusTargetDist = cam.focusDistance ?? 10.6;

    // Sync/update active visual layers with hierarchy + track visibility + 2.5D rotation/depth/materials
    project.layers.forEach((layer, index) => {
      if (layer.type === 'audio') return;
      const node = this.ensureNode(layer, time);
      const evaluated = evaluateLayerHierarchy(layer, project.layers, time);
      const trackVisible = isLayerEffectiveVisible(layer, project.tracks);
      const effects = evaluateLayerEffects(layer, time);
      const trans = evaluateLayerTransition(layer, time);
      const t = evaluated.transform;

      let videoActive = true;
      if (layer.type === 'video') {
        videoActive = this.syncVideoNode(node, layer, time);
      }

      const depthNear = world.depthNear ?? -12;
      const depthFar = world.depthFar ?? 12;
      const withinWorldRange = t.z >= Math.min(depthNear, depthFar) - 4 && t.z <= Math.max(depthNear, depthFar) + 4;

      node.mesh.visible =
        evaluated.visibleAtTime &&
        trackVisible &&
        withinWorldRange &&
        videoActive &&
        t.opacity * trans.opacityMultiplier > 0.1;

      const radZ = THREE.MathUtils.degToRad(t.rotation + trans.rotationDeg);
      const radX = THREE.MathUtils.degToRad(evaluated.rotationX);
      const radY = THREE.MathUtils.degToRad(evaluated.rotationY);
      const s = (t.scale / 100) * trans.scaleMultiplier;
      const cos = Math.cos(radZ);
      const sin = Math.sin(radZ);
      const ox = (node.offsetX + trans.offsetX) * s;
      const oy = (node.offsetY + trans.offsetY) * s;
      const worldX = t.x + ox * cos - oy * sin;
      const worldY = t.y + ox * sin + oy * cos;
      node.mesh.position.set(worldX, worldY, t.z);
      node.mesh.rotation.order = 'YXZ';
      node.mesh.rotation.set(radX, radY, radZ);
      node.mesh.scale.set(s, s, 1);

      // Compute depth-of-field blur relative to focusDistance
      const distToCam = Math.hypot(worldX - cam.x, worldY - cam.y, t.z - cam.z);
      const focalDelta = Math.abs(distToCam - focusTargetDist);
      const dofBlurPx =
        focusBlurAmount > 0.5
          ? Math.min(18, Math.max(0, (focalDelta - 0.35) * (focusBlurAmount / 100) * 3.8))
          : 0;

      // Compute motion blur velocity vector (real frame delta or angle fallback)
      let mvX = Math.cos(THREE.MathUtils.degToRad(effects.motionBlurAngle));
      let mvY = Math.sin(THREE.MathUtils.degToRad(effects.motionBlurAngle));
      if (effects.motionBlur > 0.1) {
        const prevT = evaluateLayer(layer, Math.max(0, time - 1 / 30)).transform;
        const dx = (t.x - prevT.x) * 4.5;
        const dy = (t.y - prevT.y) * 4.5;
        const spd = Math.hypot(dx, dy);
        if (spd > 0.04) {
          mvX = Math.max(-2, Math.min(2, dx));
          mvY = Math.max(-2, Math.min(2, dy));
        }
      }

      const u = node.mesh.material.uniforms as LayerShaderUniforms;
      u.uTime.value = time;
      u.uOpacity.value = (t.opacity / 100) * trans.opacityMultiplier;
      u.uTransitionActive.value = trans.active ? 1 : 0;
      u.uTransitionCode.value = trans.shaderCode;
      u.uTransitionProgress.value = trans.progress;
      u.uTransitionDirection.value = trans.directionCode;
      u.uTransitionIntensity.value = trans.intensity;
      u.uTransitionFlash.value = trans.flashBoost;
      u.uTransitionLightLeak.value = trans.lightLeakAmount;

      const mask = layer.mask;
      const maskTypeMap: Record<string, number> = { rect: 0, ellipse: 1, rounded: 2, star: 3 };
      u.uMaskEnabled.value = mask?.enabled ? 1 : 0;
      u.uMaskType.value = mask ? (maskTypeMap[mask.type] ?? 0) : 0;
      u.uMaskPos.value.set(mask?.x ?? 0, mask?.y ?? 0);
      u.uMaskSize.value.set(mask?.width ?? 1, mask?.height ?? 1);
      u.uMaskRot.value = THREE.MathUtils.degToRad(mask?.rotation ?? 0);
      u.uMaskFeather.value = mask?.feather ?? 0;
      u.uMaskExpansion.value = mask?.expansion ?? 0;
      u.uMaskInvert.value = mask?.invert ? 1 : 0;
      u.uMaskOpacity.value = mask?.opacity ?? 100;

      u.uBlur.value = effects.blur + trans.blurAmount;
      u.uDofBlur.value = dofBlurPx;
      u.uMotionBlur.value = (effects.motionBlur ?? 0) / 100;
      u.uMotionVel.value.set(mvX, mvY);
      u.uFilmGrain.value = (effects.filmGrain ?? 0) / 100;
      u.uFilmGrainSize.value = effects.filmGrainSize ?? 1.4;
      u.uChromatic.value = (effects.chromaticAberration ?? 0) / 100;
      u.uChromaticAngle.value = THREE.MathUtils.degToRad(effects.chromaticAngle ?? 0);
      u.uDistortion.value = (effects.distortion ?? 0) / 100;
      u.uDistortionType.value = distortionMap[effects.distortionType] ?? 0;
      u.uDistortionScale.value = effects.distortionScale ?? 8;

      u.uBrightness.value = effects.brightness / 100;
      u.uContrast.value = effects.contrast / 100;
      u.uExposure.value = (effects.exposure ?? 0) / 100;
      u.uSaturate.value = effects.saturate / 100;
      u.uVibrance.value = (effects.vibrance ?? 0) / 100;
      u.uTemperature.value = (effects.temperature ?? 0) / 100;
      u.uTint.value = (effects.tint ?? 0) / 100;
      u.uHueRotate.value = THREE.MathUtils.degToRad(effects.hueRotate);
      const sOff = wheelToRgbOffset(effects.shadowsWheel);
      const mOff = wheelToRgbOffset(effects.midtonesWheel);
      const hOff = wheelToRgbOffset(effects.highlightsWheel);
      u.uShadowsRgb.value.set(sOff[0], sOff[1], sOff[2]);
      u.uShadowsLum.value = effects.shadowsWheel?.lum ?? 0;
      u.uMidtonesRgb.value.set(mOff[0], mOff[1], mOff[2]);
      u.uMidtonesLum.value = effects.midtonesWheel?.lum ?? 0;
      u.uHighlightsRgb.value.set(hOff[0], hOff[1], hOff[2]);
      u.uHighlightsLum.value = effects.highlightsWheel?.lum ?? 0;
      u.uGrayscale.value = effects.grayscale / 100;
      u.uSepia.value = effects.sepia / 100;
      u.uInvert.value = effects.invert / 100;
      u.uGlow.value = effects.glow / 100;
      u.uGlowColor.value.set(effects.glowColor || '#23E2B8');
      u.uVignette.value = effects.vignette / 100;

      u.uLightActive.value = lightActive ? 1 : 0;
      u.uAmbientColor.value.set(lighting.ambientColor || '#D9ECFF');
      u.uAmbientIntensity.value = lighting.ambientIntensity;
      u.uKeyColor.value.set(lighting.keyColor || '#FFF1DC');
      u.uKeyIntensity.value = lighting.keyIntensity;
      u.uKeyDir.value.copy(keyDirVec);
      u.uRimColor.value.set(lighting.rimColor || '#23E2B8');
      u.uRimIntensity.value = lighting.rimIntensity;
      u.uRimDir.value.copy(rimDirVec);
      u.uSpotEnabled.value = lighting.spotlightEnabled ? 1 : 0;
      u.uSpotColor.value.set(lighting.spotlightColor || '#FFFFFF');
      u.uSpotIntensity.value = lighting.spotlightIntensity;
      u.uSpotPos.value.set(lighting.spotlightX, lighting.spotlightY);
      u.uSpotRadius.value = lighting.spotlightRadius;
      u.uSpotSoftness.value = (lighting.spotlightSoftness ?? 65) / 100;

      const depthCfg = layer.depth25D;
      const matCfg = layer.material;
      u.uDepthEnabled.value = depthCfg?.enabled && depthCfg.mode === 'depthMap' ? 1 : 0;
      u.uDepthIntensity.value = (depthCfg?.depthIntensity ?? 45) / 100;
      u.uDepthBias.value = depthCfg?.displacementBias ?? 0;
      u.uMatLightingResponse.value = (matCfg?.lightingResponse ?? 100) / 100;
      u.uMatRoughness.value = (matCfg?.roughness ?? 55) / 100;
      u.uMatSpecular.value = (matCfg?.specular ?? 18) / 100;
      u.uWorldFog.value = (world.depthFog ?? 0) / 100;
      u.uWorldFogColor.value.set(world.depthFogColor || '#090D16');
      u.uWorldDepthNear.value = depthNear;
      u.uWorldDepthFar.value = depthFar;

      applyBlendMode(node.mesh.material, layer.blendMode);

      // Sync cast shadow plane behind layer driven by Shadow Angle/Distance/Size or Key Light direction
      const showShadow =
        node.mesh.visible &&
        (matCfg?.shadowCast ?? true) &&
        lighting.shadowEnabled &&
        lighting.shadowIntensity > 0.5;
      node.shadowMesh.visible = showShadow;
      if (showShadow) {
        const { offsetX, offsetY, scaleMul } = computeShadowOffset(
          lighting,
          keyDirVec.x,
          keyDirVec.y,
          t.z,
        );
        node.shadowMesh.position.set(
          worldX + offsetX,
          worldY + offsetY,
          t.z - 0.05,
        );
        node.shadowMesh.rotation.order = 'YXZ';
        node.shadowMesh.rotation.set(radX, radY, radZ);
        node.shadowMesh.scale.set(s * scaleMul, s * scaleMul, 1);

        const su = node.shadowMesh.material.uniforms as ShadowShaderUniforms;
        su.uOpacity.value = u.uOpacity.value;
        su.uShadowColor.value.set(lighting.shadowColor || '#000000');
        su.uShadowOpacity.value = Math.min(0.95, (lighting.shadowIntensity / 100) * 0.85);
        su.uShadowBlur.value = (lighting.shadowBlur ?? 35) / 100;
        su.uTransitionActive.value = u.uTransitionActive.value;
        su.uTransitionCode.value = u.uTransitionCode.value;
        su.uTransitionProgress.value = u.uTransitionProgress.value;
        su.uTransitionDirection.value = u.uTransitionDirection.value;
        su.uMaskEnabled.value = u.uMaskEnabled.value;
        su.uMaskType.value = u.uMaskType.value;
        su.uMaskPos.value.copy(u.uMaskPos.value);
        su.uMaskSize.value.copy(u.uMaskSize.value);
        su.uMaskRot.value = u.uMaskRot.value;
        su.uMaskFeather.value = u.uMaskFeather.value;
        su.uMaskExpansion.value = u.uMaskExpansion.value;
        su.uMaskInvert.value = u.uMaskInvert.value;
        su.uMaskOpacity.value = u.uMaskOpacity.value;
      }

      node.shadowMesh.renderOrder = index * 3;
      node.mesh.renderOrder = index * 3 + 1;
      node.outline.renderOrder = index * 3 + 2;
      node.outline.visible =
        !this.exportMode &&
        this.showWebglSelectionOutline &&
        layer.id === this.selectedLayerId &&
        node.mesh.visible;
    });
  }

  public async preloadAssets(project: Project): Promise<void> {
    const loads: Promise<void>[] = [];
    const bgSrcSet = new Set<string>();
    if (project.background.type === 'image' && project.background.imageSrc) {
      bgSrcSet.add(project.background.imageSrc);
    }
    for (const sc of project.scenes ?? []) {
      if (sc.backgroundOverride?.type === 'image' && sc.backgroundOverride.imageSrc) {
        bgSrcSet.add(sc.backgroundOverride.imageSrc);
      }
    }
    for (const sh of project.shots ?? []) {
      if (sh.backgroundOverride?.type === 'image' && sh.backgroundOverride.imageSrc) {
        bgSrcSet.add(sh.backgroundOverride.imageSrc);
      }
    }
    for (const bgSrc of bgSrcSet) {
      loads.push(
        loadImageElement(bgSrc)
          .then((img) => {
            if (!this.disposed) {
              this.bgImageCache.set(bgSrc, img);
              this.bgSignature = '';
            }
          })
          .catch(() => {
            // Keep fallback color if background image fails to decode
          }),
      );
    }
    for (const layer of project.layers) {
      if (layer.type === 'image' && layer.content.src) {
        loads.push(
          loadImageElement(layer.content.src)
            .then((img) => {
              const node = this.nodes.get(layer.id);
              if (node && !this.disposed) {
                const rebuilt = buildImageLayerTexture(layer, img, this.maxAnisotropy);
                this.applyTextureToNode(node, rebuilt);
              }
            })
            .catch(() => {
              // Keep graceful fallback texture if image cannot decode
            }),
        );
      } else if (layer.type === 'video' && layer.content.src) {
        const entry = this.getOrCreateVideoEntry(layer);
        if (!entry.ready && !entry.failed) {
          loads.push(
            new Promise<void>((resolve) => {
              const done = () => resolve();
              entry.el.addEventListener('loadeddata', done, { once: true });
              entry.el.addEventListener('error', done, { once: true });
              window.setTimeout(done, 2500);
            }),
          );
        }
      }
    }
    await Promise.all(loads);
  }

  public async seekVideosForTime(project: Project, time: number): Promise<void> {
    const seeks: Promise<void>[] = [];
    for (const layer of project.layers) {
      if (layer.type !== 'video' || !layer.content.src) continue;
      const sample = resolveVideoSampleTime(layer, time);
      if (!sample.active) continue;
      const entry = this.getOrCreateVideoEntry(layer);
      if (entry.failed || !entry.ready) continue;
      const target = Math.max(
        0,
        Math.min(entry.el.duration || layer.content.sourceDuration, sample.sourceTime),
      );
      if (Math.abs(entry.el.currentTime - target) > 0.03) {
        seeks.push(
          new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              const node = this.nodes.get(layer.id);
              if (node?.videoCanvas && node.videoCtx) {
                paintVideoFrameToCanvas(node.videoCtx, node.videoCanvas, layer, entry.el);
                node.baseTexture.needsUpdate = true;
                entry.lastPaintedTime = entry.el.currentTime;
              }
              resolve();
            };
            entry.el.addEventListener('seeked', finish, { once: true });
            window.setTimeout(finish, 400);
            try {
              entry.el.currentTime = target;
            } catch {
              finish();
            }
          }),
        );
      }
    }
    if (seeks.length > 0) await Promise.all(seeks);
  }

  public renderImmediate(project: Project, time: number, override?: SceneRenderOverride): void {
    this.syncScene(project, time, override);
    this.renderer.render(this.scene, this.camera);
  }

  public requestRender(): void {
    if (this.disposed || this.exportMode) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      if (this.latestProject) {
        this.syncScene(this.latestProject, this.latestTime);
      }
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.frameId = window.setTimeout(cb, 32);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const deadline = performance.now() + 64;
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && performance.now() < deadline) {
          this.frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 16);
        }
      };
      this.frameId = window.setTimeout(poll, 8);
    } catch {
      this.frameId = window.setTimeout(cb, 32);
    }
  }

  private collectHitCandidates(
    clientX: number,
    clientY: number,
    project: Project,
  ): LayerHitCandidate[] {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return [];
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_ndc, this.camera);
    const meshes: THREE.Mesh[] = [];
    const layerById = new Map<string, Layer>();
    for (const layer of project.layers) {
      if (!layer.visible) continue;
      const node = this.nodes.get(layer.id);
      if (!node || !node.mesh.visible) continue;
      const uOpacity = (node.mesh.material.uniforms as LayerShaderUniforms).uOpacity.value;
      if (uOpacity <= 0.01) continue;
      meshes.push(node.mesh);
      layerById.set(layer.id, layer);
    }
    if (meshes.length === 0) return [];

    const hits = this.raycaster.intersectObjects(meshes, false);
    const candidates: LayerHitCandidate[] = [];
    for (const hit of hits) {
      const layerId = hit.object.userData.layerId as string | undefined;
      if (!layerId) continue;
      const node = this.nodes.get(layerId);
      const layer = layerById.get(layerId);
      if (!node || !layer) continue;
      candidates.push({
        layerId,
        z: hit.object.position.z,
        renderOrder: hit.object.renderOrder,
        uvX: hit.uv?.x ?? 0.5,
        uvY: hit.uv?.y ?? 0.5,
        worldWidth: node.worldWidth,
        worldHeight: node.worldHeight,
        contentWidth: node.contentWidth,
        contentHeight: node.contentHeight,
        layerType: layer.type,
        mask: layer.mask,
      });
    }
    return candidates;
  }

  private getHitScratchContext(width: number, height: number): CanvasRenderingContext2D | null {
    if (typeof document === 'undefined') return null;
    if (!this.hitScratchCanvas) {
      this.hitScratchCanvas = document.createElement('canvas');
      this.hitScratchCanvas.width = Math.max(32, width);
      this.hitScratchCanvas.height = Math.max(32, height);
      this.hitScratchCtx = this.hitScratchCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!this.hitScratchCtx) return null;
    if (this.hitScratchCanvas.width < width || this.hitScratchCanvas.height < height) {
      this.hitScratchCanvas.width = Math.max(this.hitScratchCanvas.width, width);
      this.hitScratchCanvas.height = Math.max(this.hitScratchCanvas.height, height);
    }
    return this.hitScratchCtx;
  }

  private isCandidatePixelOpaque(candidate: LayerHitCandidate): boolean | null {
    const node = this.nodes.get(candidate.layerId);
    if (!node) return null;
    const canvas = node.baseTexture.image as HTMLCanvasElement | undefined;
    if (!canvas || typeof canvas.getContext !== 'function' || canvas.width <= 0 || canvas.height <= 0) {
      return null;
    }

    const { px, py } = uvToCanvasPixel(candidate.uvX, candidate.uvY, canvas.width, canvas.height);
    const rad = candidate.layerType === 'text' || candidate.layerType === 'stickman' ? 12 : 4;
    const x0 = Math.max(0, px - rad);
    const y0 = Math.max(0, py - rad);
    const x1 = Math.min(canvas.width - 1, px + rad);
    const y1 = Math.min(canvas.height - 1, py + rad);
    const sw = Math.max(1, x1 - x0 + 1);
    const sh = Math.max(1, y1 - y0 + 1);

    const scratchCtx = this.getHitScratchContext(sw, sh);
    if (!scratchCtx) return null;

    try {
      scratchCtx.clearRect(0, 0, sw, sh);
      scratchCtx.drawImage(canvas, x0, y0, sw, sh, 0, 0, sw, sh);
      const data = scratchCtx.getImageData(0, 0, sw, sh).data;
      return hasOpaquePixelNear(
        (sx, sy) => {
          const lx = sx - x0;
          const ly = sy - y0;
          if (lx < 0 || ly < 0 || lx >= sw || ly >= sh) return 0;
          return data[(ly * sw + lx) * 4 + 3] ?? 0;
        },
        px,
        py,
        canvas.width,
        canvas.height,
        rad,
        10,
      );
    } catch {
      return null;
    }
  }

  public pickLayer(clientX: number, clientY: number, project: Project): string | null {
    const candidates = this.collectHitCandidates(clientX, clientY, project);
    return pickTopmostLayerId(candidates, (c) => this.isCandidatePixelOpaque(c));
  }

  public pickLayerAbove(
    clientX: number,
    clientY: number,
    project: Project,
    baseLayerId: string,
  ): string | null {
    const baseNode = this.nodes.get(baseLayerId);
    if (!baseNode) return this.pickLayer(clientX, clientY, project);
    const candidates = this.collectHitCandidates(clientX, clientY, project);
    if (candidates.length === 0) return null;

    const baseZ = baseNode.mesh.position.z;
    const baseOrder = baseNode.mesh.renderOrder;
    const above = candidates.filter((c) => {
      if (c.layerId === baseLayerId) return false;
      if (c.renderOrder !== baseOrder) return c.renderOrder > baseOrder;
      return c.z > baseZ + 0.01;
    });
    if (above.length === 0) return null;

    const sorted = sortLayerHitsTopmost(above);
    for (const c of sorted) {
      if (isCandidateVisiblyHit(c, (cand) => this.isCandidatePixelOpaque(cand))) {
        return c.layerId;
      }
    }
    return null;
  }

  public projectClientToZPlane(clientX: number, clientY: number, zDepth: number): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_ndc, this.camera);
    _point.set(0, 0, zDepth);
    _plane.setFromNormalAndCoplanarPoint(_normal, _point);
    const intersected = this.raycaster.ray.intersectPlane(_plane, _hit);
    if (!intersected) return null;
    return { x: intersected.x, y: intersected.y };
  }

  public projectWorldToViewport(
    wx: number,
    wy: number,
    wz: number,
    viewportWidth: number,
    viewportHeight: number,
  ): { x: number; y: number } {
    this.camera.updateMatrixWorld();
    _hit.set(wx, wy, wz).project(this.camera);
    return {
      x: ((_hit.x + 1) / 2) * viewportWidth,
      y: ((-_hit.y + 1) / 2) * viewportHeight,
    };
  }

  public getLayerScreenGeometry(
    layerId: string,
    viewportWidth: number,
    viewportHeight: number,
  ): LayerScreenGeometry | null {
    const node = this.nodes.get(layerId);
    if (!node || !node.mesh.visible || viewportWidth <= 0 || viewportHeight <= 0) {
      return null;
    }

    this.camera.updateMatrixWorld();
    node.mesh.updateMatrixWorld(true);

    const hw = Math.max(0.05, node.contentWidth / 2);
    const hh = Math.max(0.05, node.contentHeight / 2);

    const projectLocal = (lx: number, ly: number): ScreenPoint => {
      _hit.set(lx, ly, 0).applyMatrix4(node.mesh.matrixWorld).project(this.camera);
      return {
        x: ((_hit.x + 1) / 2) * viewportWidth,
        y: ((-_hit.y + 1) / 2) * viewportHeight,
      };
    };

    const nw = projectLocal(-hw, hh);
    const ne = projectLocal(hw, hh);
    const se = projectLocal(hw, -hh);
    const sw = projectLocal(-hw, -hh);
    const n = projectLocal(0, hh);
    const e = projectLocal(hw, 0);
    const s = projectLocal(0, -hh);
    const w = projectLocal(-hw, 0);
    const center = projectLocal(0, 0);

    const widthPx = Math.hypot(ne.x - nw.x, ne.y - nw.y);
    const heightPx = Math.hypot(sw.x - nw.x, sw.y - nw.y);
    const rotationDeg = Math.atan2(ne.y - nw.y, ne.x - nw.x) * (180 / Math.PI);

    return {
      visible: true,
      center,
      corners: { nw, ne, se, sw },
      edges: { n, e, s, w },
      widthPx,
      heightPx,
      rotationDeg,
      zDepth: node.mesh.position.z,
      contentWidth: node.contentWidth,
      contentHeight: node.contentHeight,
      offsetX: node.offsetX,
      offsetY: node.offsetY,
    };
  }

  private ensureNode(layer: Layer, time = 0): LayerNode {
    const sig = this.getSignature(layer, time);
    const existing = this.nodes.get(layer.id);

    if (existing) {
      if (existing.signature !== sig) {
        const built = this.buildTextureForLayer(layer, time);
        this.applyTextureToNode(existing, built);
        if (layer.type === 'image') {
          this.scheduleImageDecode(layer);
        }
      }
      return existing;
    }

    const built = this.buildTextureForLayer(layer, time);
    const segs = layer.type === 'image' ? 28 : 8;
    const geo = new THREE.PlaneGeometry(built.worldWidth, built.worldHeight, segs, segs);
    const mat = buildLayerShaderMaterial(built.texture);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.layerId = layer.id;

    const shadowMat = buildShadowShaderMaterial(built.texture);
    const shadowMesh = new THREE.Mesh(geo, shadowMat);
    shadowMesh.visible = false;

    const edgeSource = new THREE.PlaneGeometry(built.contentWidth, built.contentHeight);
    const edgeGeo = new THREE.EdgesGeometry(edgeSource);
    edgeSource.dispose();
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0x23e2b8,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    const outline = new THREE.LineSegments(edgeGeo, edgeMat);
    outline.visible = false;
    mesh.add(outline);

    this.scene.add(shadowMesh);
    this.scene.add(mesh);

    const videoBuilt = built as {
      canvas?: HTMLCanvasElement;
      ctx?: CanvasRenderingContext2D;
    };
    const node: LayerNode = {
      id: layer.id,
      mesh,
      shadowMesh,
      outline,
      signature: built.signature,
      worldWidth: built.worldWidth,
      worldHeight: built.worldHeight,
      contentWidth: built.contentWidth,
      contentHeight: built.contentHeight,
      offsetX: built.offsetX ?? 0,
      offsetY: built.offsetY ?? 0,
      baseTexture: built.texture,
      videoCanvas: videoBuilt.canvas,
      videoCtx: videoBuilt.ctx,
    };

    this.nodes.set(layer.id, node);

    if (layer.type === 'image') {
      this.scheduleImageDecode(layer);
    } else if (layer.type === 'video') {
      this.getOrCreateVideoEntry(layer);
    }

    return node;
  }

  private getSignature(layer: Layer, time = 0): string {
    if (layer.type === 'text') return getTextSignature(layer, time);
    if (layer.type === 'shape') return getShapeSignature(layer);
    if (layer.type === 'stickman') return getStickmanSignature(layer, time);
    if (layer.type === 'video') return getVideoSignature(layer);
    if (layer.type === 'composition') return getCompositionSignature(layer);
    if (layer.type === 'image') return getImageSignature(layer);
    return layer.id;
  }

  private buildTextureForLayer(layer: Layer, time = 0) {
    if (layer.type === 'text') {
      return buildTextLayerTexture(layer as TextLayer, this.maxAnisotropy, time);
    }
    if (layer.type === 'shape') {
      return buildShapeLayerTexture(layer as ShapeLayer, this.maxAnisotropy);
    }
    if (layer.type === 'stickman') {
      return buildStickmanLayerTexture(layer as StickmanLayer, this.maxAnisotropy, time);
    }
    if (layer.type === 'composition') {
      return buildCompositionLayerTexture(layer as CompositionLayer, this.maxAnisotropy);
    }
    if (layer.type === 'video') {
      const entry = this.videoCache.get(layer.id);
      return buildVideoLayerTexture(
        layer as VideoLayer,
        entry && entry.src === layer.content.src ? entry.el : null,
        this.maxAnisotropy,
      );
    }
    return buildImageLayerTexture(layer as ImageLayer, null, this.maxAnisotropy);
  }

  private getOrCreateVideoEntry(layer: VideoLayer): VideoCacheEntry {
    const existing = this.videoCache.get(layer.id);
    if (existing && existing.src === layer.content.src) {
      return existing;
    }
    if (existing) {
      existing.el.pause();
      existing.el.removeAttribute('src');
      existing.el.load();
      this.videoCache.delete(layer.id);
    }

    const el = document.createElement('video');
    el.muted = true;
    el.playsInline = true;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.src = layer.content.src;

    const entry: VideoCacheEntry = {
      el,
      src: layer.content.src,
      ready: false,
      failed: false,
      lastTargetTime: -1,
      lastPaintedTime: -1,
      seekPending: false,
    };

    const repaint = () => {
      if (this.disposed) return;
      const node = this.nodes.get(layer.id);
      const currentLayer = this.latestProject?.layers.find(
        (l): l is VideoLayer => l.id === layer.id && l.type === 'video',
      );
      if (!node || !node.videoCanvas || !node.videoCtx || !currentLayer) return;
      paintVideoFrameToCanvas(node.videoCtx, node.videoCanvas, currentLayer, entry.el);
      node.baseTexture.needsUpdate = true;
      entry.lastPaintedTime = entry.el.currentTime;
      this.onAssetReady?.();
      this.requestRender();
    };

    el.addEventListener('loadeddata', () => {
      entry.ready = true;
      entry.failed = false;
      repaint();
    });
    el.addEventListener('seeked', () => {
      entry.seekPending = false;
      repaint();
    });
    el.addEventListener('error', () => {
      entry.failed = true;
      const node = this.nodes.get(layer.id);
      const currentLayer = this.latestProject?.layers.find(
        (l): l is VideoLayer => l.id === layer.id && l.type === 'video',
      );
      if (node && node.videoCanvas && node.videoCtx && currentLayer) {
        paintVideoFrameToCanvas(
          node.videoCtx,
          node.videoCanvas,
          currentLayer,
          null,
          'Re-import video file',
        );
        node.baseTexture.needsUpdate = true;
        this.requestRender();
      }
    });

    this.videoCache.set(layer.id, entry);
    return entry;
  }

  private syncVideoNode(node: LayerNode, layer: VideoLayer, compTime: number): boolean {
    const sample = resolveVideoSampleTime(layer, compTime);
    if (!sample.active) return false;
    if (!layer.content.src) return true;

    const entry = this.getOrCreateVideoEntry(layer);
    if (entry.failed) return true;

    const targetTime = Math.max(0, Math.min(entry.el.duration || layer.content.sourceDuration, sample.sourceTime));
    entry.lastTargetTime = targetTime;

    if (entry.ready && node.videoCanvas && node.videoCtx) {
      const diff = Math.abs(entry.el.currentTime - targetTime);
      if (diff > 0.045 && !entry.seekPending) {
        try {
          entry.seekPending = true;
          entry.el.currentTime = targetTime;
        } catch {
          entry.seekPending = false;
        }
      } else if (Math.abs(entry.lastPaintedTime - entry.el.currentTime) > 0.01) {
        paintVideoFrameToCanvas(node.videoCtx, node.videoCanvas, layer, entry.el);
        node.baseTexture.needsUpdate = true;
        entry.lastPaintedTime = entry.el.currentTime;
      }
    }

    return true;
  }

  private scheduleImageDecode(layer: ImageLayer): void {
    const src = layer.content.src;
    if (!src) return;
    const expectedSig = getImageSignature(layer);
    loadImageElement(src)
      .then((img) => {
        if (this.disposed) return;
        const node = this.nodes.get(layer.id);
        if (!node || node.signature !== expectedSig) return;
        const built = buildImageLayerTexture(layer, img, this.maxAnisotropy);
        this.applyTextureToNode(node, built);
        this.onAssetReady?.();
        this.requestRender();
      })
      .catch(() => {
        // Fallback surface stays visible
      });
  }

  private applyTextureToNode(
    node: LayerNode,
    built: {
      texture: THREE.CanvasTexture;
      worldWidth: number;
      worldHeight: number;
      contentWidth: number;
      contentHeight: number;
      offsetX?: number;
      offsetY?: number;
      signature: string;
      canvas?: HTMLCanvasElement;
      ctx?: CanvasRenderingContext2D;
    },
  ): void {
    const prevTexture = node.baseTexture;
    const prevGeo = node.mesh.geometry;
    const prevEdge = node.outline.geometry;

    const segs = built.worldWidth >= 1 ? 24 : 8;
    const newGeo = new THREE.PlaneGeometry(built.worldWidth, built.worldHeight, segs, segs);
    const edgeSource = new THREE.PlaneGeometry(built.contentWidth, built.contentHeight);
    node.mesh.geometry = newGeo;
    node.shadowMesh.geometry = newGeo;
    node.outline.geometry = new THREE.EdgesGeometry(edgeSource);
    edgeSource.dispose();
    const u = node.mesh.material.uniforms as LayerShaderUniforms;
    u.uMap.value = built.texture;
    const img = built.texture.image as HTMLCanvasElement | undefined;
    u.uTexSize.value.set(img?.width || 512, img?.height || 512);
    node.mesh.material.needsUpdate = true;

    const su = node.shadowMesh.material.uniforms as ShadowShaderUniforms;
    su.uMap.value = built.texture;
    su.uTexSize.value.set(img?.width || 512, img?.height || 512);

    node.baseTexture = built.texture;
    node.worldWidth = built.worldWidth;
    node.worldHeight = built.worldHeight;
    node.contentWidth = built.contentWidth;
    node.contentHeight = built.contentHeight;
    node.offsetX = built.offsetX ?? 0;
    node.offsetY = built.offsetY ?? 0;
    node.signature = built.signature;
    if (built.canvas && built.ctx) {
      node.videoCanvas = built.canvas;
      node.videoCtx = built.ctx;
    }

    prevTexture.dispose();
    prevGeo.dispose();
    prevEdge.dispose();
  }

  private disposeNode(node: LayerNode): void {
    this.scene.remove(node.shadowMesh);
    this.scene.remove(node.mesh);
    node.mesh.geometry.dispose();
    node.mesh.material.dispose();
    node.shadowMesh.material.dispose();
    node.outline.geometry.dispose();
    node.outline.material.dispose();
    node.baseTexture.dispose();
    const vid = this.videoCache.get(node.id);
    if (vid) {
      vid.el.pause();
      vid.el.removeAttribute('src');
      vid.el.load();
      this.videoCache.delete(node.id);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    for (const node of this.nodes.values()) {
      this.disposeNode(node);
    }
    this.nodes.clear();
    for (const vid of this.videoCache.values()) {
      vid.el.pause();
      vid.el.removeAttribute('src');
      vid.el.load();
    }
    this.videoCache.clear();

    this.bgMesh.geometry.dispose();
    this.bgMesh.material.map?.dispose();
    this.bgMesh.material.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
