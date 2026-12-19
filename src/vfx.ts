import * as THREE from 'three';
import { TextureLibrary } from './textures';

interface SmokeParticle {
  mesh: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  active: boolean;
}

interface SparkParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  active: boolean;
}

export class CinemaVFX {
  public readonly group = new THREE.Group();

  private readonly smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;
  private smokeTimer = 0;

  private readonly sparks: SparkParticle[] = [];
  private sparkCursor = 0;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkPosArr: Float32Array;
  private readonly sparkPoints: THREE.Points;

  private readonly dustPoints: THREE.Points;
  private readonly dustPositions: Float32Array;
  private readonly dustCount = 220;

  constructor(textures: TextureLibrary) {
    // 1. Volumetric billowing drift tire smoke pool (72 soft sprites)
    for (let i = 0; i < 72; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.smokePuff,
        color: '#f2f0ec',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.group.add(sp);
      this.smokePool.push({
        mesh: sp,
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 1,
        startScale: 0.6,
        endScale: 3.4,
        active: false,
      });
    }

    // 2. Metallic guardrail scrape spark pool (90 glowing golden embers)
    const sparkCount = 90;
    this.sparkPosArr = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      this.sparks.push({
        pos: new THREE.Vector3(0, -500, 0),
        vel: new THREE.Vector3(),
        age: 1,
        maxAge: 0.4,
        active: false,
      });
      this.sparkPosArr[i * 3 + 1] = -500;
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPosArr, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: '#ffba52',
      size: 0.34,
      map: textures.flareGlow,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.group.add(this.sparkPoints);

    // 3. Sunlit floating Mediterranean golden dust motes & coastal sea-mist sparkles
    this.dustPositions = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.dustPositions[i * 3 + 1] = Math.random() * 24;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: '#ffe8be',
      size: 0.24,
      map: textures.flareGlow,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.frustumCulled = false;
    this.group.add(this.dustPoints);
  }

  public emitSparks(point: THREE.Vector3, carForward: THREE.Vector3, intensity: number): void {
    const count = Math.round(6 + intensity * 14);
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      s.active = true;
      s.age = 0;
      s.maxAge = 0.22 + Math.random() * 0.28;
      s.pos.copy(point);
      s.vel
        .copy(carForward)
        .multiplyScalar(-(4 + Math.random() * 14))
        .add(new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 6, (Math.random() - 0.5) * 8));
    }
  }

  public update(
    dt: number,
    carPos: THREE.Vector3,
    carForward: THREE.Vector3,
    carRight: THREE.Vector3,
    carUp: THREE.Vector3,
    driftIntensity: number,
    speed: number
  ): void {
    // Emit billowing tire smoke from rear Pirelli wheels during drifts or hard launches
    this.smokeTimer += dt;
    if (driftIntensity > 0.22 && speed > 10 && this.smokeTimer > 0.024) {
      this.smokeTimer = 0;
      for (const side of [-0.88, 0.88]) {
        const p = this.smokePool[this.smokeCursor];
        this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;
        p.active = true;
        p.age = 0;
        p.maxAge = 0.72 + Math.random() * 0.52;
        p.startScale = 0.55 + driftIntensity * 0.4;
        p.endScale = 2.6 + driftIntensity * 2.2;
        p.mesh.visible = true;
        p.mesh.position
          .copy(carPos)
          .addScaledVector(carForward, -1.42)
          .addScaledVector(carRight, side)
          .addScaledVector(carUp, 0.22);
        p.vel
          .copy(carForward)
          .multiplyScalar(-2.5)
          .addScaledVector(carUp, 1.35 + Math.random() * 0.8)
          .add(new THREE.Vector3((Math.random() - 0.5) * 2.2, 0, (Math.random() - 0.5) * 2.2));
      }
    }

    for (const p of this.smokePool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.maxAge;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - dt * 2.2);
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(t, 0.7));
      p.mesh.scale.set(sc, sc, 1);
      const mat = p.mesh.material as THREE.SpriteMaterial;
      mat.opacity = Math.sin(t * Math.PI) * 0.42 * (1 - t * 0.45);
    }

    // Update scrape sparks
    let sparksDirty = false;
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      sparksDirty = true;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        this.sparkPosArr[i * 3 + 1] = -500;
        continue;
      }
      s.vel.y -= 18 * dt;
      s.pos.addScaledVector(s.vel, dt);
      this.sparkPosArr[i * 3] = s.pos.x;
      this.sparkPosArr[i * 3 + 1] = s.pos.y;
      this.sparkPosArr[i * 3 + 2] = s.pos.z;
    }
    if (sparksDirty) {
      this.sparkGeo.attributes.position.needsUpdate = true;
    }

    // Keep sunlit Mediterranean dust motes wrapped seamlessly in a 90m volume around the Ferrari
    const span = 90;
    const half = span * 0.5;
    for (let i = 0; i < this.dustCount; i++) {
      let x = this.dustPositions[i * 3];
      let y = this.dustPositions[i * 3 + 1];
      let z = this.dustPositions[i * 3 + 2];

      x += Math.sin(i + y * 0.4) * dt * 0.45;
      y += Math.cos(i * 1.7 + x * 0.2) * dt * 0.22;

      if (x - carPos.x > half) x -= span;
      if (x - carPos.x < -half) x += span;
      if (z - carPos.z > half) z -= span;
      if (z - carPos.z < -half) z += span;
      if (y - carPos.y > 16) y -= 24;
      if (y - carPos.y < -6) y += 24;

      this.dustPositions[i * 3] = x;
      this.dustPositions[i * 3 + 1] = y;
      this.dustPositions[i * 3 + 2] = z;
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;
  }
}
