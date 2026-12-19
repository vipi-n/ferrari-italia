import * as THREE from 'three';

export interface PBRMapSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface VillaFacadeSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface TextureLibrary {
  asphalt: PBRMapSet;
  carbon: PBRMapSet;
  paintFlakeNormal: THREE.CanvasTexture;
  limestone: PBRMapSet;
  stoneMasonry: PBRMapSet;
  tunnelWall: PBRMapSet;
  terracotta: PBRMapSet;
  villaFacades: VillaFacadeSet[];
  brakeRotorMap: THREE.CanvasTexture;
  brakeRotorRoughness: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  tireTreadNormal: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  flareGlow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  scuderiaShield: THREE.CanvasTexture;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileableValueNoise(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed: number
): number {
  const x = u * periodX;
  const y = v * periodY;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % periodX) + periodX) % periodX;
  const iy0 = ((y0 % periodY) + periodY) % periodY;
  const ix1 = (ix0 + 1) % periodX;
  const iy1 = (iy0 + 1) % periodY;

  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmTileable(
  u: number,
  v: number,
  baseX: number,
  baseY: number,
  octaves: number,
  seed: number
): number {
  let val = 0;
  let amp = 0.5;
  let norm = 0;
  let px = baseX;
  let py = baseY;
  for (let i = 0; i < octaves; i++) {
    val += amp * tileableValueNoise(u, v, px, py, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return val / norm;
}

function heightToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hD = height[ym * size + x];
      const hU = height[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function makeCanvasTexture(
  canvas: HTMLCanvasElement,
  srgb: boolean,
  repeatX = 1,
  repeatY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createAsphaltPBR(): PBRMapSet {
  const size = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const rand = mulberry32(104729);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const macro = fbmTileable(u, v, 4, 8, 4, 17);
      const med = fbmTileable(u, v, 16, 24, 3, 53);
      const grain = (rand() - 0.5) * 0.16;
      const pebble = hash2D(x >> 1, y >> 1, 91) > 0.87 ? 0.09 : 0;

      // Dual-lane worn tire tracks (smooth darker sheen)
      const track1 = Math.exp(-Math.pow((u - 0.24) / 0.065, 2)) + Math.exp(-Math.pow((u - 0.38) / 0.065, 2));
      const track2 = Math.exp(-Math.pow((u - 0.62) / 0.065, 2)) + Math.exp(-Math.pow((u - 0.76) / 0.065, 2));
      const wear = Math.min(1, (track1 + track2) * 0.72);

      // Subtle dusty limestone margin right along outer road shoulder
      const edgeDist = Math.min(u, 1 - u);
      const edgeDust = Math.max(0, 1 - edgeDist / 0.075);

      // Base dark Mediterranean sun-baked asphalt
      let base = 0.165 + (macro - 0.5) * 0.05 + (med - 0.5) * 0.035 + grain * 0.08 + pebble;
      base *= 1 - wear * 0.22;

      let r = base * 255 * 1.02 + edgeDust * 42;
      let g = base * 255 * 1.00 + edgeDust * 37;
      let b = base * 255 * 0.99 + edgeDust * 28;

      let rough = 0.76 - wear * 0.26 + (med - 0.5) * 0.12 + edgeDust * 0.16;
      let h = 0.5 + (med - 0.5) * 0.35 + grain * 0.45 + pebble * 0.9;

      // Italian road markings: crisp slightly weathered white outer lines + dashed center line
      const outerStripe = (Math.abs(u - 0.068) < 0.011 || Math.abs(u - 0.932) < 0.011);
      const centerDash = Math.abs(u - 0.5) < 0.0085 && (v % 0.25) < 0.115;

      if (outerStripe || centerDash) {
        const paintWear = 0.74 + 0.26 * fbmTileable(u, v, 32, 32, 2, 131);
        const alpha = Math.min(1, Math.max(0, (paintWear - 0.15) * 1.15));
        r = r * (1 - alpha) + 236 * alpha;
        g = g * (1 - alpha) + 231 * alpha;
        b = b * (1 - alpha) + 216 * alpha;
        rough = rough * (1 - alpha) + 0.52 * alpha;
        h += 0.08 * alpha;
      }

      colImg.data[p4] = Math.min(255, Math.max(0, r));
      colImg.data[p4 + 1] = Math.min(255, Math.max(0, g));
      colImg.data[p4 + 2] = Math.min(255, Math.max(0, b));
      colImg.data[p4 + 3] = 255;

      const rv = Math.min(255, Math.max(0, rough * 255));
      roughImg.data[p4] = rv;
      roughImg.data[p4 + 1] = rv;
      roughImg.data[p4 + 2] = rv;
      roughImg.data[p4 + 3] = 255;

      height[idx] = h;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // Add subtle tar-sealed organic cracks
  colCtx.strokeStyle = 'rgba(14, 14, 16, 0.48)';
  colCtx.lineWidth = 1.6;
  for (let c = 0; c < 14; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    colCtx.beginPath();
    colCtx.moveTo(cx, cy);
    for (let s = 0; s < 14; s++) {
      cx += (rand() - 0.5) * 34;
      cy += (rand() - 0.2) * 28;
      colCtx.lineTo(cx, cy);
    }
    colCtx.stroke();
  }

  return {
    map: makeCanvasTexture(colCanvas, true, 1, 1),
    normalMap: heightToNormalTexture(height, size, 2.2, 1, 1),
    roughnessMap: makeCanvasTexture(roughCanvas, false, 1, 1),
  };
}

function createCarbonPBR(): PBRMapSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const cell = 8;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      const lx = (x % cell) / cell;
      const ly = (y % cell) / cell;

      // 2x2 diagonal twill weave
      const phase = (gx + gy) % 4;
      const horiz = phase < 2;
      const arch = horiz ? Math.sin(lx * Math.PI) : Math.sin(ly * Math.PI);
      const cross = horiz ? Math.sin(ly * Math.PI) : Math.sin(lx * Math.PI);
      const shade = 0.08 + (horiz ? 0.085 : 0.045) * arch + 0.03 * cross;

      const idx = y * size + x;
      const p4 = idx * 4;
      const v = Math.round(shade * 255);
      colImg.data[p4] = v;
      colImg.data[p4 + 1] = v + 1;
      colImg.data[p4 + 2] = v + 3;
      colImg.data[p4 + 3] = 255;

      const rv = Math.round((horiz ? 0.20 : 0.34) * 255);
      roughImg.data[p4] = rv;
      roughImg.data[p4 + 1] = rv;
      roughImg.data[p4 + 2] = rv;
      roughImg.data[p4 + 3] = 255;

      height[idx] = arch * 0.7 + cross * 0.3;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  return {
    map: makeCanvasTexture(colCanvas, true, 6, 6),
    normalMap: heightToNormalTexture(height, size, 1.4, 6, 6),
    roughnessMap: makeCanvasTexture(roughCanvas, false, 6, 6),
  };
}

function createPaintFlakeNormal(): THREE.CanvasTexture {
  const size = 256;
  const height = new Float32Array(size * size);
  const rand = mulberry32(44921);
  for (let i = 0; i < size * size; i++) {
    height[i] = 0.5 + (rand() - 0.5) * 0.35;
  }
  return heightToNormalTexture(height, size, 0.32, 16, 16);
}

function createLimestonePBR(): PBRMapSet {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      // Natural matte Mediterranean limestone strata (no harsh dark outlines!)
      const warp = fbmTileable(u, v, 3, 3, 3, 211) * 0.12;
      const strata = fbmTileable(u, (v + warp) % 1, 4, 16, 4, 307);
      const cracks = fbmTileable(u, v, 10, 10, 4, 409);
      const detail = fbmTileable(u, v, 28, 28, 3, 503);

      const crevice = Math.pow(Math.max(0, 1 - Math.abs(cracks - 0.5) * 7.0), 3) * 0.16;
      const tone = 0.50 + strata * 0.30 + (detail - 0.5) * 0.16 - crevice;

      // Sun-bleached Amalfi limestone & warm travertine
      const warmBand = fbmTileable(u, v, 2, 8, 3, 613);
      const r = Math.min(255, Math.max(0, (tone * (0.88 + warmBand * 0.16)) * 224));
      const g = Math.min(255, Math.max(0, (tone * (0.85 + warmBand * 0.12)) * 212));
      const b = Math.min(255, Math.max(0, (tone * (0.81 + warmBand * 0.06)) * 194));

      colImg.data[p4] = r;
      colImg.data[p4 + 1] = g;
      colImg.data[p4 + 2] = b;
      colImg.data[p4 + 3] = 255;

      const rv = Math.min(255, Math.max(0, (0.88 + crevice * 0.12) * 255));
      roughImg.data[p4] = rv;
      roughImg.data[p4 + 1] = rv;
      roughImg.data[p4 + 2] = rv;
      roughImg.data[p4 + 3] = 255;

      height[idx] = strata * 0.45 + detail * 0.35 - crevice * 0.45;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  return {
    map: makeCanvasTexture(colCanvas, true, 1, 1),
    normalMap: heightToNormalTexture(height, size, 1.5, 1, 1),
    roughnessMap: makeCanvasTexture(roughCanvas, false, 1, 1),
  };
}

function createStoneMasonryPBR(): PBRMapSet {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const rows = 8;
  const cols = 4;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const rowFrac = (v * rows) % 1;
    const stagger = (row % 2) * 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const colF = (u * cols + stagger) % cols;
      const col = Math.floor(colF);
      const colFrac = colF % 1;

      const noise = fbmTileable(u, v, 14, 14, 3, 719);
      const mortarY = Math.min(rowFrac, 1 - rowFrac);
      const mortarX = Math.min(colFrac, 1 - colFrac);
      const isMortar = mortarY < 0.048 || mortarX < 0.024;

      const blockVar = hash2D(col, row, 821);
      const idx = y * size + x;
      const p4 = idx * 4;

      if (isMortar) {
        const m = 138 + noise * 24;
        colImg.data[p4] = m * 1.01;
        colImg.data[p4 + 1] = m * 0.98;
        colImg.data[p4 + 2] = m * 0.90;
        colImg.data[p4 + 3] = 255;
        roughImg.data[p4] = 248;
        roughImg.data[p4 + 1] = 248;
        roughImg.data[p4 + 2] = 248;
        roughImg.data[p4 + 3] = 255;
        height[idx] = 0.22 + noise * 0.08;
      } else {
        const bevel = Math.min(1, Math.min((mortarY - 0.048) * 14, (mortarX - 0.024) * 18));
        const base = 176 + blockVar * 32 + (noise - 0.5) * 24;
        colImg.data[p4] = Math.min(255, base * 1.04);
        colImg.data[p4 + 1] = Math.min(255, base * 1.00);
        colImg.data[p4 + 2] = Math.min(255, base * 0.91);
        colImg.data[p4 + 3] = 255;

        const rv = Math.min(255, Math.max(0, (0.88 + (noise - 0.5) * 0.1) * 255));
        roughImg.data[p4] = rv;
        roughImg.data[p4 + 1] = rv;
        roughImg.data[p4 + 2] = rv;
        roughImg.data[p4 + 3] = 255;

        height[idx] = 0.55 + bevel * 0.18 + (noise - 0.5) * 0.16;
      }
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  return {
    map: makeCanvasTexture(colCanvas, true, 1, 1),
    normalMap: heightToNormalTexture(height, size, 1.8, 1, 1),
    roughnessMap: makeCanvasTexture(roughCanvas, false, 1, 1),
  };
}

function createTunnelWallPBR(): PBRMapSet {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;
      const n = fbmTileable(u, v, 12, 12, 4, 937);

      // Lower third: Italian cream/grey tunnel ceramic tile strip; upper: dark concrete/masonry vault
      const isLower = v < 0.24 || v > 0.76;
      const seam = ((u * 24) % 1) < 0.045 || ((v * 20) % 1) < 0.045;

      let r: number;
      let g: number;
      let b: number;
      let rough: number;
      let h: number;

      if (isLower) {
        const tileVal = (seam ? 82 : 148) + (n - 0.5) * 24;
        r = tileVal * 1.02;
        g = tileVal * 0.99;
        b = tileVal * 0.92;
        rough = seam ? 0.85 : 0.42;
        h = seam ? 0.25 : 0.72 + (n - 0.5) * 0.08;
      } else {
        const rib = Math.sin(u * Math.PI * 16) * 0.08;
        const soot = 64 + n * 48 + rib * 25;
        r = soot * 1.03;
        g = soot * 0.98;
        b = soot * 0.92;
        rough = 0.86;
        h = 0.5 + n * 0.4 + rib;
      }

      colImg.data[p4] = Math.min(255, Math.max(0, r));
      colImg.data[p4 + 1] = Math.min(255, Math.max(0, g));
      colImg.data[p4 + 2] = Math.min(255, Math.max(0, b));
      colImg.data[p4 + 3] = 255;

      const rv = Math.round(rough * 255);
      roughImg.data[p4] = rv;
      roughImg.data[p4 + 1] = rv;
      roughImg.data[p4 + 2] = rv;
      roughImg.data[p4 + 3] = 255;
      height[idx] = h;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  return {
    map: makeCanvasTexture(colCanvas, true, 1, 1),
    normalMap: heightToNormalTexture(height, size, 2.8, 1, 1),
    roughnessMap: makeCanvasTexture(roughCanvas, false, 1, 1),
  };
}

function createTerracottaPBR(): PBRMapSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const colCtx = colCanvas.getContext('2d')!;
  const colImg = colCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const cols = 12;
  const rows = 10;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rIdx = Math.floor(v * rows);
    const rvFrac = (v * rows) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cIdx = Math.floor(u * cols);
      const cuFrac = (u * cols) % 1;
      const arch = Math.sin(cuFrac * Math.PI);
      const stepShadow = rvFrac < 0.14 ? 0.62 : 1.0;
      const variation = hash2D(cIdx, rIdx, 1217);
      const noise = fbmTileable(u, v, 10, 10, 2, 1301);

      const idx = y * size + x;
      const p4 = idx * 4;

      const r = (158 + variation * 42 + (noise - 0.5) * 20) * (0.72 + 0.28 * arch) * stepShadow;
      const g = (76 + variation * 24 + (noise - 0.5) * 14) * (0.72 + 0.28 * arch) * stepShadow;
      const b = (48 + variation * 14 + (noise - 0.5) * 10) * (0.72 + 0.28 * arch) * stepShadow;

      colImg.data[p4] = Math.min(255, Math.max(0, r));
      colImg.data[p4 + 1] = Math.min(255, Math.max(0, g));
      colImg.data[p4 + 2] = Math.min(255, Math.max(0, b));
      colImg.data[p4 + 3] = 255;

      const rough = Math.round((0.76 + (noise - 0.5) * 0.12) * 255);
      roughImg.data[p4] = rough;
      roughImg.data[p4 + 1] = rough;
      roughImg.data[p4 + 2] = rough;
      roughImg.data[p4 + 3] = 255;

      height[idx] = arch * 0.72 + rvFrac * 0.25;
    }
  }

  colCtx.putImageData(colImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  return {
    map: makeCanvasTexture(colCanvas, true, 2, 2),
    normalMap: heightToNormalTexture(height, size, 3.0, 2, 2),
    roughnessMap: makeCanvasTexture(roughCanvas, false, 2, 2),
  };
}

function createVillaFacadeSet(
  baseHex: [number, number, number],
  shutterHex: string,
  seed: number
): VillaFacadeSet {
  const size = 512;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const cCtx = col.getContext('2d')!;

  const em = document.createElement('canvas');
  em.width = size;
  em.height = size;
  const eCtx = em.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const bmp = document.createElement('canvas');
  bmp.width = size;
  bmp.height = size;
  const bCtx = bmp.getContext('2d')!;

  const rand = mulberry32(seed);

  // Weathered Mediterranean plaster stucco
  const img = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n = fbmTileable(u, v, 8, 8, 4, seed);
      const damp = Math.max(0, 1 - v * 2.2) * 0.14;
      const p4 = (y * size + x) * 4;
      const factor = 0.88 + n * 0.22 - damp;
      img.data[p4] = Math.min(255, Math.max(0, baseHex[0] * factor));
      img.data[p4 + 1] = Math.min(255, Math.max(0, baseHex[1] * factor));
      img.data[p4 + 2] = Math.min(255, Math.max(0, baseHex[2] * factor));
      img.data[p4 + 3] = 255;

      const bv = Math.round((0.45 + n * 0.35) * 255);
      bImg.data[p4] = bv;
      bImg.data[p4 + 1] = bv;
      bImg.data[p4 + 2] = bv;
      bImg.data[p4 + 3] = 255;
    }
  }
  cCtx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Horizontal limestone cornice bands
  cCtx.fillStyle = 'rgba(235, 224, 204, 0.55)';
  cCtx.fillRect(0, 0, size, 12);
  cCtx.fillRect(0, size * 0.33, size, 7);
  cCtx.fillRect(0, size * 0.66, size, 7);

  // Italian arched & shuttered windows across 3 stories x 3 bays
  const rows = 3;
  const cols = 3;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * (size / cols);
      const cy = (r + 0.52) * (size / rows);
      const w = 52;
      const h = 84;
      const x0 = cx - w * 0.5;
      const y0 = cy - h * 0.5;

      // Stone trim border
      cCtx.fillStyle = 'rgba(238, 228, 210, 0.82)';
      cCtx.fillRect(x0 - 6, y0 - 6, w + 12, h + 14);
      bCtx.fillStyle = '#d8d8d8';
      bCtx.fillRect(x0 - 6, y0 - 6, w + 12, h + 14);

      // Recessed dark window interior
      const lit = rand() > 0.38;
      cCtx.fillStyle = lit ? '#402c1b' : '#1b222a';
      cCtx.fillRect(x0, y0, w, h);
      bCtx.fillStyle = '#202020';
      bCtx.fillRect(x0, y0, w, h);

      // Warm lit golden Positano interior glow
      if (lit) {
        const grad = eCtx.createLinearGradient(x0, y0, x0, y0 + h);
        const warmTone = rand() > 0.5 ? '#ffbe6b' : '#ff9f45';
        grad.addColorStop(0, warmTone);
        grad.addColorStop(1, '#e87826');
        eCtx.fillStyle = grad;
        eCtx.fillRect(x0 + 3, y0 + 3, w - 6, h - 6);
      }

      // Window mullions (no text, crisp architectural grid)
      cCtx.strokeStyle = '#efe7d8';
      cCtx.lineWidth = 3;
      cCtx.strokeRect(x0 + 2, y0 + 2, w - 4, h - 4);
      cCtx.beginPath();
      cCtx.moveTo(cx, y0);
      cCtx.lineTo(cx, y0 + h);
      cCtx.moveTo(x0, cy);
      cCtx.lineTo(x0 + w, cy);
      cCtx.stroke();

      eCtx.strokeStyle = '#000000';
      eCtx.lineWidth = 3;
      eCtx.beginPath();
      eCtx.moveTo(cx, y0);
      eCtx.lineTo(cx, y0 + h);
      eCtx.moveTo(x0, cy);
      eCtx.lineTo(x0 + w, cy);
      eCtx.stroke();

      // Open Italian louvered olive-green / navy shutters flanking the window
      const sw = 24;
      cCtx.fillStyle = shutterHex;
      cCtx.fillRect(x0 - sw - 3, y0 - 2, sw, h + 4);
      cCtx.fillRect(x0 + w + 3, y0 - 2, sw, h + 4);

      cCtx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      cCtx.lineWidth = 1.5;
      for (let sy = y0 + 4; sy < y0 + h; sy += 6) {
        cCtx.beginPath();
        cCtx.moveTo(x0 - sw - 1, sy);
        cCtx.lineTo(x0 - 5, sy);
        cCtx.moveTo(x0 + w + 5, sy);
        cCtx.lineTo(x0 + w + sw + 1, sy);
        cCtx.stroke();
      }

      // Wrought-iron mini balcony rail
      cCtx.strokeStyle = '#252629';
      cCtx.lineWidth = 2.4;
      cCtx.strokeRect(x0 - 4, y0 + h - 22, w + 8, 22);
    }
  }

  return {
    map: makeCanvasTexture(col, true, 1, 1),
    emissiveMap: makeCanvasTexture(em, true, 1, 1),
    bumpMap: makeCanvasTexture(bmp, false, 1, 1),
  };
}

