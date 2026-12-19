import * as THREE from 'three';

export type TrackZone =
  | 'positano'
  | 'corniche'
  | 'tunnel'
  | 'viaduct'
  | 'mountain'
  | 'jungle'
  | 'tuscan'
  | 'belvedere';

export interface TrackSample {
  u: number;
  s: number;
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  bank: number;
  curvature: number;
  zone: TrackZone;
  inTunnel: number;   // 0..1 smooth blend (covers both coastal & high-mountain tunnels!)
  onViaduct: number;  // 0..1 smooth blend
}

export interface TrackProjection {
  s: number;
  u: number;
  lateral: number;     // signed distance along track right (+ = ocean/outer, - = cliff/mountain/inner)
  heightDiff: number;
  sample: TrackSample;
}

function smoothRange(u: number, start: number, end: number, feather: number): number {
  const inA = THREE.MathUtils.smoothstep(u, start - feather, start + feather);
  const outB = 1 - THREE.MathUtils.smoothstep(u, end - feather, end + feather);
  return Math.max(0, Math.min(1, inA * outB));
}

export class ItalianTrack {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly totalLength: number;
  public readonly roadWidth = 11.8;
  public readonly halfWidth = 5.9;
  public readonly sampleCount = 2400;
  public readonly samples: TrackSample[] = [];
  public readonly coveCenter = new THREE.Vector2(-520, -240);

  // Zone u-ranges along the ~6.8 km Italian Coastal + High Alpine Mountain Grand Tour loop
  public readonly tunnelStartU = 0.175;
  public readonly tunnelEndU = 0.235;
  public readonly viaductStartU = 0.275;
  public readonly viaductEndU = 0.365;
  public readonly mtnTunnelStartU = 0.515;
  public readonly mtnTunnelEndU = 0.555;

  constructor() {
    // 32 handcrafted 3D waypoints forming a sweeping ~6.8 km Italian Riviera + High Mountain Pass loop!
    // Moving counter-clockwise in XZ (+X east, +Z south):
    //   tangent = forward along road
    //   right = cross(tangent, up) -> ALWAYS points OUTWARD toward the Tyrrhenian Sea / Mountain Abyss!
    //   -right -> ALWAYS points INWARD toward Positano Cliffs, Towering Dolomite Mountains & Tuscan Hills!
    const waypoints: [number, number, number][] = [
      // 1. Positano Cliffside Coastal Sweep (Hero opening vista overlooking sparkling sea & Faraglioni!)
      [740, 18, 60],
      [775, 20, -110],
      [735, 23, -290],
      [635, 26, -455],
      [485, 29, -590],
      // 2. Amalfi Cliff Corniche climbing into the Coastal Headland Galleria Tunnel
      [305, 34, -695],
      [105, 40, -745],
      [-105, 46, -735],
      [-310, 52, -670],
      // 3. Exiting Galleria onto Grand Multi-Arch Roman Stone Viaduct soaring over Turquoise Yacht Cove!
      [-495, 56, -555],
      [-625, 58, -390],
      [-695, 62, -195],
      [-705, 68, 15],
      // 4. HIGH ITALIAN MOUNTAIN PASS (climbing dramatically from 68m -> 154m through jagged Alpine Peaks!)
      [-675, 84, 225],
      [-610, 104, 425],
      [-485, 124, 595],
      [-320, 140, 725],
      [-135, 150, 795], // High Mountain Summit Ridge & Mountain Summit Tunnel!
      [75, 154, 815],   // Highest Alpine Panorama overlooking the entire Italian coast & sea!
      [285, 146, 775],
      [475, 132, 685],
      // 5. Sweeping High-Speed Tuscan Cypress & Olive Ridge Descent
      [625, 112, 565],
      [715, 90, 440],
      [745, 70, 320],
      // 6. Belvedere Grand-Touring Coastal Curves diving back toward Positano!
      [720, 48, 220],
      [715, 28, 135],
    ];

    // Scale all horizontal coordinates by 1.38x -> epic ~6.7 km Italian Coast + High Alpine Mountain Pass Grand Tour!
    const pts = waypoints.map(([x, y, z]) => new THREE.Vector3(x * 1.38, y, z * 1.38));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
    this.totalLength = this.curve.getLength();

    const worldUp = new THREE.Vector3(0, 1, 0);

    // First pass: uniform arc-length samples
    const rawPos: THREE.Vector3[] = [];
    const rawTan: THREE.Vector3[] = [];
    for (let i = 0; i < this.sampleCount; i++) {
      const u = i / this.sampleCount;
      rawPos.push(this.curve.getPointAt(u));
      rawTan.push(this.curve.getTangentAt(u).normalize());
    }

    // Second pass: curvature, subtle super-elevation banking, and orthonormal frames
    for (let i = 0; i < this.sampleCount; i++) {
      const u = i / this.sampleCount;
      const s = u * this.totalLength;
      const prev = rawTan[(i - 2 + this.sampleCount) % this.sampleCount];
      const next = rawTan[(i + 2) % this.sampleCount];
      const tan = rawTan[i].clone();

      const rightFlat = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
      const dTan = new THREE.Vector3().subVectors(next, prev);
      const ds = (4 / this.sampleCount) * this.totalLength;
      const curvature = dTan.dot(rightFlat) / Math.max(ds, 0.001);

      const bank = THREE.MathUtils.clamp(-curvature * 8.5, -0.075, 0.075);

      const upBase = new THREE.Vector3().crossVectors(rightFlat, tan).normalize();
      const bankQuat = new THREE.Quaternion().setFromAxisAngle(tan, bank);
      const right = rightFlat.clone().applyQuaternion(bankQuat).normalize();
      const up = upBase.clone().applyQuaternion(bankQuat).normalize();

      const tunCoast = smoothRange(u, this.tunnelStartU, this.tunnelEndU, 0.010);
      const tunMtn = smoothRange(u, this.mtnTunnelStartU, this.mtnTunnelEndU, 0.008);
      const inTunnel = Math.max(tunCoast, tunMtn);
      const onViaduct = smoothRange(u, this.viaductStartU, this.viaductEndU, 0.014);

      let zone: TrackZone = 'corniche';
      if (u < 0.145 || u > 0.925) zone = 'positano';
      else if (inTunnel > 0.45) zone = 'tunnel';
      else if (onViaduct > 0.45) zone = 'viaduct';
      else if (u >= 0.37 && u < 0.64) zone = 'mountain';
      else if (u >= 0.64 && u < 0.80) zone = 'jungle';
      else if (u >= 0.80 && u <= 0.88) zone = 'tuscan';
      else if (u > 0.88 && u <= 0.925) zone = 'belvedere';

      this.samples.push({
        u,
        s,
        pos: rawPos[i].clone(),
        tangent: tan,
        right,
        up,
        bank,
        curvature,
        zone,
        inTunnel,
        onViaduct,
      });
    }

    const midV = this.sampleAtU((this.viaductStartU + this.viaductEndU) * 0.5);
    this.coveCenter.set(midV.pos.x + midV.right.x * 36, midV.pos.z + midV.right.z * 36);
  }

