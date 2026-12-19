import * as THREE from 'three';

const TAU = Math.PI * 2;

export interface WindBandConfig {
  windSpeed: number;
  fetch: number;
  gamma: number;
  swell: number;
  directionDeg: number;
  scale: number;
  shortFade: number;
  directionality: number;
}

export interface SpectrumConfig {
  resolution: number;
  patchLength: number;
  cutoffLow: number;
  cutoffHigh: number;
  seed: number;
  gravity: number;
  depth: number;
  amplitude: number;
  choppiness: number;
  foamRecovery: number;
  windSea: WindBandConfig;
  crossSwell: WindBandConfig;
}

export function createSeaRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function boxMuller(rand: () => number): [number, number] {
  const u1 = Math.max(rand(), 1e-7);
  const u2 = rand();
  const r = Math.sqrt(-2 * Math.log(u1));
  return [r * Math.cos(TAU * u2), r * Math.sin(TAU * u2)];
}

function omegaDispersion(k: number, g: number, depth: number): number {
  return Math.sqrt(g * k * Math.tanh(Math.min(k * depth, 20)));
}

function dOmegaDk(k: number, g: number, depth: number): number {
  const kh = Math.min(k * depth, 20);
  const th = Math.tanh(kh);
  const ch = Math.cosh(kh);
  const w = omegaDispersion(k, g, depth);
  return (g * (th + (depth * k) / (ch * ch))) / Math.max(2 * w, 1e-6);
}

function tmaFactor(omega: number, g: number, depth: number): number {
  const x = omega * Math.sqrt(depth / g);
  if (x <= 1) return 0.5 * x * x;
  if (x < 2) return 1 - 0.5 * (2 - x) * (2 - x);
  return 1;
}

interface PreparedBand extends WindBandConfig {
  angle: number;
  alpha: number;
  peakOmega: number;
}

function prepareBand(cfg: WindBandConfig, g: number): PreparedBand {
  return {
    ...cfg,
    angle: THREE.MathUtils.degToRad(cfg.directionDeg),
    alpha: 0.076 * Math.pow((g * cfg.fetch) / (cfg.windSpeed * cfg.windSpeed), -0.22),
    peakOmega: 22 * Math.pow((cfg.windSpeed * cfg.fetch) / (g * g), -0.33),
  };
}

function jonswapDensity(omega: number, g: number, depth: number, p: PreparedBand): number {
  const w = Math.max(omega, 1e-4);
  const sigma = w <= p.peakOmega ? 0.07 : 0.09;
  const z = (w - p.peakOmega) / Math.max(sigma * p.peakOmega * Math.SQRT2, 1e-5);
  const peak = Math.exp(-z * z);
  const ratio = p.peakOmega / w;
  return (
    p.scale *
    tmaFactor(w, g, depth) *
    p.alpha *
    g *
    g *
    Math.pow(w, -5) *
    Math.exp(-1.25 * Math.pow(ratio, 4)) *
    Math.pow(p.gamma, peak)
  );
}

function spreadNorm(s: number): number {
  const s2 = s * s;
  const s3 = s2 * s;
  const s4 = s3 * s;
  if (s < 5) return -0.000564 * s4 + 0.00776 * s3 - 0.044 * s2 + 0.192 * s + 0.163;
  return -4.8e-8 * s4 + 1.07e-5 * s3 - 9.53e-4 * s2 + 0.059 * s + 0.393;
}

function directionalWeight(theta: number, omega: number, p: PreparedBand): number {
  const r = Math.max(omega / p.peakOmega, 1e-4);
  const s =
    (r <= 1 ? 6.97 * Math.pow(r, 5) : 9.77 * Math.pow(r, -2.5)) +
    16 * Math.tanh(Math.min(r, 20)) * p.swell * p.swell;
  // Unidirectional forward-traveling directional spread (eliminates backward standing-wave bobbing!)
  const halfCos = Math.abs(Math.cos((theta - p.angle) * 0.5));
  const wide = (1 / Math.PI) * halfCos * halfCos;
  const focused = spreadNorm(s) * Math.pow(halfCos, 2 * s);
  return THREE.MathUtils.lerp(wide, focused, p.directionality);
}

