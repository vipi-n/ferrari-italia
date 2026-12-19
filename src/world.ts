import * as THREE from 'three';
import { ItalianTrack } from './track';
import { TextureLibrary } from './textures';
import { RealAssetBundle } from './assets';

interface AnimatedBoat {
  group: THREE.Group;
  baseY: number;
  phase: number;
  rollAmp: number;
}

interface AnimatedBird {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
  altitude: number;
}

interface InstanceTransform {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
  color?: THREE.Color;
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

function fbm2(x: number, z: number): number {
  const s1 = Math.sin(x * 0.017 + z * 0.013) * Math.cos(x * 0.011 - z * 0.019);
  const s2 = Math.sin(x * 0.043 - z * 0.037) * 0.5;
  const s3 = Math.cos(x * 0.091 + z * 0.083) * 0.25;
  return (s1 + s2 + s3) / 1.75;
}

/**
 * Convert any multi-mesh Blender or Poly Haven GLB/GLTF into blazing-fast GPU InstancedMeshes!
 */
function instantiateModel(
  template: THREE.Group,
  instances: InstanceTransform[],
  parent: THREE.Group,
  castShadow = true,
  receiveShadow = true
): THREE.InstancedMesh[] {
  if (instances.length === 0) return [];
  template.updateMatrixWorld(true);
  const invRoot = template.matrixWorld.clone().invert();
  const created: THREE.InstancedMesh[] = [];

  const instMat = new THREE.Matrix4();
  const finalMat = new THREE.Matrix4();

  template.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const localMat = invRoot.clone().multiply(obj.matrixWorld);
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const im = new THREE.InstancedMesh(obj.geometry, mat, instances.length);
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;

    for (let i = 0; i < instances.length; i++) {
      const tr = instances[i];
      instMat.compose(tr.pos, tr.quat, tr.scale);
      finalMat.multiplyMatrices(instMat, localMat);
      im.setMatrixAt(i, finalMat);
      if (tr.color) {
        im.setColorAt(i, tr.color);
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    parent.add(im);
    created.push(im);
  });

  return created;
}

export class ItalianWorld {
  public readonly group = new THREE.Group();
  private readonly warmWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly tunnelLampMat: THREE.MeshStandardMaterial;
  private readonly lampBulbMat: THREE.MeshStandardMaterial;
  private readonly lampHaloMat: THREE.MeshBasicMaterial;
  private fireflyMat: THREE.PointsMaterial | null = null;
  private fireflyPoints: THREE.Points | null = null;
  private readonly boats: AnimatedBoat[] = [];
  private readonly birds: AnimatedBird[] = [];
  private readonly terrainMeshes: THREE.Mesh[] = [];
  private readonly terrainRaycaster = new THREE.Raycaster();
  private readonly rayOrigin = new THREE.Vector3();
  private readonly rayDown = new THREE.Vector3(0, -1, 0);

  constructor(
    private readonly track: ItalianTrack,
    private readonly textures: TextureLibrary,
    private readonly assets: RealAssetBundle
  ) {
    this.tunnelLampMat = new THREE.MeshStandardMaterial({
      color: '#ffe0ad',
      emissive: new THREE.Color('#ff9632'),
      emissiveIntensity: 3.6,
      roughness: 0.15,
    });

    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#ffefcf',
      emissive: new THREE.Color('#ffaa46'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    // Soft additive warm golden halo around wrought-iron Italian streetlamps at dusk & starry night (zero FPS cost!)
    this.lampHaloMat = new THREE.MeshBasicMaterial({
      map: this.createSoftHaloTexture(),
      color: '#ffbe66',
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    this.buildRoadAndCurbs();
    this.buildParapetWallsAndRealLamps();
    this.buildViaduct();
    this.buildMountainTunnel(this.track.tunnelStartU, this.track.tunnelEndU);
    this.buildMountainTunnel(this.track.mtnTunnelStartU, this.track.mtnTunnelEndU);
    this.buildSplineConformingCliffsAndPhotogrammetryRocks();
    this.buildAlpineMountainPeaks();
    this.group.updateMatrixWorld(true);
    this.setTerrainRaycastDoubleSided(true);
    this.buildPositanoVillageAndChurch();
    this.buildTuscanAndMountainVillas();
    this.buildMediterraneanForest();
    this.buildJungleCrossing();
    this.setTerrainRaycastDoubleSided(false);
    this.buildFaraglioniAndDistantCapri();
    this.buildYachtsAndSeagulls();
  }

  private createSoftHaloTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,244,210,1)');
    g.addColorStop(0.28, 'rgba(255,190,100,0.52)');
    g.addColorStop(0.68, 'rgba(255,140,45,0.12)');
    g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public setTimeLighting(villaEmissive: number, duskBlend: number): void {
    for (const mat of this.warmWindowMats) {
      mat.emissiveIntensity = villaEmissive;
    }
    this.lampBulbMat.emissiveIntensity = 0.35 + duskBlend * 5.2;
    this.lampHaloMat.opacity = THREE.MathUtils.clamp(duskBlend * 0.85, 0.0, 0.85);
    if (this.fireflyMat && this.fireflyPoints) {
      const ffVis = THREE.MathUtils.smoothstep(duskBlend, 0.18, 0.88);
      this.fireflyMat.opacity = ffVis * 0.78;
      this.fireflyMat.size = 0.22 + ffVis * 0.18;
      this.fireflyPoints.visible = ffVis > 0.01;
    }
  }

  public setFirefliesSuppressed(suppressed: boolean): void {
    if (!this.fireflyPoints || !this.fireflyMat) return;
    if (suppressed) {
      this.fireflyPoints.visible = false;
    } else {
      this.fireflyPoints.visible = this.fireflyMat.opacity > 0.01;
    }
  }

  public update(time: number, tideHeight = 0): void {
    for (const b of this.boats) {
      b.group.position.y = b.baseY + tideHeight + Math.sin(time * 1.15 + b.phase) * 0.22;
      b.group.rotation.z = Math.sin(time * 0.92 + b.phase) * b.rollAmp;
      b.group.rotation.x = Math.cos(time * 0.78 + b.phase * 1.3) * (b.rollAmp * 0.65);
    }

    if (this.fireflyPoints) {
      this.fireflyPoints.position.y = Math.sin(time * 1.1) * 0.45;
    }

    for (const bird of this.birds) {
      const ang = time * bird.speed + bird.phase;
      const x = bird.center.x + Math.cos(ang) * bird.radius;
      const z = bird.center.z + Math.sin(ang) * bird.radius;
      const y = bird.altitude + Math.sin(ang * 2.2) * 3.5;
      bird.group.position.set(x, y, z);
      bird.group.rotation.y = -ang;
      const flap = Math.sin(time * 6.5 + bird.phase * 3.0) * 0.42;
      bird.leftWing.rotation.z = flap;
      bird.rightWing.rotation.z = -flap;
    }
  }

  private buildRoadAndCurbs(): void {
    const segs = 1280;
    const hw = this.track.halfWidth;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const xs = [-hw, -hw * 0.5, 0, hw * 0.5, hw];
    const crownY = [0, 0.05, 0.08, 0.05, 0];
    const us = [0, 0.25, 0.5, 0.75, 1];
    const cols = xs.length;

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const smp = this.track.sampleAtU(u);
      const vCoord = (u * this.track.totalLength) / 14.0;

      for (let c = 0; c < cols; c++) {
        positions.push(
          smp.pos.x + smp.right.x * xs[c] + smp.up.x * crownY[c],
          smp.pos.y + smp.right.y * xs[c] + smp.up.y * crownY[c],
          smp.pos.z + smp.right.z * xs[c] + smp.up.z * crownY[c]
        );
        normals.push(smp.up.x, smp.up.y, smp.up.z);
        uvs.push(us[c], vCoord);
      }

      if (i < segs) {
        for (let c = 0; c < cols - 1; c++) {
          const a = i * cols + c;
          const b = a + 1;
          const d = (i + 1) * cols + c;
          const e = d + 1;
          indices.push(a, b, d, b, e, d);
        }
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);

    // REAL PHOTOGRAPHED 2K POLY HAVEN ASPHALT + ITALIAN HIGHWAY STRIPES!
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.assets.asphaltRoad.map,
      normalMap: this.assets.asphaltRoad.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.assets.asphaltRoad.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      color: '#a8acb2',
      envMapIntensity: 0.45,
    });

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    // Solid stone roadbed slab & raised Italian limestone curbs
    const slabPos: number[] = [];
    const slabUvs: number[] = [];
    const slabIdx: number[] = [];
    const profile: [number, number][] = [
      [-hw - 0.85, -1.6],
      [-hw - 0.85, 0.22],
      [-hw - 0.05, 0.22],
      [-hw + 0.05, 0.0],
      [hw - 0.05, 0.0],
      [hw + 0.05, 0.22],
      [hw + 0.85, 0.22],
      [hw + 0.85, -1.6],
    ];
    const pCount = profile.length;

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const smp = this.track.sampleAtU(u);
      const vCoord = (u * this.track.totalLength) / 6.5;

      for (let j = 0; j < pCount; j++) {
        const [lx, ly] = profile[j];
        slabPos.push(
          smp.pos.x + smp.right.x * lx + smp.up.x * ly,
          smp.pos.y + smp.right.y * lx + smp.up.y * ly,
          smp.pos.z + smp.right.z * lx + smp.up.z * ly
        );
        slabUvs.push(vCoord, j * 0.35);
      }

      if (i < segs) {
        for (let j = 0; j < pCount - 1; j++) {
          if (j === 3) continue;
          const a = i * pCount + j;
          const b = a + 1;
          const d = (i + 1) * pCount + j;
          const e = d + 1;
          slabIdx.push(a, d, b, b, d, e);
        }
        const a = i * pCount + (pCount - 1);
        const b = i * pCount;
        const d = (i + 1) * pCount + (pCount - 1);
        const e = (i + 1) * pCount;
        slabIdx.push(a, d, b, b, d, e);
      }
    }

