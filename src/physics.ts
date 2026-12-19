import * as THREE from 'three';
import { ItalianTrack, TrackSample } from './track';

export interface TrafficCar {
  s: number;
  laneOffset: number;
  width: number;
}

export interface DriverInputs {
  throttle: number;   // 0..1
  brake: number;      // 0..1
  steer: number;      // -1 (right) .. +1 (left)
  handbrake: boolean;
  boost: boolean;
}

export interface PhysicsEvents {
  upshift: boolean;
  downshift: boolean;
  scrapePoint: THREE.Vector3 | null;
  scrapeIntensity: number;
  nearMissIntensity: number;
}

export class FerrariPhysics {
  public s = 28; // Start right along the gorgeous Positano cliffside sweep!
  public lateral = 2.15; // Right scenic coastal lane
  public headingRel = 0; // Radians relative to road tangent (+ = turned left toward cliff, - = turned right toward sea)
  public speed = 46; // Start rolling smoothly for immediate cinematic velocity (~165 km/h)
  public cruiseSpeed = 46; // Maintained driving speed (automatically holds whatever speed you accelerate/brake to!)
  public lateralVel = 0;
  public steerAngle = 0;
  private smoothSteerInput = 0;

  public gear = 4; // 1..7
  public rpm = 5200;
  public rpmNorm = 0.54;
  public boostCharge = 1.0;
  public boostActive = 0;
  public driftIntensity = 0;
  public exhaustFlame = 0;

  // Dynamic sprung chassis attitude
  public pitch = 0;
  public roll = 0;
  public heave = 0;
  public prevAccel = 0;

  // World-space computed transform & vectors
  public readonly position = new THREE.Vector3();
  public readonly forward = new THREE.Vector3(0, 0, 1);
  public readonly right = new THREE.Vector3(1, 0, 0);
  public readonly up = new THREE.Vector3(0, 1, 0);
  public readonly quaternion = new THREE.Quaternion();
  public currentSample: TrackSample;

  private readonly gearRatios = [0, 3.65, 2.52, 1.88, 1.46, 1.18, 0.98, 0.83];
  private readonly maxSpeed = 94.0; // ~338 km/h Ferrari top speed!
  private readonly basis = new THREE.Matrix4();
  private shiftCooldown = 0;
  private nearMissCooldown = 0;
  private simTime = 0;

  constructor(private readonly track: ItalianTrack) {
    this.currentSample = this.track.sampleAtS(this.s);
    this.syncWorldTransform();
  }

  public reset(): void {
    this.lateral = 2.15;
    this.headingRel = 0;
    this.speed = 38;
    this.cruiseSpeed = 38;
    this.lateralVel = 0;
    this.steerAngle = 0;
    this.gear = 3;
    this.rpm = 4200;
    this.boostCharge = 1.0;
    this.syncWorldTransform();
  }

