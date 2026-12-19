import * as THREE from 'three';
import { RealAssetBundle } from './assets';
import { WaveCascade } from './sea/oceanSystem';
import { buildFoamNoiseTexture } from './sea/spectrum';

export type LightingPreset = 'golden' | 'noon' | 'dusk' | 'night';

export interface PresetConfig {
  sunAzimuth: number;
  sunElevation: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  sunGlowColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  waterDeep: THREE.Color;
  waterShallow: THREE.Color;
  waterSunIntensity: number;
  villaEmissive: number;
  headlightStrength: number;
  exposure: number;
  envIntensity: number;
  nightFactor: number;
  sunsetFactor: number;
  daylightFactor: number;
}

interface Keyframe {
  t: number;
  sunElev: number;
  sunAz: number;
  sunCol: [number, number, number];
  sunInt: number;
  hemiSky: [number, number, number];
  hemiGround: [number, number, number];
  hemiInt: number;
  skyZenith: [number, number, number];
  skyMid: [number, number, number];
  skyHorizon: [number, number, number];
  sunGlow: [number, number, number];
  fogCol: [number, number, number];
  fogDens: number;
  waterDeep: [number, number, number];
  waterShallow: [number, number, number];
  waterSunInt: number;
  villaEm: number;
  headlight: number;
  exposure: number;
  envInt: number;
  night: number;
  sunset: number;
  daylight: number;
}

// Smooth 24h coastal light cycle:
// 0.00 = Brilliant Summer Midday
// 0.34 = Warm Amalfi Golden Afternoon
// 0.58 = Dramatic Blazing Molten-Gold & Crimson-Violet Mediterranean Sunset!
// 0.74 = Deep Velvet Dusk / Blue Hour
// 1.00 = TRUE PITCH-DARK STARRY MOONLIT ITALIAN MIDNIGHT!
const TIME_KEYFRAMES: Keyframe[] = [
  {
    t: 0.0, // Brilliant Italian Summer Midday
    sunElev: 0.86,
    sunAz: 0.76,
    sunCol: [1.0, 0.97, 0.92],
    sunInt: 3.1,
    hemiSky: [0.38, 0.70, 1.0],
    hemiGround: [0.32, 0.31, 0.26],
    hemiInt: 0.52,
    skyZenith: [0.035, 0.22, 0.68],
    skyMid: [0.15, 0.46, 0.86],
    skyHorizon: [0.56, 0.78, 0.94],
    sunGlow: [1.0, 0.96, 0.86],
    fogCol: [0.52, 0.74, 0.90],
    fogDens: 0.00017,
    waterDeep: [0.010, 0.088, 0.175],
    waterShallow: [0.025, 0.32, 0.36],
    waterSunInt: 2.6,
    villaEm: 0.04,
    headlight: 0.08,
    exposure: 0.98,
    envInt: 0.68,
    night: 0.0,
    sunset: 0.0,
    daylight: 1.0,
  },
  {
    t: 0.34, // Iconic Warm Amalfi Golden Hour
    sunElev: 0.28,
    sunAz: 0.68,
    sunCol: [1.0, 0.78, 0.48],
    sunInt: 2.65,
    hemiSky: [0.36, 0.52, 0.82],
    hemiGround: [0.28, 0.23, 0.19],
    hemiInt: 0.40,
    skyZenith: [0.055, 0.18, 0.50],
    skyMid: [0.24, 0.36, 0.64],
    skyHorizon: [0.96, 0.64, 0.36],
    sunGlow: [1.0, 0.70, 0.34],
    fogCol: [0.74, 0.58, 0.48],
    fogDens: 0.00021,
    waterDeep: [0.010, 0.072, 0.145],
    waterShallow: [0.024, 0.26, 0.30],
    waterSunInt: 3.1,
    villaEm: 1.1,
    headlight: 0.35,
    exposure: 0.98,
    envInt: 0.56,
    night: 0.0,
    sunset: 0.38,
    daylight: 0.72,
  },
  {
    t: 0.58, // BREATHTAKING BLAZING GOLDEN-CRIMSON MEDITERRANEAN SUNSET!
    sunElev: 0.068,
    sunAz: 0.62,
    sunCol: [1.0, 0.40, 0.12],
    sunInt: 2.35,
    hemiSky: [0.30, 0.14, 0.30],
    hemiGround: [0.14, 0.08, 0.09],
    hemiInt: 0.25,
    skyZenith: [0.022, 0.032, 0.15],
    skyMid: [0.34, 0.09, 0.20],
    skyHorizon: [0.92, 0.26, 0.06],
    sunGlow: [1.0, 0.34, 0.08],
    fogCol: [0.42, 0.14, 0.13],
    fogDens: 0.00024,
    waterDeep: [0.008, 0.028, 0.068],
    waterShallow: [0.045, 0.11, 0.14],
    waterSunInt: 3.8,
    villaEm: 4.5,
    headlight: 1.9,
    exposure: 0.96,
    envInt: 0.32,
    night: 0.12,
    sunset: 1.0,
    daylight: 0.08,
  },
  {
    t: 0.76, // Deep Indigo Twilight — First Stars & Rising Moon
    sunElev: -0.09,
    sunAz: 0.54,
    sunCol: [0.40, 0.54, 0.88],
    sunInt: 0.36,
    hemiSky: [0.045, 0.075, 0.18],
    hemiGround: [0.022, 0.024, 0.042],
    hemiInt: 0.14,
    skyZenith: [0.003, 0.007, 0.030],
    skyMid: [0.018, 0.028, 0.080],
    skyHorizon: [0.10, 0.065, 0.11],
    sunGlow: [0.68, 0.34, 0.22],
    fogCol: [0.026, 0.028, 0.062],
    fogDens: 0.00030,
    waterDeep: [0.005, 0.018, 0.042],
    waterShallow: [0.012, 0.055, 0.088],
    waterSunInt: 1.9,
    villaEm: 6.5,
    headlight: 3.6,
    exposure: 0.94,
    envInt: 0.10,
    night: 0.74,
    sunset: 0.26,
    daylight: 0.0,
  },
  {
    t: 1.0, // TRUE PITCH-DARK VELVET STARRY MOONLIT ITALIAN NIGHT!
    sunElev: -0.32,
    sunAz: 0.45,
    sunCol: [0.55, 0.74, 1.0],
    sunInt: 0.15,
    hemiSky: [0.014, 0.028, 0.065],
    hemiGround: [0.005, 0.007, 0.012],
    hemiInt: 0.06,
    skyZenith: [0.0003, 0.0007, 0.0032],
    skyMid: [0.0014, 0.0034, 0.012],
    skyHorizon: [0.0045, 0.0095, 0.024],
    sunGlow: [0.72, 0.84, 1.0],
    fogCol: [0.0035, 0.0075, 0.018],
    fogDens: 0.00034,
    waterDeep: [0.003, 0.012, 0.028],
    waterShallow: [0.007, 0.042, 0.064],
    waterSunInt: 2.8,
    villaEm: 9.0,
    headlight: 5.5,
    exposure: 0.88,
    envInt: 0.032,
    night: 1.0,
    sunset: 0.0,
    daylight: 0.0,
  },
];

