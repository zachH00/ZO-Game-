import * as THREE from "three";
import { ARENA_BOUNDS, type CombatWorld, type Pillar } from "../sim/world";
import { GEO, clearGroup, glow, put, std } from "./kit";
import { abyssTexture, aoOverlay, disposeMaps, medallionTexture, skyTexture, stoneTiles, wallStone, type SurfaceMaps } from "./textures";
import { SANCTUARY_SPOTS } from "../sim/sanctuary";
import { buildAtmosphere, type AtmosphereRig } from "./atmosphere";
import type { QualitySettings } from "./quality";
import { enableInstanceFade, type PillarFade } from "./occlusion";

export type BiomeId = "sanctuary" | "kiln" | "ossuary" | "vault" | "spire";

export interface BiomeLook {
  id: BiomeId;
  fog: number;
  fogDensity: number;
  ambient: number;
  sun: number;
  sunColor: number;
  fill: number;
  accent: string;
  mote: string;
  abyss: "lava" | "crystal" | "void" | "sanctuary";
}

export const BIOMES: Record<BiomeId, BiomeLook> = {
  sanctuary: {
    id: "sanctuary",
    fog: 0x1a100c,
    fogDensity: 0.00034,
    ambient: 0x4a3024,
    sun: 0xffd0a0,
    sunColor: 0xffc090,
    fill: 0x6a3a30,
    accent: "#ff9a4a",
    mote: "#ffd0a0",
    abyss: "sanctuary",
  },
  kiln: {
    id: "kiln",
    fog: 0x0c0606,
    fogDensity: 0.00074,
    ambient: 0x120806,
    sun: 0xffb070,
    sunColor: 0xff9a58,
    fill: 0x7a3020,
    accent: "#ff6a2a",
    mote: "#ffb060",
    abyss: "lava",
  },
  ossuary: {
    id: "ossuary",
    fog: 0x061018,
    fogDensity: 0.00036,
    ambient: 0x0c1c24,
    sun: 0xd8f4ff,
    sunColor: 0x8ad4ee,
    fill: 0x1e4a5c,
    accent: "#6ad4f0",
    mote: "#c8f4ff",
    abyss: "crystal",
  },
  vault: {
    id: "vault",
    fog: 0x0a0612,
    fogDensity: 0.00038,
    ambient: 0x241830,
    sun: 0xf0d090,
    sunColor: 0xe8c27a,
    fill: 0x3a2460,
    accent: "#e8c27a",
    mote: "#f0d8a0",
    abyss: "void",
  },
  spire: {
    id: "spire",
    fog: 0x040612,
    fogDensity: 0.00032,
    ambient: 0x12183a,
    sun: 0xd4dcff,
    sunColor: 0xc8d4ff,
    fill: 0x1a2868,
    accent: "#f0c56a",
    mote: "#c8d8ff",
    abyss: "void",
  },
};

export function biomeForFloor(floor: number): BiomeId {
  if (floor === 2) return "ossuary";
  if (floor === 3) return "vault";
  if (floor >= 4) return "spire";
  return "kiln";
}

interface BuiltWorld {
  maps: SurfaceMaps[];
  extras: THREE.Texture[];
}

const dummy = new THREE.Object3D();

export class Worldscape {
  readonly root = new THREE.Group();
  readonly lights = new THREE.Group();
  motes: THREE.Points | null = null;
  flicker: THREE.PointLight[] = [];
  shafts: THREE.Mesh[] = [];
  vortex: THREE.Object3D[] = [];
  atmosphere: AtmosphereRig | null = null;
  occluders: import("./occlusion").Occluder[] = [];
  private built: BuiltWorld | null = null;
  private biome: BiomeId = "sanctuary";
  private minZ = 0;
  key = "";

  rebuild(biome: BiomeId, pillars: Pillar[], sanctuary: boolean): void {
    this.dispose();
    const look = BIOMES[biome];
    const maps: SurfaceMaps[] = [];
    const extras: THREE.Texture[] = [];
    this.flicker = [];
    this.shafts = [];
    this.vortex = [];
    this.atmosphere = null;
    this.biome = biome;

    const floorMaps = sanctuary
      ? stoneTiles({ base: "#6a4634", grout: "#2a1810", accent: "#e8c27a", crack: "#1a100c", rune: "#ff9a4a", gold: "#e8c27a", seed: 11 })
      : biome === "ossuary"
        ? stoneTiles({ base: "#0e1a22", grout: "#050a0e", accent: "#9aeeff", crack: "#061014", rune: "#d8f6ff", vein: "#7ec8d8", seed: 23 })
        : biome === "vault"
          ? stoneTiles({ base: "#241830", grout: "#0c0814", accent: "#e8c27a", crack: "#08060c", rune: "#e8c27a", gold: "#f0d090", seed: 31 })
          : biome === "spire"
            ? stoneTiles({ base: "#0e1228", grout: "#05060e", accent: "#f0c56a", crack: "#04050c", rune: "#d8c8ff", gold: "#ffe2a8", vein: "#9ad8ff", seed: 47 })
            : stoneTiles({ base: "#241410", grout: "#0a0605", accent: "#ff7a3c", crack: "#080403", rune: "#ff9a4a", vein: "#ff8a42", seed: 7 });
    const wallMaps = sanctuary
      ? wallStone("#6a4a38", "#ffb070", "#241810")
      : biome === "ossuary"
        ? wallStone("#1a3844", "#d8f6ff", "#081820")
        : biome === "vault"
          ? wallStone("#2c2240", "#e8c27a", "#100c16")
          : biome === "spire"
            ? wallStone("#16183a", "#9ad8ff", "#080814")
            : wallStone("#1c100e", "#5a2814", "#080404");
    maps.push(floorMaps, wallMaps);

    const floorMat = std({
      map: floorMaps.map,
      roughnessMap: floorMaps.roughnessMap,
      normalMap: floorMaps.normalMap,
      emissive: "#ffffff",
      emissiveMap: floorMaps.emissiveMap,
      emissiveIntensity: biome === "ossuary" ? 0.1 : sanctuary ? 0.16 : 0.18,
      roughness: biome === "ossuary" ? 0.42 : 0.78,
      metalness: biome === "vault" || biome === "spire" ? 0.22 : biome === "ossuary" ? 0.18 : 0.06,
      envMapIntensity: 0.78,
    });
    const wallMat = std({
      map: wallMaps.map,
      roughnessMap: wallMaps.roughnessMap,
      normalMap: wallMaps.normalMap,
      color: biome === "kiln" ? "#1a1210" : biome === "ossuary" ? "#6a8890" : "#ffffff",
      roughness: biome === "ossuary" ? 0.32 : 0.76,
      metalness: biome === "ossuary" ? 0.18 : 0.12,
      envMapIntensity: 0.7,
    });
    const accentMat = glow(look.accent, 1.35);
    const iron = std({ color: "#4a4440", metalness: 0.78, roughness: 0.38 });

    const abyssMap = abyssTexture(look.abyss);
    extras.push(abyssMap);
    const abyss = new THREE.Mesh(
      new THREE.PlaneGeometry(3600, 3000),
      new THREE.MeshStandardMaterial({
        map: abyssMap,
        emissive: look.accent,
        emissiveIntensity: biome === "kiln" ? 0.22 : sanctuary ? 0.22 : 0.26,
        roughness: 1,
      }),
    );
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.set(640, -110, 360);
    this.root.add(abyss);

    const minX = ARENA_BOUNDS.minX - 18;
    const maxX = ARENA_BOUNDS.maxX + 18;
    const minZ = ARENA_BOUNDS.minY - 18;
    const maxZ = ARENA_BOUNDS.maxY + 18;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const w = maxX - minX;
    const d = maxZ - minZ;

    const platform = new THREE.Mesh(GEO.box, wallMat);
    platform.position.set(cx, -12, cz);
    platform.scale.set(w + 48, 22, d + 48);
    platform.receiveShadow = true;
    platform.castShadow = true;
    this.root.add(platform);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.05, cz);
    floor.receiveShadow = true;
    this.root.add(floor);

