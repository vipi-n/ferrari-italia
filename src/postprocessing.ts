import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const CINEMA_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uExposure: { value: 1.08 },
    uWarmth: { value: 0.14 },
    uSpeedFactor: { value: 0.0 },
    uBoostFactor: { value: 0.0 },
    uSunScreen: { value: new THREE.Vector2(0.5, 0.5) },
    uSunVis: { value: 0.0 },
    uSunColor: { value: new THREE.Color('#ffd08a') },
    uVignette: { value: 0.34 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uExposure;
    uniform float uWarmth;
    uniform float uSpeedFactor;
    uniform float uBoostFactor;
    uniform vec2 uSunScreen;
    uniform float uSunVis;
    uniform vec3 uSunColor;
    uniform float uVignette;

    varying vec2 vUv;

    vec3 acesFilm(vec3 x) {
      float a = 2.51;
      float b = 0.03;
      float c = 2.43;
      float d = 0.59;
      float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Subtle high-speed radial blur & optical chromatic aberration on edges
      float speedBlur = (uSpeedFactor * 0.0085 + uBoostFactor * 0.014) * smoothstep(0.18, 0.72, dist);
      vec3 col = vec3(0.0);

      if (speedBlur > 0.0004) {
        vec2 dir = centered * speedBlur;
        float ca = (0.0012 * uSpeedFactor + 0.0038 * uBoostFactor) * dist;
        vec2 caOff = normalize(centered + vec2(0.0001)) * ca;

        vec3 acc = vec3(0.0);
        acc += texture2D(tDiffuse, vUv - dir * 0.0).rgb * 0.34;
        acc += texture2D(tDiffuse, vUv - dir * 0.5).rgb * 0.26;
        acc += texture2D(tDiffuse, vUv - dir * 1.1).rgb * 0.22;
        acc += texture2D(tDiffuse, vUv - dir * 1.8).rgb * 0.18;

        float rCh = texture2D(tDiffuse, vUv + caOff).r;
        float bCh = texture2D(tDiffuse, vUv - caOff).b;
        col = vec3(mix(acc.r, rCh, 0.45), acc.g, mix(acc.b, bCh, 0.45));
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Tasteful cinema anamorphic horizontal sun flare (never washes out the image!)
      if (uSunVis > 0.01) {
        vec2 dSun = vUv - uSunScreen;
        float streak = exp(-abs(dSun.y) * 44.0) * exp(-abs(dSun.x) * 2.8);
        float halo = exp(-length(dSun * vec2(1.0, 1.77)) * 4.5);
        col += uSunColor * (streak * 0.11 + halo * 0.07) * uSunVis;
      }

      // Guard against any non-finite HDR pixel
      col = max(col, vec3(0.0));
      if (any(isnan(col)) || any(isinf(col))) {
        col = vec3(0.0);
      }

      // Exposure & ACES Filmic tone mapping
      col *= uExposure;
      col = acesFilm(col);

      // Subtle Kodak-inspired Mediterranean color grading (warm sunlit highlights, crisp cool shadow depth)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 warmHigh = vec3(1.0 + uWarmth * 0.32, 1.0 + uWarmth * 0.08, 1.0 - uWarmth * 0.28);
      vec3 coolShad = vec3(0.96, 0.99, 1.05);
      col *= mix(coolShad, warmHigh, smoothstep(0.12, 0.78, luma));

      // Gentle saturation boost for Rosso Corsa paint & azure sea
      vec3 gray = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722)));
      col = mix(gray, col, 1.10);

      // Subtle optical lens vignette
      float vig = 1.0 - smoothstep(0.42, 1.06, dist * 1.38) * uVignette;
      col *= vig;

      // Ultra-fine organic film grain (prevents sky gradient banding)
      float grain = (rand(vUv * vec2(1280.0, 720.0) + fract(uTime * 11.7)) - 0.5) * 0.016;
      col += grain;

      // sRGB gamma encode
      col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class CinemaPostProcessing {
  public readonly composer: EffectComposer;
  public readonly bloomPass: UnrealBloomPass;
  public readonly gradePass: ShaderPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera
  ) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio, 2);

    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * dpr)),
      Math.max(1, Math.floor(height * dpr)),
      {
        type: THREE.HalfFloatType,
        samples: 4,
      }
    );

    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.42,
      0.55,
      0.88
    );
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(CINEMA_GRADE_SHADER);
    this.composer.addPass(this.gradePass);
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  public render(): void {
    this.composer.render();
  }
}
