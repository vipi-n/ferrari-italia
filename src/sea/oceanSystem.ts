import * as THREE from 'three';
import { GpuIFFT, createRT, QUAD_VERTEX } from './fftPipeline';
import { buildSpectrumTexture, SpectrumConfig } from './spectrum';

function computeMat(
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: QUAD_VERTEX,
    fragmentShader,
  });
}

/**
 * Real-time GPU FFT Ocean Wave Cascade (ported from Storm Run).
 * Outputs tiled physical 3D displacement (dx, h, dz), Jacobian breaking-crest foam history (a),
 * and exact analytical spatial wave slopes (sx, sz, dxdx, dzdz).
 */
export class WaveCascade {
  private readonly renderer: THREE.WebGLRenderer;
  public readonly size: number;
  private readonly spectrumTex: THREE.DataTexture;
  private readonly hFreq: THREE.WebGLRenderTarget;
  private readonly xzFreq: THREE.WebGLRenderTarget;
  private readonly hIFFT: GpuIFFT;
  private readonly xzIFFT: GpuIFFT;
  private readonly dispTargets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  public readonly derivTarget: THREE.WebGLRenderTarget;

  private curIdx = 0;
  private readonly camera = new THREE.Camera();
  private readonly scene = new THREE.Scene();
  private readonly quad: THREE.Mesh;

  private readonly evolveH: THREE.ShaderMaterial;
  private readonly evolveXZ: THREE.ShaderMaterial;
  private readonly packDisp: THREE.ShaderMaterial;
  private readonly packDeriv: THREE.ShaderMaterial;

  constructor(renderer: THREE.WebGLRenderer, cfg: SpectrumConfig) {
    this.renderer = renderer;
    this.size = cfg.resolution;
    this.spectrumTex = buildSpectrumTexture(cfg);
    this.hFreq = createRT(this.size);
    this.xzFreq = createRT(this.size);
    this.hIFFT = new GpuIFFT(renderer, this.size);
    this.xzIFFT = new GpuIFFT(renderer, this.size);
    this.dispTargets = [createRT(this.size), createRT(this.size)];
    this.derivTarget = createRT(this.size);

    for (const rt of [...this.dispTargets, this.derivTarget]) {
      rt.texture.minFilter = THREE.LinearFilter;
      rt.texture.magFilter = THREE.LinearFilter;
      rt.texture.needsUpdate = true;
    }

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.scene.add(this.quad);

    const evoUniforms: Record<string, THREE.IUniform> = {
      h0Tex: { value: this.spectrumTex },
      time: { value: 0 },
      patchLen: { value: cfg.patchLength },
      amp: { value: cfg.amplitude },
    };

    this.evolveH = computeMat(
      /* glsl */ `
        precision highp float;
        uniform sampler2D h0Tex;
        uniform float time, patchLen, amp;
        out vec4 fragColor;

        vec2 cmul(vec2 a, vec2 b) {
          return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
        }

        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy);
          vec4 init = texelFetch(h0Tex, p, 0);
          vec2 k = (vec2(p) - vec2(${this.size}.0 * 0.5)) * (6.28318530718 / patchLen);
          float kLen = max(length(k), 1e-4);
          float w = sqrt(9.81 * kLen * tanh(min(kLen * 500.0, 20.0)));
          vec2 ph = vec2(cos(w * time), sin(w * time));
          vec2 h = cmul(init.xy, ph) + cmul(init.zw, vec2(ph.x, -ph.y));
          fragColor = vec4(h * amp, 0.0, 1.0);
        }
      `,
      evoUniforms
    );

    this.evolveXZ = computeMat(
      /* glsl */ `
        precision highp float;
        uniform sampler2D h0Tex;
        uniform float time, patchLen, amp;
        out vec4 fragColor;

        vec2 cmul(vec2 a, vec2 b) {
          return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
        }

        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy);
          vec4 init = texelFetch(h0Tex, p, 0);
          vec2 k = (vec2(p) - vec2(${this.size}.0 * 0.5)) * (6.28318530718 / patchLen);
          float kLen = max(length(k), 1e-4);
          float w = sqrt(9.81 * kLen * tanh(min(kLen * 500.0, 20.0)));
          vec2 ph = vec2(cos(w * time), sin(w * time));
          vec2 h = cmul(init.xy, ph) + cmul(init.zw, vec2(ph.x, -ph.y));
          vec2 ih = vec2(-h.y, h.x);
          vec2 dx = ih * (k.x / kLen);
          vec2 dz = ih * (k.y / kLen);
          fragColor = vec4((dx.x - dz.y) * amp, (dx.y + dz.x) * amp, 0.0, 1.0);
        }
      `,
      evoUniforms
    );

    this.packDisp = computeMat(
      /* glsl */ `
        precision highp float;
        uniform sampler2D hSpatial, xzSpatial, prevDisp;
        uniform float chop, patchLen, dt, foamDecay;
        out vec4 fragColor;

        float hAt(ivec2 c) { return texelFetch(hSpatial, c, 0).r; }
        vec2 xzAt(ivec2 c) { return texelFetch(xzSpatial, c, 0).rg; }

        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy);
          ivec2 n = textureSize(hSpatial, 0);
          ivec2 l = ivec2((p.x - 1 + n.x) % n.x, p.y);
          ivec2 r = ivec2((p.x + 1) % n.x, p.y);
          ivec2 d = ivec2(p.x, (p.y - 1 + n.y) % n.y);
          ivec2 u = ivec2(p.x, (p.y + 1) % n.y);
          float invStep = float(n.x) / (2.0 * patchLen);

          vec2 cXZ = xzAt(p);
          vec2 lXZ = xzAt(l);
          vec2 rXZ = xzAt(r);
          vec2 dXZ = xzAt(d);
          vec2 uXZ = xzAt(u);

          float dxdx = (rXZ.x - lXZ.x) * invStep;
          float dxdz = (uXZ.x - dXZ.x) * invStep;
          float dzdx = (rXZ.y - lXZ.y) * invStep;
          float dzdz = (uXZ.y - dXZ.y) * invStep;

          float jxx = 1.0 + chop * dxdx;
          float jzz = 1.0 + chop * dzdz;
          float jxz = chop * 0.5 * (dxdz + dzdx);
          float jac = jxx * jzz - jxz * jxz;

          float prev = texelFetch(prevDisp, p, 0).a;
          float recovered = prev + dt * foamDecay / max(jac, 0.5);
          float foamHist = min(jac, recovered);
          fragColor = vec4(cXZ.x * chop, hAt(p), cXZ.y * chop, foamHist);
        }
      `,
      {
        hSpatial: { value: null },
        xzSpatial: { value: null },
        prevDisp: { value: null },
        chop: { value: cfg.choppiness },
        patchLen: { value: cfg.patchLength },
        dt: { value: 1 / 60 },
        foamDecay: { value: cfg.foamRecovery },
      }
    );

    this.packDeriv = computeMat(
      /* glsl */ `
        precision highp float;
        uniform sampler2D hSpatial, xzSpatial;
        uniform float chop, patchLen;
        out vec4 fragColor;

        float hAt(ivec2 c) { return texelFetch(hSpatial, c, 0).r; }
        vec2 xzAt(ivec2 c) { return texelFetch(xzSpatial, c, 0).rg; }

        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy);
          ivec2 n = textureSize(hSpatial, 0);
          ivec2 l = ivec2((p.x - 1 + n.x) % n.x, p.y);
          ivec2 r = ivec2((p.x + 1) % n.x, p.y);
          ivec2 d = ivec2(p.x, (p.y - 1 + n.y) % n.y);
          ivec2 u = ivec2(p.x, (p.y + 1) % n.y);
          float invStep = float(n.x) / (2.0 * patchLen);

          float sx = (hAt(r) - hAt(l)) * invStep;
          float sz = (hAt(u) - hAt(d)) * invStep;
          float dxdx = (xzAt(r).x - xzAt(l).x) * invStep;
          float dzdz = (xzAt(u).y - xzAt(d).y) * invStep;
          fragColor = vec4(sx, sz, chop * dxdx, chop * dzdz);
        }
      `,
      {
        hSpatial: { value: null },
        xzSpatial: { value: null },
        chop: { value: cfg.choppiness },
        patchLen: { value: cfg.patchLength },
      }
    );

    this.resetHistory();
  }

