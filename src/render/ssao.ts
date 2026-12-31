import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

const SSAOShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    cameraNear: { value: 8 },
    cameraFar: { value: 4000 },
    resolution: { value: new THREE.Vector2(1280, 720) },
    intensity: { value: 0.72 },
    radius: { value: 1.6 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform vec2 resolution;
    uniform float intensity;
    uniform float radius;
    varying vec2 vUv;

    float linearDepth(float d) {
      float z = d * 2.0 - 1.0;
      return (2.0 * cameraNear * cameraFar) / (cameraFar + cameraNear - z * (cameraFar - cameraNear));
    }

    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      float depth = linearDepth(texture2D(tDepth, vUv).x);
      if (depth > cameraFar * 0.92) {
        gl_FragColor = src;
        return;
      }
      vec2 texel = radius / resolution;
      float occ = 0.0;
      occ += step(0.18, depth - linearDepth(texture2D(tDepth, vUv + vec2(texel.x, 0.0)).x));
      occ += step(0.18, depth - linearDepth(texture2D(tDepth, vUv - vec2(texel.x, 0.0)).x));
      occ += step(0.18, depth - linearDepth(texture2D(tDepth, vUv + vec2(0.0, texel.y)).x));
      occ += step(0.18, depth - linearDepth(texture2D(tDepth, vUv - vec2(0.0, texel.y)).x));
      occ += step(0.22, depth - linearDepth(texture2D(tDepth, vUv + texel).x));
      occ += step(0.22, depth - linearDepth(texture2D(tDepth, vUv - texel).x));
      occ += step(0.22, depth - linearDepth(texture2D(tDepth, vUv + vec2(texel.x, -texel.y)).x));
      occ += step(0.22, depth - linearDepth(texture2D(tDepth, vUv + vec2(-texel.x, texel.y)).x));
      float ao = 1.0 - (occ / 8.0) * intensity;
      gl_FragColor = vec4(src.rgb * ao, src.a);
    }
  `,
};

export class SSAOPass extends Pass {
  uniforms: typeof SSAOShader.uniforms;
  private material: THREE.ShaderMaterial;
  private fsQuad: FullScreenQuad;
  depthTexture: THREE.DepthTexture | null = null;

  constructor(width: number, height: number) {
    super();
    this.uniforms = THREE.UniformsUtils.clone(SSAOShader.uniforms);
    this.uniforms.resolution.value.set(width, height);
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: SSAOShader.vertexShader,
      fragmentShader: SSAOShader.fragmentShader,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }

  setSize(width: number, height: number): void {
    this.uniforms.resolution.value.set(width, height);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture ?? this.depthTexture;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
      this.fsQuad.render(renderer);
    }
  }

  override dispose(): void {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}