    const slabGeo = new THREE.BufferGeometry();
    slabGeo.setAttribute('position', new THREE.Float32BufferAttribute(slabPos, 3));
    slabGeo.setAttribute('uv', new THREE.Float32BufferAttribute(slabUvs, 2));
    slabGeo.setIndex(slabIdx);
    slabGeo.computeVertexNormals();

    const masonryMat = new THREE.MeshStandardMaterial({
      map: this.assets.stone.map,
      normalMap: this.assets.stone.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.assets.stone.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.32,
      color: '#e5dac8',
    });

    const slabMesh = new THREE.Mesh(slabGeo, masonryMat);
    slabMesh.receiveShadow = true;
    slabMesh.castShadow = true;
    this.group.add(slabMesh);
  }

  private buildParapetWallsAndRealLamps(): void {
    const hw = this.track.halfWidth;
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.assets.stone.map,
      normalMap: this.assets.stone.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.assets.stone.roughnessMap,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.30,
      color: '#eae0cf',
    });

    const wallSegs = 820;
    const buildParapet = (prof: [number, number][], includeFn: (u: number, inTun: number, onVia: number, zone: string) => boolean) => {
      const wPos: number[] = [];
      const wUvs: number[] = [];
      const wIdx: number[] = [];
      let vCursor = 0;
      let openStrip = false;

      for (let i = 0; i <= wallSegs; i++) {
        const u = i / wallSegs;
        const smp = this.track.sampleAtU(u);
        if (!includeFn(u, smp.inTunnel, smp.onViaduct, smp.zone)) {
          openStrip = false;
          continue;
        }
        const vCoord = (u * this.track.totalLength) / 4.2;
        const ringStart = vCursor;
        for (let j = 0; j < prof.length; j++) {
          const [lx, ly] = prof[j];
          wPos.push(
            smp.pos.x + smp.right.x * lx + smp.up.x * ly,
            smp.pos.y + smp.right.y * lx + smp.up.y * ly,
            smp.pos.z + smp.right.z * lx + smp.up.z * ly
          );
          wUvs.push(vCoord, j * 0.25);
          vCursor++;
        }
        if (openStrip) {
          const prevStart = ringStart - prof.length;
          for (let j = 0; j < prof.length - 1; j++) {
            const a = prevStart + j;
            const b = prevStart + j + 1;
            const d = ringStart + j;
            const e = ringStart + j + 1;
            wIdx.push(a, d, b, b, d, e);
          }
        }
        openStrip = true;
      }

      if (wIdx.length === 0) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(wUvs, 2));
      geo.setIndex(wIdx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, stoneMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };

    // Ocean-side stone coastal parapet (lower rustic jungle edge inside the dense jungle ravine!)
    buildParapet(
      [
        [hw + 0.32, 0.16],
        [hw + 0.32, 0.96],
        [hw + 0.86, 0.96],
        [hw + 0.86, -0.35],
      ],
      (_u, inTun, _onVia, zone) => inTun <= 0.48 && zone !== 'jungle'
    );

    // Inner stone retaining wall along Amalfi/Positano/Mountain cliff cut (open mossy jungle banks in jungle zone!)
    buildParapet(
      [
        [-hw - 1.15, -0.45],
        [-hw - 1.15, 2.35],
        [-hw - 0.34, 2.35],
        [-hw - 0.34, 0.16],
      ],
      (_u, inTun, onVia, zone) => inTun <= 0.45 && onVia <= 0.25 && zone !== 'tuscan' && zone !== 'jungle'
    );

    // Low inner stone parapet along viaduct & sunlit Tuscan ridge
    buildParapet(
      [
        [-hw - 0.86, -0.35],
        [-hw - 0.86, 0.96],
        [-hw - 0.32, 0.96],
        [-hw - 0.32, 0.16],
      ],
      (_u, _inTun, onVia, zone) => onVia > 0.25 || zone === 'tuscan'
    );

    // Authentic Italian roadside white-and-red reflector delineator posts every 22m (electric 60fps speed sensation!)
    const postGeo = new THREE.BoxGeometry(0.11, 0.72, 0.06);
    const postMat = new THREE.MeshStandardMaterial({ color: '#e6e4de', roughness: 0.65 });
    const reflGeo = new THREE.BoxGeometry(0.12, 0.14, 0.07);
    const reflRedMat = new THREE.MeshStandardMaterial({ color: '#d8161a', emissive: new THREE.Color('#ff1e1e'), emissiveIntensity: 0.65, roughness: 0.25 });
    const postStep = 22;
    const postCount = Math.floor(this.track.totalLength / postStep);
    const postMatrices: THREE.Matrix4[] = [];
    const reflMatrices: THREE.Matrix4[] = [];
    const pm = new THREE.Matrix4();
    const pBasis = new THREE.Matrix4();
    const pScale = new THREE.Vector3(1, 1, 1);

    for (let i = 0; i < postCount; i++) {
      const smp = this.track.sampleAtS(i * postStep + 8);
      if (smp.inTunnel > 0.3) continue;
      pBasis.makeBasis(smp.right.clone().negate(), smp.up, smp.tangent);
      const q = new THREE.Quaternion().setFromRotationMatrix(pBasis);
      const pPos = smp.pos.clone().addScaledVector(smp.right, hw + 0.14).addScaledVector(smp.up, 0.56);
      pm.compose(pPos, q, pScale);
      postMatrices.push(pm.clone());
      pm.compose(pPos.clone().addScaledVector(smp.up, 0.20), q, pScale);
      reflMatrices.push(pm.clone());
    }
    const postInst = new THREE.InstancedMesh(postGeo, postMat, postMatrices.length);
    const reflInst = new THREE.InstancedMesh(reflGeo, reflRedMat, reflMatrices.length);
    postMatrices.forEach((mat, i) => postInst.setMatrixAt(i, mat));
    reflMatrices.forEach((mat, i) => reflInst.setMatrixAt(i, mat));
    this.group.add(postInst, reflInst);

    // REAL PHOTOGRAMMETRY EUROPEAN WROUGHT-IRON STREETLAMPS (optimized 1.6K tris!)
    const lampInstances: InstanceTransform[] = [];
    const bulbPositions: THREE.Vector3[] = [];
    const step = 76;
    const count = Math.floor(this.track.totalLength / step);
    const basis = new THREE.Matrix4();

    const lampBox = new THREE.Box3().setFromObject(this.assets.streetLamp);
    const lampNativeH = Math.max(0.5, lampBox.max.y - lampBox.min.y);
    const lampScale = 5.4 / lampNativeH;

    for (let i = 0; i < count; i++) {
      const smp = this.track.sampleAtS(i * step + 18);
      if (smp.inTunnel > 0.25) continue;
      const p = smp.pos.clone().addScaledVector(smp.right, hw + 0.62).addScaledVector(smp.up, 0.92);
      basis.makeBasis(smp.right.clone().negate(), smp.up, smp.tangent);
      const q = new THREE.Quaternion().setFromRotationMatrix(basis);
      lampInstances.push({
        pos: p,
        quat: q,
        scale: new THREE.Vector3(lampScale, lampScale, lampScale),
      });
      bulbPositions.push(p.clone().addScaledVector(smp.up, 4.95));
    }

    instantiateModel(this.assets.streetLamp, lampInstances, this.group, true, false);

    // Glowing warm amber glass lantern bulbs + night-blooming crossed additive glow halos!
    const bulbGeo = new THREE.SphereGeometry(0.20, 8, 6);
    const bulbs = new THREE.InstancedMesh(bulbGeo, this.lampBulbMat, bulbPositions.length);
    const haloGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const halosA = new THREE.InstancedMesh(haloGeo, this.lampHaloMat, bulbPositions.length);
    const halosB = new THREE.InstancedMesh(haloGeo, this.lampHaloMat, bulbPositions.length);
    const m = new THREE.Matrix4();
    const idQ = new THREE.Quaternion();
    const rot90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 0.5);
    const one = new THREE.Vector3(1, 1, 1);
    bulbPositions.forEach((bp, idx) => {
      m.compose(bp, idQ, one);
      bulbs.setMatrixAt(idx, m);
      halosA.setMatrixAt(idx, m);
      m.compose(bp, rot90, one);
      halosB.setMatrixAt(idx, m);
    });
    this.group.add(bulbs, halosA, halosB);
  }

  /** Exact vertical raycast onto actual terrain meshes so ZERO trees, shrubs, or ferns EVER float in mid-air! */
  private sampleTerrainY(x: number, z: number, minY = 2.2): number | null {
    this.rayOrigin.set(x, 700, z);
    this.terrainRaycaster.set(this.rayOrigin, this.rayDown);
    const hits = this.terrainRaycaster.intersectObjects(this.terrainMeshes, false);
    if (hits.length === 0) return null;
    const y = hits[0].point.y;
    if (y < minY) return null;
    return y;
  }

  private setTerrainRaycastDoubleSided(enable: boolean): void {
    for (const m of this.terrainMeshes) {
      const mat = m.material;
      if (mat instanceof THREE.Material) {
        mat.side = enable ? THREE.DoubleSide : THREE.FrontSide;
      }
    }
  }

  /** Grand Curve-Conforming Multi-Arch Roman/Italian Limestone Coastal Viaduct Bridge over the Turquoise Cove */
  private buildViaduct(): void {
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.assets.stone.map,
      normalMap: this.assets.stone.normalMap,
      normalScale: new THREE.Vector2(0.90, 0.90),
      roughnessMap: this.assets.stone.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.28,
      color: '#e5d8c3',
    });

    const travertineMat = new THREE.MeshStandardMaterial({
      map: this.assets.stone.map,
      normalMap: this.assets.stone.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.assets.stone.roughnessMap,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.30,
      color: '#efe6d5',
    });

    const hw = this.track.halfWidth;
    const uStart = this.track.viaductStartU;
    const uEnd = this.track.viaductEndU;

    // 1. Continuous Spline-Conforming Curved Stone Bridge Deck Fascia, Sculpted Cornice & Soffit (ZERO gap!)
    const deckSegs = 72;
    const deckProfile: [number, number][] = [
      [-hw - 0.86, 0.22],
      [-hw - 1.18, 0.02],
      [-hw - 1.18, -0.44],
      [-hw - 0.94, -0.58],
      [-hw - 0.94, -2.35],
      [hw + 0.94, -2.35],
      [hw + 0.94, -0.58],
      [hw + 1.18, -0.44],
      [hw + 1.18, 0.02],
      [hw + 0.86, 0.22],
    ];
    const dPos: number[] = [];
    const dUvs: number[] = [];
    const dIdx: number[] = [];
    const pLen = deckProfile.length;

    for (let i = 0; i <= deckSegs; i++) {
      const u = THREE.MathUtils.lerp(uStart - 0.004, uEnd + 0.004, i / deckSegs);
      const smp = this.track.sampleAtU(u);
      const vCoord = (i / deckSegs) * 42.0;
      for (let j = 0; j < pLen; j++) {
        const [lx, ly] = deckProfile[j];
        dPos.push(
          smp.pos.x + smp.right.x * lx + smp.up.x * ly,
          smp.pos.y + smp.right.y * lx + smp.up.y * ly,
          smp.pos.z + smp.right.z * lx + smp.up.z * ly
        );
        dUvs.push(vCoord, j * 0.22);
      }
      if (i < deckSegs) {
        for (let j = 0; j < pLen - 1; j++) {
          const a = i * pLen + j;
          const b = a + 1;
          const c = (i + 1) * pLen + j;
          const d = c + 1;
          dIdx.push(a, c, b, b, c, d);
        }
      }
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dUvs, 2));
    deckGeo.setIndex(dIdx);
    deckGeo.computeVertexNormals();
    const deckMesh = new THREE.Mesh(deckGeo, travertineMat);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    this.group.add(deckMesh);

    // 2. 20 Tight Curve-Hugging Roman Limestone Spans, Tapered Piers, Sea-Level Cutwaters & Parapet Pilasters!
    const spans = 20;
    const pierPts: { pos: THREE.Vector3; right: THREE.Vector3; tan: THREE.Vector3 }[] = [];

    for (let i = 0; i <= spans; i++) {
      const u = THREE.MathUtils.lerp(uStart, uEnd, i / spans);
      const smp = this.track.sampleAtU(u);
      pierPts.push({ pos: smp.pos.clone(), right: smp.right.clone(), tan: smp.tangent.clone() });

      const basis = new THREE.Matrix4().makeBasis(smp.right.clone().negate(), new THREE.Vector3(0, 1, 0), smp.tangent);
      const q = new THREE.Quaternion().setFromRotationMatrix(basis);

      // Tall monumental stone pier descending cleanly into the ocean seafloor (y = -12m)
      const pierH = smp.pos.y + 12.0;
      const pierGeo = new THREE.BoxGeometry(this.track.roadWidth + 1.35, pierH, 3.1);
      const pier = new THREE.Mesh(pierGeo, stoneMat);
      pier.position.set(smp.pos.x, smp.pos.y - pierH * 0.5 - 2.1, smp.pos.z);
      pier.quaternion.copy(q);
      pier.castShadow = true;
      pier.receiveShadow = true;
      this.group.add(pier);

      // Flared stone sea-level cutwater foundation plinth where ocean tides break around the pier!
      const cutBase = new THREE.Mesh(new THREE.BoxGeometry(this.track.roadWidth + 2.8, 12.5, 4.6), stoneMat);
      cutBase.position.set(smp.pos.x, -3.2, smp.pos.z);
      cutBase.quaternion.copy(q);
      cutBase.receiveShadow = true;
      this.group.add(cutBase);

      // Sculpted travertine pier capital right below arch springings
      const cap = new THREE.Mesh(new THREE.BoxGeometry(this.track.roadWidth + 2.0, 1.15, 3.85), travertineMat);
      cap.position.set(smp.pos.x, smp.pos.y - 2.45, smp.pos.z);
      cap.quaternion.copy(q);
      this.group.add(cap);

      // Rhythmic architectural stone parapet pilaster posts crowning BOTH sides of the bridge deck!
      for (const side of [-1, 1]) {
        const postPos = smp.pos
          .clone()
          .addScaledVector(smp.right, side * (hw + 0.62))
          .addScaledVector(smp.up, 0.72);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.38, 0.78), travertineMat);
        post.position.copy(postPos);
        post.quaternion.copy(q);
        post.castShadow = true;
        post.receiveShadow = true;
        this.group.add(post);

        const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.94), travertineMat);
        capTop.position.copy(postPos).addScaledVector(smp.up, 0.75);
        capTop.quaternion.copy(q);
        this.group.add(capTop);
      }
    }

    // 3. Vaulted Semicircular Limestone Arches tucked tightly beneath the curved bridge deck (ZERO sideways overhang!)
    for (let i = 0; i < spans; i++) {
      const a = pierPts[i];
      const b = pierPts[i + 1];
      const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
      const spanDist = a.pos.distanceTo(b.pos);
      const dir = b.pos.clone().sub(a.pos).normalize();
      const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
      const basis = new THREE.Matrix4().makeBasis(right.clone().negate(), new THREE.Vector3(0, 1, 0), dir);
      const quat = new THREE.Quaternion().setFromRotationMatrix(basis);

      const halfSpan = spanDist * 0.5;
      const archR = Math.min(halfSpan - 1.15, 11.5);
      const archShape = new THREE.Shape();
      archShape.moveTo(-halfSpan, 0);
      archShape.lineTo(halfSpan, 0);
      archShape.lineTo(halfSpan, -archR - 1.8);
      archShape.lineTo(archR, -archR - 1.8);
      archShape.absarc(0, -archR - 1.8, archR, 0, Math.PI, false);
      archShape.lineTo(-halfSpan, -archR - 1.8);
      archShape.closePath();

      // Strictly narrower than the continuous spline deck fascia so curves NEVER leak past the road edge!
      const depth = this.track.roadWidth + 0.85;
      const archGeo = new THREE.ExtrudeGeometry(archShape, {
        depth,
        bevelEnabled: false,
        curveSegments: 20,
      });
      archGeo.translate(0, 0, -depth * 0.5);
      archGeo.rotateY(Math.PI / 2);

      const uvAttr = archGeo.attributes.uv;
      for (let k = 0; k < uvAttr.count; k++) {
        uvAttr.setXY(k, uvAttr.getX(k) * 0.16, uvAttr.getY(k) * 0.16);
      }

      const archMesh = new THREE.Mesh(archGeo, stoneMat);
      archMesh.position.set(mid.x, mid.y - 2.05, mid.z);
      archMesh.quaternion.copy(quat);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      this.group.add(archMesh);
    }
  }

  private buildMountainTunnel(uStart: number, uEnd: number): void {
    const rings = 72;
    const archPts = 22;
    const radiusX = this.track.halfWidth + 1.65;
    const radiusY = 7.4;

    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];

    for (let i = 0; i <= rings; i++) {
      const u = THREE.MathUtils.lerp(uStart, uEnd, i / rings);
      const smp = this.track.sampleAtU(u);
      const vCoord = (i / rings) * 28.0;

      for (let j = 0; j <= archPts; j++) {
        // Bury both lower tunnel walls firmly below the stone curb (-1.1m) so zero sky/sea ever leaks along tunnel edges!
        const ang = THREE.MathUtils.lerp(-0.26, Math.PI + 0.26, j / archPts);
        const lx = Math.cos(ang) * radiusX;
        const ly = Math.sin(ang) * radiusY + 0.9;
        pos.push(
          smp.pos.x + smp.right.x * lx + smp.up.x * ly,
          smp.pos.y + smp.right.y * lx + smp.up.y * ly,
          smp.pos.z + smp.right.z * lx + smp.up.z * ly
        );
        uvs.push(j / archPts, vCoord);
      }

      if (i < rings) {
        const stride = archPts + 1;
        for (let j = 0; j < archPts; j++) {
          const a = i * stride + j;
          const b = a + 1;
          const d = (i + 1) * stride + j;
          const e = d + 1;
          idx.push(a, b, d, b, e, d);
        }
      }
    }

    const tunGeo = new THREE.BufferGeometry();
    tunGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tunGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    tunGeo.setIndex(idx);
    tunGeo.computeVertexNormals();

    const tunMat = new THREE.MeshStandardMaterial({
      map: this.textures.tunnelWall.map,
      normalMap: this.textures.tunnelWall.normalMap,
      roughnessMap: this.textures.tunnelWall.roughnessMap,
      roughness: 0.85,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    const tunMesh = new THREE.Mesh(tunGeo, tunMat);
    tunMesh.receiveShadow = true;
    this.group.add(tunMesh);

    const portalMat = new THREE.MeshStandardMaterial({
      map: this.assets.stone.map,
      normalMap: this.assets.stone.normalMap,
      roughnessMap: this.assets.stone.roughnessMap,
      roughness: 0.94,
      envMapIntensity: 0.28,
      color: '#dfd2bc',
    });

    const portalShape = new THREE.Shape();
    portalShape.moveTo(-radiusX - 5.5, -2.5);
    portalShape.lineTo(radiusX + 5.5, -2.5);
    portalShape.lineTo(radiusX + 5.5, radiusY + 5.2);
    portalShape.lineTo(-radiusX - 5.5, radiusY + 5.2);
    portalShape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(radiusX, -1.0);
    hole.lineTo(radiusX, 0.9);
    hole.absellipse(0, 0.9, radiusX, radiusY, 0, Math.PI, false, 0);
    hole.lineTo(-radiusX, -1.0);
    hole.closePath();
    portalShape.holes.push(hole);

    const portalGeo = new THREE.ExtrudeGeometry(portalShape, {
      depth: 3.4,
      bevelEnabled: true,
      bevelThickness: 0.35,
      bevelSize: 0.3,
      bevelSegments: 2,
      curveSegments: 22,
    });
    portalGeo.translate(0, 0, -1.7);
    const uvAttr = portalGeo.attributes.uv;
    for (let k = 0; k < uvAttr.count; k++) {
      uvAttr.setXY(k, uvAttr.getX(k) * 0.14, uvAttr.getY(k) * 0.14);
    }

    for (const uEndPt of [uStart, uEnd]) {
      const smp = this.track.sampleAtU(uEndPt);
      const portal = new THREE.Mesh(portalGeo, portalMat);
      portal.position.copy(smp.pos);
      const basis = new THREE.Matrix4().makeBasis(smp.right.clone().negate(), smp.up, smp.tangent);
      portal.quaternion.setFromRotationMatrix(basis);
      portal.castShadow = true;
      portal.receiveShadow = true;
      this.group.add(portal);
    }

    const fixtureCount = 18;
    const housingGeo = new THREE.BoxGeometry(1.4, 0.22, 2.2);
    const lensGeo = new THREE.BoxGeometry(1.15, 0.14, 1.9);
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#1d1e22', roughness: 0.5, metalness: 0.6 });

    for (let i = 1; i < fixtureCount; i++) {
      const u = THREE.MathUtils.lerp(uStart + 0.004, uEnd - 0.004, i / fixtureCount);
      const smp = this.track.sampleAtU(u);
      const basis = new THREE.Matrix4().makeBasis(smp.right.clone().negate(), smp.up, smp.tangent);
      const q = new THREE.Quaternion().setFromRotationMatrix(basis);

      const p = smp.pos.clone().addScaledVector(smp.up, radiusY + 0.55);
      const hMesh = new THREE.Mesh(housingGeo, darkMetal);
      hMesh.position.copy(p);
      hMesh.quaternion.copy(q);

      const lMesh = new THREE.Mesh(lensGeo, this.tunnelLampMat);
      lMesh.position.copy(p).addScaledVector(smp.up, -0.1);
      lMesh.quaternion.copy(q);
      this.group.add(hMesh, lMesh);
    }
  }

  /**
   * Spline-conforming coastal cliffs with REAL PHOTOGRAPHED 2K Poly Haven cliff_side PBR
   * + 78 REAL 3D PHOTOGRAMMETRY limestone rock crags (rock_face_01) jutting organically along the coast!
   */
  private buildSplineConformingCliffsAndPhotogrammetryRocks(): void {
    const segs = 480;
    const hw = this.track.halfWidth + 0.82;

    // Authentic Italian coastal limestone & Mediterranean maquis grass-rock hillside PBR!
    const rockMat = new THREE.MeshStandardMaterial({
      map: this.assets.hillside.map,
      normalMap: this.assets.hillside.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: this.assets.hillside.roughnessMap,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.22,
      vertexColors: true,
    });

    const pushColorForTerrain = (
      colors: number[],
      y: number,
      slopeFactor: number,
      zone: string,
      noiseVal: number
    ) => {
      // Natural pale Italian Amalfi limestone grey-cream + deep rich shaded mossy rainforest loam in Jungle Crossing!
      const rockR = 0.84, rockG = 0.82, rockB = 0.77;
      const greenR = zone === 'jungle' ? 0.14 : zone === 'tuscan' ? 0.66 : 0.58;
      const greenG = zone === 'jungle' ? 0.32 : zone === 'tuscan' ? 0.76 : 0.72;
      const greenB = zone === 'jungle' ? 0.11 : zone === 'tuscan' ? 0.44 : 0.48;

      let grassBlend =
        zone === 'jungle'
          ? 0.98
          : THREE.MathUtils.clamp((1 - slopeFactor) * 1.05 + noiseVal * 0.28, 0.15, 1.0);
      if (y < 3.5) grassBlend *= Math.max(0, (y - 0.5) / 3.0);

      const r = THREE.MathUtils.lerp(rockR, greenR, grassBlend);
      const g = THREE.MathUtils.lerp(rockG, greenG, grassBlend);
      const b = THREE.MathUtils.lerp(rockB, greenB, grassBlend);
      colors.push(r, g, b);
    };

    // 1. Outer Coastal Cliff & Mountain Drop-Off Skirt (+right plunging into Tyrrhenian Sea)
    const outerSteps = [0, 4.5, 12, 24, 42, 68, 105, 160, 230];
    const oPos: number[] = [];
    const oCol: number[] = [];
    const oUvs: number[] = [];
    const oIdx: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const smp = this.track.sampleAtU(u);
      const via = smp.onViaduct;
      const tun = smp.inTunnel;

      for (let j = 0; j < outerSteps.length; j++) {
        const d = outerSteps[j];
        const wx = smp.pos.x + smp.right.x * (hw + d);
        const wz = smp.pos.z + smp.right.z * (hw + d);
        const n = fbm2(wx, wz);

        let wy: number;
        if (j === 0) {
          wy = THREE.MathUtils.lerp(smp.pos.y - 0.35, -7.5, via);
          if (tun > 0.02) wy = THREE.MathUtils.lerp(wy, smp.pos.y + 8.5, tun);
        } else {
          const frac = j / (outerSteps.length - 1);
          const cliffDrop = Math.pow(frac, 0.82) * (smp.pos.y + 13.5);
          wy = smp.pos.y - 0.6 - cliffDrop + n * (5.5 * Math.sin(frac * Math.PI));
          if (smp.zone === 'jungle' && j <= 3) {
            // Lush flat jungle shoulder outside road so right-side jungle trees & palms root naturally!
            wy = smp.pos.y - 0.4 - j * 0.65 + n * 1.4;
          }
          if (tun > 0.02) {
            const promY = smp.pos.y + 18 * Math.exp(-d * 0.045) - d * 0.34 + n * 7;
            wy = THREE.MathUtils.lerp(wy, promY, tun);
          }
          if (via > 0.02) wy = THREE.MathUtils.lerp(wy, -8.5 + n * 1.6, via);
        }

        if (tun < 0.15 && j <= 2) {
          wy = Math.min(wy, smp.pos.y - 0.35 - j * 1.4);
        }

        oPos.push(wx, wy, wz);
        oUvs.push((u * this.track.totalLength) / 26.0, d / 24.0);
        pushColorForTerrain(oCol, wy, j >= 1 && j <= 5 ? 0.82 : 0.38, smp.zone, n);
      }

      if (i < segs) {
        const st = outerSteps.length;
        for (let j = 0; j < st - 1; j++) {
          const a = i * st + j;
          const b = a + 1;
          const c = (i + 1) * st + j;
          const d = c + 1;
          oIdx.push(a, b, c, b, d, c);
        }
      }
    }

    const outerGeo = new THREE.BufferGeometry();
    outerGeo.setAttribute('position', new THREE.Float32BufferAttribute(oPos, 3));
    outerGeo.setAttribute('color', new THREE.Float32BufferAttribute(oCol, 3));
    outerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(oUvs, 2));
    outerGeo.setIndex(oIdx);
    outerGeo.computeVertexNormals();
    const outerMesh = new THREE.Mesh(outerGeo, rockMat);
    outerMesh.receiveShadow = true;
    outerMesh.castShadow = false;
    this.group.add(outerMesh);
    this.terrainMeshes.push(outerMesh);

    // 2. Inner Towering Italian Mountains, Cliffs & Terraced Hillsides
    const innerFracs = [0.0, 0.03, 0.08, 0.16, 0.27, 0.41, 0.57, 0.74, 0.90, 1.0];
    const iPos: number[] = [];
    const iCol: number[] = [];
    const iUvs: number[] = [];
    const iIdx: number[] = [];
    const centerPeak = new THREE.Vector3(35, 295, 140);

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const smp = this.track.sampleAtU(u);
      const via = smp.onViaduct;
      const tun = smp.inTunnel;

      const edgeX = smp.pos.x - smp.right.x * hw;
      const edgeZ = smp.pos.z - smp.right.z * hw;

      for (let j = 0; j < innerFracs.length; j++) {
        const f = innerFracs[j];
        const wx = THREE.MathUtils.lerp(edgeX, centerPeak.x, f);
        const wz = THREE.MathUtils.lerp(edgeZ, centerPeak.z, f);
        const n = fbm2(wx, wz);

        let wy: number;
        if (j === 0) {
          wy = THREE.MathUtils.lerp(smp.pos.y - 0.3, -6.0, via);
          if (tun > 0.02) wy = THREE.MathUtils.lerp(wy, smp.pos.y + 8.0, tun);
        } else {
          const climbCurve = Math.pow(f, 0.76);
          const ridgeHeight = THREE.MathUtils.lerp(smp.pos.y + 5.0, centerPeak.y, climbCurve);
          const cliffBoost =
            smp.zone === 'mountain'
              ? 42 * Math.sin(Math.min(1, f * 2.1) * Math.PI * 0.65)
              : smp.zone === 'tuscan'
                ? 8 * Math.sin(f * Math.PI)
                : 22 * Math.sin(Math.min(1, f * 2.4) * Math.PI * 0.5);
          wy = ridgeHeight + cliffBoost * (1 - f * 0.45) + n * (26 * Math.sin(f * Math.PI));

          if (via > 0.02 && f < 0.34) {
            const coveDip = Math.cos((f / 0.34) * Math.PI * 0.5);
            const coveY = THREE.MathUtils.lerp(-5.5, smp.pos.y + 18, Math.pow(f / 0.34, 1.9));
            wy = THREE.MathUtils.lerp(wy, coveY, via * coveDip);
          }

          if (tun > 0.02 && f < 0.45) {
            wy = Math.max(wy, smp.pos.y + 30 + n * 8);
          }
        }

        iPos.push(wx, wy, wz);
        const distInland = Math.hypot(wx - edgeX, wz - edgeZ);
        iUvs.push((u * this.track.totalLength) / 34.0, (distInland + wy * 0.65) / 32.0);
        pushColorForTerrain(
          iCol,
          wy,
          (j >= 1 && j <= 3 && smp.zone !== 'tuscan') || wy > 175 ? 0.78 : 0.25,
          smp.zone,
          n
        );
      }

      if (i < segs) {
        const st = innerFracs.length;
        for (let j = 0; j < st - 1; j++) {
          const a = i * st + j;
          const b = a + 1;
          const c = (i + 1) * st + j;
          const d = c + 1;
          iIdx.push(a, c, b, b, c, d);
        }
      }
    }

    const innerGeo = new THREE.BufferGeometry();
    innerGeo.setAttribute('position', new THREE.Float32BufferAttribute(iPos, 3));
    innerGeo.setAttribute('color', new THREE.Float32BufferAttribute(iCol, 3));
    innerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(iUvs, 2));
    innerGeo.setIndex(iIdx);
    innerGeo.computeVertexNormals();
    const innerMesh = new THREE.Mesh(innerGeo, rockMat);
    innerMesh.receiveShadow = true;
    innerMesh.castShadow = false;
    this.group.add(innerMesh);
    this.terrainMeshes.push(innerMesh);

    // 3. Solid Mountain Rock Headland Caps over BOTH Coastal Galleria & High Alpine Summit Tunnel (zero floating edges!)
    const buildTunnelCap = (u0: number, u1: number, peakAdd: number) => {
      const tSegs = 36;
      const capCross = [-36, -22, -12, -6, 0, 5.5, 9.2];
      const cPos: number[] = [];
      const cCol: number[] = [];
      const cUvs: number[] = [];
      const cIdx: number[] = [];

      for (let i = 0; i <= tSegs; i++) {
        const fAlong = i / tSegs;
        const u = THREE.MathUtils.lerp(u0 + 0.001, u1 - 0.001, fAlong);
        const smp = this.track.sampleAtU(u);
        const archEnvelope = Math.pow(Math.sin(fAlong * Math.PI), 0.75);

        for (let j = 0; j < capCross.length; j++) {
          const lx = capCross[j];
          const wx = smp.pos.x + smp.right.x * lx;
          const wz = smp.pos.z + smp.right.z * lx;
          const n = fbm2(wx, wz);

          let wy: number;
          if (j === capCross.length - 1) {
            // Tuck outer seaward edge firmly down into the coastal cliff face (never floating in the air!)
            wy = smp.pos.y - 6.0;
          } else {
            const acrossBell = Math.cos(THREE.MathUtils.clamp(lx / 24, -1, 1) * Math.PI * 0.5);
            wy =
              smp.pos.y +
              8.8 +
              peakAdd * archEnvelope * Math.max(0.2, acrossBell) +
              n * 5.0 * archEnvelope +
              (lx < 0 ? Math.abs(lx) * 0.58 : -lx * 0.45);
          }
          cPos.push(wx, wy, wz);
          cUvs.push(fAlong * 10, (lx + 36) / 18);
          pushColorForTerrain(cCol, wy, 0.72, 'mountain', n);
        }

        if (i < tSegs) {
          const st = capCross.length;
          for (let j = 0; j < st - 1; j++) {
            const a = i * st + j;
            const b = a + 1;
            const c = (i + 1) * st + j;
            const d = c + 1;
            cIdx.push(a, b, c, b, d, c);
          }
        }
      }

      const capGeo = new THREE.BufferGeometry();
      capGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
      capGeo.setAttribute('color', new THREE.Float32BufferAttribute(cCol, 3));
      capGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUvs, 2));
      capGeo.setIndex(cIdx);
      capGeo.computeVertexNormals();
      const capMesh = new THREE.Mesh(capGeo, rockMat);
      capMesh.castShadow = false;
      capMesh.receiveShadow = true;
      this.group.add(capMesh);
    };
    buildTunnelCap(this.track.tunnelStartU, this.track.tunnelEndU, 28);
    buildTunnelCap(this.track.mtnTunnelStartU, this.track.mtnTunnelEndU, 38);

    // 4. OPTIMIZED 3D PHOTOGRAMMETRY LIMESTONE CLIFF OUTCROPS (rock_face_opt.glb: 2.2K tris, receiveShadow only!)
    const rand = mulberry32(99103);
    const rockInstances: InstanceTransform[] = [];
    const rBox = new THREE.Box3().setFromObject(this.assets.rockFace);
    const rSize = Math.max(0.5, rBox.max.y - rBox.min.y);
    const baseRockScale = 5.4 / rSize;

    for (let i = 0; i < 64; i++) {
      const u = (i / 64 + rand() * 0.01) % 1;
      const smp = this.track.sampleAtU(u);
      if (smp.inTunnel > 0.2 || smp.onViaduct > 0.35 || smp.zone === 'tuscan') continue;

      const dist = 10.0 + rand() * 5.0;
      const p = smp.pos.clone().addScaledVector(smp.right, -dist);
      p.y = smp.pos.y + 0.6 + rand() * 2.4;

      const yaw = Math.atan2(smp.right.x, smp.right.z) + (rand() - 0.5) * 0.22;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.10, yaw, (rand() - 0.5) * 0.08));
      const sx = baseRockScale * (1.1 + rand() * 0.7);
      const sy = baseRockScale * (0.85 + rand() * 0.5);
      const sz = baseRockScale * (0.95 + rand() * 0.6);
      rockInstances.push({ pos: p, quat: q, scale: new THREE.Vector3(sx, sy, sz) });
    }
    instantiateModel(this.assets.rockFace, rockInstances, this.group, false, true);
  }

  /** Towering Sculpted Dolomites / Apennine Jagged Limestone Mountain Massifs crowning the Italian Peninsula! */
  private buildAlpineMountainPeaks(): void {
    const peakMat = new THREE.MeshStandardMaterial({
      map: this.assets.cliff.map,
      normalMap: this.assets.cliff.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: this.assets.cliff.roughnessMap,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.16,
      vertexColors: true,
    });

    // Dramatic alpine mountain summits rising 280m..440m above the sea crowning the 6.7 km Italian peninsula!
    const peaks: [number, number, number, number, number][] = [
      [55, 220, 380, 445, 320],
      [-290, 470, 340, 395, 290],
      [345, 520, 320, 375, 280],
      [-360, -250, 310, 345, 275],
      [305, -290, 325, 355, 270],
      [20, 705, 295, 365, 260],
      [-510, 120, 285, 320, 250],
    ];

    for (const [px, pz, rx, h, rz] of peaks) {
      const geo = new THREE.ConeGeometry(1, 1, 32, 12);
      const pos = geo.attributes.position;
      const cols: number[] = [];
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i) + 0.5; // 0..1
        const vz = pos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const crag =
          0.74 +
          0.22 * Math.sin(ang * 3.0 + px * 0.02 + vy * 3.5) +
          0.12 * Math.cos(ang * 5.0 - pz * 0.02 - vy * 6.0) +
          0.06 * Math.sin(ang * 9.0 + vy * 10.0);
        const ySculpt = Math.pow(vy, 0.85) * h * (0.86 + 0.14 * crag);
        pos.setXYZ(i, vx * rx * crag, ySculpt, vz * rz * crag);

        // Pale sun-bleached Italian Dolomite limestone & alpine snow-dusting near high summits, lush pine green below!
        const rockTint = THREE.MathUtils.smoothstep(ySculpt, 120, 260);
        const snowTint = THREE.MathUtils.smoothstep(ySculpt, 290, 375);
        let r = THREE.MathUtils.lerp(0.56, 0.80, rockTint);
        let g = THREE.MathUtils.lerp(0.64, 0.78, rockTint);
        let b = THREE.MathUtils.lerp(0.42, 0.74, rockTint);
        r = THREE.MathUtils.lerp(r, 0.92, snowTint * 0.55);
        g = THREE.MathUtils.lerp(g, 0.94, snowTint * 0.55);
        b = THREE.MathUtils.lerp(b, 0.98, snowTint * 0.55);
        cols.push(r, g, b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, peakMat);
      m.position.set(px, 24, pz);
      m.castShadow = false;
      m.receiveShadow = true;
      this.group.add(m);
      this.terrainMeshes.push(m);
    }
  }

  /** Real Blender 5.2 Multi-Story Positano Italian Villas (merged 9 meshes each!) + Majolica Church */
  private buildPositanoVillageAndChurch(): void {
    const rand = mulberry32(88211);
    const templates = [this.assets.villaA, this.assets.villaB, this.assets.villaC];

    // Collect warm emissive window material references on templates so time-of-day updates all villas instantly!
    const registerWarmWindows = (grp: THREE.Group) => {
      grp.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
          if (o.material.name.includes('WindowWarmLit') || o.material.name.includes('ChurchWin')) {
            if (!this.warmWindowMats.includes(o.material)) {
              this.warmWindowMats.push(o.material);
            }
          }
        }
      });
    };
    templates.forEach(registerWarmWindows);
    registerWarmWindows(this.assets.church);

    // Build GPU InstancedMeshes per villa archetype (now only 9 merged meshes each -> blazing fast!)
    // Cascade dense Positano terraced villas dramatically right down above the stone retaining wall!
    const perArchetype: InstanceTransform[][] = [[], [], []];
    const villaCount = 112;

    for (let i = 0; i < villaCount; i++) {
      const rawT = rand();
      const u = rawT < 0.28 ? 0.88 + (rawT / 0.28) * 0.12 : ((rawT - 0.28) / 0.72) * 0.20;
      const smp = this.track.sampleAtU(u);

      const tier = Math.floor(rand() * 5);
      const inlandDist = 11.4 + tier * 13.5 + rand() * 7.5;

      const p = smp.pos
        .clone()
        .addScaledVector(smp.right, -inlandDist)
        .addScaledVector(smp.tangent, (rand() - 0.5) * 14);
      const hitY = this.sampleTerrainY(p.x, p.z, smp.pos.y + 0.5);
      if (hitY === null) continue;
      p.y = hitY - 0.6;

      // Face balconies & shuttered facades out toward the Mediterranean Sea (+right)
      const yaw = Math.atan2(smp.right.x, smp.right.z) + (rand() - 0.5) * 0.26;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const sc = 0.88 + rand() * 0.34;

      perArchetype[i % 3].push({
        pos: p,
        quat: q,
        scale: new THREE.Vector3(sc, sc * (0.92 + rand() * 0.25), sc),
      });
    }

    for (let k = 0; k < 3; k++) {
      instantiateModel(templates[k], perArchetype[k], this.group, true, true);
    }

    // Place the iconic Blender Santa Maria Assunta Majolica-Domed Positano Church & Campanile right in view!
    const churchSmp = this.track.sampleAtU(0.055);
    const church = this.assets.church.clone(true);
    const cPos = churchSmp.pos.clone().addScaledVector(churchSmp.right, -25);
    cPos.y = churchSmp.pos.y + 9.2;
    church.position.copy(cPos);
    church.rotation.y = Math.atan2(churchSmp.right.x, churchSmp.right.z);
    this.group.add(church);
  }

  private buildTuscanAndMountainVillas(): void {
    const templates = [this.assets.villaA, this.assets.villaC];
    const perArch: InstanceTransform[][] = [[], []];
    const spots = [
      0.38, 0.42, 0.46, 0.56, 0.59, 0.62, // Cozy Italian alpine mountain pass villas & chalets twinkling at night!
      0.82, 0.845, 0.87, 0.895, 0.915, 0.935, // Sunlit Tuscan hilltop & Belvedere coastal villas!
    ];

    spots.forEach((u, idx) => {
      const smp = this.track.sampleAtU(u);
      const p = smp.pos.clone().addScaledVector(smp.right, -(18 + (idx % 3) * 14));
      const hitY = this.sampleTerrainY(p.x, p.z, smp.pos.y + 0.5);
      if (hitY === null) return;
      p.y = hitY - 0.6;
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        Math.atan2(smp.right.x, smp.right.z)
      );
      perArch[idx % 2].push({ pos: p, quat: q, scale: new THREE.Vector3(1.18, 1.10, 1.18) });
    });

    instantiateModel(templates[0], perArch[0], this.group, true, true);
    instantiateModel(templates[1], perArch[1], this.group, true, true);
  }

  /** Real Photogrammetry Mediterranean Trees: Tuscan Cypresses, Umbrella Stone Pines, Gnarled Coastal Oaks & Scanned Shrubs */
  private buildMediterraneanForest(): void {
    const rand = mulberry32(31991);
    const cypressInstances: InstanceTransform[] = [];
    const pineInstances: InstanceTransform[] = [];
    const oakInstances: InstanceTransform[] = [];

    // 1. Iconic Stately Rows of Tuscan Cypresses lining the Tuscan Ridge & Belvedere Descent — 100% raycast-grounded!
    for (let i = 0; i < 64; i++) {
      const u = THREE.MathUtils.lerp(0.80, 0.92, i / 64);
      const smp = this.track.sampleAtU(u);

      const pL = smp.pos.clone().addScaledVector(smp.right, -(this.track.halfWidth + 4.4));
      const hitL = this.sampleTerrainY(pL.x, pL.z, 3.0);
      if (hitL !== null) {
        pL.y = hitL - 0.85;
        const scL = 0.88 + rand() * 0.42;
        cypressInstances.push({
          pos: pL,
          quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
          scale: new THREE.Vector3(scL, scL, scL),
        });
      }

      if (i % 3 === 0 && u > 0.81 && u < 0.89) {
        const pR = smp.pos.clone().addScaledVector(smp.right, this.track.halfWidth + 6.2);
        const hitR = this.sampleTerrainY(pR.x, pR.z, 4.0);
        if (hitR !== null) {
          pR.y = hitR - 1.1;
          const scR = 0.78 + rand() * 0.28;
          cypressInstances.push({
            pos: pR,
            quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
            scale: new THREE.Vector3(scR, scR, scR),
          });
        }
      }
    }

    // Scattered cypresses across Positano gardens, high mountain slopes & Tuscan hillsides — 100% raycast-grounded!
    for (let i = 0; i < 240; i++) {
      const u = rand();
      const smp = this.track.sampleAtU(u);
      if (smp.onViaduct > 0.35 || smp.inTunnel > 0.3 || smp.zone === 'jungle') continue;
      const dist = 14 + rand() * 185;
      const p = smp.pos.clone().addScaledVector(smp.right, -dist);
      const hitY = this.sampleTerrainY(p.x, p.z, 3.5);
      if (hitY === null) continue;
      p.y = hitY - 0.95;
      const sc = 0.84 + rand() * 0.65;
      cypressInstances.push({
        pos: p,
        quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
        scale: new THREE.Vector3(sc, sc, sc),
      });
    }

    // Iconic Mediterranean Umbrella Stone Pines framing Positano, Amalfi cliffs & Mountain Pass — 100% raycast-grounded!
    for (let i = 0; i < 155; i++) {
      const u = rand();
      const smp = this.track.sampleAtU(u);
      if (smp.onViaduct > 0.25 || smp.inTunnel > 0.35 || smp.zone === 'jungle') continue;
      const dist = 12 + rand() * 135;
      const p = smp.pos.clone().addScaledVector(smp.right, -dist);
      const hitY = this.sampleTerrainY(p.x, p.z, 3.5);
      if (hitY === null) continue;
      p.y = hitY - 0.95;
      const sc = 0.85 + rand() * 0.56;
      pineInstances.push({
        pos: p,
        quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
        scale: new THREE.Vector3(sc, sc, sc),
      });
    }

    // Gnarled real photogrammetry Mediterranean Coastal Oaks / Wild Olives — 100% raycast-grounded!
    for (let i = 0; i < 95; i++) {
      const u = rand();
      const smp = this.track.sampleAtU(u);
      if (smp.onViaduct > 0.25 || smp.inTunnel > 0.35 || smp.zone === 'jungle') continue;
      const dist = 11.5 + rand() * 90;
      const p = smp.pos.clone().addScaledVector(smp.right, -dist);
      const hitY = this.sampleTerrainY(p.x, p.z, 3.5);
      if (hitY === null) continue;
      p.y = hitY - 1.05;
      const sc = 0.78 + rand() * 0.55;
      oakInstances.push({
        pos: p,
        quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
        scale: new THREE.Vector3(sc, sc, sc),
      });
    }

    // 3. Real 3D Scanned Leafy Shrubs draping along the stone retaining wall & ledges — 100% raycast-grounded!
    const shrubInstances: InstanceTransform[] = [];
    for (let i = 0; i < 240; i++) {
      const u = (i / 240 + rand() * 0.004) % 1;
      const smp = this.track.sampleAtU(u);
      if (smp.inTunnel > 0.25 || smp.onViaduct > 0.30 || smp.zone === 'jungle') continue;
      const nearWall = i % 2 === 0;
      const dist = nearWall ? this.track.halfWidth + 2.2 + rand() * 4.2 : 13.0 + rand() * 52.0;
      const p = smp.pos.clone().addScaledVector(smp.right, -dist);
      const hitY = this.sampleTerrainY(p.x, p.z, 2.5);
      if (hitY === null) continue;
      p.y = hitY - 0.25;
      const sc = 0.95 + rand() * 0.95;
      shrubInstances.push({
        pos: p,
        quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
        scale: new THREE.Vector3(sc, sc, sc),
      });
    }

    instantiateModel(this.assets.cypress, cypressInstances, this.group, true, true);
    instantiateModel(this.assets.stonePine, pineInstances, this.group, true, true);
    instantiateModel(this.assets.coastalOak, oakInstances, this.group, true, true);
    instantiateModel(this.assets.medShrub, shrubInstances, this.group, false, true);
  }

  /**
   * LUSH ~1.15 KM EMERALD JUNGLE CANOPY CROSSING (u: 0.635 .. 0.805)
   * Real Poly Haven Photogrammetry Gnarled Jungle Canopy Trees (island_tree_01 + island_tree_02) +
   * Curved Riviera/Jungle Palms + Direct 3D Scanned Poly Haven Ferns (fern_02) & Leafy Shrubs (shrub_02)!
   */
  private buildJungleCrossing(): void {
    const rand = mulberry32(71771);
    const treeInstances: InstanceTransform[] = [];
    const oakTreeInstances: InstanceTransform[] = [];
    const palmInstances: InstanceTransform[] = [];
    const fernInstances: InstanceTransform[] = [];
    const bushInstances: InstanceTransform[] = [];
    const fireflyPos: number[] = [];

    const hw = this.track.halfWidth;
    const u0 = 0.635;
    const u1 = 0.805;

    // 1. Real Photogrammetry Towering Rainforest Canopy Giants on BOTH sides — 100% raycast-grounded!
    for (let i = 0; i < 82; i++) {
      const u = THREE.MathUtils.lerp(u0, u1, i / 82) + (rand() - 0.5) * 0.002;
      const smp = this.track.sampleAtU(u);
      for (const side of [-1, 1]) {
        const dist = hw + 3.4 + rand() * 12.5;
        const p = smp.pos.clone().addScaledVector(smp.right, side * dist);
        const hitY = this.sampleTerrainY(p.x, p.z, 3.0);
        if (hitY === null) continue;
        p.y = hitY - 1.1;
        const yaw = rand() * Math.PI * 2;
        const sc = 0.92 + rand() * 0.52;
        const inst: InstanceTransform = {
          pos: p,
          quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
          scale: new THREE.Vector3(sc, sc * (0.90 + rand() * 0.24), sc),
        };
        if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
          treeInstances.push(inst);
        } else {
          oakTreeInstances.push(inst);
        }
      }
    }

    // 2. Graceful curved tropical jungle palms towering over BOTH sides — 100% raycast-grounded!
    for (let i = 0; i < 110; i++) {
      const u = THREE.MathUtils.lerp(u0 - 0.015, u1 + 0.015, i / 110) + (rand() - 0.5) * 0.0025;
      const smp = this.track.sampleAtU(u);
      const side = i % 2 === 0 ? -1 : 1;
      const dist = hw + 2.6 + rand() * 13.5;
      const p = smp.pos.clone().addScaledVector(smp.right, side * dist);
      const hitY = this.sampleTerrainY(p.x, p.z, 3.0);
      if (hitY === null) continue;
      p.y = hitY - 0.95;
      const inward = smp.right.clone().multiplyScalar(-side);
      const yaw = Math.atan2(inward.x, inward.z) + (rand() - 0.5) * 0.8;
      const sc = 0.85 + rand() * 0.50;
      palmInstances.push({
        pos: p,
        quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
        scale: new THREE.Vector3(sc, sc * (0.92 + rand() * 0.26), sc),
      });
    }

    // 3. Real 3D Scanned Poly Haven Ferns & Leafy Shrubs lining BOTH jungle shoulders — 100% raycast-grounded!
    for (let i = 0; i < 290; i++) {
      const u = THREE.MathUtils.lerp(u0 - 0.012, u1 + 0.012, i / 290);
      const smp = this.track.sampleAtU(u);
      for (const side of [-1, 1]) {
        const dist = hw + 1.15 + rand() * 7.5;
        const p = smp.pos.clone().addScaledVector(smp.right, side * dist);
        const hitY = this.sampleTerrainY(p.x, p.z, 2.5);
        if (hitY === null) continue;
        p.y = hitY - 0.22;
        const sc = 0.95 + rand() * 0.85;
        fernInstances.push({
          pos: p,
          quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
          scale: new THREE.Vector3(sc, sc * (0.90 + rand() * 0.28), sc),
        });
      }
    }

    for (let i = 0; i < 165; i++) {
      const u = THREE.MathUtils.lerp(u0 - 0.008, u1 + 0.008, i / 165);
      const smp = this.track.sampleAtU(u);
      for (const side of [-1, 1]) {
        const dist = hw + 1.55 + rand() * 6.0;
        const p = smp.pos.clone().addScaledVector(smp.right, side * dist);
        const hitY = this.sampleTerrainY(p.x, p.z, 2.5);
        if (hitY === null) continue;
        p.y = hitY - 0.24;
        const sc = 1.25 + rand() * 1.05;
        bushInstances.push({
          pos: p,
          quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2),
          scale: new THREE.Vector3(sc, sc, sc),
        });
      }
    }

    // 4. Delicate glowing starry-night jungle fireflies ONLY among roadside foliage (circular soft radial glow, NEVER inside driving lane!)
    for (let i = 0; i < 360; i++) {
      const u = THREE.MathUtils.lerp(u0, u1, rand());
      const smp = this.track.sampleAtU(u);
      const side = i % 2 === 0 ? -1 : 1;
      const lat = side * (hw + 2.4 + rand() * 11.5);
      const p = smp.pos.clone().addScaledVector(smp.right, lat);
      fireflyPos.push(p.x, p.y + 1.1 + rand() * 6.2, p.z);
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.Float32BufferAttribute(fireflyPos, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      color: '#e6ff8a',
      map: this.createSoftHaloTexture(),
      size: 0.28,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: true,
    });
    this.fireflyPoints = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflyPoints.visible = false;
    this.group.add(this.fireflyPoints);

    instantiateModel(this.assets.jungleTree, treeInstances, this.group, true, true);
    instantiateModel(this.assets.coastalOak, oakTreeInstances, this.group, true, true);
    instantiateModel(this.assets.junglePalm, palmInstances, this.group, true, true);
    instantiateModel(this.assets.jungleFern, fernInstances, this.group, false, true);
    instantiateModel(this.assets.medShrub, bushInstances, this.group, false, true);
  }

  /** Solid 3D Sculpted Limestone Capri Faraglioni Sea Stacks & Smooth Distant Sorrento/Capri Silhouettes */
  private buildFaraglioniAndDistantCapri(): void {
    const stackMat = new THREE.MeshStandardMaterial({
      map: this.assets.cliff.map,
      normalMap: this.assets.cliff.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: this.assets.cliff.roughnessMap,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.18,
      color: '#bdb5a8',
    });

    // Genuine solid 3D craggy tapered limestone Capri Faraglioni sea stacks offshore around our 6.7 km peninsula!
    const stacks: [number, number, number, number][] = [
      [1480, 160, 38, 72],
      [1560, 280, 28, 54],
      [-1320, -680, 42, 66],
      [-1420, -510, 34, 52],
      [580, 1580, 44, 74],
      [-620, 1520, 36, 58],
    ];
    for (const [x, z, r, h] of stacks) {
      const geo = new THREE.SphereGeometry(1, 28, 18);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const y01 = THREE.MathUtils.clamp((vy + 0.45) / 1.45, 0, 1);
        const peakTaper = Math.pow(Math.max(0.04, 1.0 - y01 * 0.72), 0.78);
        const crag =
          1.0 +
          0.24 * Math.sin(ang * 3.0 + x * 0.03 + y01 * 4.0) +
          0.14 * Math.cos(ang * 6.0 - y01 * 8.0) +
          0.08 * Math.sin(y01 * 14.0);
        const yCrest = y01 * h + Math.sin(ang * 2.0 + x) * 4.5 * Math.pow(y01, 2.0);
        pos.setXYZ(i, vx * r * peakTaper * crag, yCrest - 8.0, vz * r * peakTaper * crag * 0.85);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, stackMat);
      m.position.set(x, 0, z);
      m.castShadow = false;
      m.receiveShadow = true;
      this.group.add(m);
      this.terrainMeshes.push(m);
    }

    // Smooth atmospheric distant Capri / Ischia / Sorrento coastal mountain silhouettes far offshore!
    const islandMat = new THREE.MeshStandardMaterial({
      color: '#32445c',
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.04,
      flatShading: false,
    });
    const islands: [number, number, number, number, number][] = [
      [2880, 1980, 780, 132, 390],
      [-2920, 1620, 820, 145, 420],
      [-2760, -2280, 860, 150, 440],
      [2720, -2360, 780, 136, 390],
    ];
    for (const [x, z, rx, h, rz] of islands) {
      const geo = new THREE.ConeGeometry(1, 1, 48, 12);
      const attr = geo.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        const vx = attr.getX(i);
        const vy = attr.getY(i) + 0.5;
        const vz = attr.getZ(i);
        const smoothRidge =
          0.72 +
          0.22 * Math.sin(vx * 3.4 + vz * 2.6 + x * 0.01) +
          0.10 * Math.cos(vx * 6.8 - vz * 5.2);
        const dome = Math.pow(vy, 0.78);
        attr.setXYZ(i, vx * rx * smoothRidge, dome * h * smoothRidge, vz * rz * smoothRidge);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, islandMat);
      mesh.position.set(x, -10, z);
      this.group.add(mesh);
    }
  }

  private buildYachtsAndSeagulls(): void {
    const hullWhite = new THREE.MeshStandardMaterial({ color: '#f7f8fa', roughness: 0.2, metalness: 0.12 });
    const teakMat = new THREE.MeshStandardMaterial({ color: '#8e5d38', roughness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#111c26', roughness: 0.1, metalness: 0.8 });
    const sailMat = new THREE.MeshStandardMaterial({ color: '#fdfaf2', roughness: 0.7, side: THREE.DoubleSide });
    const rand = mulberry32(55123);

    // Anchored gracefully offshore across the turquoise viaduct cove & open Mediterranean around our 6.7 km loop!
    const boatAnchors: [number, number, boolean][] = [
      [this.track.coveCenter.x - 85, this.track.coveCenter.y - 65, true],
      [this.track.coveCenter.x - 185, this.track.coveCenter.y - 110, false],
      [this.track.coveCenter.x - 75, this.track.coveCenter.y + 105, true],
      [this.track.coveCenter.x - 215, this.track.coveCenter.y + 45, false],
      [1380, -140, true],
      [1440, 290, false],
      [1290, 760, true],
      [740, 1380, false],
      [-160, 1480, true],
      [1340, -560, false],
      [1060, -1040, true],
    ];

    boatAnchors.forEach(([bx, bz, isSail]) => {
      const g = new THREE.Group();
      const scale = isSail ? 1.0 + rand() * 0.35 : 1.35 + rand() * 0.65;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 11.5), hullWhite);
      hull.position.y = 0.45;
      g.add(hull);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(1.75, 4.2, 4), hullWhite);
      bow.rotation.x = Math.PI / 2;
      bow.rotation.z = Math.PI / 4;
      bow.position.set(0, 0.55, 7.6);
      g.add(bow);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 10.2), teakMat);
      deck.position.y = 1.18;
      g.add(deck);

      if (isSail) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 13.5, 6), hullWhite);
        mast.position.set(0, 7.6, 0.8);
        g.add(mast);
        const sailShape = new THREE.Shape();
        sailShape.moveTo(0, 0);
        sailShape.lineTo(0, 11.2);
        sailShape.lineTo(-4.8, 0.6);
        sailShape.closePath();
        const sailGeo = new THREE.ShapeGeometry(sailShape);
        sailGeo.rotateY(Math.PI / 2);
        const sail = new THREE.Mesh(sailGeo, sailMat);
        sail.position.set(0.15, 2.2, 0.7);
        g.add(sail);
      } else {
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 6.0), hullWhite);
        cabin.position.set(0, 1.9, -0.5);
        g.add(cabin);
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.65, 3.8), glassMat);
        bridge.position.set(0, 2.1, 0.5);
        g.add(bridge);
        const fly = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 3.4), hullWhite);
        fly.position.set(0, 2.95, -1.1);
        g.add(fly);
      }

      g.scale.setScalar(scale);
      g.position.set(bx, 0.15, bz);
      g.rotation.y = rand() * Math.PI * 2;
      this.group.add(g);
      this.boats.push({ group: g, baseY: 0.15, phase: rand() * Math.PI * 2, rollAmp: 0.032 + rand() * 0.025 });
    });

    const birdMat = new THREE.MeshStandardMaterial({ color: '#f7f8fb', roughness: 0.6, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(1.1, 0.34);
    wingGeo.translate(0.55, 0, 0);
    const wingGeoR = new THREE.PlaneGeometry(1.1, 0.34);
    wingGeoR.translate(-0.55, 0, 0);

    const birdCenters = [
      new THREE.Vector3(this.track.coveCenter.x, 0, this.track.coveCenter.y),
      new THREE.Vector3(410, 0, 80),
      new THREE.Vector3(120, 0, 420),
    ];

    for (let i = 0; i < 18; i++) {
      const bg = new THREE.Group();
      const lw = new THREE.Mesh(wingGeo, birdMat);
      const rw = new THREE.Mesh(wingGeoR, birdMat);
      lw.rotation.x = -Math.PI / 2;
      rw.rotation.x = -Math.PI / 2;
      bg.add(lw, rw);
      this.group.add(bg);
      this.birds.push({
        group: bg,
        leftWing: lw,
        rightWing: rw,
        center: birdCenters[i % birdCenters.length],
        radius: 55 + rand() * 85,
        speed: (0.14 + rand() * 0.12) * (i % 2 === 0 ? 1 : -1),
        phase: rand() * Math.PI * 2,
        altitude: 44 + rand() * 34,
      });
    }
  }
}
