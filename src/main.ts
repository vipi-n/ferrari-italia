import * as THREE from 'three';
import './style.css';
import { buildTextureLibrary } from './textures';
import { loadRealAssetBundle, RealAssetBundle } from './assets';
import { ItalianTrack } from './track';
import { ItalianEnvironment, LightingPreset } from './environment';
import { ItalianWorld } from './world';
import { FerrariSupercar } from './ferrari';
import { DriverInputs, FerrariPhysics } from './physics';
import { CinemaVFX } from './vfx';
import { FerrariAudioEngine } from './audio';
import { CinemaCameraRig, CinemaShotType, PlayableCamMode } from './camera';
import { ZeroTextHUD } from './hud';

declare global {
  interface Window {
    __FERRARI_ITALIA__?: {
      setPreset: (preset: LightingPreset) => void;
      setTimeOfDay: (t: number) => void;
      setPlayableMode: (mode: PlayableCamMode) => void;
      setCinemaShot: (shot: CinemaShotType) => void;
      teleportToU: (u: number, speedKmh?: number) => void;
      stepSim: (seconds: number) => void;
      getBodyText: () => string;
      getState: () => Record<string, unknown>;
    };
  }
}

const PRESET_ORDER: LightingPreset[] = ['golden', 'noon', 'dusk', 'night'];

class FerrariItaliaGame {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly track: ItalianTrack;
  private readonly env: ItalianEnvironment;
  private readonly world: ItalianWorld;
  private readonly ferrari: FerrariSupercar;
  private readonly physics: FerrariPhysics;
  private readonly vfx: CinemaVFX;
  private readonly audio: FerrariAudioEngine;
  private readonly camRig: CinemaCameraRig;
  private readonly hud: ZeroTextHUD;

  private readonly keys = new Set<string>();
  private hasManualDriveControl = false; // Once you press W/A/S/D, stays in cruise-hold manual mode so your speed is ALWAYS maintained!
  private presetIdx = 0;
  private elapsed = 0;
  private physicsAccum = 0;
  private smoothedFps = 60;
  private lastTime = performance.now();
  private prevTunnelBlend = 0;
  private tunnelFlashBoost = 0;
  private dragMode: 'none' | 'orbit' | 'pan' = 'none';
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(assets: RealAssetBundle) {
    const canvas = document.getElementById('scene') as HTMLCanvasElement;

    // Direct hardware-MSAA WebGL2 + native AgX Cinema Tone Mapping (zero ACES pink paint, locked 60-120 FPS!)
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.12, 6200);

    const textures = buildTextureLibrary();
    this.track = new ItalianTrack();
    this.env = new ItalianEnvironment(this.scene, this.renderer, this.track.coveCenter, assets);

    this.world = new ItalianWorld(this.track, textures, assets);
    this.scene.add(this.world.group);

    this.ferrari = new FerrariSupercar(textures, assets);
    this.scene.add(this.ferrari.root);

    this.vfx = new CinemaVFX(textures);
    this.scene.add(this.vfx.group);

    this.physics = new FerrariPhysics(this.track);
    this.audio = new FerrariAudioEngine();
    this.camRig = new CinemaCameraRig(this.camera, this.track);

    this.hud = new ZeroTextHUD({
      onCycleCamera: () => this.cycleCamera(),
      onToggleCinema: () => this.toggleAutoCinema(),
      onSetTimeOfDay: (t) => this.applyTimeOfDay(t),
      onToggleAudio: () => this.toggleAudio(),
    });

    this.camRig.setOnShotCut(() => this.hud.flashCinemaCut());
    this.applyPreset('golden');
    this.hud.setAutoCinemaActive(true);

    this.bindEvents();
    this.exposeVerificationAPI();

