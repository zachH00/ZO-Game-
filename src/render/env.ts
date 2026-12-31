import * as THREE from "three";
import type { BiomeId } from "./worldscape";

const SKY: Record<BiomeId, { zenith: number; horizon: number; ground: number; glow: number }> = {
  sanctuary: { zenith: 0x3a2218, horizon: 0xc47848, ground: 0x2a140e, glow: 0xffb070 },
  kiln: { zenith: 0x2a100c, horizon: 0xc44a22, ground: 0x1a0806, glow: 0xff7a3c },
  ossuary: { zenith: 0x0a2434, horizon: 0x6ab4cc, ground: 0x061018, glow: 0xd8f6ff },
  vault: { zenith: 0x1a1028, horizon: 0x6a4a88, ground: 0x0a0612, glow: 0xe8c27a },
  spire: { zenith: 0x0c1634, horizon: 0x4a5aaa, ground: 0x040612, glow: 0xf0c56a },
};

export class BiomeEnvironment {
  private pmrem: THREE.PMREMGenerator;
  private cache = new Map<BiomeId, THREE.Texture>();
  private skyCache = new Map<BiomeId, THREE.Texture>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
  }

  envMap(biome: BiomeId): THREE.Texture {
    const hit = this.cache.get(biome);
    if (hit) return hit;
    const look = SKY[biome];
    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(look.horizon, look.ground, 1.4);
    const sun = new THREE.DirectionalLight(look.glow, 2.2);
    sun.position.set(-4, 8, 2);
    scene.add(hemi, sun);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.MeshBasicMaterial({ color: look.zenith, side: THREE.BackSide }),
    );
    scene.add(sky);
    const band = new THREE.Mesh(
      new THREE.SphereGeometry(18.5, 24, 12, 0, Math.PI * 2, Math.PI * 0.38, Math.PI * 0.28),
      new THREE.MeshBasicMaterial({ color: look.horizon, side: THREE.BackSide }),
    );
    scene.add(band);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(18, 24), new THREE.MeshBasicMaterial({ color: look.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -2;
    scene.add(ground);
    const rt = this.pmrem.fromScene(scene, 0.04);
    sky.geometry.dispose();
    band.geometry.dispose();
    ground.geometry.dispose();
    (sky.material as THREE.Material).dispose();
    (band.material as THREE.Material).dispose();
    (ground.material as THREE.Material).dispose();
    this.cache.set(biome, rt.texture);
    return rt.texture;
  }

  skyEquirect(biome: BiomeId): THREE.Texture {
    const hit = this.skyCache.get(biome);
    if (hit) return hit;
    const look = SKY[biome];
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const g = c.getContext("2d")!;
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, `#${look.zenith.toString(16).padStart(6, "0")}`);
    grd.addColorStop(0.5, `#${look.horizon.toString(16).padStart(6, "0")}`);
    grd.addColorStop(0.72, `#${look.glow.toString(16).padStart(6, "0")}`);
    grd.addColorStop(1, `#${look.ground.toString(16).padStart(6, "0")}`);
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.skyCache.set(biome, tex);
    return tex;
  }

  dispose(): void {
    for (const tex of this.cache.values()) tex.dispose();
    for (const tex of this.skyCache.values()) tex.dispose();
    this.cache.clear();
    this.skyCache.clear();
    this.pmrem.dispose();
  }
}