function waveEnergy(k: number, theta: number, g: number, depth: number, p: PreparedBand): number {
  const w = omegaDispersion(k, g, depth);
  const damp = Math.exp(-p.shortFade * p.shortFade * k * k);
  return jonswapDensity(w, g, depth, p) * directionalWeight(theta, w, p) * damp;
}

/**
 * Physical JONSWAP + TMA directional ocean wave spectrum texture (ported from Storm Run).
 */
export function buildSpectrumTexture(cfg: SpectrumConfig): THREE.DataTexture {
  const { resolution, patchLength, cutoffLow, cutoffHigh, seed, gravity, depth, windSea, crossSwell } = cfg;
  const rand = createSeaRng(seed);
  const dk = TAU / patchLength;
  const h0 = new Float32Array(resolution * resolution * 2);
  const pWind = prepareBand(windSea, gravity);
  const pSwell = prepareBand(crossSwell, gravity);

  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      const idx = y * resolution + x;
      const kx = (x - resolution * 0.5) * dk;
      const kz = (y - resolution * 0.5) * dk;
      const k = Math.hypot(kx, kz);
      if (k < cutoffLow || k > cutoffHigh) continue;

      const theta = Math.atan2(kz, kx);
      const E = waveEnergy(k, theta, gravity, depth, pWind) + waveEnergy(k, theta, gravity, depth, pSwell);
      const dwd = Math.abs(dOmegaDk(k, gravity, depth));
      const amp = Math.sqrt(Math.max((E * 2 * dwd * dk * dk) / Math.max(k, 1e-4), 0));
      const [gr, gi] = boxMuller(rand);
      h0[idx * 2] = gr * amp;
      h0[idx * 2 + 1] = gi * amp;
    }
  }

  const packed = new Float32Array(resolution * resolution * 4);
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      const idx = y * resolution + x;
      const mx = (resolution - x) % resolution;
      const my = (resolution - y) % resolution;
      const mir = my * resolution + mx;
      packed[idx * 4] = h0[idx * 2];
      packed[idx * 4 + 1] = h0[idx * 2 + 1];
      packed[idx * 4 + 2] = h0[mir * 2];
      packed[idx * 4 + 3] = -h0[mir * 2 + 1];
    }
  }

  const tex = new THREE.DataTexture(packed, resolution, resolution, THREE.RGBAFormat, THREE.FloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Seamless 512x512 multi-octave bubbly sea-foam & capillary micro-slope texture (ported from Storm Run).
 */
export function buildFoamNoiseTexture(): THREE.DataTexture {
  const n = 512;
  const rand = createSeaRng(109);
  const data = new Uint8Array(n * n * 4);
  const grid = new Float32Array(n * n);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  for (let i = 0; i < grid.length; i++) {
    let sum = 0;
    let amp = 0.46;
    for (let step = 64; step >= 1; step /= 2) {
      const x = (i % n) / step;
      const y = (i >> 9) / step;
      const ix = x | 0;
      const iy = y | 0;
      let u = x - ix;
      let v = y - iy;
      const s = n / step;
      u = u * u * (3 - 2 * u);
      v = v * v * (3 - 2 * v);
      const a = grid[iy * s + ix];
      const b = grid[iy * s + ((ix + 1) % s)];
      const c = grid[((iy + 1) % s) * s + ix];
      const d = grid[((iy + 1) % s) * s + ((ix + 1) % s)];
      sum += amp * ((1 - v) * ((1 - u) * a + u * b) + v * ((1 - u) * c + u * d));
      amp *= 0.69;
    }
    data[i * 4] = Math.min(255, sum * 184);
    data[i * 4 + 1] = grid[i] * 255;
    data[i * 4 + 2] = rand() * 255;
    data[i * 4 + 3] = rand() * 255;
  }

  const tex = new THREE.DataTexture(data, n, n);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