    this.stepFrame(0.016, true);
    this.ferrari.updateLiveReflections(this.renderer, this.scene, true);
    requestAnimationFrame((now) => this.loop(now));
  }

  private cycleCamera(): void {
    this.audio.unlock();
    this.camRig.cyclePlayableMode();
    this.hud.setAutoCinemaActive(false);
  }

  private toggleAutoCinema(): void {
    this.audio.unlock();
    const next = !this.camRig.autoCinema;
    this.camRig.setAutoCinema(next);
    if (next) this.hasManualDriveControl = false;
    this.hud.setAutoCinemaActive(next);
  }

  private cycleLightingPreset(): void {
    this.audio.unlock();
    this.presetIdx = (this.presetIdx + 1) % PRESET_ORDER.length;
    this.applyPreset(PRESET_ORDER[this.presetIdx]);
  }

  private applyPreset(preset: LightingPreset): void {
    this.presetIdx = Math.max(0, PRESET_ORDER.indexOf(preset));
    this.env.applyPreset(preset);
    this.syncLightingToWorld(true);
  }

  private applyTimeOfDay(t: number): void {
    this.env.setTimeOfDay(t);
    this.presetIdx = Math.max(0, PRESET_ORDER.indexOf(this.env.currentPreset));
    this.syncLightingToWorld(true);
  }

  private syncLightingToWorld(refreshEnv: boolean): void {
    const cfg = this.env.config;
    this.renderer.toneMappingExposure = cfg.exposure;
    const duskBlend = THREE.MathUtils.smoothstep(this.env.timeOfDay, 0.36, 0.88);
    this.world.setTimeLighting(cfg.villaEmissive, duskBlend);
    this.hud.setTimeOfDayVisual(this.env.timeOfDay, this.env.currentPreset);
    if (refreshEnv) {
      this.ferrari.updateLiveReflections(this.renderer, this.scene, true);
    }
  }

  private toggleAudio(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.hud.setAudioMuted(this.audio.muted);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      this.keys.add(code);
      this.audio.unlock();

      if (code === 'KeyC') this.cycleCamera();
      else if (code === 'KeyV') this.toggleAutoCinema();
      else if (code === 'KeyN') this.camRig.cycleCinemaShot(this.physics);
      else if (code === 'KeyT') this.cycleLightingPreset();
      else if (code === 'KeyM') this.toggleAudio();
      else if (code === 'KeyR') this.physics.reset();
      else if (code === 'KeyH') this.hud.toggleHudVisibility();
      else if (code.startsWith('Digit')) {
        const n = parseInt(code.replace('Digit', ''), 10);
        if (n >= 1 && n <= 6) {
          this.camRig.autoCinema = false;
          this.camRig.playableIndex = n - 1;
          this.hud.setAutoCinemaActive(false);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    const el = this.renderer.domElement;
    // Prevent right-click context menu on canvas so right-drag pans smoothly around the Ferrari!
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      this.dragMode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      el.classList.add('grabbing');
    });

    window.addEventListener('pointermove', (e) => {
      if (this.dragMode === 'none') return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (Math.hypot(dx, dy) > 0.5) {
        if (this.dragMode === 'pan') {
          this.camRig.adjustPan(dx, dy);
        } else {
          // Left-drag freely rotates 360° around side, front, rear & top of the Ferrari while driving!
          this.camRig.adjustOrbit(dx, dy);
        }
        this.hud.setAutoCinemaActive(false);
      }
    });

    window.addEventListener('pointerup', () => {
      this.dragMode = 'none';
      el.classList.remove('grabbing');
    });

    // Smooth mouse-wheel / trackpad zoom in & out (2.35m wheel macro -> 26m sweeping drone!)
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.audio.unlock();
        this.camRig.adjustZoom(e.deltaY);
        this.hud.setAutoCinemaActive(false);
      },
      { passive: false }
    );

    // Double-click smoothly recenters pan & hero zoom distance
    el.addEventListener('dblclick', () => {
      this.camRig.resetOrbitView();
      this.hud.setAutoCinemaActive(false);
    });
  }

  private readManualInputs(): { inputs: DriverInputs; hasAnyManualKey: boolean } {
    const throttle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const handbrake = this.keys.has('Space');
    const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const hasAnyManualKey = throttle > 0 || brake > 0 || left > 0 || right > 0 || handbrake || boost;
    return {
      inputs: { throttle, brake, steer: left - right, handbrake, boost },
      hasAnyManualKey,
    };
  }

  private stepFrame(dt: number, snapCamera = false): void {
    this.elapsed += dt;
    const { inputs, hasAnyManualKey } = this.readManualInputs();

    if (hasAnyManualKey) {
      this.hasManualDriveControl = true;
    }

    const isDrivingManually = this.hasManualDriveControl;
    // Autopilot cruises cleanly at start before you press W/A/S/D; once you drive, Cruise-Hold maintains YOUR exact speed!
    const useAutopilot = this.camRig.autoCinema && !isDrivingManually;

    this.hud.setAutoCinemaActive(this.camRig.autoCinema);

    // Fixed 120Hz internal physics sub-steps eliminate ALL frame-rate stutter and steering jitter!
    const FIXED_DT = 1 / 120;
    this.physicsAccum = Math.min(this.physicsAccum + dt, 0.05);
    let upshift = false;
    let downshift = false;
    let maxNearMiss = 0;

    if (snapCamera) {
      this.physics.step(dt, inputs, useAutopilot, []);
      this.physicsAccum = 0;
    } else {
      while (this.physicsAccum >= FIXED_DT) {
        const ev = this.physics.step(FIXED_DT, inputs, useAutopilot, []);
        if (ev.upshift) upshift = true;
        if (ev.downshift) downshift = true;
        if (ev.nearMissIntensity > maxNearMiss) maxNearMiss = ev.nearMissIntensity;
        this.physicsAccum -= FIXED_DT;
      }
    }

    if (upshift) this.audio.triggerShiftPop(false);
    if (downshift) this.audio.triggerShiftPop(true);
    if (maxNearMiss > 0) this.audio.triggerWhoosh(maxNearMiss);

    this.ferrari.root.position.copy(this.physics.position);
    this.ferrari.root.quaternion.copy(this.physics.quaternion);

    const inTunnel = this.physics.currentSample.inTunnel;
    if (this.prevTunnelBlend > 0.45 && inTunnel < this.prevTunnelBlend) {
      this.tunnelFlashBoost = Math.min(0.55, this.tunnelFlashBoost + (this.prevTunnelBlend - inTunnel) * 1.4);
    }
    this.prevTunnelBlend = inTunnel;
    this.tunnelFlashBoost = Math.max(0, this.tunnelFlashBoost - dt * 0.55);

    const headlightStrength = Math.max(this.env.config.headlightStrength, inTunnel * 1.65);
    const envReflect = 1.0 - inTunnel * 0.68;

    this.camRig.update(dt, this.physics, this.elapsed, isDrivingManually, snapCamera);

    this.ferrari.setCockpitView(this.camRig.isCockpitPOV);
    this.ferrari.updateVisuals({
      speed: this.physics.speed,
      rpmNorm: this.physics.rpmNorm,
      steerAngle: this.physics.steerAngle,
      throttle: useAutopilot ? 0.78 : inputs.throttle,
      brake: useAutopilot ? 0 : inputs.brake,
      pitch: this.physics.pitch,
      roll: this.physics.roll,
      heave: this.physics.heave,
      boostActive: this.physics.boostActive,
      exhaustFlame: this.physics.exhaustFlame,
      headlightIntensity: headlightStrength,
      envIntensity: envReflect,
      dt,
    });

    this.env.update(this.elapsed, this.camera.position, this.physics.position, this.physics.forward, inTunnel);
    this.world.update(this.elapsed, this.env.tideHeight);
    this.vfx.update(
      dt,
      this.physics.position,
      this.physics.forward,
      this.physics.right,
      this.physics.up,
      this.physics.driftIntensity,
      this.physics.speed
    );
    this.audio.update(
      this.physics.rpm,
      this.physics.rpmNorm,
      useAutopilot ? 0.34 : inputs.throttle,
      this.physics.speed,
      this.physics.driftIntensity,
      inTunnel,
      this.physics.boostActive
    );

    this.renderer.toneMappingExposure = this.env.config.exposure + this.tunnelFlashBoost * 0.45;
    this.hud.update(dt);

    // Refresh real-time dynamic reflections on the Ferrari body & render directly via native hardware MSAA + AgX!
    this.world.setFirefliesSuppressed(true);
    this.ferrari.updateLiveReflections(this.renderer, this.scene, snapCamera);
    this.world.setFirefliesSuppressed(false);
    this.renderer.render(this.scene, this.camera);
  }

  private loop(now: number): void {
    const rawDt = (now - this.lastTime) / 1000;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.lastTime = now;
    if (rawDt > 0.001 && rawDt < 0.25) {
      this.smoothedFps = THREE.MathUtils.lerp(this.smoothedFps, 1 / rawDt, 0.12);
    }
    this.stepFrame(dt);
    requestAnimationFrame((t) => this.loop(t));
  }

  private exposeVerificationAPI(): void {
    window.__FERRARI_ITALIA__ = {
      setPreset: (preset) => this.applyPreset(preset),
      setTimeOfDay: (t) => this.applyTimeOfDay(t),
      setPlayableMode: (mode) => {
        this.camRig.autoCinema = false;
        const idx = ['chase', 'close', 'orbit', 'hood', 'cockpit', 'fender'].indexOf(mode);
        this.camRig.playableIndex = Math.max(0, idx);
        this.hud.setAutoCinemaActive(false);
        this.stepFrame(0.016, true);
      },
      setCinemaShot: (shot) => {
        this.hasManualDriveControl = false;
        this.camRig.forceCinemaShot(shot, this.physics);
        this.hud.setAutoCinemaActive(true);
        this.stepFrame(0.016, true);
      },
      teleportToU: (u, speedKmh = 185) => {
        this.physics.s = this.track.wrapS(u * this.track.totalLength);
        this.physics.lateral = 2.15;
        this.physics.headingRel = 0;
        this.physics.speed = speedKmh / 3.6;
        this.physics.cruiseSpeed = speedKmh / 3.6;
        this.stepFrame(0.016, true);
      },
      stepSim: (seconds) => {
        const steps = Math.max(1, Math.round(seconds / 0.033));
        for (let i = 0; i < steps; i++) this.stepFrame(0.033, false);
      },
      getBodyText: () => document.body.innerText.trim(),
      getState: () => ({
        u: this.physics.currentSample.u,
        zone: this.physics.currentSample.zone,
        speedKmh: Math.round(this.physics.speed * 3.6),
        gear: this.physics.gear,
        exhaustFlame: Number(this.physics.exhaustFlame.toFixed(2)),
        trafficCount: 0,
        autoCinema: this.camRig.autoCinema,
        shot: this.camRig.currentShot,
        preset: this.env.currentPreset,
        timeOfDay: Number(this.env.timeOfDay.toFixed(2)),
        trackLengthKm: Number((this.track.totalLength / 1000).toFixed(2)),
        fps: Math.round(this.smoothedFps),
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
      }),
    };
  }
}

loadRealAssetBundle().then((assets) => {
  new FerrariItaliaGame(assets);
});