    const aoMap = aoOverlay(pillars, { minX, maxX, minY: minZ, maxY: maxZ });
    extras.push(aoMap);
    const ao = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: aoMap, transparent: true, depthWrite: false, opacity: 0.72 }),
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(cx, 0.08, cz);
    this.root.add(ao);

    const medalMap = medallionTexture(look.accent, biome === "ossuary" ? "#e8fbff" : sanctuary ? "#e8c27a" : "#e8c27a");
    extras.push(medalMap);
    const medal = new THREE.Mesh(
      new THREE.CircleGeometry(sanctuary ? 96 : 112, 48),
      new THREE.MeshStandardMaterial({
        map: medalMap,
        transparent: true,
        roughness: 0.5,
        metalness: 0.22,
        emissive: look.accent,
        emissiveIntensity: sanctuary ? 0.22 : 0.16,
      }),
    );
    medal.rotation.x = -Math.PI / 2;
    medal.position.set(cx, 0.14, cz);
    medal.receiveShadow = true;
    this.root.add(medal);

    this.addPerimeter(cx, cz, w, d, minX, maxX, minZ, maxZ, wallMat, iron, accentMat, look.accent, sanctuary);
    this.addPillars(pillars, biome, wallMat, accentMat, look.accent);
    this.addRimProps(biome, look.accent, wallMat, iron);
    this.addBiomeDressing(biome, look.accent, wallMat, iron);
    this.addVista(biome, look.accent, wallMat, iron, minZ);
    this.minZ = minZ;
    if (biome === "spire") this.addSpireObelisks();
    if (sanctuary) this.addSanctuary(wallMat, iron, look.accent);

    this.built = { maps, extras };
    this.setAtmosphere({ particleDensity: 1, foliage: 1, godRays: true } as QualitySettings);
  }

  setAtmosphere(quality: Pick<QualitySettings, "particleDensity" | "foliage" | "godRays">): void {
    if (this.atmosphere) {
      this.root.remove(this.atmosphere.root);
      this.atmosphere = null;
    }
    const look = BIOMES[this.biome];
    this.atmosphere = buildAtmosphere(this.biome, look.accent, look.mote, quality.particleDensity, quality.foliage, quality.godRays, this.minZ);
    this.root.add(this.atmosphere.root);
    this.motes = this.atmosphere.motes;
    this.shafts = [...this.shafts.filter((s) => s.parent === this.root), ...this.atmosphere.shafts];
    if (this.built) this.built.extras.push(...this.atmosphere.extras);
  }

  private addPerimeter(
    cx: number,
    cz: number,
    w: number,
    d: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    wallMat: THREE.Material,
    iron: THREE.Material,
    accentMat: THREE.Material,
    accent: string,
    sanctuary: boolean,
  ): void {
    const wallH = sanctuary ? 42 : 38;
    const walls: [number, number, number, number][] = [
      [cx, minZ - 8, w + 36, 18],
      [cx, maxZ + 8, w + 36, 18],
      [minX - 8, cz, 18, d + 36],
      [maxX + 8, cz, 18, d + 36],
    ];
    const farWalls = walls.filter(([, z]) => z <= cz);
    const wallMesh = new THREE.InstancedMesh(GEO.box, wallMat, farWalls.length);
    const capMesh = new THREE.InstancedMesh(GEO.box, wallMat, farWalls.length);
    farWalls.forEach(([x, z, ww, dd], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, wallH / 2, z);
      dummy.scale.set(ww, wallH, dd);
      dummy.updateMatrix();
      wallMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, wallH + 1, z);
      dummy.scale.set(ww + 4, 4, dd + 4);
      dummy.updateMatrix();
      capMesh.setMatrixAt(i, dummy.matrix);
    });
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    capMesh.receiveShadow = true;
    wallMesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
    this.root.add(wallMesh, capMesh);
    for (const [x, z, ww, dd] of walls) {
      if (z <= cz) continue;
      const group = new THREE.Group();
      group.userData.occluder = true;
      const wall = new THREE.Mesh(GEO.box, wallMat);
      wall.position.set(x, wallH / 2, z);
      wall.scale.set(ww, wallH, dd);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);
      const cap = new THREE.Mesh(GEO.box, wallMat);
      cap.position.set(x, wallH + 1, z);
      cap.scale.set(ww + 4, 4, dd + 4);
      group.add(cap);
      this.root.add(group);
    }

    const buttress = new THREE.InstancedMesh(GEO.box, wallMat, 6);
    const spots: [number, number][] = [
      [minX + 40, minZ - 8],
      [maxX - 40, minZ - 8],
      [minX + 40, maxZ + 8],
      [maxX - 40, maxZ + 8],
      [cx, minZ - 8],
      [cx, maxZ + 8],
    ];
    spots.forEach(([x, z], i) => {
      dummy.position.set(x, wallH * 0.42, z);
      dummy.scale.set(16, wallH * 0.84, 22);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      buttress.setMatrixAt(i, dummy.matrix);
    });
    buttress.castShadow = true;
    this.root.add(buttress);

    if (!sanctuary && this.biome !== "kiln") {
      const crown = new THREE.MeshBasicMaterial({ color: "#08060c", fog: true });
      const stacks = new THREE.InstancedMesh(GEO.box, crown, 7);
      const caps = new THREE.InstancedMesh(GEO.box, crown, 7);
      for (let i = 0; i < 7; i++) {
        const x = 80 + i * 180;
        const h = 78 + (i % 3) * 22;
        dummy.position.set(x, wallH + h * 0.5, minZ - 8);
        dummy.scale.set(30, h, 16);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        stacks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, wallH + h + 6, minZ - 8);
        dummy.scale.set(42, 12, 22);
        dummy.updateMatrix();
        caps.setMatrixAt(i, dummy.matrix);
      }
      stacks.castShadow = false;
      this.root.add(stacks, caps);
    }

    const grate = new THREE.InstancedMesh(GEO.box, iron, 4);
    for (let i = 0; i < 4; i++) {
      dummy.position.set(220 + i * 280, 22, minZ - 8);
      dummy.scale.set(36, 28, 4);
      dummy.updateMatrix();
      grate.setMatrixAt(i, dummy.matrix);
    }
    this.root.add(grate);

    const arch = new THREE.Group();
    arch.position.set(cx, 0, minZ - 10);
    put(arch, GEO.box, wallMat, -28, 40, 0, 12, 80, 14);
    put(arch, GEO.box, wallMat, 28, 40, 0, 12, 80, 14);
    put(arch, GEO.box, wallMat, 0, 82, 0, 70, 12, 16);
    put(arch, GEO.circle, glow(accent, 1.5, 0.32), 0, 40, 2, 18, 28, 1, false);
    this.root.add(arch);

    const mono = new THREE.InstancedMesh(GEO.cyl8, wallMat, 6);
    const tips = new THREE.InstancedMesh(GEO.cone, accentMat, 6);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? minZ - 70 : maxZ + 70;
      const x = 220 + (i % 3) * 360;
      const h = 78 + (i % 3) * 10;
      dummy.position.set(x, h * 0.5, side);
      dummy.scale.set(9, h, 9);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mono.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, h + 8, side);
      dummy.scale.set(7, 12, 7);
      dummy.updateMatrix();
      tips.setMatrixAt(i, dummy.matrix);
    }
    mono.castShadow = true;
    this.root.add(mono, tips);
  }

  private addVista(biome: BiomeId, accent: string, wallMat: THREE.Material, iron: THREE.Material, minZ: number): void {
    const skyTop =
      biome === "ossuary" ? "#071820" : biome === "vault" ? "#120c1c" : biome === "spire" ? "#070c1c" : biome === "sanctuary" ? "#1a100c" : "#080406";
    const skyHorizon =
      biome === "ossuary" ? "#163848" : biome === "vault" ? "#2a1c40" : biome === "spire" ? "#1a2448" : biome === "sanctuary" ? "#3a2218" : "#0a0403";
    const skyGlow =
      biome === "ossuary" ? "#8ad4ee" : biome === "vault" ? "#e8c27a" : biome === "spire" ? "#f0c56a" : biome === "sanctuary" ? "#ffb070" : "#3a1208";
    const skyMap = skyTexture(skyTop, skyHorizon, skyGlow);
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2400, 780), new THREE.MeshBasicMaterial({ map: skyMap, fog: true }));
    backdrop.position.set(640, 260, minZ - 300);
    this.root.add(backdrop);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyMap, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    dome.position.set(640, 80, 360);
    dome.renderOrder = -10;
    this.root.add(dome);

    const glowBand = new THREE.Mesh(
      new THREE.PlaneGeometry(2200, 168),
      new THREE.MeshBasicMaterial({
        color: biome === "spire" ? "#8a94d8" : biome === "sanctuary" ? "#ffb070" : accent,
        transparent: true,
        opacity: biome === "sanctuary" ? 0.16 : biome === "kiln" ? 0.04 : 0.18,
        depthWrite: false,
        fog: true,
      }),
    );
    glowBand.position.set(640, 126, minZ - 240);
    this.root.add(glowBand);

    const silhouette = new THREE.MeshBasicMaterial({
      color:
        biome === "sanctuary"
          ? "#c48a62"
          : biome === "ossuary"
            ? "#4a8898"
            : biome === "vault"
              ? "#6a5488"
              : biome === "spire"
                ? "#3a4a88"
                : "#070404",
      fog: true,
    });
    const farSilhouette = new THREE.MeshBasicMaterial({
      color:
        biome === "sanctuary"
          ? "#8a5a40"
          : biome === "ossuary"
            ? "#2a5868"
            : biome === "vault"
              ? "#3a2c58"
              : biome === "spire"
                ? "#243060"
                : "#0c0606",
      fog: true,
    });
    const windowGlow = glow(biome === "spire" ? "#9ad8ff" : biome === "ossuary" ? "#d8f6ff" : accent, 2.2, 0.9);
    const goldGlow = glow("#e8c27a", 1.9, 0.88);
    const warmGlow = glow("#ffb060", 2.1, 0.86);

    const vistaZ = minZ - 54;
    const farZ = minZ - 118;
    const farBlocks = new THREE.InstancedMesh(GEO.box, farSilhouette, 8);
    for (let i = 0; i < 8; i++) {
      const h = 168 + (i % 4) * 28;
      dummy.position.set(20 + i * 170, h * 0.5, farZ);
      dummy.scale.set(56, h, 28);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      farBlocks.setMatrixAt(i, dummy.matrix);
    }
    farBlocks.castShadow = false;
    farBlocks.instanceMatrix.needsUpdate = true;
    if (biome !== "kiln") this.root.add(farBlocks);
    if (biome === "sanctuary") {
      for (let i = 0; i < 5; i++) {
        const x = 80 + i * 260;
        put(this.root, GEO.box, silhouette, x, 128, vistaZ, 34, 256, 34, false);
        put(this.root, GEO.box, silhouette, x, 264, vistaZ, 50, 18, 42, false);
        put(this.root, GEO.sphere, warmGlow, x, 184, vistaZ + 20, 8, 9, 8, false);
      }
      put(this.root, GEO.box, silhouette, 640, 108, vistaZ - 18, 260, 216, 30, false);
      put(this.root, GEO.circle, glow("#ff9a4a", 2, 0.55), 640, 116, vistaZ - 2, 50, 64, 1, false);
    } else if (biome === "kiln") {
      const sky = new THREE.Mesh(
        new THREE.PlaneGeometry(2600, 640),
        new THREE.ShaderMaterial({
          uniforms: {
            uTop: { value: new THREE.Color("#0c0606") },
            uBot: { value: new THREE.Color("#6a2c16") },
          },
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec3 uTop;
            uniform vec3 uBot;
            varying vec2 vUv;
            void main() {
              float g = smoothstep(0.02, 0.62, vUv.y);
              vec3 col = mix(uBot, uTop, g);
              float ember = smoothstep(0.0, 0.08, vUv.y) * smoothstep(0.28, 0.08, vUv.y);
              col += vec3(0.82, 0.32, 0.08) * ember;
              gl_FragColor = vec4(col, 1.0);
            }
          `,
          depthWrite: false,
          fog: false,
        }),
      );
      sky.position.set(640, 280, farZ - 90);
      sky.userData.noInk = true;
      this.root.add(sky);
      const farSilhouetteKiln = new THREE.MeshBasicMaterial({ color: "#5a2a1c", fog: true });
      const midSilhouette = new THREE.MeshBasicMaterial({ color: "#2a120c", fog: false });
      const nearSilhouette = new THREE.MeshBasicMaterial({ color: "#100806", fog: false });
      const farBoxes = new THREE.InstancedMesh(GEO.box, farSilhouetteKiln, 7);
      const farStacks = new THREE.InstancedMesh(GEO.cyl, farSilhouetteKiln, 7);
      for (let i = 0; i < 7; i++) {
        const h = 248 + (i % 4) * 56;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(10 + i * 185, h * 0.5, farZ - 40);
        dummy.scale.set(78, h, 24);
        dummy.updateMatrix();
        farBoxes.setMatrixAt(i, dummy.matrix);
        dummy.position.set(28 + i * 185, h + 28, farZ - 40);
        dummy.scale.set(18, 72, 18);
        dummy.updateMatrix();
        farStacks.setMatrixAt(i, dummy.matrix);
      }
      const midBoxes = new THREE.InstancedMesh(GEO.box, midSilhouette, 6);
      const nearBoxes = new THREE.InstancedMesh(GEO.box, nearSilhouette, 6);
      const nearCaps = new THREE.InstancedMesh(GEO.box, nearSilhouette, 6);
      const windows = new THREE.InstancedMesh(GEO.box, glow("#ffd090", 3.4, 0.98), 6);
      const stacks = new THREE.InstancedMesh(GEO.cyl, nearSilhouette, 6);
      const flames = new THREE.InstancedMesh(GEO.cone, warmGlow, 6);
      const fissures = new THREE.InstancedMesh(GEO.box, glow(accent, 2, 0.62), 5);
      const arches = new THREE.InstancedMesh(GEO.box, nearSilhouette, 6);
      for (let i = 0; i < 6; i++) {
        const x = 40 + i * 220;
        const h = 168 + ((i * 47) % 5) * 38 + (i % 2) * 54;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(x + 48, (h - 28) * 0.42, vistaZ - 28);
        dummy.scale.set(62, h - 28, 30);
        dummy.updateMatrix();
        midBoxes.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, h * 0.5, vistaZ);
        dummy.scale.set(i % 2 ? 34 : 70, h, 40);
        dummy.updateMatrix();
        nearBoxes.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, h + 8, vistaZ);
        dummy.scale.set(i % 2 ? 48 : 86, 16, 46);
        dummy.updateMatrix();
        nearCaps.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, 118 + (i % 3) * 22, vistaZ + 22);
        dummy.scale.set(34, 72, 6);
        dummy.updateMatrix();
        windows.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x + (i % 2 ? 22 : -20), h + 28, vistaZ);
        dummy.scale.set(14, 52, 14);
        dummy.updateMatrix();
        stacks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x + (i % 2 ? 22 : -20), h + 62, vistaZ);
        dummy.scale.set(12, 26, 12);
        dummy.updateMatrix();
        flames.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x + 110, h * 0.62, vistaZ + 8);
        dummy.scale.set(78, 14, 18);
        dummy.updateMatrix();
        arches.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < 5; i++) {
        dummy.position.set(120 + i * 220, 8, minZ - 36);
        dummy.rotation.set(0, 0.2 * (i % 2 === 0 ? 1 : -1), 0);
        dummy.scale.set(18, 10, 48);
        dummy.updateMatrix();
        fissures.setMatrixAt(i, dummy.matrix);
      }
      for (const mesh of [farBoxes, farStacks, midBoxes, nearBoxes, nearCaps, windows, stacks, flames, fissures, arches]) {
        mesh.castShadow = false;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.needsUpdate = true;
        this.root.add(mesh);
      }
      const haze = new THREE.Mesh(
        new THREE.PlaneGeometry(2100, 90),
        new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 } },
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uTime;
            varying vec2 vUv;
            void main() {
              float wave = sin(vUv.x * 28.0 + uTime * 1.6) * 0.5 + sin(vUv.y * 18.0 - uTime * 1.1) * 0.5;
              float band = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
              gl_FragColor = vec4(1.0, 0.42, 0.14, (0.24 + wave * 0.1) * band);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      haze.position.set(640, 52, minZ - 48);
      haze.userData.keepGlow = true;
      (haze.material as THREE.ShaderMaterial).userData.keepGlow = true;
      haze.userData.dynamic = true;
      haze.name = "heatHaze";
      this.root.add(haze);
      this.vortex.push(haze);
      const depthFog = new THREE.Mesh(
        new THREE.PlaneGeometry(2300, 280),
        new THREE.MeshBasicMaterial({
          color: "#0c0605",
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          fog: false,
        }),
      );
      depthFog.position.set(640, 70, minZ - 22);
      depthFog.userData.noInk = true;
      this.root.add(depthFog);
    } else if (biome === "ossuary") {
      const bases = new THREE.InstancedMesh(GEO.cyl8, silhouette, 7);
      const crystals = new THREE.InstancedMesh(GEO.octa, windowGlow, 7);
      const tips = new THREE.InstancedMesh(GEO.octa, glow("#e8fbff", 1.8, 0.9), 7);
      for (let i = 0; i < 7; i++) {
        const h = 360 + (i % 3) * 42;
        const x = 60 + i * 175;
        const z = vistaZ - (i % 2) * 18;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(x, 18, z);
        dummy.scale.set(16, 28, 16);
        dummy.updateMatrix();
        bases.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, h * 0.5, z);
        dummy.rotation.set(0, 0, (i % 2 === 0 ? 1 : -1) * 0.08);
        dummy.scale.set(16, h, 16);
        dummy.updateMatrix();
        crystals.setMatrixAt(i, dummy.matrix);
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(x, h + 8, z);
        dummy.scale.set(8, 14, 8);
        dummy.updateMatrix();
        tips.setMatrixAt(i, dummy.matrix);
      }
      for (const mesh of [bases, crystals, tips]) {
        mesh.castShadow = false;
        mesh.frustumCulled = false;
        this.root.add(mesh);
      }
    } else if (biome === "spire") {
      put(this.root, GEO.sphere, goldGlow, 360, 214, vistaZ - 28, 48, 48, 48, false);
      put(this.root, GEO.sphere, glow("#9ad8ff", 1.7, 0.72), 920, 232, vistaZ - 36, 34, 34, 34, false);
      const warmStars = new THREE.InstancedMesh(GEO.sphere, glow("#e8d8a8", 0.85, 0.62), 7);
      const coolStars = new THREE.InstancedMesh(GEO.sphere, glow("#c8d0ff", 0.85, 0.62), 7);
      for (let i = 0; i < 14; i++) {
        dummy.position.set(40 + i * 90, 148 + (i % 3) * 18, vistaZ - 64);
        dummy.scale.set(2, 2, 2);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        (i % 2 ? warmStars : coolStars).setMatrixAt(Math.floor(i / 2), dummy.matrix);
      }
      warmStars.castShadow = false;
      coolStars.castShadow = false;
      this.root.add(warmStars, coolStars);
      const spires = new THREE.InstancedMesh(GEO.box, silhouette, 5);
      const goldRings = new THREE.InstancedMesh(GEO.torus, goldGlow, 2);
      const coolRings = new THREE.InstancedMesh(GEO.torus, windowGlow, 3);
      let goldI = 0;
      let coolI = 0;
      for (let i = 0; i < 5; i++) {
        const h = 340 + (i % 3) * 28;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(140 + i * 240, h * 0.5, vistaZ);
        dummy.scale.set(18, h, 18);
        dummy.updateMatrix();
        spires.setMatrixAt(i, dummy.matrix);
        dummy.position.set(140 + i * 240, h + 8, vistaZ);
        dummy.rotation.set(0.7, 0, 0);
        dummy.scale.set(22, 22, 22);
        dummy.updateMatrix();
        if (i % 2) goldRings.setMatrixAt(goldI++, dummy.matrix);
        else coolRings.setMatrixAt(coolI++, dummy.matrix);
      }
      goldRings.userData.spin = true;
      coolRings.userData.spin = true;
      this.vortex.push(goldRings, coolRings);
      spires.castShadow = false;
      spires.frustumCulled = false;
      goldRings.frustumCulled = false;
      coolRings.frustumCulled = false;
      this.root.add(spires, goldRings, coolRings);
    } else {
      const vaultBoxes = new THREE.InstancedMesh(GEO.box, silhouette, 6);
      const vaultCaps = new THREE.InstancedMesh(GEO.box, silhouette, 6);
      const vaultWindows = new THREE.InstancedMesh(GEO.box, goldGlow, 6);
      const vaultTips = new THREE.InstancedMesh(GEO.octa, goldGlow, 6);
      for (let i = 0; i < 6; i++) {
        const h = 350 + (i % 3) * 32;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(70 + i * 210, h * 0.5 + 10, vistaZ);
        dummy.scale.set(26, h, 26);
        dummy.updateMatrix();
        vaultBoxes.setMatrixAt(i, dummy.matrix);
        dummy.position.set(70 + i * 210, h + 18, vistaZ);
        dummy.scale.set(40, 12, 30);
        dummy.updateMatrix();
        vaultCaps.setMatrixAt(i, dummy.matrix);
        dummy.position.set(70 + i * 210, h * 0.58, vistaZ + 14);
        dummy.scale.set(10, 36, 4);
        dummy.updateMatrix();
        vaultWindows.setMatrixAt(i, dummy.matrix);
        dummy.position.set(70 + i * 210, h + 38, vistaZ);
        dummy.scale.set(11, 16, 11);
        dummy.updateMatrix();
        vaultTips.setMatrixAt(i, dummy.matrix);
      }
      for (const mesh of [vaultBoxes, vaultCaps, vaultWindows, vaultTips]) {
        mesh.castShadow = false;
        mesh.frustumCulled = false;
        this.root.add(mesh);
      }
    }

    const sideCols = new THREE.InstancedMesh(GEO.box, silhouette, 8);
    for (let i = 0; i < 4; i++) {
      dummy.position.set(28, 150, 80 + i * 160);
      dummy.scale.set(24, 300, 24);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      sideCols.setMatrixAt(i, dummy.matrix);
      dummy.position.set(1252, 150, 80 + i * 160);
      dummy.updateMatrix();
      sideCols.setMatrixAt(i + 4, dummy.matrix);
    }
    sideCols.castShadow = false;
    sideCols.instanceMatrix.needsUpdate = true;
    this.root.add(sideCols);
    this.root.traverse((obj) => {
      const mesh = obj as THREE.InstancedMesh;
      if (mesh.isInstancedMesh) mesh.instanceMatrix.needsUpdate = true;
    });
    void wallMat;
    void iron;
  }

  pillarFade: PillarFade | null = null;

  private addPillars(pillars: Pillar[], biome: BiomeId, wallMat: THREE.Material, accentMat: THREE.Material, accent: string): void {
    this.pillarFade = null;
    if (!pillars.length) return;
    const stoneMat = wallMat.clone();
    const shaftMat =
      biome === "ossuary"
        ? std({ color: "#b8e4e8", roughness: 0.22, metalness: 0.18, transparent: true, opacity: 0.82, emissive: "#7ad7ff", emissiveIntensity: 0.18 })
        : stoneMat;
    const bandMat = glow(accent, 1.45);
    const tipMat = biome === "ossuary" ? accentMat.clone() : glow(accent, 2.1);
    enableInstanceFade(stoneMat);
    if (shaftMat !== stoneMat) enableInstanceFade(shaftMat);
    enableInstanceFade(bandMat);
    enableInstanceFade(tipMat);

    const n = pillars.length;
    const plinth = new THREE.InstancedMesh(GEO.cyl8, stoneMat, n);
    const collar = new THREE.InstancedMesh(GEO.cyl8, stoneMat, n);
    const shaft = new THREE.InstancedMesh(GEO.cyl, shaftMat, n);
    const band = new THREE.InstancedMesh(GEO.torus, bandMat, n);
    const cap = new THREE.InstancedMesh(GEO.cyl8, stoneMat, n);
    const lid = new THREE.InstancedMesh(GEO.box, stoneMat, n);
    const tip = new THREE.InstancedMesh(biome === "ossuary" ? GEO.octa : GEO.sphere, tipMat, n);
    const meshes = [plinth, collar, shaft, band, cap, lid, tip];
    const fades = new Float32Array(n).fill(1);
    const boxes: THREE.Box3[] = [];

    pillars.forEach((p, i) => {
      const h = Math.max(62, p.h + 8);
      dummy.rotation.set(0, Math.PI / 8, 0);
      dummy.position.set(p.x, 4, p.y);
      dummy.scale.set(p.r * 1.4, 8, p.r * 1.4);
      dummy.updateMatrix();
      plinth.setMatrixAt(i, dummy.matrix);
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(p.x, 10, p.y);
      dummy.scale.set(p.r * 1.18, 5, p.r * 1.18);
      dummy.updateMatrix();
      collar.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, h * 0.52, p.y);
      dummy.scale.set(p.r * 0.76, h * 0.78, p.r * 0.76);
      dummy.updateMatrix();
      shaft.setMatrixAt(i, dummy.matrix);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.position.set(p.x, h * 0.48, p.y);
      dummy.scale.set(p.r * 0.92, p.r * 0.92, p.r * 0.92);
      dummy.updateMatrix();
      band.setMatrixAt(i, dummy.matrix);
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(p.x, h - 4, p.y);
      dummy.scale.set(p.r * 1.16, 6, p.r * 1.16);
      dummy.updateMatrix();
      cap.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, h + 2, p.y);
      dummy.scale.set(p.r * 2.2, 5, p.r * 2.2);
      dummy.updateMatrix();
      lid.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, h + 12, p.y);
      dummy.scale.set(biome === "ossuary" ? 6 : 4, biome === "ossuary" ? 10 : 5, biome === "ossuary" ? 6 : 4);
      dummy.updateMatrix();
      tip.setMatrixAt(i, dummy.matrix);
      boxes.push(new THREE.Box3(new THREE.Vector3(p.x - p.r * 2.3, 0, p.y - p.r * 2.3), new THREE.Vector3(p.x + p.r * 2.3, h + 22, p.y + p.r * 2.3)));
    });

    for (const mesh of meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = mesh === shaft;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const fade = new THREE.InstancedBufferAttribute(fades.slice(), 1);
      mesh.geometry = mesh.geometry.clone();
      mesh.geometry.setAttribute("instanceFade", fade);
      this.root.add(mesh);
    }
    this.pillarFade = { meshes, fades, boxes };
  }

  private addSpireObelisks(): void {
    const spots = [
      [220, 160],
      [1060, 170],
      [240, 560],
      [1040, 550],
    ];
    const shafts = new THREE.InstancedMesh(GEO.octa, glow("#8a7858", 0.7, 0.42), 4);
    const tips = new THREE.InstancedMesh(GEO.octa, glow("#c8b48a", 0.8, 0.4), 4);
    const warm = new THREE.Color("#c8a050");
    const cool = new THREE.Color("#4a88a8");
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i]!;
      dummy.position.set(x!, 44 + (i % 2) * 6, z!);
      dummy.rotation.set(0, 0, (i % 2 === 0 ? 1 : -1) * 0.12);
      dummy.scale.set(8, 52, 8);
      dummy.updateMatrix();
      shafts.setMatrixAt(i, dummy.matrix);
      shafts.setColorAt(i, i % 2 ? warm : cool);
      dummy.position.set(x!, 74 + (i % 2) * 6, z!);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(4, 7, 4);
      dummy.updateMatrix();
      tips.setMatrixAt(i, dummy.matrix);
    }
    shafts.castShadow = false;
    tips.castShadow = false;
    shafts.instanceMatrix.needsUpdate = true;
    if (shafts.instanceColor) shafts.instanceColor.needsUpdate = true;
    tips.instanceMatrix.needsUpdate = true;
    this.root.add(shafts, tips);
  }

  private addBiomeDressing(biome: BiomeId, accent: string, wallMat: THREE.Material, iron: THREE.Material): void {
    if (biome === "sanctuary") return;
    if (biome === "kiln") {
      const arches = new THREE.InstancedMesh(GEO.torus, wallMat, 5);
      const stubs = new THREE.InstancedMesh(GEO.cyl, wallMat, 8);
      const chains = new THREE.InstancedMesh(GEO.torus, iron, 16);
      const bowls = new THREE.InstancedMesh(GEO.cyl, iron, 5);
      const flames = new THREE.InstancedMesh(GEO.sphere, glow(accent, 2.8), 5);
      for (let i = 0; i < 5; i++) {
        dummy.position.set(160 + i * 240, 62, 112);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(52, 52, 14);
        dummy.updateMatrix();
        arches.setMatrixAt(i, dummy.matrix);
        dummy.position.set(170 + i * 230, 16, 118);
        dummy.scale.set(10, 8, 10);
        dummy.updateMatrix();
        bowls.setMatrixAt(i, dummy.matrix);
        dummy.position.set(170 + i * 230, 26, 118);
        dummy.scale.set(5.2, 7.2, 5.2);
        dummy.updateMatrix();
        flames.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < 8; i++) {
        dummy.position.set(120 + i * 145, 8 + (i % 3) * 5, i % 2 ? 108 : 608);
        dummy.rotation.set((i % 3) * 0.22, i * 0.4, (i % 2 ? 1 : -1) * 0.28);
        dummy.scale.set(9, 16 + (i % 3) * 10, 9);
        dummy.updateMatrix();
        stubs.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < 16; i++) {
        dummy.position.set(140 + i * 68, 72 - (i % 4) * 5, 110);
        dummy.rotation.set(Math.PI / 2, 0, i * 0.35);
        dummy.scale.set(7.2, 7.2, 7.2);
        dummy.updateMatrix();
        chains.setMatrixAt(i, dummy.matrix);
      }
      for (const mesh of [arches, stubs, chains, bowls, flames]) {
        mesh.castShadow = mesh !== flames && mesh !== chains;
        mesh.receiveShadow = true;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.frustumCulled = false;
        this.root.add(mesh);
      }
      return;
    }
    if (biome === "ossuary") {
      const bone = std({ color: "#d8c8a8", roughness: 0.55, emissive: "#8aa8b0", emissiveIntensity: 0.16 });
      const ribs = new THREE.InstancedMesh(GEO.capsule, bone, 18);
      const skulls = new THREE.InstancedMesh(GEO.sphere, std({ color: "#f0e6d0", roughness: 0.42, emissive: "#c8e8f0", emissiveIntensity: 0.22 }), 8);
      for (let i = 0; i < 18; i++) {
        const side = i < 9 ? 112 : 608;
        dummy.position.set(110 + (i % 9) * 125, 28, side);
        dummy.rotation.set(0.15, 0, i % 2 ? 0.62 : -0.62);
        dummy.scale.set(4.6, 30, 4.6);
        dummy.updateMatrix();
        ribs.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < 8; i++) {
        dummy.position.set(150 + i * 140, 40, i % 2 ? 116 : 604);
        dummy.rotation.set(0.1, 0, 0);
        dummy.scale.set(9.2, 8.0, 8.2);
        dummy.updateMatrix();
        skulls.setMatrixAt(i, dummy.matrix);
      }
      ribs.castShadow = true;
      skulls.castShadow = false;
      ribs.instanceMatrix.needsUpdate = true;
      skulls.instanceMatrix.needsUpdate = true;
      this.root.add(ribs, skulls);
      return;
    }
    if (biome === "vault") {
      const gold = std({ color: "#8a6a32", roughness: 0.38, metalness: 0.78, emissive: "#c9a15a", emissiveIntensity: 0.12 });
      const doors = new THREE.InstancedMesh(GEO.box, std({ color: "#2a1810", roughness: 0.52, metalness: 0.28, emissive: "#4a3018", emissiveIntensity: 0.08 }), 2);
      const frames = new THREE.InstancedMesh(GEO.box, gold, 2);
      const studs = new THREE.InstancedMesh(GEO.sphere, gold, 8);
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(500, 52, 118);
      dummy.scale.set(48, 92, 8);
      dummy.updateMatrix();
      doors.setMatrixAt(0, dummy.matrix);
      dummy.position.set(780, 52, 118);
      dummy.updateMatrix();
      doors.setMatrixAt(1, dummy.matrix);
      dummy.position.set(500, 56, 114);
      dummy.scale.set(58, 102, 5);
      dummy.updateMatrix();
      frames.setMatrixAt(0, dummy.matrix);
      dummy.position.set(780, 56, 114);
      dummy.updateMatrix();
      frames.setMatrixAt(1, dummy.matrix);
      for (let i = 0; i < 8; i++) {
        dummy.position.set(500 + (i % 4) * 14 + (i >= 4 ? 240 : 0), 28 + Math.floor((i % 4) / 2) * 28, 132);
        dummy.scale.set(2.2, 2.2, 2.2);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        studs.setMatrixAt(i, dummy.matrix);
      }
      for (const mesh of [doors, frames, studs]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.castShadow = mesh === doors;
        this.root.add(mesh);
      }
      return;
    }
    const banners = new THREE.InstancedMesh(
      GEO.plane,
      new THREE.MeshStandardMaterial({ color: "#8a3048", roughness: 0.78, side: THREE.DoubleSide, emissive: "#c45a48", emissiveIntensity: 0.28 }),
      6,
    );
    const poles = new THREE.InstancedMesh(GEO.cyl, iron, 6);
    for (let i = 0; i < 6; i++) {
      const x = 160 + i * 190;
      dummy.position.set(x, 52, 114);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.8, 88, 1.8);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + 12, 64, 116);
      dummy.rotation.set(0.12, 0.25, (i % 2 ? 1 : -1) * 0.28);
      dummy.scale.set(28, 46, 1);
      dummy.updateMatrix();
      banners.setMatrixAt(i, dummy.matrix);
    }
    poles.instanceMatrix.needsUpdate = true;
    banners.instanceMatrix.needsUpdate = true;
    banners.userData.dynamic = true;
    this.root.add(poles, banners);
    this.vortex.push(banners);
  }

  private addRimProps(biome: BiomeId, accent: string, wallMat: THREE.Material, iron: THREE.Material): void {
    const spots: [number, number][] = [
      [150, 78],
      [1130, 78],
      [150, 652],
      [1130, 652],
    ];
    const bases = new THREE.InstancedMesh(GEO.cyl8, wallMat, spots.length);
    const bowls = new THREE.InstancedMesh(GEO.cyl, iron, spots.length);
    const flames = new THREE.InstancedMesh(GEO.sphere, glow(accent, 2.4), spots.length);
    spots.forEach(([x, z], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, 8, z);
      dummy.scale.set(7, 16, 7);
      dummy.updateMatrix();
      bases.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 18, z);
      dummy.scale.set(9, 4, 9);
      dummy.updateMatrix();
      bowls.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 26, z);
      dummy.scale.set(5, 7, 5);
      dummy.updateMatrix();
      flames.setMatrixAt(i, dummy.matrix);
      const light = new THREE.PointLight(accent, biome === "ossuary" ? 14 : biome === "sanctuary" ? 22 : 20, 260, 2);
      light.position.set(x, 32, z);
      this.lights.add(light);
      this.flicker.push(light);
    });
    this.root.add(bases, bowls, flames);
  }

  private addSanctuary(wallMat: THREE.Material, iron: THREE.Material, accent: string): void {
    const rug = new THREE.Mesh(
      new THREE.CircleGeometry(150, 40),
      new THREE.MeshStandardMaterial({ color: "#6a2818", roughness: 0.86, metalness: 0.04, emissive: "#3a140c", emissiveIntensity: 0.18 }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(640, 0.16, 390);
    this.root.add(rug);
    const rugRing = put(this.root, GEO.torus, glow("#e8c27a", 1.2, 0.55), 640, 0.4, 390, 148, 148, 148, false);
    rugRing.rotation.x = Math.PI / 2;

    const keeper = new THREE.Group();
    keeper.position.set(SANCTUARY_SPOTS.keeper.x, 0, SANCTUARY_SPOTS.keeper.y);
    put(keeper, GEO.cyl8, wallMat, 0, 6, 0, 36, 12, 36);
    put(keeper, GEO.cyl8, wallMat, 0, 14, 0, 28, 6, 28);
    put(keeper, GEO.cyl8, std({ color: "#3a2818", metalness: 0.4, roughness: 0.4 }), 0, 18, 0, 22, 2, 22);
    const robe = std({ color: "#2a1820", roughness: 0.8 });
    put(keeper, GEO.capsule, robe, 0, 44, 0, 12, 30, 11);
    put(keeper, GEO.cone, std({ color: "#1a1016", roughness: 0.84, side: THREE.DoubleSide }), 0, 30, -7, 18, 32, 12);
    put(keeper, GEO.sphere, std({ color: "#d8c0ac" }), 0, 70, 1, 7.4, 7.8, 7.4);
    put(keeper, GEO.cone, std({ color: "#1c1218" }), 0, 80, -1, 12, 18, 12);
    put(keeper, GEO.box, glow("#ffb070", 2.4), -2.3, 70.4, 7.2, 2.1, 0.55, 0.45, false);
    put(keeper, GEO.box, glow("#ffb070", 2.4), 2.3, 70.4, 7.2, 2.1, 0.55, 0.45, false);
    const halo = put(keeper, GEO.torus, glow(accent, 1.9), 0, 90, 0, 13, 13, 13, false);
    halo.rotation.x = Math.PI / 2.3;
    put(keeper, GEO.cyl, iron, 13, 42, 4, 1.15, 52, 1.15);
    put(keeper, GEO.octa, glow(accent, 2.4), 13, 70, 4, 3.6, 4.8, 3.6, false);
    keeper.scale.setScalar(1.22);
    this.root.add(keeper);
    this.vortex.push(halo);
    const keeperLight = new THREE.PointLight(accent, 22, 260, 2);
    keeperLight.position.set(640, 74, 280);
    this.lights.add(keeperLight);
    this.flicker.push(keeperLight);

    const gate = new THREE.Group();
    gate.position.set(640, 0, 600);
    put(gate, GEO.box, wallMat, -46, 52, 0, 20, 104, 22);
    put(gate, GEO.box, wallMat, 46, 52, 0, 20, 104, 22);
    put(gate, GEO.box, wallMat, -46, 108, 0, 26, 10, 26);
    put(gate, GEO.box, wallMat, 46, 108, 0, 26, 10, 26);
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const y = 112 + t * 46;
      const x = 34 * (1 - t);
      const left = put(gate, GEO.box, wallMat, -x, y, 0, 16, 12, 18);
      left.rotation.z = 0.55 + t * 0.35;
      const right = put(gate, GEO.box, wallMat, x, y, 0, 16, 12, 18);
      right.rotation.z = -0.55 - t * 0.35;
    }
    put(gate, GEO.box, wallMat, 0, 164, 0, 16, 18, 20);
    put(gate, GEO.cone, wallMat, 0, 184, 0, 10, 24, 10);
    put(gate, GEO.octa, glow(accent, 2.2), 0, 168, 10, 5.5, 7, 5.5, false);
    put(gate, GEO.box, wallMat, 0, 4, 22, 70, 8, 22);
    put(gate, GEO.box, wallMat, 0, 10, 36, 56, 6, 16);
    put(gate, GEO.box, wallMat, 0, 16, 48, 42, 5, 12);
    const portal = put(gate, GEO.circle, glow("#ffb070", 1.15, 0.42), 0, 58, 4, 26, 40, 1, false);
    const ringA = put(gate, GEO.torus, glow(accent, 1.45, 0.88), 0, 58, 6, 30, 38, 30, false);
    const ringB = put(gate, GEO.torus, glow("#ffd7a1", 1.25, 0.7), 0, 58, 8, 22, 30, 22, false);
    const ringC = put(gate, GEO.torus, glow("#ff7a3c", 1.15, 0.55), 0, 58, 10, 14, 20, 14, false);
    this.vortex.push(ringA, ringB, ringC, portal);
    this.root.add(gate);

    for (const x of [560, 720]) {
      const brazier = new THREE.Group();
      brazier.position.set(x, 0, 548);
      put(brazier, GEO.cyl8, wallMat, 0, 8, 0, 6, 16, 6);
      put(brazier, GEO.sphere, glow(accent, 2.4), 0, 20, 0, 4.4, 6, 4.4, false);
      this.root.add(brazier);
    }

    for (const [spot, color] of [
      [SANCTUARY_SPOTS.vex, "#6cf0ff"],
      [SANCTUARY_SPOTS.bram, "#f0b35a"],
    ] as const) {
      put(this.root, GEO.cyl8, wallMat, spot.x, 1.4, spot.y, 22, 2.4, 22);
      const rune = put(this.root, GEO.torus, glow(color, 1.8), spot.x, 2.6, spot.y, 16, 16, 16, false);
      rune.rotation.x = Math.PI / 2;
      put(this.root, GEO.circle, glow(color, 1.2, 0.35), spot.x, 2.7, spot.y, 12, 12, 1, false).rotation.x = -Math.PI / 2;
    }

    this.addArmory(SANCTUARY_SPOTS.vexArmory.x, SANCTUARY_SPOTS.vexArmory.y, "#6cf0ff", wallMat);
    this.addArmory(SANCTUARY_SPOTS.bramArmory.x, SANCTUARY_SPOTS.bramArmory.y, "#f0b35a", wallMat);

    for (const x of [250, 1030]) {
      const banner = put(this.root, GEO.plane, std({ color: "#8a3020", side: THREE.DoubleSide }), x, 48, 120, 18, 36, 1);
      banner.rotation.y = x < 640 ? 0.3 : -0.3;
    }

    const lanternGlow = glow("#ffd0a0", 2.2, 0.92);
    const hangers = new THREE.InstancedMesh(GEO.cyl, iron, 6);
    const lanterns = new THREE.InstancedMesh(GEO.sphere, lanternGlow, 6);
    for (let i = 0; i < 6; i++) {
      const x = 180 + i * 184;
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, 96, 148);
      dummy.scale.set(1.3, 22, 1.3);
      dummy.updateMatrix();
      hangers.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, 82, 148);
      dummy.scale.set(5.4, 6.8, 5.4);
      dummy.updateMatrix();
      lanterns.setMatrixAt(i, dummy.matrix);
    }
    this.root.add(hangers, lanterns);
  }

  private addArmory(x: number, z: number, color: string, wallMat: THREE.Material): void {
    const stand = new THREE.Group();
    stand.position.set(x, 0, z);
    put(stand, GEO.cyl8, wallMat, 0, 8, 0, 16, 16, 16);
    put(stand, GEO.cyl8, wallMat, 0, 18, 0, 12, 6, 12);
    const ring = put(stand, GEO.torus, glow(color, 1.8), 0, 28, 0, 10, 10, 10, false);
    ring.rotation.x = Math.PI / 2.4;
    put(stand, GEO.octa, glow(color, 2.1), 0, 40, 0, 4.5, 7, 4.5, false);
    this.root.add(stand);
    this.vortex.push(ring);
  }

  tick(time: number): void {
    for (let i = 0; i < this.flicker.length; i++) {
      const l = this.flicker[i]!;
      l.intensity = 16 + Math.sin(time * 9 + i * 1.7) * 4 + Math.sin(time * 17 + i) * 1.6;
    }
    this.atmosphere?.tick(time);
    for (let i = 0; i < this.vortex.length; i++) {
      const node = this.vortex[i]!;
      if (node.name === "heatHaze") {
        const mat = (node as THREE.Mesh).material as THREE.ShaderMaterial;
        if (mat.uniforms?.uTime) mat.uniforms.uTime.value = time;
        continue;
      }
      if ((node as THREE.InstancedMesh).isInstancedMesh && node.userData.spin) {
        const mesh = node as THREE.InstancedMesh;
        const spin = time * (0.7 + i * 0.28);
        for (let n = 0; n < mesh.count; n++) {
          mesh.getMatrixAt(n, dummy.matrix);
          dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
          dummy.rotation.set(0.7, 0, spin);
          dummy.updateMatrix();
          mesh.setMatrixAt(n, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        continue;
      }
      node.rotation.z = time * (0.7 + i * 0.28);
    }
    for (let i = 0; i < this.shafts.length; i++) {
      const shaft = this.shafts[i]!;
      const mat = shaft.material as THREE.MeshBasicMaterial;
      if (mat.isMeshBasicMaterial) {
        mat.opacity = 0.05 + Math.sin(time * 0.7 + i) * 0.02;
      }
    }
  }

  dispose(): void {
    this.root.traverse((obj) => {
      const mesh = obj as THREE.InstancedMesh;
      if (mesh.isInstancedMesh) mesh.dispose();
    });
    clearGroup(this.root);
    while (this.lights.children.length) this.lights.remove(this.lights.children[0]!);
    if (this.built) {
      for (const m of this.built.maps) disposeMaps(m);
      for (const t of this.built.extras) t.dispose();
    }
    this.built = null;
    this.motes = null;
    this.flicker = [];
    this.shafts = [];
    this.vortex = [];
    this.atmosphere = null;
    this.pillarFade = null;
  }
}

export function sanctuaryPillars(): Pillar[] {
  return [
    { x: 300, y: 220, r: 18, h: 72 },
    { x: 980, y: 220, r: 18, h: 72 },
    { x: 320, y: 500, r: 16, h: 60 },
    { x: 960, y: 500, r: 16, h: 60 },
  ];
}

export function combatPillars(world: CombatWorld): Pillar[] {
  return world.pillars;
}