function createBrakeRotorTextures(): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;

  const half = size / 2;
  ctx.fillStyle = '#3a3d42';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#555555';
  rctx.fillRect(0, 0, size, size);

  // Concentric brushed carbon-ceramic rotor disc
  for (let rad = 32; rad < 118; rad += 1.5) {
    const shade = 110 + Math.sin(rad * 0.9) * 18;
    ctx.strokeStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(half, half, rad, 0, Math.PI * 2);
    ctx.stroke();

    const rsh = 72 + Math.sin(rad * 1.4) * 25;
    rctx.strokeStyle = `rgb(${rsh}, ${rsh}, ${rsh})`;
    rctx.beginPath();
    rctx.arc(half, half, rad, 0, Math.PI * 2);
    rctx.stroke();
  }

  // Dark inner hat
  ctx.fillStyle = '#1b1d20';
  ctx.beginPath();
  ctx.arc(half, half, 42, 0, Math.PI * 2);
  ctx.fill();

  // Cross-drilled ventilation holes in swept Ferrari pattern
  ctx.fillStyle = '#0e0f12';
  for (let arm = 0; arm < 16; arm++) {
    const baseAng = (arm / 16) * Math.PI * 2;
    for (let j = 0; j < 4; j++) {
      const r = 56 + j * 15;
      const a = baseAng + j * 0.085;
      ctx.beginPath();
      ctx.arc(half + Math.cos(a) * r, half + Math.sin(a) * r, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    map: makeCanvasTexture(c, true, 1, 1, THREE.ClampToEdgeWrapping),
    rough: makeCanvasTexture(rc, false, 1, 1, THREE.ClampToEdgeWrapping),
  };
}

function createTireTreadTextures(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const height = new Float32Array(size * size);

  ctx.fillStyle = '#1a1b1e';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // 4 circumferential rain channels + angled sipes
      const groove =
        Math.abs(u - 0.22) < 0.035 ||
        Math.abs(u - 0.42) < 0.032 ||
        Math.abs(u - 0.58) < 0.032 ||
        Math.abs(u - 0.78) < 0.035;
      const sipe = ((v * 14 + Math.abs(u - 0.5) * 3.5) % 1) < 0.14 && u > 0.08 && u < 0.92;
      height[y * size + x] = groove ? 0.1 : sipe ? 0.32 : 0.85;
    }
  }

  ctx.fillStyle = '#0d0e10';
  for (const gx of [0.22, 0.42, 0.58, 0.78]) {
    ctx.fillRect((gx - 0.032) * size, 0, 0.064 * size, size);
  }

  return {
    map: makeCanvasTexture(c, true, 1, 4),
    normal: heightToNormalTexture(height, size, 2.5, 1, 4),
  };
}

function createSmokePuffTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x / size - 0.5) * 2;
      const dy = (y / size - 0.5) * 2;
      const dist = Math.hypot(dx, dy);
      const n = fbmTileable(x / size, y / size, 4, 4, 4, 1553);
      const radial = Math.max(0, 1 - dist * (0.95 + (0.5 - n) * 0.45));
      const alpha = Math.pow(radial, 1.85);
      const idx = (y * size + x) * 4;
      const shade = 232 + n * 23;
      img.data[idx] = shade;
      img.data[idx + 1] = shade;
      img.data[idx + 2] = shade;
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFlareGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 240, 210, 0.82)');
  grad.addColorStop(0.45, 'rgba(255, 200, 140, 0.25)');
  grad.addColorStop(1.0, 'rgba(255, 160, 80, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // 1. Soft wide ambient floor drop-shadow matching the 458 Spider footprint
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(1.0, 2.0);
  const outer = ctx.createRadialGradient(0, 0, 28, 0, 0, 122);
  outer.addColorStop(0.0, 'rgba(0, 0, 0, 0.94)');
  outer.addColorStop(0.56, 'rgba(0, 0, 0, 0.72)');
  outer.addColorStop(0.80, 'rgba(0, 0, 0, 0.24)');
  outer.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = outer;
  ctx.fillRect(-128, -128, 256, 256);
  ctx.restore();

  // 2. Tight dark Ferrari underbody sill occlusion core
  ctx.save();
  ctx.filter = 'blur(14px)';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
  ctx.beginPath();
  ctx.roundRect(w * 0.16, h * 0.12, w * 0.68, h * 0.76, 42);
  ctx.fill();
  ctx.restore();

  // 3. Dedicated ultra-dark ambient occlusion contact patches right beneath all 4 Pirelli P-Zero tires!
  // After rotX(-PI/2): canvas top (y=0) maps to rear (-Z), canvas bottom (y=h) maps to front (+Z)!
  // Rear axle (z=-1.495m -> y ~ 0.20*h), Front axle (z=+1.155m -> y ~ 0.73*h), track x=±0.835m (u ~ 0.15 / 0.85)
  const tireSpots: [number, number, number, number][] = [
    [w * 0.15, h * 0.20, 32, 48],
    [w * 0.85, h * 0.20, 32, 48],
    [w * 0.15, h * 0.73, 30, 44],
    [w * 0.85, h * 0.73, 30, 44],
  ];
  for (const [tx, ty, rx, ry] of tireSpots) {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(1, ry / rx);
    const tg = ctx.createRadialGradient(0, 0, rx * 0.18, 0, 0, rx);
    tg.addColorStop(0.0, 'rgba(0, 0, 0, 0.98)');
    tg.addColorStop(0.62, 'rgba(0, 0, 0, 0.72)');
    tg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Pure geometric Ferrari-inspired yellow crest shield (ZERO letters/text!) */
function createScuderiaShieldTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Shield path
  ctx.beginPath();
  ctx.moveTo(22, 14);
  ctx.lineTo(106, 14);
  ctx.lineTo(106, 68);
  ctx.quadraticCurveTo(104, 102, 64, 118);
  ctx.quadraticCurveTo(24, 102, 22, 68);
  ctx.closePath();

  // Giallo Modena fill + crisp dark rim
  ctx.fillStyle = '#f6c800';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#141414';
  ctx.stroke();

  // Tricolore Italian top stripe (green, white, red — zero text)
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#008c45';
  ctx.fillRect(22, 14, 28, 12);
  ctx.fillStyle = '#f4f5f0';
  ctx.fillRect(50, 14, 28, 12);
  ctx.fillStyle = '#cd212a';
  ctx.fillRect(78, 14, 28, 12);

  // Stylized dark rearing stallion geometric silhouette (pure vector shape, zero text)
  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.moveTo(56, 98);
  ctx.lineTo(48, 86);
  ctx.lineTo(54, 70);
  ctx.lineTo(42, 62);
  ctx.lineTo(46, 54);
  ctx.lineTo(58, 58);
  ctx.lineTo(62, 42);
  ctx.lineTo(72, 36);
  ctx.lineTo(78, 42);
  ctx.lineTo(70, 52);
  ctx.lineTo(82, 54);
  ctx.lineTo(78, 63);
  ctx.lineTo(69, 64);
  ctx.lineTo(72, 82);
  ctx.lineTo(80, 98);
  ctx.lineTo(71, 98);
  ctx.lineTo(64, 83);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTextureLibrary(): TextureLibrary {
  const rotor = createBrakeRotorTextures();
  const tread = createTireTreadTextures();

  return {
    asphalt: createAsphaltPBR(),
    carbon: createCarbonPBR(),
    paintFlakeNormal: createPaintFlakeNormal(),
    limestone: createLimestonePBR(),
    stoneMasonry: createStoneMasonryPBR(),
    tunnelWall: createTunnelWallPBR(),
    terracotta: createTerracottaPBR(),
    villaFacades: [
      createVillaFacadeSet([235, 198, 148], '#3c5439', 2001), // Warm Amalfi Ochre
      createVillaFacadeSet([226, 152, 126], '#2f4938', 2002), // Positano Terracotta Coral
      createVillaFacadeSet([240, 232, 214], '#395246', 2003), // Sunlit Limestone Cream
      createVillaFacadeSet([224, 174, 164], '#364452', 2004), // Dusty Mediterranean Rose
      createVillaFacadeSet([236, 184, 122], '#3f4c36', 2005), // Tuscan Honey Apricot
    ],
    brakeRotorMap: rotor.map,
    brakeRotorRoughness: rotor.rough,
    tireTreadMap: tread.map,
    tireTreadNormal: tread.normal,
    smokePuff: createSmokePuffTexture(),
    flareGlow: createFlareGlowTexture(),
    contactShadow: createContactShadowTexture(),
    scuderiaShield: createScuderiaShieldTexture(),
  };
}