function lerpRGB(out: THREE.Color, a: [number, number, number], b: [number, number, number], k: number): void {
  out.setRGB(
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k
  );
}

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uSunGlow;
  uniform float uNight;
  uniform float uSunset;

  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbmClouds(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, 0.0, 1.0);

    // Rich 3-band atmospheric Rayleigh sky gradient
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
    col = mix(col, uZenith, smoothstep(0.18, 0.82, h));

    // Dramatic Mediterranean Sunset / Golden Hour Mie Glow + Blazing Solar Disk!
    float sunDayVis = 1.0 - smoothstep(0.35, 0.76, uNight);
    vec3 sDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sDir), 0.0);
    float azAlign = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(sDir.x, 0.0, sDir.z))), 0.0);

    // Wide blazing coral-gold sunset horizon bloom sweeping across the Tyrrhenian Sea!
    float sunsetRibbon = exp(-h * 8.5) * (0.20 + 0.80 * pow(azAlign, 2.2)) * uSunset;
    col += vec3(0.95, 0.24, 0.04) * sunsetRibbon * 0.65;
    // Rich rose-crimson-violet sunset alpenglow arch
    col += vec3(0.46, 0.08, 0.22) * exp(-abs(h - 0.14) * 9.0) * (0.35 + 0.65 * pow(azAlign, 1.4)) * uSunset * 0.78;

    float sunHalo = pow(sunDot, 9.0) * (0.28 + 0.38 * uSunset) + pow(sunDot, 90.0) * (0.55 + 0.80 * uSunset);
    float sunSize = mix(0.9991, 0.9985, uSunset); // Glowing golden setting sun orb dipping toward the sea!
    float sunDisc = smoothstep(sunSize, sunSize + 0.00042, dot(dir, sDir)) * mix(5.5, 8.5, uSunset);
    vec3 sunCoreCol = mix(uSunGlow, vec3(1.0, 0.72, 0.26), uSunset);
    col += (uSunGlow * sunHalo + sunCoreCol * sunDisc) * sunDayVis;

    // Dramatic Sculpted Mediterranean Clouds (Backlit Fiery Gold-Crimson at Sunset, Deep Indigo Silks at Night!)
    if (dir.y > 0.008) {
      vec2 cloudUv = dir.xz / (dir.y + 0.20) * 1.32 + vec2(uTime * 0.0045, -uTime * 0.0022);
      float cBase = fbmClouds(cloudUv);
      float cBelly = fbmClouds(cloudUv * 1.75 + vec2(3.1, -1.8));
      float cMask = smoothstep(0.38 - 0.08 * uSunset, 0.78, cBase) * smoothstep(0.008, 0.10, dir.y) * (1.0 - smoothstep(0.65, 0.96, dir.y));

      vec3 dayCloud = mix(vec3(0.54, 0.62, 0.74), vec3(0.98, 0.97, 0.95), 1.0 - 0.58 * cBelly);
      vec3 sunsetLit = mix(vec3(0.98, 0.28, 0.08), vec3(1.35, 0.66, 0.20), pow(sunDot, 2.2));
      vec3 sunsetDark = vec3(0.11, 0.04, 0.13);
      vec3 sunsetCloud = mix(sunsetDark, sunsetLit, clamp((1.0 - 0.72 * cBelly) * (0.34 + 0.92 * pow(sunDot, 1.6)), 0.0, 1.0));
      vec3 nightCloud = vec3(0.012, 0.020, 0.042) * (1.0 - 0.45 * cBelly);

      vec3 cloudCol = mix(dayCloud, sunsetCloud, uSunset);
      cloudCol = mix(cloudCol, nightCloud, smoothstep(0.20, 0.88, uNight));
      col = mix(col, cloudCol, cMask * mix(0.46 + 0.34 * uSunset, 0.28, uNight));
    }

    // TRUE PITCH-DARK STARRY VELVET NIGHT: Crisp Milky Way + Twinkling Stars + Luminous Full Moon!
    if (uNight > 0.05 && dir.y > -0.02) {
      float nightVis = smoothstep(0.05, 0.72, uNight);
      float upFade = smoothstep(0.0, 0.18, dir.y);

      // Subtle ethereal Milky Way band arching cleanly over the dark sky
      float mwPlane = abs(dot(dir, normalize(vec3(0.42, 0.32, -0.85))));
      float mwBand = exp(-mwPlane * mwPlane * 18.0) * upFade;
      vec2 mwUv = vec2(atan(dir.z, dir.x) * 3.5, dir.y * 5.0);
      float mwDust = fbmClouds(mwUv * 2.2) * 0.75 + fbmClouds(mwUv * 5.0) * 0.35;
      col += vec3(0.06, 0.09, 0.17) * mwBand * smoothstep(0.35, 0.82, mwDust) * 0.48 * nightVis;

      // Crisp procedural multi-magnitude background star dust
      vec2 starUv = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * vec2(155.0, 155.0);
      vec2 cell = floor(starUv);
      vec2 frac = fract(starUv) - 0.5;
      float rnd = hash21(cell);
      if (rnd > 0.952) {
        float distS = length(frac - (vec2(hash21(cell + 13.7), hash21(cell + 29.1)) - 0.5) * 0.65);
        float twinkle = 0.72 + 0.28 * sin(uTime * (2.2 + rnd * 5.0) + rnd * 62.8);
        float starBright = smoothstep(0.18, 0.012, distS) * (rnd - 0.952) * 34.0 * twinkle;
        vec3 starTint = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.92, 0.76), hash21(cell + 7.3));
        col += starTint * starBright * upFade * nightVis;
      }

      // Luminous Full Italian Moon with delicate maria craters & soft silver halo!
      vec3 mDir = normalize(uMoonDir);
      float mDot = dot(dir, mDir);
      float moonHalo = pow(max(mDot, 0.0), 22.0) * 0.16 + pow(max(mDot, 0.0), 140.0) * 0.55;
      col += vec3(0.48, 0.66, 0.96) * moonHalo * nightVis;

      float moonRadius = 0.9983;
      if (mDot > moonRadius) {
        vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
        vec3 mUp = cross(mDir, mRight);
        vec2 mUv = vec2(dot(dir - mDir, mRight), dot(dir - mDir, mUp)) * 18.0;
        float maria = 0.80 + 0.20 * fbmClouds(mUv * 2.5 + vec2(3.1, 1.4));
        float limb = smoothstep(moonRadius, moonRadius + 0.0004, mDot);
        col = mix(col, vec3(1.55, 1.68, 1.92) * maria, limb * nightVis);
      }
    }

    // Below-horizon soft dark reflection floor
    if (dir.y < 0.0) {
      col = mix(uHorizon, uHorizon * 0.22, smoothstep(0.0, -0.35, dir.y));
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------------------
// STORM RUN DIRECTIONAL MARCHING SWELLS + DUAL-CASCADE GPU-FFT MEDITERRANEAN OCEAN
// 100% Static World-Space Polar Mesh (ZERO camera-snap vertex vibration!)
// ---------------------------------------------------------------------------
const OCEAN_SWELL_GLSL = /* glsl */ `
  // 8 coherent directional Tyrrhenian Sea trochoidal wave trains obeying exact dispersion omega = sqrt(g * k).
  // All wave trains march steadily forward across the sea so rolling wave fronts visibly sweep toward the cliffs!
  struct SwellSample {
    float height;
    vec2 horiz;
    vec2 slope;
  };

  SwellSample evalMediterraneanSwell(vec2 p, float t, float detailAtten) {
    SwellSample res;
    res.height = 0.0;
    res.horiz = vec2(0.0);
    res.slope = vec2(0.0);

    // Subtle sheltered calm inside the turquoise Positano cove while open Tyrrhenian swells roll boldly!
    float coveCalm = 1.0 - 0.36 * exp(-length(p - uCoveCenter) * 0.0032);
    float wt = t * 1.22;

    // Macro & mid directional swells: (dirRad, wavelength, amp, phase)
    // Wave 1: 148m primary Mediterranean ocean swell
    {
      vec2 dir = vec2(0.9428, 0.3335);
      float k = 0.042454;
      float w = 0.6453;
      float a = dot(dir * k, p) - w * wt + 0.72;
      float c = cos(a);
      float s = sin(a);
      float amp = 1.38 * coveCalm;
      res.height += amp * (c + 0.16 * (2.0 * c * c - 1.0));
      res.horiz -= dir * (amp * 0.42 * s);
      res.slope += dir * (amp * k * (-s * (1.0 + 0.64 * c)));
    }
    // Wave 2: 96m sweeping cross-swell
    {
      vec2 dir = vec2(0.8473, 0.5312);
      float k = 0.065450;
      float w = 0.8013;
      float a = dot(dir * k, p) - w * wt + 1.85;
      float c = cos(a);
      float s = sin(a);
      float amp = 1.02 * coveCalm;
      res.height += amp * (c + 0.16 * (2.0 * c * c - 1.0));
      res.horiz -= dir * (amp * 0.42 * s);
      res.slope += dir * (amp * k * (-s * (1.0 + 0.64 * c)));
    }
    // Wave 3: 64m broad coastal roller
    {
      vec2 dir = vec2(0.9928, 0.1197);
      float k = 0.098175;
      float w = 0.9814;
      float a = dot(dir * k, p) - w * wt - 0.58;
      float c = cos(a);
      float s = sin(a);
      float amp = 0.70 * coveCalm;
      res.height += amp * (c + 0.15 * (2.0 * c * c - 1.0));
      res.horiz -= dir * (amp * 0.38 * s);
      res.slope += dir * (amp * k * (-s * (1.0 + 0.60 * c)));
    }
    // Wave 4: 44m sculpted wind swell
    {
      vec2 dir = vec2(0.7385, 0.6743);
      float k = 0.142799;
      float w = 1.1836;
      float a = dot(dir * k, p) - w * wt + 2.40;
      float c = cos(a);
      float s = sin(a);
      float amp = 0.46 * coveCalm;
      res.height += amp * (c + 0.15 * (2.0 * c * c - 1.0));
      res.horiz -= dir * (amp * 0.35 * s);
      res.slope += dir * (amp * k * (-s * (1.0 + 0.60 * c)));
    }
    // Wave 5: 30m energetic wave train
    {
      vec2 dir = vec2(0.9899, -0.1411);
      float k = 0.209440;
      float w = 1.4334;
      float a = dot(dir * k, p) - w * wt + 0.18;
      float c = cos(a);
      float s = sin(a);
      float amp = 0.28 * coveCalm * mix(0.45, 1.0, detailAtten);
      res.height += amp * (c + 0.14 * (2.0 * c * c - 1.0));
      res.horiz -= dir * (amp * 0.30 * s);
      res.slope += dir * (amp * k * (-s * (1.0 + 0.56 * c)));
    }
    // Wave 6: 21m lively rolling chop
    {
      vec2 dir = vec2(0.8870, 0.4618);
      float k = 0.299200;
      float w = 1.7132;
      float a = dot(dir * k, p) - w * wt + 3.45;
      float c = cos(a);
      float s = sin(a);
      float amp = 0.18 * coveCalm * detailAtten;
      res.height += amp * (c + 0.14 * (2.0 * c * c - 1.0));
      res.horiz -= dir * (amp * 0.24 * s);
      res.slope += dir * (amp * k * (-s * (1.0 + 0.56 * c)));
    }
    // Wave 7: 14.5m near-field directional wavelets
    {
      vec2 dir = vec2(0.6448, 0.7643);
      float k = 0.433323;
      float w = 2.0618;
      float a = dot(dir * k, p) - w * wt + 1.12;
      float c = cos(a);
      float s = sin(a);
      float amp = 0.105 * coveCalm * detailAtten;
      res.height += amp * c;
      res.slope += dir * (amp * k * (-s));
    }
    // Wave 8: 10.2m crisp sunlit wind ripples
    {
      vec2 dir = vec2(0.9610, 0.2764);
      float k = 0.616000;
      float w = 2.4582;
      float a = dot(dir * k, p) - w * wt + 4.22;
      float c = cos(a);
      float s = sin(a);
      float amp = 0.062 * coveCalm * detailAtten;
      res.height += amp * c;
      res.slope += dir * (amp * k * (-s));
    }

    return res;
  }
`;

const OCEAN_VERT = /* glsl */ `
  uniform sampler2D uDispA;
  uniform sampler2D uDispB;
  uniform float uTime;
  uniform float uTideHeight;
  uniform vec2 uCoveCenter;

  varying vec3 vWorldPos;
  varying vec2 vBaseXZ;
  varying float vWaveH;
  varying float vShoreSurf;
` + OCEAN_SWELL_GLSL + /* glsl */ `
  void main() {
    // 100% STATIC world-anchored ocean mesh — ZERO camera snapping, ZERO vertex vibration at any driving speed!
    vBaseXZ = position.xz;
    float dist = length(cameraPosition.xz - vBaseXZ);
    float vertDetail = 1.0 - smoothstep(280.0, 1250.0, dist);

    // 1. Grand directional marching Mediterranean trochoidal swells (Storm Run evalSwell!)
    SwellSample sw = evalMediterraneanSwell(vBaseXZ, uTime, vertDetail);

    // 2. Advected dual-cascade GPU-FFT ocean displacement marching in harmony with swell flow!
    vec2 flowShift = vec2(0.88, 0.47) * (uTime * 2.2);
    float chopFade = 1.0 - 0.65 * smoothstep(220.0, 1200.0, dist);
    vec3 dA = texture2D(uDispA, (vBaseXZ - flowShift) / 148.0).xyz;
    dA.xz *= chopFade;
    vec3 dB = (1.0 - smoothstep(120.0, 520.0, dist)) * texture2D(uDispB, (vBaseXZ - flowShift * 1.15) / 24.0).xyz;

    // 3. Smooth shoreward-rolling Mediterranean coastal breakers (natural ~6.8 m/s wave train toward the cliffs!)
    float rDist = length(vBaseXZ);
    float shoreBand = exp(-abs(rDist - 1085.0) * 0.0050);
    float roller = pow(max(0.0, sin(rDist * 0.068 + uTime * 1.18)), 2.0) * 0.78 * shoreBand;

    vec3 fftDisp = (dA * 0.58 + dB * 0.42);
    float totalH = sw.height + fftDisp.y + roller;
    vec3 wp = vec3(
      vBaseXZ.x + sw.horiz.x + fftDisp.x,
      uTideHeight + totalH,
      vBaseXZ.y + sw.horiz.y + fftDisp.z
    );

    vWorldPos = wp;
    vWaveH = totalH;
    vShoreSurf = shoreBand;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const OCEAN_FRAG = /* glsl */ `
  uniform sampler2D uDispA;
  uniform sampler2D uDispB;
  uniform sampler2D uSlopeA;
  uniform sampler2D uSlopeB;
  uniform sampler2D uFoamTex;

  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uLightColor;
  uniform vec3 uSkyZenith;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunGlow;
  uniform vec3 uWaterDeep;
  uniform vec3 uWaterShallow;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uSpecIntensity;
  uniform float uDaylight;
  uniform float uSunset;
  uniform float uNight;
  uniform vec2 uCoveCenter;

  varying vec3 vWorldPos;
  varying vec2 vBaseXZ;
  varying float vWaveH;
  varying float vShoreSurf;

  float sat(float x) { return clamp(x, 0.0, 1.0); }
  float fNoise(vec2 p) { return texture2D(uFoamTex, p).r; }
` + OCEAN_SWELL_GLSL + /* glsl */ `
  // Matching sky reflection lookup so the water mirrors Day, Blazing Sunset & Starry Midnight accurately!
  vec3 evalOceanSkyRefl(vec3 R) {
    float ry = clamp(abs(R.y) + 0.015, 0.0, 1.0);
    vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.24, ry));
    sky = mix(sky, uSkyZenith, smoothstep(0.18, 0.78, ry));

    // Mirror blazing sunset horizon glow directly onto the ocean swells!
    vec3 sDir = normalize(uSunDir);
    float sAlign = max(dot(normalize(vec3(R.x, 0.0, R.z)), normalize(vec3(sDir.x, 0.0, sDir.z))), 0.0);
    sky += vec3(1.15, 0.36, 0.09) * exp(-ry * 6.5) * pow(sAlign, 1.6) * uSunset * 0.72;
    return sky;
  }

  void main() {
    vec3 delta = vWorldPos - cameraPosition;
    float dist = length(delta);
    vec3 V = -delta / max(dist, 0.001);
    float farFade = smoothstep(200.0, 1550.0, dist);
    float midFade = 1.0 - smoothstep(140.0, 720.0, dist);
    float nearFade = 1.0 - smoothstep(65.0, 340.0, dist);

    // 1. Exact analytical per-pixel rolling swell slopes (silky smooth marching wave bands from shore to horizon!)
    SwellSample sw = evalMediterraneanSwell(vBaseXZ, uTime, midFade);

    // 2. Unidirectional advected GPU-FFT wave slopes + Jacobian whitecaps
    vec2 flowDir = vec2(0.88, 0.47);
    vec2 flowShift = flowDir * (uTime * 2.2);
    vec2 uvA = (vBaseXZ - flowShift) / 148.0;
    vec2 uvB = (vBaseXZ - flowShift * 1.15) / 24.0;
    vec4 sA = texture2D(uSlopeA, uvA);
    vec4 sB = texture2D(uSlopeB, uvB);
    float jA = texture2D(uDispA, uvA).w;
    float jB = texture2D(uDispB, uvB).w;

    vec2 fftSlope = (
      sA.xy * 0.65 / max(vec2(0.50), 1.0 + sA.zw)
      + sB.xy * (0.48 * midFade) / max(vec2(0.52), 1.0 + sB.zw)
    );

    // 3. Smoothly flowing surface capillary shimmer (advected forward cleanly, distance-filtered -> ZERO far shimmer!)
    vec2 p = vWorldPos.xz;
    vec2 drift = flowDir * (uTime * 3.8);
    vec2 driftCross = vec2(flowDir.x * 0.85 - flowDir.y * 0.52, flowDir.x * 0.52 + flowDir.y * 0.85) * (uTime * 2.9);
    vec2 micro = (texture2D(uFoamTex, (p - drift) * 0.028).gb - 0.5)
      + 0.55 * (texture2D(uFoamTex, (p - driftCross) * 0.085).gb - 0.5);

    vec2 slope = sw.slope * 1.18 + fftSlope + micro * (0.10 * nearFade);

    // Gentle distance normal attenuation keeps distant horizon swells sweeping & glass-smooth!
    slope *= mix(1.0, 0.44, smoothstep(320.0, 1800.0, dist));

    vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 R = reflect(-V, N);

    // True physical Schlick Fresnel for seawater (n = 1.333 -> F0 = 0.02, from Storm Run!)
    float NoV = sat(dot(N, V));
    float fresnel = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);
    float crest = smoothstep(-1.9, 2.6, sw.height + (vWaveH - sw.height) * 0.5);

    // Authentic Beer-Lambert Deep Mediterranean & Turquoise Shallow Cove Optics + Translucent SSS Crests!
    float coveDist = length(p - uCoveCenter);
    float rDist = length(p);
    float radialCoast = abs(rDist - 1085.0);
    float shallow = sat(exp(-coveDist * 0.0028) * 0.92 + exp(-radialCoast * 0.0052) * 0.62 + vShoreSurf * 0.25);

    vec3 activeLight = normalize(mix(uSunDir, uMoonDir, smoothstep(0.38, 0.72, uNight)));
    float sssForward = pow(sat(dot(-V, activeLight)), 2.2);

    vec3 waterBody = mix(uWaterDeep, uWaterShallow, shallow) * (0.56 + crest * 0.72);
    // Translucent turquoise-emerald sunlight shining right through rolling wave crests!
    vec3 daySSS = vec3(0.036, 0.36, 0.36) * pow(crest, 1.75) * (1.0 - fresnel) * (0.52 + 0.78 * sssForward);
    vec3 sunsetSSS = vec3(0.22, 0.14, 0.08) * pow(crest, 1.80) * (1.0 - fresnel) * (0.48 + 0.78 * sssForward);
    vec3 nightSSS = vec3(0.005, 0.038, 0.052) * pow(crest, 1.9) * (1.0 - fresnel) * 0.58;
    vec3 sssCol = mix(mix(nightSSS, daySSS, uDaylight), sunsetSSS, uSunset);
    waterBody += sssCol;

    float aoShade = 0.54 + 0.46 * crest;
    vec3 skyRefl = evalOceanSkyRefl(R);

    // Mix Beer-Lambert deep ocean body with Fresnel sky reflection!
    vec3 col = mix(waterBody, skyRefl * aoShade, 0.10 + fresnel * 0.86);

    // Broad traveling Sun / Blazing Sunset Glitter Bands + Silvery Moonlight Path rolling across swell faces!
    float sunVis = 1.0 - smoothstep(0.32, 0.72, uNight);
    vec3 sunDirN = normalize(uSunDir);
    vec3 sunSpecTint = mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.44, 0.14), uSunset);
    float sunSpec = pow(sat(dot(R, sunDirN)), 220.0) * (2.5 + 2.8 * uSunset)
      + pow(sat(dot(R, sunDirN)), 24.0) * (0.22 + 0.48 * uSunset);
    col += sunSpecTint * sunSpec * sunVis * uSpecIntensity * 0.68;

    float nightVis = smoothstep(0.35, 0.88, uNight);
    vec3 moonDirN = normalize(uMoonDir);
    float moonSpec = pow(sat(dot(R, moonDirN)), 160.0) * 1.45 + pow(sat(dot(R, moonDirN)), 22.0) * 0.14;
    col += vec3(0.58, 0.74, 0.96) * moonSpec * nightVis * uSpecIntensity * 0.58;

    // STORM RUN BUBBLY LACY SEA-FOAM, MARCHING SWELL WHITECAPS, WIND FOAM STREAKS & COASTAL BREAKERS!
    vec2 foamFlow = flowDir * (uTime * 4.4);
    vec2 warp = vec2(fNoise((p - foamFlow * 0.35) * 0.042 + 3.1), fNoise((p - foamFlow * 0.35) * 0.042 - 5.7)) - 0.5;
    vec2 pw = p + warp * 3.8;
    float n1 = fNoise((pw - foamFlow) * 0.075);
    float bubble = fNoise((pw - foamFlow * 1.25) * 0.38 + vec2(n1 * 0.18));
    float lace = fNoise((pw - foamFlow * 0.85) * 1.45);
    float fineWeb = mix(0.55, fNoise((p - foamFlow * 0.7) * 3.8 + vec2(lace * 0.22)), midFade);
    // Flowing Langmuir wind foam streaks visibly gliding across open sea along the wind vector!
    vec2 streakCoord = vec2(
      dot(pw - foamFlow * 1.35, vec2(-flowDir.y, flowDir.x)),
      dot(pw - foamFlow * 1.35, flowDir)
    );
    float windStreak = fNoise(streakCoord * vec2(0.18, 0.022) + n1 * 0.20);

    // Physical breaking wave-crest whitecaps riding right along the marching swell peaks!
    float swellCap = smoothstep(1.35, 2.75, sw.height + (n1 - 0.5) * 1.45) * smoothstep(0.28, 0.68, bubble * 0.65 + n1 * 0.45);
    float fftCap = sat(((0.56 - jA) * 1.55 + (0.48 - jB) * 0.65 * midFade) * 0.82) * smoothstep(0.24, 0.66, n1 + 0.35 * bubble);
    float foam = max(swellCap * 0.88, fftCap);
    // Subtle organic Langmuir foam ribbons drifting across open Mediterranean swells
    foam = max(foam, smoothstep(0.68, 0.90, windStreak * 0.72 + n1 * 0.38) * 0.34 * smoothstep(0.35, 0.85, crest));

    // Natural smooth-rolling coastal surf wave trains marching shoreward (~6.8 m/s — ZERO strobing!)
    float coastalZone = smoothstep(820.0, 960.0, rDist) * (1.0 - smoothstep(1260.0, 1520.0, rDist));
    float tideBand = smoothstep(0.52, 0.92, sin(rDist * 0.068 + uTime * 1.18 + n1 * 2.6)) * coastalZone * 0.76;
    float coveBand = smoothstep(0.54, 0.94, sin(coveDist * 0.082 + uTime * 1.12 + bubble * 2.4)) * exp(-coveDist * 0.0040) * 0.84;

    float dStack1 = length(p - vec2(1480.0, 160.0)) - 38.0;
    float dStack2 = length(p - vec2(1560.0, 280.0)) - 28.0;
    float dStack3 = length(p - vec2(-1320.0, -680.0)) - 42.0;
    float dStack4 = length(p - vec2(-1420.0, -510.0)) - 34.0;
    float dStack5 = length(p - vec2(580.0, 1580.0)) - 44.0;
    float stackD = min(min(min(dStack1, dStack2), min(dStack3, dStack4)), dStack5);
    float stackBoil = 1.35 * exp(-max(0.0, stackD) * 0.055) * smoothstep(0.24, 0.72, bubble * 0.65 + lace * 0.55);

    float shoreSwash = exp(-radialCoast * 0.022) * smoothstep(0.25, 0.68, bubble * 0.65 + lace * 0.50) * 0.88;
    foam = max(foam, (tideBand + coveBand + stackBoil + shoreSwash) * smoothstep(0.22, 0.68, n1 * 0.5 + bubble * 0.5));

    // Preserve crisp lacy dark-water perforations inside foam mats (Storm Run filigree!)
    float filigree = (windStreak - 0.50) * 0.42 + (bubble - 0.50) * 0.48 + (lace - 0.48) * 0.50 * midFade + (fineWeb - 0.50) * 0.36 * nearFade;
    foam = sat(foam + filigree * smoothstep(0.08, 0.40, foam));
    foam = foam * smoothstep(0.16, 0.56, foam);
    float foamWebMask = 0.48 + 0.52 * smoothstep(0.18, 0.76, lace * 0.62 + fineWeb * 0.48);

    vec3 frothTint = mix(
      mix(vec3(0.22, 0.30, 0.44), vec3(0.95, 0.98, 1.0), uDaylight),
      vec3(0.98, 0.62, 0.40),
      uSunset * 0.85
    );
    vec3 frothCol = frothTint * (0.52 + 0.78 * lace * (0.72 + 0.52 * fineWeb)) * (0.76 + 0.30 * crest);
    col = mix(col, frothCol, sat(foam * foamWebMask * (1.0 - 0.38 * farFade)));

    // Seamless atmospheric horizon mist dissolve into exact sky horizon color!
    float horizonMist = smoothstep(1600.0, 3800.0, dist);
    float fogFactor = 1.0 - exp(-pow(dist * uFogDensity * 0.34, 2.0));
    float blend = clamp(max(fogFactor * 0.68, horizonMist * 0.96), 0.0, 0.97);
    vec3 mistCol = mix(uFogColor, uSkyHorizon, horizonMist * 0.85);
    col = mix(col, mistCol, blend);

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * 100% STATIC world-anchored polar ocean mesh centered on the Italian peninsula (0, 0).
 * Ultra-dense right along the entire 6.72 km Amalfi coastline, viaduct, cove & Capri sea stacks (r = 640..2020m),
 * expanding smoothly out to 5,400m horizon — ZERO camera-snap vertex jumping or vibration at any speed!
 */
