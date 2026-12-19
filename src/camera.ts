import * as THREE from 'three';
import { ItalianTrack } from './track';
import { FerrariPhysics } from './physics';

export type PlayableCamMode = 'chase' | 'close' | 'orbit' | 'hood' | 'cockpit' | 'fender';
const PLAYABLE_MODES: PlayableCamMode[] = ['chase', 'close', 'orbit', 'hood', 'cockpit', 'fender'];

/**
 * Auto-Cinematic Multi-Angle Director:
 * Seamlessly & automatically flows across ALL iconic automotive cinema angles
 * (Front 3/4, Pure Side Profile, Rear 3/4, Smooth 360° Beauty Orbit, Driver & Wheel Dolly,
 * Low Triple-Exhaust Pursuit, Coastal Helicopter Crane, Trackside Flyby, and Driver Cockpit!).
 * When the player is actively steering/driving, automatically prioritizes forward-seeing
 * drivable cinematic angles so you can drive smoothly while enjoying automatic cinema angles!
 */
export type CinemaShotType =
  | 'hero_front_34'
  | 'overhead_birds_eye'
  | 'side_profile_rolling'
  | 'scuderia_wheel_dolly'
  | 'seaward_heli_sweep'
  | 'high_front_crane'
  | 'velvet_orbit_arc'
  | 'low_fender_mirror_sweep'
  | 'hero_rear_34'
  | 'viaduct_aerial_crane'
  | 'low_front_splitter_rush'
  | 'trackside_flyby'
  | 'low_rear_exhaust';

// 12-Shot Maranello / Top Gear Master Cinema Sequence:
// Showcases Overhead Bird's-Eye, Pure Side Profile, Seaward Helicopter, High Front Crane,
// Wheel Macro, Side Fender Rush, 155° Luxury Arc, Front Grille, Aerial Drone, Rear 3/4 & Flyby!
const ALL_ANGLES_SEQUENCE: CinemaShotType[] = [
  'hero_front_34',
  'overhead_birds_eye',
  'side_profile_rolling',
  'scuderia_wheel_dolly',
  'seaward_heli_sweep',
  'high_front_crane',
  'velvet_orbit_arc',
  'low_fender_mirror_sweep',
  'hero_rear_34',
  'viaduct_aerial_crane',
  'low_front_splitter_rush',
  'trackside_flyby',
];

function easeInOutSine(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * THREE.MathUtils.clamp(t, 0, 1));
}

export class CinemaCameraRig {
  public autoCinema = true;
  public playableIndex = 0;
  public currentShot: CinemaShotType = 'hero_front_34';

  public userOrbitYaw = 0.62;
  public userOrbitPitch = 0.20;
  public userOrbitDist = 5.8;
  private targetOrbitYaw = 0.62;
  private targetOrbitPitch = 0.20;
  private targetOrbitDist = 5.8;
  private orbitPan = new THREE.Vector3(0, 0.60, 0);
  private targetOrbitPan = new THREE.Vector3(0, 0.60, 0);

  private shotIndex = 0;
  private shotElapsed = 0;
  private shotDuration = 4.4;
  private flybyAnchor = new THREE.Vector3();
  private smoothLocalPos = new THREE.Vector3(0, 1.5, -5.2);
  private smoothLocalLook = new THREE.Vector3(0, 0.8, 9.0);
  private smoothPos = new THREE.Vector3();
  private smoothLook = new THREE.Vector3();
  private smoothFov = 34;
  private smoothRoll = 0;
  private initialized = false;
  private onShotCut?: () => void;

  constructor(
    public readonly camera: THREE.PerspectiveCamera,
    private readonly track: ItalianTrack
  ) {}

  public setOnShotCut(cb: () => void): void {
    this.onShotCut = cb;
  }

  public get playableMode(): PlayableCamMode {
    return PLAYABLE_MODES[this.playableIndex];
  }

  public get isCockpitPOV(): boolean {
    return !this.autoCinema && this.playableMode === 'cockpit';
  }

  public cyclePlayableMode(): PlayableCamMode {
    this.autoCinema = false;
    this.playableIndex = (this.playableIndex + 1) % PLAYABLE_MODES.length;
    return this.playableMode;
  }

