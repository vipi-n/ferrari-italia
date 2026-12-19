import * as THREE from 'three';

export const QUAD_VERTEX = `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export function createRT(
  size: number,
  opts: { type?: THREE.TextureDataType; filter?: THREE.MagnificationTextureFilter } = {}
): THREE.WebGLRenderTarget {
  const type = opts.type ?? THREE.HalfFloatType;
  const filter = opts.filter ?? THREE.NearestFilter;
  const rt = new THREE.WebGLRenderTarget(size, size, {
    type,
    format: THREE.RGBAFormat,
    minFilter: filter,
    magFilter: filter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  });
  rt.texture.generateMipmaps = false;
  return rt;
}

/**
 * Radix-2 Cooley-Tukey 2D Inverse FFT executed in WebGL2 fragment passes (ported from Storm Run).
 */
export class GpuIFFT {
  private readonly renderer: THREE.WebGLRenderer;
  public readonly size: number;
  private readonly stages: number;
  private readonly camera: THREE.Camera;
  private readonly scene: THREE.Scene;
  private readonly quad: THREE.Mesh;
  private readonly ping: THREE.WebGLRenderTarget;
  private readonly pong: THREE.WebGLRenderTarget;
  public readonly output: THREE.WebGLRenderTarget;
  private readonly material: THREE.ShaderMaterial;

  constructor(
    renderer: THREE.WebGLRenderer,
    size: number,
    opts: { type?: THREE.TextureDataType } = {}
  ) {
    this.renderer = renderer;
    this.size = size;
    this.stages = Math.round(Math.log2(size));
    this.camera = new THREE.Camera();
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.scene.add(this.quad);

    const type = opts.type ?? THREE.HalfFloatType;
    this.ping = createRT(size, { type });
    this.pong = createRT(size, { type });
    this.output = createRT(size, { type });

    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        srcTex: { value: null },
        stage: { value: 0 },
        axis: { value: 0 },
        passKind: { value: 0 },
      },
      defines: {
        LOG2_N: this.stages,
      },
      vertexShader: QUAD_VERTEX,
      fragmentShader: /* glsl */ `
        precision highp float;
        precision highp int;
        uniform sampler2D srcTex;
        uniform int stage;
        uniform int axis;
        uniform int passKind;
        out vec4 fragColor;

        vec2 cmul(vec2 a, vec2 b) {
          return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
        }

        int bitRev(int v) {
          int outVal = 0;
          for (int i = 0; i < LOG2_N; i++) {
            outVal = (outVal << 1) | (v & 1);
            v >>= 1;
          }
          return outVal;
        }

        vec2 butterfly(vec2 a, vec2 b, float theta, bool sub) {
          vec2 w = vec2(cos(theta), sin(theta));
          vec2 wb = cmul(w, b);
          return sub ? a - wb : a + wb;
        }

        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy);

          if (passKind == 0) {
            ivec2 src = p;
            if (axis == 0) src.x = bitRev(p.x);
            else src.y = bitRev(p.y);
            fragColor = texelFetch(srcTex, src, 0);
            return;
          }

          if (passKind == 1) {
            int coord = axis == 0 ? p.x : p.y;
            int span = 1 << (stage + 1);
            int halfSpan = span >> 1;
            int local = coord & (span - 1);
            int offset = local & (halfSpan - 1);
            int base = coord - local;
            ivec2 pA = p;
            ivec2 pB = p;
            if (axis == 0) {
              pA.x = base + offset;
              pB.x = base + offset + halfSpan;
            } else {
              pA.y = base + offset;
              pB.y = base + offset + halfSpan;
            }
            vec4 a = texelFetch(srcTex, pA, 0);
            vec4 b = texelFetch(srcTex, pB, 0);
            float theta = 6.28318530718 * float(offset) / float(span);
            bool sub = local >= halfSpan;
            fragColor = vec4(
              butterfly(a.xy, b.xy, theta, sub),
              butterfly(a.zw, b.zw, theta, sub)
            );
            return;
          }

          vec4 v = texelFetch(srcTex, p, 0);
          float signFlip = ((p.x + p.y) & 1) == 0 ? 1.0 : -1.0;
          fragColor = v * signFlip;
        }
      `,
    });
  }

  private runPass(srcTex: THREE.Texture, dst: THREE.WebGLRenderTarget, passKind: number, axis = 0, stage = 0): void {
    this.material.uniforms.srcTex.value = srcTex;
    this.material.uniforms.passKind.value = passKind;
    this.material.uniforms.axis.value = axis;
    this.material.uniforms.stage.value = stage;
    this.quad.material = this.material;
    this.renderer.setRenderTarget(dst);
    this.renderer.render(this.scene, this.camera);
  }

  public transform(inputTex: THREE.Texture): THREE.Texture {
    let src = inputTex;
    let dst = this.ping;

    this.runPass(src, dst, 0, 0);
    src = dst.texture;
    dst = this.pong;
    for (let s = 0; s < this.stages; s++) {
      this.runPass(src, dst, 1, 0, s);
      src = dst.texture;
      dst = dst === this.ping ? this.pong : this.ping;
    }

    this.runPass(src, dst, 0, 1);
    src = dst.texture;
    dst = this.ping === dst ? this.pong : this.ping;
    // Ensure dst doesn't alias src
    if (dst.texture === src) dst = dst === this.ping ? this.pong : this.ping;
    for (let s = 0; s < this.stages; s++) {
      this.runPass(src, dst, 1, 1, s);
      src = dst.texture;
      dst = dst === this.ping ? this.pong : this.ping;
    }

    this.runPass(src, this.output, 2);
    this.renderer.setRenderTarget(null);
    return this.output.texture;
  }

  public dispose(): void {
    this.material.dispose();
    this.quad.geometry.dispose();
    this.ping.dispose();
    this.pong.dispose();
    this.output.dispose();
  }
}
