import * as THREE from 'three';
import { ItalianTrack } from './track';
import { TextureLibrary } from './textures';
import { RealAssetBundle } from './assets';

export interface TrafficCar {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  s: number;
  baseLane: number;
  laneOffset: number;
  speed: number;
  length: number;
  width: number;
  worldPos: THREE.Vector3;
}

export class ItalianTrafficSystem {
  public readonly group = new THREE.Group();
  public readonly cars: TrafficCar[] = [];

  private readonly basis = new THREE.Matrix4();
  private readonly leftVec = new THREE.Vector3();
  private readonly dirVec = new THREE.Vector3();

  constructor(
    private readonly track: ItalianTrack,
    textures: TextureLibrary,
    assets: RealAssetBundle
  ) {
    // Authentic Italian Riviera Grand Tourer clearcoat palette
    const palette = [
      '#edeae0', // Bianco Avus
      '#183052', // Blu Tour de France
      '#8b949e', // Grigio Titanio
      '#1a3d2e', // Verde Pino
      '#c5b28c', // Champagne Oro
      '#181a20', // Nero Daytona
      '#3c5f7c', // Azzurro Riviera
      '#582528', // Bordeaux Toscana
    ];

    const count = 14;
    for (let i = 0; i < count; i++) {
      const carRoot = new THREE.Group();
      const holder = new THREE.Group();
      holder.rotation.y = Math.PI; // Blender +Y forward -> Three.js +Z forward
      const clone = assets.trafficGT.clone(true);
      const color = new THREE.Color(palette[i % palette.length]);
      const wheels: THREE.Object3D[] = [];

      clone.traverse((obj) => {
        if (obj.name.startsWith('GTWheel_')) {
          wheels.push(obj);
        }
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = obj.name === 'GTBody';
        obj.receiveShadow = true;
        const m = obj.material;
        if (m instanceof THREE.MeshStandardMaterial && m.name.startsWith('TrafficPaint')) {
          const clonedMat = m.clone() as THREE.MeshPhysicalMaterial;
          clonedMat.color.copy(color);
          clonedMat.clearcoat = 1.0;
          clonedMat.clearcoatRoughness = 0.04;
          clonedMat.envMapIntensity = 1.8;
          obj.material = clonedMat;
        }
      });

      holder.add(clone);
      carRoot.add(holder);

      // Contact shadow beneath each GT
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.35, 5.0),
        new THREE.MeshBasicMaterial({
          map: textures.contactShadow,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.025;
      carRoot.add(shadow);

      this.group.add(carRoot);

      const sameDir = i % 2 === 0;
      const laneOffset = sameDir ? 2.75 : -2.75;
      const baseSpeed = sameDir ? 20 + (i % 4) * 3.2 : -(18 + (i % 3) * 3.0);
      const s = this.track.wrapS(190 + (i / count) * (this.track.totalLength - 240));

      this.cars.push({
        group: carRoot,
        wheels,
        s,
        baseLane: laneOffset,
        laneOffset,
        speed: baseSpeed,
        length: 4.42,
        width: 1.86,
        worldPos: new THREE.Vector3(),
      });
    }

    this.update(0.016);
  }

  public update(dt: number, playerS?: number, playerLat?: number): void {
    const maxTrafficLat = this.track.halfWidth - 1.55;
    for (const car of this.cars) {
      car.s = this.track.wrapS(car.s + car.speed * dt);

      // Polite Italian Riviera traffic: smoothly glides aside out of the Ferrari's path so ZERO collisions ever happen!
      let targetLane = car.baseLane;
      if (playerS !== undefined && playerLat !== undefined) {
        let dS = car.s - playerS;
        if (dS > this.track.totalLength * 0.5) dS -= this.track.totalLength;
        if (dS < -this.track.totalLength * 0.5) dS += this.track.totalLength;
        if (dS > -18 && dS < 135 && Math.abs(car.laneOffset - playerLat) < 3.4) {
          targetLane = playerLat >= 0 ? -maxTrafficLat : maxTrafficLat;
        }
      }
      car.laneOffset = THREE.MathUtils.lerp(car.laneOffset, targetLane, Math.min(1, dt * 4.2));

      const smp = this.track.sampleAtS(car.s);

      car.worldPos
        .copy(smp.pos)
        .addScaledVector(smp.right, car.laneOffset)
        .addScaledVector(smp.up, 0.04);

      car.group.position.copy(car.worldPos);

      if (car.speed >= 0) {
        this.dirVec.copy(smp.tangent);
        this.leftVec.copy(smp.right).negate();
      } else {
        this.dirVec.copy(smp.tangent).negate();
        this.leftVec.copy(smp.right);
      }
      this.basis.makeBasis(this.leftVec, smp.up, this.dirVec);
      car.group.quaternion.setFromRotationMatrix(this.basis);

      const spinDelta = (Math.abs(car.speed) / 0.33) * dt;
      for (const w of car.wheels) {
        w.rotation.x -= spinDelta;
      }
    }
  }
}