  public setAutoCinema(active: boolean): void {
    if (this.autoCinema === active) return;
    this.autoCinema = active;
    if (active) {
      this.shotElapsed = 0;
      this.pickNextShot(null, false, true);
    }
  }

  /**
   * Seamlessly capture the current live camera offset into free-mouse orbit coordinates
   * so grabbing or zooming with the mouse NEVER jumps or snaps!
   */
  public enterMouseOrbitFromCurrent(): void {
    if (!this.autoCinema && this.playableMode === 'orbit') return;
    const rel = this.smoothLocalPos.clone().sub(this.orbitPan);
    const dist = THREE.MathUtils.clamp(rel.length(), 2.5, 24.0);
    const horiz = Math.hypot(rel.x, rel.z);
    const yaw = Math.atan2(rel.x, rel.z);
    const pitch = THREE.MathUtils.clamp(Math.atan2(Math.max(0.05, rel.y), Math.max(0.1, horiz)), 0.03, 1.38);

    this.userOrbitYaw = this.targetOrbitYaw = yaw;
    this.userOrbitPitch = this.targetOrbitPitch = pitch;
    this.userOrbitDist = this.targetOrbitDist = dist;
    this.orbitPan.set(0, 0.60, 0);
    this.targetOrbitPan.set(0, 0.60, 0);
    this.autoCinema = false;
    this.playableIndex = 2; // 'orbit'
  }

  public adjustOrbit(dx: number, dy: number): void {
    this.enterMouseOrbitFromCurrent();
    this.targetOrbitYaw -= dx * 0.0072;
    this.targetOrbitPitch = THREE.MathUtils.clamp(this.targetOrbitPitch + dy * 0.0054, 0.025, 1.40);
  }

  public adjustZoom(deltaY: number): void {
    this.enterMouseOrbitFromCurrent();
    const factor = Math.exp(deltaY * 0.00115);
    this.targetOrbitDist = THREE.MathUtils.clamp(this.targetOrbitDist * factor, 2.35, 26.0);
  }

  public adjustPan(dx: number, dy: number): void {
    this.enterMouseOrbitFromCurrent();
    const scale = this.targetOrbitDist * 0.0014;
    const cosY = Math.cos(this.userOrbitYaw);
    const sinY = Math.sin(this.userOrbitYaw);
    // Pan right/left along camera screen X & up/down along Y in car-local space
    this.targetOrbitPan.x = THREE.MathUtils.clamp(this.targetOrbitPan.x - cosY * dx * scale, -2.2, 2.2);
    this.targetOrbitPan.z = THREE.MathUtils.clamp(this.targetOrbitPan.z + sinY * dx * scale, -2.8, 2.8);
    this.targetOrbitPan.y = THREE.MathUtils.clamp(this.targetOrbitPan.y + dy * scale, 0.22, 2.2);
  }

  public resetOrbitView(): void {
    this.enterMouseOrbitFromCurrent();
    this.targetOrbitDist = 5.6;
    this.targetOrbitPitch = 0.20;
    this.targetOrbitPan.set(0, 0.60, 0);
  }

  public forceCinemaShot(shot: CinemaShotType, phys: FerrariPhysics): void {
    this.autoCinema = true;
    this.currentShot = shot;
    this.shotElapsed = 1.4;
    if (shot === 'trackside_flyby') {
      const ahead = this.track.sampleAtS(phys.s + 38);
      this.flybyAnchor
        .copy(ahead.pos)
        .addScaledVector(ahead.right, ahead.inTunnel > 0.3 ? 3.4 : 5.2)
        .addScaledVector(ahead.up, 1.25);
    }
    this.initialized = false;
    this.update(0.016, phys, 0, false, true);
  }

  public cycleCinemaShot(phys: FerrariPhysics): void {
    this.autoCinema = true;
    this.pickNextShot(phys, false, false);
  }