  public wrapS(s: number): number {
    const L = this.totalLength;
    return ((s % L) + L) % L;
  }

  public sampleAtU(uRaw: number): TrackSample {
    const u = ((uRaw % 1) + 1) % 1;
    const fIdx = u * this.sampleCount;
    const i0 = Math.floor(fIdx) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const t = fIdx - Math.floor(fIdx);

    const a = this.samples[i0];
    const b = this.samples[i1];

    const pos = a.pos.clone().lerp(b.pos, t);
    const tangent = a.tangent.clone().lerp(b.tangent, t).normalize();
    const right = a.right.clone().lerp(b.right, t).normalize();
    const up = a.up.clone().lerp(b.up, t).normalize();

    return {
      u,
      s: u * this.totalLength,
      pos,
      tangent,
      right,
      up,
      bank: THREE.MathUtils.lerp(a.bank, b.bank, t),
      curvature: THREE.MathUtils.lerp(a.curvature, b.curvature, t),
      zone: t < 0.5 ? a.zone : b.zone,
      inTunnel: THREE.MathUtils.lerp(a.inTunnel, b.inTunnel, t),
      onViaduct: THREE.MathUtils.lerp(a.onViaduct, b.onViaduct, t),
    };
  }

  public sampleAtS(s: number): TrackSample {
    return this.sampleAtU(this.wrapS(s) / this.totalLength);
  }

  public project(x: number, z: number, hintS?: number): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintS !== undefined) {
      const centerIdx = Math.floor((this.wrapS(hintS) / this.totalLength) * this.sampleCount);
      const window = 80;
      for (let d = -window; d <= window; d++) {
        const idx = (centerIdx + d + this.sampleCount) % this.sampleCount;
        const p = this.samples[idx].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestIdx = idx;
        }
      }
    } else {
      for (let i = 0; i < this.sampleCount; i++) {
        const p = this.samples[i].pos;
        const dx = x - p.x;
        const dz = z - p.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestIdx = i;
        }
      }
    }

    const base = this.samples[bestIdx];
    const relX = x - base.pos.x;
    const relZ = z - base.pos.z;
    const along = relX * base.tangent.x + relZ * base.tangent.z;
    const refinedS = this.wrapS(base.s + along);
    const sample = this.sampleAtS(refinedS);

    const rx = x - sample.pos.x;
    const rz = z - sample.pos.z;
    const lateral = rx * sample.right.x + rz * sample.right.z;

    return {
      s: refinedS,
      u: sample.u,
      lateral,
      heightDiff: 0,
      sample,
    };
  }
}