function buildPeninsulaOceanGeo(angularSegs = 320, radialRings = 136): THREE.BufferGeometry {
  const radii: number[] = [];
  const innerRings = 18;
  const coastRings = 86;
  const outerRings = radialRings - innerRings - coastRings;

  for (let r = 0; r <= radialRings; r++) {
    if (r <= innerRings) {
      radii.push((r / innerRings) * 640);
    } else if (r <= innerRings + coastRings) {
      const t = (r - innerRings) / coastRings;
      radii.push(640 + t * (2020 - 640));
    } else {
      const t = (r - innerRings - coastRings) / outerRings;
      radii.push(2020 + (t * t * 0.75 + t * 0.25) * (5400 - 2020));
    }
  }

  const ringCount = radii.length;
  const stride = angularSegs + 1;
  const pos = new Float32Array(ringCount * stride * 3);
  const idx: number[] = [];

  let p = 0;
  for (let j = 0; j < ringCount; j++) {
    const rad = radii[j];
    for (let i = 0; i <= angularSegs; i++) {
      const ang = (i / angularSegs) * Math.PI * 2;
      pos[p++] = Math.cos(ang) * rad;
      pos[p++] = 0;
      pos[p++] = Math.sin(ang) * rad;
    }
  }

  for (let j = 0; j < ringCount - 1; j++) {
    for (let i = 0; i < angularSegs; i++) {
      const a = j * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Upward-facing winding (+Y normal)
      idx.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}

export class ItalianEnvironment {
  public readonly skyMesh: THREE.Mesh;
  public readonly starPoints: THREE.Points;
  public readonly oceanMesh: THREE.Mesh;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly tunnelLightA: THREE.PointLight;
  public readonly tunnelLightB: THREE.PointLight;

  public currentPreset: LightingPreset = 'golden';
  public timeOfDay = 0.34;
  public tideHeight = 0.0;
  public config: PresetConfig;
  public readonly sunDir = new THREE.Vector3();
  public readonly moonDir = new THREE.Vector3(0.55, 0.34, 0.76).normalize();

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly starMat: THREE.PointsMaterial;
  private readonly oceanMat: THREE.ShaderMaterial;
  private readonly cascades: [WaveCascade, WaveCascade];
  private readonly pmremGen: THREE.PMREMGenerator;
  private readonly envCache: Record<'noon' | 'golden' | 'dusk', THREE.WebGLRenderTarget>;
  private readonly scene: THREE.Scene;
  private activeEnvKey: 'noon' | 'golden' | 'dusk' = 'golden';
  private lastWaveTime = -1;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    coveCenter: THREE.Vector2,
    assets: RealAssetBundle
  ) {
    this.scene = scene;
    this.pmremGen = new THREE.PMREMGenerator(renderer);
    this.pmremGen.compileEquirectangularShader();

    this.envCache = {
      golden: this.pmremGen.fromEquirectangular(assets.hdris.golden),
      noon: this.pmremGen.fromEquirectangular(assets.hdris.noon),
      dusk: this.pmremGen.fromEquirectangular(assets.hdris.dusk),
    };

    this.config = {
      sunAzimuth: 0.68,
      sunElevation: 0.28,
      sunColor: new THREE.Color(),
      sunIntensity: 2.6,
      hemiSky: new THREE.Color(),
      hemiGround: new THREE.Color(),
      hemiIntensity: 0.40,
      skyZenith: new THREE.Color(),
      skyMid: new THREE.Color(),
      skyHorizon: new THREE.Color(),
      sunGlowColor: new THREE.Color(),
      fogColor: new THREE.Color(),
      fogDensity: 0.00022,
      waterDeep: new THREE.Color(),
      waterShallow: new THREE.Color(),
      waterSunIntensity: 3.1,
      villaEmissive: 1.0,
      headlightStrength: 0.35,
      exposure: 0.98,
      envIntensity: 0.56,
      nightFactor: 0.0,
      sunsetFactor: 0.35,
      daylightFactor: 0.75,
    };

    // 1. Continuous Day -> Blazing Golden-Crimson Sunset -> True Pitch-Dark Starry Night Sky Dome
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.3, 0.7) },
        uMoonDir: { value: this.moonDir.clone() },
        uZenith: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uSunGlow: { value: new THREE.Color() },
        uNight: { value: 0 },
        uSunset: { value: 0 },
      },
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(4600, 48, 28), this.skyMat);
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    // 2. Crisp 3D Star Canopy (1,800 sparkling multi-hue Italian night stars!)
    const starCount = 1800;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    let sSeed = 77713;
    const sRand = () => {
      sSeed = (sSeed * 1664525 + 1013904223) >>> 0;
      return sSeed / 4294967296;
    };
    for (let i = 0; i < starCount; i++) {
      const az = sRand() * Math.PI * 2;
      const el = Math.pow(sRand(), 0.72) * (Math.PI * 0.47) + 0.035;
      const r = 4250;
      starPos[i * 3 + 0] = Math.cos(az) * Math.cos(el) * r;
      starPos[i * 3 + 1] = Math.sin(el) * r;
      starPos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r;

      const tint = sRand();
      const bright = 0.60 + Math.pow(sRand(), 2.0) * 0.40;
      if (tint < 0.26) {
        starCol[i * 3 + 0] = 0.78 * bright;
        starCol[i * 3 + 1] = 0.88 * bright;
        starCol[i * 3 + 2] = 1.0 * bright;
      } else if (tint < 0.46) {
        starCol[i * 3 + 0] = 1.0 * bright;
        starCol[i * 3 + 1] = 0.90 * bright;
        starCol[i * 3 + 2] = 0.72 * bright;
      } else {
        starCol[i * 3 + 0] = bright;
        starCol[i * 3 + 1] = bright;
        starCol[i * 3 + 2] = bright;
      }
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 10.5,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.starPoints.frustumCulled = false;
    scene.add(this.starPoints);

    // 3. STORM RUN UNIDIRECTIONAL DUAL-CASCADE GPU-FFT + MARCHING SWELL OCEAN ENGINE (locked 60 FPS!)
    const windCfg = {
      windSpeed: 15.0,
      fetch: 68000,
      gamma: 2.8,
      swell: 0.55,
      directionDeg: 28,
      scale: 0.95,
      shortFade: 0.022,
      directionality: 0.96,
    };

    const cascadeA = new WaveCascade(renderer, {
      patchLength: 148,
      resolution: 128,
      seed: 211,
      cutoffLow: (Math.PI * 2) / 148.0,
      cutoffHigh: (Math.PI * 2) / 3.2,
      gravity: 9.81,
      depth: 500,
      amplitude: 0.68,
      choppiness: 1.15,
      foamRecovery: 0.68,
      windSea: windCfg,
      crossSwell: { ...windCfg, scale: 0.28, directionDeg: 52 },
    });

    const cascadeB = new WaveCascade(renderer, {
      patchLength: 24.0,
      resolution: 128,
      seed: 248,
      cutoffLow: (Math.PI * 2) / 3.0,
      cutoffHigh: (Math.PI * 2) / 0.24,
      gravity: 9.81,
      depth: 500,
      amplitude: 0.42,
      choppiness: 0.95,
      foamRecovery: 0.74,
      windSea: windCfg,
      crossSwell: { ...windCfg, scale: 0.24, directionDeg: 52 },
    });
    this.cascades = [cascadeA, cascadeB];

    // Warm up FFT foam history so frame 1 looks naturally alive immediately!
    for (let k = 4; k >= 0; k--) {
      cascadeA.update(-k * 0.08, 0.08);
      cascadeB.update(-k * 0.08, 0.08);
    }

    const foamTex = buildFoamNoiseTexture();
    this.oceanMat = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      uniforms: {
        uDispA: { value: cascadeA.displacement },
        uDispB: { value: cascadeB.displacement },
        uSlopeA: { value: cascadeA.derivTarget.texture },
        uSlopeB: { value: cascadeB.derivTarget.texture },
        uFoamTex: { value: foamTex },
        uTime: { value: 0 },
        uTideHeight: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.3, 0.7) },
        uMoonDir: { value: this.moonDir.clone() },
        uLightColor: { value: new THREE.Color() },
        uSkyZenith: { value: new THREE.Color() },
        uSkyMid: { value: new THREE.Color() },
        uSkyHorizon: { value: new THREE.Color() },
        uSunGlow: { value: new THREE.Color() },
        uWaterDeep: { value: new THREE.Color() },
        uWaterShallow: { value: new THREE.Color() },
        uFogColor: { value: new THREE.Color() },
        uFogDensity: { value: 0.00024 },
        uSpecIntensity: { value: 2.8 },
        uDaylight: { value: 0.75 },
        uSunset: { value: 0.35 },
        uNight: { value: 0 },
        uCoveCenter: { value: coveCenter.clone() },
      },
    });

    const oceanGeo = buildPeninsulaOceanGeo(320, 136);
    this.oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.oceanMesh.frustumCulled = false;
    scene.add(this.oceanMesh);

    // 4. Crisp 1024x1024 PCFSoft Tight-Frustum Follow Sun/Moon Shadows
    this.sunLight = new THREE.DirectionalLight('#ffd093', 2.65);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 12;
    this.sunLight.shadow.camera.far = 320;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight('#86a9d6', '#6e5842', 0.44);
    scene.add(this.hemiLight);

    this.tunnelLightA = new THREE.PointLight('#ff9b3d', 0, 56, 1.35);
    this.tunnelLightB = new THREE.PointLight('#ff8f2e', 0, 56, 1.35);
    scene.add(this.tunnelLightA);
    scene.add(this.tunnelLightB);

    this.scene.environment = this.envCache.golden.texture;
    this.setTimeOfDay(0.34);
  }

  public applyPreset(preset: LightingPreset): void {
    const map: Record<LightingPreset, number> = {
      noon: 0.04,
      golden: 0.34,
      dusk: 0.58,
      night: 0.99,
    };
    this.setTimeOfDay(map[preset]);
  }

  /** Continuously interpolate the entire Italian world lighting, sky, stars, moon, Storm Run FFT sea & shadows for t in [0..1] */
  public setTimeOfDay(tRaw: number): void {
    const t = THREE.MathUtils.clamp(tRaw, 0, 1);
    this.timeOfDay = t;

    if (t < 0.22) this.currentPreset = 'noon';
    else if (t < 0.48) this.currentPreset = 'golden';
    else if (t < 0.78) this.currentPreset = 'dusk';
    else this.currentPreset = 'night';

    let a = TIME_KEYFRAMES[0];
    let b = TIME_KEYFRAMES[TIME_KEYFRAMES.length - 1];
    for (let i = 0; i < TIME_KEYFRAMES.length - 1; i++) {
      if (t >= TIME_KEYFRAMES[i].t && t <= TIME_KEYFRAMES[i + 1].t) {
        a = TIME_KEYFRAMES[i];
        b = TIME_KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, b.t - a.t);
    const k = THREE.MathUtils.smoothstep((t - a.t) / span, 0, 1);

    const cfg = this.config;
    cfg.sunElevation = THREE.MathUtils.lerp(a.sunElev, b.sunElev, k);
    cfg.sunAzimuth = THREE.MathUtils.lerp(a.sunAz, b.sunAz, k);
    lerpRGB(cfg.sunColor, a.sunCol, b.sunCol, k);
    cfg.sunIntensity = THREE.MathUtils.lerp(a.sunInt, b.sunInt, k);
    lerpRGB(cfg.hemiSky, a.hemiSky, b.hemiSky, k);
    lerpRGB(cfg.hemiGround, a.hemiGround, b.hemiGround, k);
    cfg.hemiIntensity = THREE.MathUtils.lerp(a.hemiInt, b.hemiInt, k);
    lerpRGB(cfg.skyZenith, a.skyZenith, b.skyZenith, k);
    lerpRGB(cfg.skyMid, a.skyMid, b.skyMid, k);
    lerpRGB(cfg.skyHorizon, a.skyHorizon, b.skyHorizon, k);
    lerpRGB(cfg.sunGlowColor, a.sunGlow, b.sunGlow, k);
    lerpRGB(cfg.fogColor, a.fogCol, b.fogCol, k);
    cfg.fogDensity = THREE.MathUtils.lerp(a.fogDens, b.fogDens, k);
    lerpRGB(cfg.waterDeep, a.waterDeep, b.waterDeep, k);
    lerpRGB(cfg.waterShallow, a.waterShallow, b.waterShallow, k);
    cfg.waterSunIntensity = THREE.MathUtils.lerp(a.waterSunInt, b.waterSunInt, k);
    cfg.villaEmissive = THREE.MathUtils.lerp(a.villaEm, b.villaEm, k);
    cfg.headlightStrength = THREE.MathUtils.lerp(a.headlight, b.headlight, k);
    cfg.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, k);
    cfg.envIntensity = THREE.MathUtils.lerp(a.envInt, b.envInt, k);
    cfg.nightFactor = THREE.MathUtils.lerp(a.night, b.night, k);
    cfg.sunsetFactor = THREE.MathUtils.lerp(a.sunset, b.sunset, k);
    cfg.daylightFactor = THREE.MathUtils.lerp(a.daylight, b.daylight, k);

    const cosEl = Math.cos(cfg.sunElevation);
    this.sunDir
      .set(Math.cos(cfg.sunAzimuth) * cosEl, Math.sin(cfg.sunElevation), Math.sin(cfg.sunAzimuth) * cosEl)
      .normalize();

    const moonElev = THREE.MathUtils.lerp(0.14, 0.24, cfg.nightFactor);
    const moonAz = 0.62;
    this.moonDir
      .set(Math.cos(moonAz) * Math.cos(moonElev), Math.sin(moonElev), Math.sin(moonAz) * Math.cos(moonElev))
      .normalize();

    this.sunLight.color.copy(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.hemiLight.color.copy(cfg.hemiSky);
    this.hemiLight.groundColor.copy(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;

    const envKey: 'noon' | 'golden' | 'dusk' = t < 0.22 ? 'noon' : t < 0.56 ? 'golden' : 'dusk';
    if (envKey !== this.activeEnvKey) {
      this.activeEnvKey = envKey;
      this.scene.environment = this.envCache[envKey].texture;
    }
    this.scene.environmentIntensity = cfg.envIntensity;

    // Update SkyDome & 3D Star Canopy
    this.skyMat.uniforms.uSunDir.value.copy(this.sunDir);
    this.skyMat.uniforms.uMoonDir.value.copy(this.moonDir);
    this.skyMat.uniforms.uZenith.value.copy(cfg.skyZenith);
    this.skyMat.uniforms.uMid.value.copy(cfg.skyMid);
    this.skyMat.uniforms.uHorizon.value.copy(cfg.skyHorizon);
    this.skyMat.uniforms.uSunGlow.value.copy(cfg.sunGlowColor);
    this.skyMat.uniforms.uNight.value = cfg.nightFactor;
    this.skyMat.uniforms.uSunset.value = cfg.sunsetFactor;

    this.starMat.opacity = THREE.MathUtils.smoothstep(cfg.nightFactor, 0.20, 0.85);
    this.starPoints.visible = this.starMat.opacity > 0.01;

    // Update Storm Run GPU-FFT Ocean Uniforms
    this.oceanMat.uniforms.uSunDir.value.copy(this.sunDir);
    this.oceanMat.uniforms.uMoonDir.value.copy(this.moonDir);
    this.oceanMat.uniforms.uLightColor.value.copy(cfg.nightFactor > 0.55 ? new THREE.Color('#9ec4ff') : cfg.sunColor);
    this.oceanMat.uniforms.uSkyZenith.value.copy(cfg.skyZenith);
    this.oceanMat.uniforms.uSkyMid.value.copy(cfg.skyMid);
    this.oceanMat.uniforms.uSkyHorizon.value.copy(cfg.skyHorizon);
    this.oceanMat.uniforms.uSunGlow.value.copy(cfg.sunGlowColor);
    this.oceanMat.uniforms.uWaterDeep.value.copy(cfg.waterDeep);
    this.oceanMat.uniforms.uWaterShallow.value.copy(cfg.waterShallow);
    this.oceanMat.uniforms.uFogColor.value.copy(cfg.fogColor);
    this.oceanMat.uniforms.uFogDensity.value = cfg.fogDensity;
    this.oceanMat.uniforms.uSpecIntensity.value = cfg.waterSunIntensity;
    this.oceanMat.uniforms.uDaylight.value = cfg.daylightFactor;
    this.oceanMat.uniforms.uSunset.value = cfg.sunsetFactor;
    this.oceanMat.uniforms.uNight.value = cfg.nightFactor;

    this.scene.fog = new THREE.FogExp2(cfg.fogColor.getHex(), cfg.fogDensity);
  }

  public update(
    time: number,
    cameraPos: THREE.Vector3,
    carPos: THREE.Vector3,
    carForward: THREE.Vector3,
    tunnelBlend: number
  ): void {
    const dt = this.lastWaveTime < 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, time - this.lastWaveTime));
    this.lastWaveTime = time;

    // Evolve dual-cascade GPU-FFT physical ocean waves!
    this.cascades[0].update(time * 0.92, dt);
    this.cascades[1].update(time * 0.92, dt);
    this.oceanMat.uniforms.uDispA.value = this.cascades[0].displacement;
    this.oceanMat.uniforms.uDispB.value = this.cascades[1].displacement;

    this.skyMat.uniforms.uTime.value = time;
    this.oceanMat.uniforms.uTime.value = time;

    // Living coastal tide rhythm rising & ebbing smoothly (~1.45m coastal tidal range!)
    this.tideHeight = Math.sin(time * 0.34) * 1.10 + Math.sin(time * 0.78) * 0.32;
    this.oceanMat.uniforms.uTideHeight.value = this.tideHeight;

    // Keep infinite sky dome & star vault centered on camera!
    this.skyMesh.position.copy(cameraPos);
    this.starPoints.position.copy(cameraPos);
    this.starPoints.rotation.y = time * 0.0025;

    const snap = 2.0;
    const tx = Math.round((carPos.x + carForward.x * 24) / snap) * snap;
    const ty = Math.round(carPos.y / snap) * snap;
    const tz = Math.round((carPos.z + carForward.z * 24) / snap) * snap;

    const shadowDir = this.config.nightFactor > 0.55 ? this.moonDir : this.sunDir;
    this.sunLight.target.position.set(tx, ty, tz);
    this.sunLight.position
      .copy(this.sunLight.target.position)
      .addScaledVector(shadowDir, 165);

    const outside = 1.0 - tunnelBlend * 0.88;
    this.sunLight.intensity = this.config.sunIntensity * outside;
    this.hemiLight.intensity = this.config.hemiIntensity * (0.25 + 0.75 * outside);
    this.scene.environmentIntensity = this.config.envIntensity * (0.22 + 0.78 * outside);

    if (tunnelBlend > 0.02) {
      this.tunnelLightA.position.set(
        carPos.x + carForward.x * 11,
        carPos.y + 6.4,
        carPos.z + carForward.z * 11
      );
      this.tunnelLightB.position.set(
        carPos.x - carForward.x * 11,
        carPos.y + 6.4,
        carPos.z - carForward.z * 11
      );
      const pulse = 0.9 + 0.1 * Math.sin(time * 7.5);
      this.tunnelLightA.intensity = 42 * tunnelBlend * pulse;
      this.tunnelLightB.intensity = 34 * tunnelBlend;
    } else {
      this.tunnelLightA.intensity = 0;
      this.tunnelLightB.intensity = 0;
    }
  }
}