  public resetHistory(): void {
    const oldCol = new THREE.Color();
    this.renderer.getClearColor(oldCol);
    const oldAlpha = this.renderer.getClearAlpha();
    this.renderer.setClearColor(0xffffff, 1);
    for (const rt of this.dispTargets) {
      this.renderer.setRenderTarget(rt);
      this.renderer.clear();
    }
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(oldCol, oldAlpha);
  }

  private run(mat: THREE.ShaderMaterial, dst: THREE.WebGLRenderTarget): void {
    this.quad.material = mat;
    this.renderer.setRenderTarget(dst);
    this.renderer.render(this.scene, this.camera);
  }

  public update(time: number, dt: number): void {
    this.evolveH.uniforms.time.value = time;
    this.evolveXZ.uniforms.time.value = time;
    this.run(this.evolveH, this.hFreq);
    this.run(this.evolveXZ, this.xzFreq);

    const hSpatial = this.hIFFT.transform(this.hFreq.texture);
    const xzSpatial = this.xzIFFT.transform(this.xzFreq.texture);

    const prev = this.dispTargets[this.curIdx];
    const nextIdx = 1 - this.curIdx;
    const next = this.dispTargets[nextIdx];

    this.packDisp.uniforms.hSpatial.value = hSpatial;
    this.packDisp.uniforms.xzSpatial.value = xzSpatial;
    this.packDisp.uniforms.prevDisp.value = prev.texture;
    this.packDisp.uniforms.dt.value = dt;
    this.run(this.packDisp, next);

    this.packDeriv.uniforms.hSpatial.value = hSpatial;
    this.packDeriv.uniforms.xzSpatial.value = xzSpatial;
    this.run(this.packDeriv, this.derivTarget);

    this.curIdx = nextIdx;
    this.renderer.setRenderTarget(null);
  }

  public get displacement(): THREE.Texture {
    return this.dispTargets[this.curIdx].texture;
  }
}