  private pickNextShot(phys: FerrariPhysics | null, _isDrivingManually: boolean, instant = false): void {
    let next: CinemaShotType;

    if (phys && phys.currentSample.inTunnel > 0.45) {
      const tunnelShots: CinemaShotType[] = ['hero_front_34', 'low_fender_mirror_sweep', 'hero_rear_34', 'low_front_splitter_rush'];
      this.shotIndex = (this.shotIndex + 1) % tunnelShots.length;
      next = tunnelShots[this.shotIndex];
    } else if (
      phys &&
      phys.currentSample.onViaduct > 0.35 &&
      this.currentShot !== 'viaduct_aerial_crane' &&
      this.currentShot !== 'overhead_birds_eye'
    ) {
      next = this.shotIndex % 2 === 0 ? 'viaduct_aerial_crane' : 'overhead_birds_eye';
      this.shotIndex = (this.shotIndex + 1) % ALL_ANGLES_SEQUENCE.length;
    } else {
      this.shotIndex = (this.shotIndex + 1) % ALL_ANGLES_SEQUENCE.length;
      next = ALL_ANGLES_SEQUENCE[this.shotIndex];
    }

    this.currentShot = next;
    this.shotElapsed = 0;
    const durMap: Record<CinemaShotType, number> = {
      hero_front_34: 4.8,
      overhead_birds_eye: 5.2,
      side_profile_rolling: 5.0,
      scuderia_wheel_dolly: 4.8,
      seaward_heli_sweep: 5.8,
      high_front_crane: 5.2,
      velvet_orbit_arc: 6.4,
      low_fender_mirror_sweep: 4.6,
      hero_rear_34: 4.8,
      viaduct_aerial_crane: 5.6,
      low_front_splitter_rush: 4.5,
      trackside_flyby: 3.8,
      low_rear_exhaust: 4.8,
    };
    this.shotDuration = durMap[next];

    if (phys && next === 'trackside_flyby') {
      const ahead = this.track.sampleAtS(phys.s + Math.max(54, phys.speed * 1.45));
      const latOff = ahead.inTunnel > 0.3 ? 3.5 : 4.8;
      this.flybyAnchor
        .copy(ahead.pos)
        .addScaledVector(ahead.right, latOff)
        .addScaledVector(ahead.up, ahead.inTunnel > 0.3 ? 1.15 : 2.25);
    }

    this.initialized = false;
    if (!instant && this.onShotCut) this.onShotCut();
  }