  public step(
    dt: number,
    manualInput: DriverInputs,
    autopilot: boolean,
    traffic: TrafficCar[]
  ): PhysicsEvents {
    const clampedDt = Math.min(dt, 0.05);
    this.simTime += clampedDt;
    this.shiftCooldown = Math.max(0, this.shiftCooldown - clampedDt);
    this.nearMissCooldown = Math.max(0, this.nearMissCooldown - clampedDt);

    const events: PhysicsEvents = {
      upshift: false,
      downshift: false,
      scrapePoint: null,
      scrapeIntensity: 0,
      nearMissIntensity: 0,
    };

    const input = autopilot ? this.computeAutopilotInput(traffic) : manualInput;
    const smp = this.track.sampleAtS(this.s);
    this.currentSample = smp;

    // 1. Overboost / Turbo system
    const wantsBoost = input.boost && input.throttle > 0.2 && this.boostCharge > 0.06;
    if (wantsBoost) {
      this.boostActive = THREE.MathUtils.lerp(this.boostActive, 1, clampedDt * 9);
      this.boostCharge = Math.max(0, this.boostCharge - clampedDt * 0.24);
    } else {
      this.boostActive = THREE.MathUtils.lerp(this.boostActive, 0, clampedDt * 7);
      // Smooth recharge while driving + bonus recharge while drifting!
      const recharge = 0.075 + this.driftIntensity * 0.14;
      this.boostCharge = Math.min(1, this.boostCharge + clampedDt * recharge);
    }

    // 2. Longitudinal acceleration + AUTOMATIC SPEED HOLD (maintains whatever speed you drive to when releasing W/S!)
    const speedRatio = Math.max(0, this.speed / this.maxSpeed);
    const maxCap = this.maxSpeed + this.boostActive * 12;
    let netAccel = 0;

    if (autopilot) {
      const enginePower = (35.5 * (1 - speedRatio * 0.50) + this.boostActive * 18.0) * input.throttle;
      const brakeForce = input.brake * (this.speed > 1.5 ? 46.0 : 12.0);
      const aeroDrag = 0.0024 * this.speed * Math.abs(this.speed) + 0.12 * this.speed;
      netAccel = enginePower - brakeForce - aeroDrag;
      this.cruiseSpeed = THREE.MathUtils.clamp(this.speed, 16, this.maxSpeed);
    } else if (input.throttle > 0.05) {
      // Accelerating: snappy Ferrari V8 pull & continuously raises maintained cruise speed!
      const enginePower = (36.5 * (1 - speedRatio * 0.48) + this.boostActive * 19.0) * input.throttle;
      const aeroDrag = 0.0021 * this.speed * Math.abs(this.speed) + 0.08 * this.speed;
      netAccel = enginePower - aeroDrag;
      this.cruiseSpeed = THREE.MathUtils.clamp(this.speed + Math.max(0, netAccel) * clampedDt, 0, maxCap);
    } else if (input.brake > 0.05) {
      // Braking: smooth carbon-ceramic deceleration & lowers maintained cruise speed!
      if (this.speed > 0.8) {
        netAccel = -46.0 * input.brake;
        this.cruiseSpeed = Math.max(0, this.speed + netAccel * clampedDt);
      } else {
        netAccel = -10.0 * input.brake - 0.6 * this.speed;
        this.cruiseSpeed = 0;
      }
    } else {
      // HANDS-OFF CRUISE HOLD: smoothly maintains your exact driving speed with zero drag decay!
      const speedErr = this.cruiseSpeed - this.speed;
      netAccel = THREE.MathUtils.clamp(speedErr * 4.5, -14.0, 22.0);
    }

    if (input.handbrake) {
      netAccel -= 6.5;
    }

    const prevSpeed = this.speed;
    this.speed = THREE.MathUtils.clamp(this.speed + netAccel * clampedDt, -14, maxCap);
    const actualAccel = (this.speed - prevSpeed) / Math.max(clampedDt, 0.001);

    // Earned high-speed Ferrari 458 triple-silencer fire:
    // Normal low/mid-speed driving & casual acceleration stays clean; flames roar only past 225 km/h (62.5 m/s) while speeding up or under Shift boost!
    const HIGH_SPEED_FLAME_MS = 62.5; // 225 km/h threshold
    let accelFlameTarget = this.speed >= 48.0 ? this.boostActive * 1.15 : 0;
    if (this.speed >= HIGH_SPEED_FLAME_MS && input.throttle > 0.25 && actualAccel > 0.25) {
      const speedOver = THREE.MathUtils.clamp((this.speed - HIGH_SPEED_FLAME_MS) / 22.0, 0.22, 1.0);
      const accelDrive = THREE.MathUtils.clamp((actualAccel - 0.15) / 6.5, 0.45, 1.0);
      accelFlameTarget = Math.max(accelFlameTarget, speedOver * accelDrive * input.throttle);
    }
    if (accelFlameTarget > this.exhaustFlame) {
      this.exhaustFlame = THREE.MathUtils.lerp(this.exhaustFlame, accelFlameTarget, Math.min(1, clampedDt * 16.0));
    } else {
      this.exhaustFlame = Math.max(accelFlameTarget, this.exhaustFlame - clampedDt * 4.2);
    }

    // 3. Silky progressive speed-sensitive steering + automatic gentle curve-following when not steering!
    const isSteeringManually = !autopilot && Math.abs(input.steer) > 0.05;
    const steerRate = isSteeringManually ? 7.5 : 11.0;
    this.smoothSteerInput = THREE.MathUtils.lerp(this.smoothSteerInput, input.steer, Math.min(1, clampedDt * steerRate));
    const maxSteer = THREE.MathUtils.lerp(0.40, 0.12, Math.min(1, Math.abs(this.speed) / 76));
    const targetSteer = this.smoothSteerInput * maxSteer;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, clampedDt * 14.0));

    // Yaw rate from bicycle model — when hands-off steering, roadTurn = 0 so car gracefully carves along Italian curves!
    const forwardSign = this.speed >= -0.1 ? 1 : -1;
    const turnGain = Math.min(1, Math.abs(this.speed) / 7.0);
    const yawRate =
      (this.speed * Math.tan(this.steerAngle)) / 2.68 * (input.handbrake ? 1.48 : 1.0) * turnGain;

    const ds = this.speed * Math.cos(this.headingRel) * clampedDt;
    // When steering manually, road curvature is felt gently; when hands-off (orbiting/cruising), effortlessly stays aligned to curves!
    const roadTurn = isSteeringManually ? -smp.curvature * ds * 0.45 : 0;
    this.headingRel += yawRate * clampedDt - roadTurn;

    const alignRate = autopilot ? 5.2 : (!isSteeringManually && !input.handbrake ? 5.5 : 0.85);
    this.headingRel = THREE.MathUtils.lerp(this.headingRel, 0, Math.min(1, clampedDt * alignRate * turnGain));
    this.headingRel = THREE.MathUtils.clamp(this.headingRel, -0.62, 0.62);

    // Lateral velocity & drift slip!
    const targetSlip = input.handbrake
      ? -this.steerAngle * this.speed * 0.48
      : -this.steerAngle * this.speed * Math.max(0, (Math.abs(this.speed) - 34) / 140) * 0.24;
    const gripDecay = input.handbrake ? 2.2 : 7.8;
    this.lateralVel = THREE.MathUtils.lerp(this.lateralVel, targetSlip, Math.min(1, clampedDt * gripDecay));

    const speedAbs = Math.abs(this.speed);
    const slipMeasure = (Math.abs(this.lateralVel) + Math.abs(this.headingRel) * speedAbs * 0.45) / 14.0;
    const targetDrift = speedAbs > 14 ? THREE.MathUtils.clamp((slipMeasure - 0.34) * 1.45 + (input.handbrake && Math.abs(input.steer) > 0.15 ? 0.55 : 0), 0, 1) : 0;
    this.driftIntensity = THREE.MathUtils.lerp(this.driftIntensity, targetDrift, Math.min(1, clampedDt * 8));

    // Integrate curvilinear track coordinates
    this.s = this.track.wrapS(this.s + ds);
    // Notice: +headingRel turns LEFT (-right), so lateral (+right) decreases with +sin(headingRel)!
    const dLat = (-this.speed * Math.sin(this.headingRel) + this.lateralVel * forwardSign) * clampedDt;
    this.lateral += dLat;

    // 4. ZERO-COLLISION MAGNETIC RAILING CUSHION (silky smooth invisible guide — NEVER hits, scrapes, or slows on railings!)
    const softLat = this.track.halfWidth - 1.75;
    const hardLat = this.track.halfWidth - 1.38;
    if (Math.abs(this.lateral) > softLat) {
      const side = Math.sign(this.lateral);
      const excess = (Math.abs(this.lateral) - softLat) / (hardLat - softLat);
      // Smoothly straighten nose parallel to road & gently guide inward — zero speed loss, zero bounce!
      this.headingRel = THREE.MathUtils.lerp(this.headingRel, 0, Math.min(1, clampedDt * (6 + excess * 14)));
      this.lateralVel *= Math.max(0, 1 - clampedDt * 10);
      this.lateral = THREE.MathUtils.lerp(this.lateral, side * softLat, Math.min(1, clampedDt * 4.5 * excess));
    }
    if (Math.abs(this.lateral) > hardLat) {
      this.lateral = Math.sign(this.lateral) * hardLat;
      this.headingRel *= 0.6;
      this.lateralVel = 0;
    }

    // 5. ZERO-COLLISION TRAFFIC INTERACTION (cars yield smoothly & player glides cleanly past with thrilling near-miss whoosh!)
    for (const tc of traffic) {
      let dS = tc.s - this.s;
      if (dS > this.track.totalLength * 0.5) dS -= this.track.totalLength;
      if (dS < -this.track.totalLength * 0.5) dS += this.track.totalLength;

      const absDS = Math.abs(dS);
      const dL = this.lateral - tc.laneOffset;
      const absDL = Math.abs(dL);
      const minLatDist = 1.25 + tc.width * 0.5;

      // Gentle magnetic lane-slip assist when approaching close so player NEVER clips or collides with any car!
      if (dS > -4 && dS < 34 && absDL < minLatDist + 0.9) {
        const passSide = tc.laneOffset >= 0 ? -1 : 1;
        const safeTarget = THREE.MathUtils.clamp(tc.laneOffset + passSide * (minLatDist + 1.15), -softLat, softLat);
        const urgency = THREE.MathUtils.clamp(1 - dS / 34, 0.15, 1);
        this.lateral = THREE.MathUtils.lerp(this.lateral, safeTarget, Math.min(1, clampedDt * (4.0 + urgency * 8.0)));
      }

      // Thrilling high-speed aerodynamic whoosh as you fly cleanly past Italian GT traffic!
      if (absDS < 4.5 && absDL < minLatDist + 2.2 && speedAbs > 26 && this.nearMissCooldown <= 0) {
        events.nearMissIntensity = THREE.MathUtils.clamp((speedAbs - 24) / 52, 0.25, 1);
        this.boostCharge = Math.min(1, this.boostCharge + 0.12);
        this.nearMissCooldown = 0.65;
      }
    }

    // 6. Authentic 7-Speed Dual-Clutch Ferrari Transmission & 9,000 RPM Engine Curve
    const wheelRpmFactor = Math.max(0, this.speed) * 114;
    const rawRpm = Math.max(1250, wheelRpmFactor * this.gearRatios[this.gear]);
    const targetRpm = Math.min(9150, rawRpm + (input.throttle > 0.1 && this.speed < 4 ? input.throttle * 3400 : 0));
    this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, Math.min(1, clampedDt * 15));

    if (this.shiftCooldown <= 0) {
      if (this.rpm > 8550 && this.gear < 7 && input.throttle > 0.15) {
        this.gear++;
        this.rpm = Math.max(5400, this.rpm * 0.72);
        this.shiftCooldown = 0.26;
        // Crisp redline upshift exhaust crackle flame only at high supercar speeds (> 185 km/h) or boosting!
        if (this.speed >= 51.5 || this.boostActive > 0.2) {
          this.exhaustFlame = Math.max(this.exhaustFlame, 1.15);
        }
        events.upshift = true;
      } else if (this.rpm < 4250 && this.gear > 1 && this.speed > 1.5) {
        this.gear--;
        this.rpm = Math.min(8200, this.rpm * 1.32);
        this.shiftCooldown = 0.24;
        if (this.speed >= 54.0) {
          this.exhaustFlame = Math.max(this.exhaustFlame, 0.85);
        }
        events.downshift = true;
      } else if (this.speed < 3.5 && this.gear > 1) {
        this.gear = 1;
      }
    }

    this.rpmNorm = THREE.MathUtils.clamp((this.rpm - 1100) / (9000 - 1100), 0, 1);

    // 7. Dynamic sprung suspension pitch (squat/dive), corner roll & high-speed tarmac heave!
    const smoothedAccel = THREE.MathUtils.lerp(this.prevAccel, actualAccel, Math.min(1, clampedDt * 8));
    this.prevAccel = smoothedAccel;
    const targetPitch = THREE.MathUtils.clamp(-smoothedAccel * 0.0016, -0.048, 0.048);
    const latG = (this.speed * yawRate) / 9.81;
    const targetRoll = THREE.MathUtils.clamp(-latG * 0.028, -0.068, 0.068);

    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, clampedDt * 8));
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, clampedDt * 8));
    // Silky suspension breathing (zero high-frequency buzzing jitter!)
    this.heave = Math.sin(this.simTime * 3.8) * 0.0025 * Math.min(1, speedAbs / 60);

    this.currentSample = this.track.sampleAtS(this.s);
    this.syncWorldTransform();
    return events;
  }

  /** Smooth Hollywood-grade AI driver that carves corners, overtakes traffic & blasts tunnels */
  private computeAutopilotInput(traffic: TrafficCar[]): DriverInputs {
    // Look ahead along spline for corners
    const lookNear = this.track.sampleAtS(this.s + 36);
    const lookFar = this.track.sampleAtS(this.s + 95);
    const maxCurv = Math.max(Math.abs(lookNear.curvature), Math.abs(lookFar.curvature));

    // Scenic target cruising speed: fast & thrilling on straights/viaduct/tunnel (210-255 km/h), poised in curves!
    let targetSpeed = THREE.MathUtils.clamp(72 - maxCurv * 2900, 42, 72);
    if (this.currentSample.inTunnel > 0.3 || this.currentSample.onViaduct > 0.3) {
      targetSpeed = Math.max(targetSpeed, 64);
    }

    // Dynamic lane selection to overtake slower cars cleanly with smooth sweeping lines
    let targetLat = 2.15;
    for (const tc of traffic) {
      let dS = tc.s - this.s;
      if (dS > this.track.totalLength * 0.5) dS -= this.track.totalLength;
      if (dS < -this.track.totalLength * 0.5) dS += this.track.totalLength;
      if (dS > -6 && dS < 88) {
        if (Math.abs(tc.laneOffset - targetLat) < 2.4) {
          targetLat = tc.laneOffset > 0 ? -1.4 : 2.35;
        }
      }
    }

    // Gentle racing-line apex cutting when no traffic nearby
    if (Math.abs(targetLat - 2.15) < 0.2) {
      targetLat += THREE.MathUtils.clamp(lookNear.curvature * 120, -1.4, 1.2);
    }

    const latErr = targetLat - this.lateral;
    const desiredHeading = THREE.MathUtils.clamp(-latErr * 0.055, -0.26, 0.26);
    const steerErr = desiredHeading - this.headingRel;
    const steer = THREE.MathUtils.clamp(steerErr * 2.8 - lookNear.curvature * 18, -1, 1);

    const speedDiff = targetSpeed - this.speed;
    const throttle = speedDiff > -1.5 ? THREE.MathUtils.clamp(0.45 + speedDiff * 0.08, 0.25, 1.0) : 0;
    const brake = speedDiff < -6 ? THREE.MathUtils.clamp((-speedDiff - 5) * 0.08, 0, 0.75) : 0;
    const boost = this.currentSample.onViaduct > 0.45 && this.boostCharge > 0.45 && Math.abs(steer) < 0.22;

    return {
      throttle,
      brake,
      steer,
      handbrake: false,
      boost,
    };
  }

  private sampleRoadCrownY(lat: number): number {
    const hw = this.track.halfWidth;
    const aLat = Math.min(Math.abs(lat), hw);
    const mid = hw * 0.5;
    // Matches world.ts buildRoadAndCurbs() piecewise-linear cross-section: [0, 0.05, 0.08, 0.05, 0]
    if (aLat <= mid) {
      return 0.08 - (aLat / mid) * 0.03;
    }
    return 0.05 * (1 - (aLat - mid) / mid);
  }

  private sampleRoadSurfacePoint(s: number, lat: number, out: THREE.Vector3): THREE.Vector3 {
    const smp = this.track.sampleAtS(s);
    const crown = this.sampleRoadCrownY(lat);
    return out
      .copy(smp.pos)
      .addScaledVector(smp.right, lat)
      .addScaledVector(smp.up, crown);
  }

  private syncWorldTransform(): void {
    const smp = this.currentSample;

    // 4-wheel exact road-surface contact sampling (accounts for exact piecewise crown cross-slope + hill crest curvature!)
    const cosH = Math.cos(this.headingRel);
    const sinH = Math.sin(this.headingRel);
    const halfWB = 1.32;  // Half wheelbase along car forward
    const halfTrk = 0.84; // Half track width across car right

    const pFL = this.sampleRoadSurfacePoint(
      this.s + halfWB * cosH + halfTrk * sinH,
      this.lateral - halfWB * sinH - halfTrk * cosH,
      new THREE.Vector3()
    );
    const pFR = this.sampleRoadSurfacePoint(
      this.s + halfWB * cosH - halfTrk * sinH,
      this.lateral - halfWB * sinH + halfTrk * cosH,
      new THREE.Vector3()
    );
    const pRL = this.sampleRoadSurfacePoint(
      this.s - halfWB * cosH + halfTrk * sinH,
      this.lateral + halfWB * sinH - halfTrk * cosH,
      new THREE.Vector3()
    );
    const pRR = this.sampleRoadSurfacePoint(
      this.s - halfWB * cosH - halfTrk * sinH,
      this.lateral + halfWB * sinH + halfTrk * cosH,
      new THREE.Vector3()
    );

    // Exact 4-wheel plane center & surface normal -> ALL 4 Pirelli tires sit firmly planted on asphalt (zero air gap!)
    const frontMid = pFL.clone().add(pFR).multiplyScalar(0.5);
    const rearMid = pRL.clone().add(pRR).multiplyScalar(0.5);
    const leftMid = pFL.clone().add(pRL).multiplyScalar(0.5);
    const rightMid = pFR.clone().add(pRR).multiplyScalar(0.5);

    this.forward.subVectors(frontMid, rearMid).normalize();
    const rightVec = rightMid.clone().sub(leftMid).normalize();
    // Cross(rightVec, forward) points +UP on road plane (Wait: check right-hand rule: forward x right = -up, right x forward = +up!)
    this.up.crossVectors(rightVec, this.forward).normalize();
    if (this.up.dot(smp.up) < 0) this.up.negate();
    this.right.crossVectors(this.forward, this.up).normalize();

    // Average of all 4 tire contact points minus 1.6cm realistic loaded tire deflection & road-chord lock!
    this.position
      .copy(pFL)
      .add(pFR)
      .add(pRL)
      .add(pRR)
      .multiplyScalar(0.25)
      .addScaledVector(this.up, -0.016);

    // Right-handed Ferrari local basis: +X = left (-right), +Y = up, +Z = forward
    const left = this.right.clone().negate();
    this.basis.makeBasis(left, this.up, this.forward);
    this.quaternion.setFromRotationMatrix(this.basis);
  }
}
