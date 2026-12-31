import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

const SSAOShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    cameraNear: { value: 8 },
    cameraFar: { value: 4000 },
    resolution: { value: new THREE.Vector2(1280, 720) },
    intensity: { value: 0.42 },
    radius: { value: 7.5 },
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
      float raw = texture2D(tDepth, vUv).x;
      float depth = linearDepth(raw);
      if (raw >= 0.9992 || depth > cameraFar * 0.95) {
        gl_FragColor = src;
        return;
      }
      vec2 texel = radius / resolution;
      float bias = max(0.85, depth * 0.006);
      float range = max(6.0, depth * 0.045);
      float occ = 0.0;
      vec2 taps[12];
      taps[0] = vec2(1.0, 0.0);
      taps[1] = vec2(-1.0, 0.0);
      taps[2] = vec2(0.0, 1.0);
      taps[3] = vec2(0.0, -1.0);
      taps[4] = vec2(0.707, 0.707);
      taps[5] = vec2(-0.707, 0.707);
      taps[6] = vec2(0.707, -0.707);
      taps[7] = vec2(-0.707, -0.707);
      taps[8] = vec2(1.65, 0.35);
      taps[9] = vec2(-1.45, -0.55);
      taps[10] = vec2(0.4, 1.7);
      taps[11] = vec2(-0.5, -1.6);
      for (int i = 0; i < 12; i++) {
        float sampleDepth = linearDepth(texture2D(tDepth, vUv + taps[i] * texel).x);
        float delta = depth - sampleDepth;
        occ += step(bias, delta) * (1.0 - smoothstep(range * 0.35, range, delta));
      }
      float ao = 1.0 - (occ / 12.0) * intensity;
      ao = mix(1.0, ao, smoothstep(cameraFar * 0.72, cameraFar * 0.28, depth));
      gl_FragColor = vec4(src.rgb * clamp(ao, 0.55, 1.0), src.a);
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
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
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