  public update(
    dt: number,
    phys: FerrariPhysics,
    time: number,
    isDrivingManually: boolean,
    snap = false
  ): void {
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    const desiredLocalPos = new THREE.Vector3();
    const desiredLocalLook = new THREE.Vector3();
    let desiredFov = 46;
    let useCarLocalSpring = false;
    let localSpringRate = 6.5;
    let isRigidCarMount = false;

    const carPos = phys.position;
    const fwd = phys.forward;
    const right = phys.right;
    const up = phys.up;
    const speedKmh = Math.abs(phys.speed) * 3.6;
    const speedNorm = THREE.MathUtils.clamp(speedKmh / 290, 0, 1);

    if (this.autoCinema) {
      this.shotElapsed += dt;

      // ALWAYS cycle the full 12-shot Maranello Cinema Director (Side, Overhead/Up, Front, Helicopter, Macro, Orbit, Flyby)
      // even when the user presses W/A/S/D to speed up or steer! (For locked behind-the-car driving, use Camera Mode `C`!)
      if (this.shotElapsed >= this.shotDuration && !snap) {
        this.pickNextShot(phys, false);
      }

      if (
        phys.currentSample.inTunnel > 0.42 &&
        (this.currentShot === 'viaduct_aerial_crane' ||
          this.currentShot === 'seaward_heli_sweep' ||
          this.currentShot === 'overhead_birds_eye' ||
          this.currentShot === 'high_front_crane' ||
          this.currentShot === 'side_profile_rolling' ||
          this.currentShot === 'velvet_orbit_arc')
      ) {
        this.pickNextShot(phys, false);
      }

      const t = this.shotElapsed;
      const tNorm = Math.min(1, t / this.shotDuration);
      const e = easeInOutSine(tNorm);

      switch (this.currentShot) {
        case 'hero_front_34': {
          // Russian Arm Hero Lead: knee-high rising crane reveal framing Pininfarina nose, LEDs & sparkling ocean!
          const sideSweep = THREE.MathUtils.lerp(-3.55, -2.35, e);
          desiredLocalPos.set(sideSweep, THREE.MathUtils.lerp(0.84, 1.50, e), THREE.MathUtils.lerp(5.75, 4.95, e));
          desiredLocalLook.set(0.18, THREE.MathUtils.lerp(0.54, 0.72, e), -0.15);
          desiredFov = THREE.MathUtils.lerp(34, 30, e);
          isRigidCarMount = true;
          break;
        }
        case 'overhead_birds_eye': {
          // Breathtaking Top-Down Overhead Drone looking straight down onto the open Spider, road curve & turquoise waves!
          const ang = THREE.MathUtils.lerp(-0.28, 0.28, e);
          const rad = THREE.MathUtils.lerp(4.2, 6.2, e);
          desiredLocalPos.set(
            -rad * Math.cos(ang),
            THREE.MathUtils.lerp(13.8, 18.2, e),
            THREE.MathUtils.lerp(2.6, -2.2, e) + rad * Math.sin(ang) * 0.45
          );
          desiredLocalLook.set(1.2, 0.45, 0.4);
          desiredFov = THREE.MathUtils.lerp(38, 34, e);
          isRigidCarMount = true;
          break;
        }
        case 'side_profile_rolling': {
          // Iconic Top Gear Pure Telephoto Side-Profile gliding smoothly against the rolling Mediterranean swells!
          desiredLocalPos.set(
            -5.65,
            THREE.MathUtils.lerp(1.06, 1.44, e),
            THREE.MathUtils.lerp(1.65, -1.55, e)
          );
          desiredLocalLook.set(0, 0.62, 0.05);
          desiredFov = 30;
          isRigidCarMount = true;
          break;
        }
        case 'scuderia_wheel_dolly': {
          // Razor-low luxury macro dolly across spinning 5-spoke star wheel, yellow Brembo caliper, Scuderia shield & driver!
          desiredLocalPos.set(
            THREE.MathUtils.lerp(-2.28, -3.00, e),
            THREE.MathUtils.lerp(0.62, 1.24, e),
            THREE.MathUtils.lerp(3.25, 0.85, e)
          );
          desiredLocalLook.set(
            -0.22,
            THREE.MathUtils.lerp(0.40, 0.82, e),
            THREE.MathUtils.lerp(1.05, -0.18, e)
          );
          desiredFov = THREE.MathUtils.lerp(33, 36, e);
          isRigidCarMount = true;
          break;
        }
        case 'seaward_heli_sweep': {
          // Sweeping High Coastal Helicopter soaring high along the inland cliff edge looking OUTWARD over Ferrari + sparkling Sea!
          const ang = THREE.MathUtils.lerp(-0.48, 0.44, e);
          const dist = THREE.MathUtils.lerp(13.5, 11.2, e);
          desiredLocalPos.set(
            -Math.cos(ang) * dist,
            THREE.MathUtils.lerp(7.2, 10.6, e),
            Math.sin(ang) * dist + 2.2
          );
          desiredLocalLook.set(2.4, 0.55, 1.8);
          desiredFov = THREE.MathUtils.lerp(36, 32, e);
          isRigidCarMount = true;
          break;
        }
        case 'high_front_crane': {
          // Elevated Sweeping High-Front Crane gliding across the nose from high above -> showcases open Spider cockpit & road!
          desiredLocalPos.set(
            THREE.MathUtils.lerp(-6.4, 4.8, e),
            THREE.MathUtils.lerp(4.4, 6.8, e),
            THREE.MathUtils.lerp(8.2, 5.4, e)
          );
          desiredLocalLook.set(0, 0.62, -0.4);
          desiredFov = THREE.MathUtils.lerp(35, 31, e);
          isRigidCarMount = true;
          break;
        }
        case 'velvet_orbit_arc': {
          // Stately slow 155° Maranello Showroom-in-Motion Beauty Arc sweeping nose -> full flank -> sculpted Spider deck!
          const ang = THREE.MathUtils.lerp(-0.48, -0.48 - 2.68, e);
          const dist = THREE.MathUtils.lerp(5.35, 6.30, Math.sin(e * Math.PI));
          desiredLocalPos.set(
            Math.sin(ang) * dist,
            0.96 + Math.sin(e * Math.PI) * 1.12,
            Math.cos(ang) * dist
          );
          desiredLocalLook.set(0, 0.60, 0.05);
          desiredFov = THREE.MathUtils.lerp(32, 35, Math.sin(e * Math.PI));
          isRigidCarMount = true;
          break;
        }
        case 'low_fender_mirror_sweep': {
          // Motorsport Flank & Side-Mirror Speed Rush gliding tightly beside the sculpted crimson door & front fender!
          desiredLocalPos.set(
            THREE.MathUtils.lerp(-2.05, -2.65, e),
            THREE.MathUtils.lerp(0.82, 1.18, e),
            THREE.MathUtils.lerp(-1.95, 0.35, e)
          );
          desiredLocalLook.set(
            THREE.MathUtils.lerp(-0.20, 0.45, e),
            0.66,
            THREE.MathUtils.lerp(5.5, 11.0, e)
          );
          desiredFov = THREE.MathUtils.lerp(42, 38, e);
          isRigidCarMount = true;
          break;
        }
        case 'hero_rear_34': {
          // Golden-ratio telephoto rear 3/4 haunch glide showcasing ruby LED rings, red V8 louvers & triple exhaust!
          desiredLocalPos.set(
            THREE.MathUtils.lerp(-2.55, 1.65, e),
            THREE.MathUtils.lerp(1.10, 1.56, e),
            THREE.MathUtils.lerp(-5.55, -5.05, e)
          );
          desiredLocalLook.set(THREE.MathUtils.lerp(0.25, -0.20, e), 0.66, 1.4);
          desiredFov = THREE.MathUtils.lerp(33, 37, e);
          isRigidCarMount = true;
          break;
        }
        case 'viaduct_aerial_crane': {
          // Grand Elevated Drone sweeping wide over the sea, 20-arch viaduct, jungle canopy & mountain pass!
          const ang = THREE.MathUtils.lerp(-0.42, 0.42, e);
          const dist = THREE.MathUtils.lerp(21.0, 16.5, e);
          desiredLocalPos.set(Math.cos(ang) * dist, THREE.MathUtils.lerp(9.2, 13.4, e), Math.sin(ang) * dist + 2.6);
          desiredLocalLook.set(0, 0.55, 2.2);
          desiredFov = THREE.MathUtils.lerp(35, 31, e);
          isRigidCarMount = true;
          break;
        }
        case 'low_front_splitter_rush': {
          // Asphalt-skimming front grille & carbon splitter hero sweeping across the chrome Cavallino & LED eyes!
          desiredLocalPos.set(
            THREE.MathUtils.lerp(-1.55, 1.65, e),
            THREE.MathUtils.lerp(0.56, 0.88, e),
            THREE.MathUtils.lerp(4.45, 5.15, e)
          );
          desiredLocalLook.set(0, 0.56, 0.35);
          desiredFov = THREE.MathUtils.lerp(35, 31, e);
          isRigidCarMount = true;
          break;
        }
        case 'low_rear_exhaust': {
          const lateralSwing = -phys.steerAngle * 1.45 + Math.sin(t * 0.62) * 0.85;
          desiredLocalPos.set(
            lateralSwing,
            THREE.MathUtils.lerp(0.98, 1.34, e) + speedNorm * 0.06,
            -4.65 - speedNorm * 0.65 - phys.boostActive * 0.55
          );
          desiredLocalLook.set(0, 0.78, 9.5);
          desiredFov = 44 + speedNorm * 11 + phys.boostActive * 6;
          useCarLocalSpring = true;
          localSpringRate = 6.5;
          break;
        }
        case 'trackside_flyby': {
          // Dramatic coastal cliffside telephoto ambush zooming smoothly as the Ferrari screams past!
          desiredPos.copy(this.flybyAnchor);
          desiredLook.copy(carPos).addScaledVector(up, 0.62);
          const dist = desiredPos.distanceTo(carPos);
          desiredFov = THREE.MathUtils.clamp(24 + dist * 0.17, 24, 42);
          break;
        }
      }
    } else {
      // 6 Manual Locked Playable Cameras (`C` or `1-6`) — Car-local spring eliminates ALL high-speed stutter!
      switch (this.playableMode) {
        case 'chase': {
          const pullBack = -5.25 - speedNorm * 0.78 - phys.boostActive * 0.60;
          const height = 1.62 + speedNorm * 0.08;
          const lateralSwing = -phys.steerAngle * 1.85 - phys.lateralVel * 0.06;
          desiredLocalPos.set(lateralSwing, height, pullBack);
          desiredLocalLook.set(-phys.steerAngle * 0.7, 0.86, 10.5);
          desiredFov = 50 + speedNorm * 12 + phys.boostActive * 6;
          useCarLocalSpring = true;
          localSpringRate = 7.5;
          break;
        }
        case 'close': {
          desiredLocalPos.set(-phys.steerAngle * 1.05, 1.24, -4.15 - phys.boostActive * 0.4);
          desiredLocalLook.set(0, 0.75, 11);
          desiredFov = 52 + speedNorm * 13 + phys.boostActive * 7;
          useCarLocalSpring = true;
          localSpringRate = 9.0;
          break;
        }
        case 'orbit': {
          // Buttery-smooth full 360° mouse rotate, side view, zoom in/out (2.35m..26m) & pan while driving or cruising!
          const kOrb = 1 - Math.exp(-14 * dt);
          this.userOrbitYaw = THREE.MathUtils.lerp(this.userOrbitYaw, this.targetOrbitYaw, kOrb);
          this.userOrbitPitch = THREE.MathUtils.lerp(this.userOrbitPitch, this.targetOrbitPitch, kOrb);
          this.userOrbitDist = THREE.MathUtils.lerp(this.userOrbitDist, this.targetOrbitDist, kOrb);
          this.orbitPan.lerp(this.targetOrbitPan, kOrb);

          const r = this.userOrbitDist;
          const cosP = Math.cos(this.userOrbitPitch);
          desiredLocalPos.set(
            this.orbitPan.x + Math.sin(this.userOrbitYaw) * cosP * r,
            Math.max(0.32, this.orbitPan.y + Math.sin(this.userOrbitPitch) * r),
            this.orbitPan.z + Math.cos(this.userOrbitYaw) * cosP * r
          );
          desiredLocalLook.copy(this.orbitPan);
          desiredFov = THREE.MathUtils.clamp(38 + (r - 5.5) * 0.6, 34, 52);
          isRigidCarMount = true;
          break;
        }
        case 'hood': {
          desiredLocalPos.set(0, 1.08, 0.82);
          desiredLocalLook.set(0, 0.82, 28);
          desiredFov = 60 + speedNorm * 10 + phys.boostActive * 5;
          isRigidCarMount = true;
          break;
        }
        case 'cockpit': {
          desiredLocalPos.set(-0.346, 1.015, 0.06);
          desiredLocalLook.set(-0.346 + phys.steerAngle * 0.8, 0.84, 18);
          desiredFov = 58 + speedNorm * 8;
          isRigidCarMount = true;
          break;
        }
        case 'fender': {
          desiredLocalPos.set(-1.48, 0.72, -0.65);
          desiredLocalLook.set(-0.35, 0.62, 18);
          desiredFov = 54 + speedNorm * 10;
          isRigidCarMount = true;
          break;
        }
      }
    }

    // Convert car-local damped coordinates to silky-smooth world coordinates (ZERO longitudinal rubber-banding at 300 km/h!)
    const isTrackside = this.autoCinema && this.currentShot === 'trackside_flyby';
    if (!isTrackside) {
      if (!this.initialized || snap || isRigidCarMount) {
        this.smoothLocalPos.copy(desiredLocalPos);
        this.smoothLocalLook.copy(desiredLocalLook);
        this.smoothFov = snap ? desiredFov : THREE.MathUtils.lerp(this.smoothFov, desiredFov, 1 - Math.exp(-8 * dt));
        this.initialized = true;
      } else if (useCarLocalSpring) {
        const k = 1 - Math.exp(-localSpringRate * dt);
        this.smoothLocalPos.lerp(desiredLocalPos, k);
        this.smoothLocalLook.lerp(desiredLocalLook, 1 - Math.exp(-(localSpringRate * 1.4) * dt));
        this.smoothFov = THREE.MathUtils.lerp(this.smoothFov, desiredFov, 1 - Math.exp(-6 * dt));
      }

      this.smoothPos
        .copy(carPos)
        .addScaledVector(right, this.smoothLocalPos.x)
        .addScaledVector(up, this.smoothLocalPos.y)
        .addScaledVector(fwd, this.smoothLocalPos.z);

      this.smoothLook
        .copy(carPos)
        .addScaledVector(right, this.smoothLocalLook.x)
        .addScaledVector(up, this.smoothLocalLook.y)
        .addScaledVector(fwd, this.smoothLocalLook.z);
    } else {
      this.smoothPos.copy(desiredPos);
      this.smoothLook.copy(desiredLook);
      this.smoothFov = desiredFov;
      this.initialized = true;
    }

    // Ultra-subtle organic aero breath only near top speed (zero jarring vibration!)
    const breath = Math.pow(speedNorm, 3.0) * 0.005 * (this.isCockpitPOV ? 0.35 : 1.0);
    if (breath > 0.001 && !snap) {
      this.smoothPos.y += Math.sin(time * 9.5) * breath;
    }

    // Smart cliff & stone-parapet clearance for BOTH free mouse orbit AND low exterior auto-cinema shots!
    const smpNow = phys.currentSample;
    const relFromRoad = this.smoothPos.clone().sub(smpNow.pos);
    const camLat = relFromRoad.dot(smpNow.right);
    const camH = relFromRoad.dot(smpNow.up);
    const hw = this.track.halfWidth;
    const isAerialCinema =
      this.autoCinema &&
      (this.currentShot === 'seaward_heli_sweep' ||
        this.currentShot === 'overhead_birds_eye' ||
        this.currentShot === 'high_front_crane' ||
        this.currentShot === 'viaduct_aerial_crane' ||
        this.currentShot === 'trackside_flyby');
    const needsRoadClearance = (!this.autoCinema && this.playableMode === 'orbit') || (this.autoCinema && !isAerialCinema);

    if (needsRoadClearance) {
      // 1. If passing over the seaward stone parapet (+right), lift cleanly above parapet height so Ferrari stays 100% unobstructed!
      if (camLat > hw - 0.25 && camH < 1.62) {
        const lift = THREE.MathUtils.smoothstep(camLat, hw - 0.25, hw + 0.65);
        const minSeaH = THREE.MathUtils.lerp(0.42, 1.66, lift);
        if (camH < minSeaH) {
          this.smoothPos.addScaledVector(smpNow.up, minSeaH - camH);
        }
      }
      // 2. If nearing the inland cliff retaining wall (-right), clamp cleanly inside the road or lift above the wall!
      if (camLat < -(hw - 0.45)) {
        const wallH = smpNow.onViaduct > 0.25 || smpNow.zone === 'tuscan' ? 1.35 : 3.05;
        if (camH < wallH) {
          const pushIn = -(hw - 0.45) - camLat;
          this.smoothPos.addScaledVector(smpNow.right, pushIn);
        }
      }
    }

    // Keep camera safely above tarmac while allowing dramatic low wheel/flank dolly angles!
    const groundMin = (!this.autoCinema && this.playableMode === 'orbit') || this.autoCinema ? smpNow.pos.y + 0.45 : 1.15;
    this.smoothPos.y = Math.max(this.smoothPos.y, groundMin);
    if (smpNow.inTunnel > 0.35) {
      this.smoothPos.y = Math.min(this.smoothPos.y, smpNow.pos.y + 5.6);
      const tunRel = this.smoothPos.clone().sub(smpNow.pos).dot(smpNow.right);
      const maxTunLat = hw + 0.35;
      if (Math.abs(tunRel) > maxTunLat) {
        this.smoothPos.addScaledVector(smpNow.right, Math.sign(tunRel) * maxTunLat - tunRel);
      }
    }

    // Subtle gyro-stabilized Russian Arm cinematic horizon roll into sweeping Italian corners!
    const targetRoll = this.autoCinema
      ? THREE.MathUtils.clamp(-phys.roll * 0.55 - phys.currentSample.curvature * 5.2, -0.048, 0.048)
      : 0;
    this.smoothRoll = snap ? targetRoll : THREE.MathUtils.lerp(this.smoothRoll, targetRoll, 1 - Math.exp(-5 * dt));

    this.camera.position.copy(this.smoothPos);
    const camUp = new THREE.Vector3(0, 1, 0);
    if (Math.abs(this.smoothRoll) > 0.0005) {
      const lookDir = this.smoothLook.clone().sub(this.smoothPos).normalize();
      camUp.applyAxisAngle(lookDir, this.smoothRoll);
    }
    this.camera.up.copy(camUp);
    this.camera.lookAt(this.smoothLook);
    if (Math.abs(this.camera.fov - this.smoothFov) > 0.05) {
      this.camera.fov = this.smoothFov;
      this.camera.updateProjectionMatrix();
    }
  }
}
