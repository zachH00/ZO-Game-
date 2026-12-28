import * as THREE from "three";
import { ARENA_BOUNDS, type CombatWorld, type Pillar } from "../sim/world";
import { GEO, clearGroup, glow, put, std } from "./kit";
import { abyssTexture, aoOverlay, disposeMaps, medallionTexture, moteSprite, stoneTiles, wallStone, type SurfaceMaps } from "./textures";
import { SANCTUARY_SPOTS } from "../sim/sanctuary";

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
    fog: 0x120c10,
    fogDensity: 0.00052,
    ambient: 0x3a2a28,
    sun: 0xffc08a,
    sunColor: 0xffb070,
    fill: 0x5a3040,
    accent: "#ff7a3c",
    mote: "#ffb070",
    abyss: "sanctuary",
  },
  kiln: {
    id: "kiln",
    fog: 0x1a0804,
    fogDensity: 0.00042,
    ambient: 0x6a3020,
    sun: 0xffb070,
    sunColor: 0xffb080,
    fill: 0x8a4030,
    accent: "#ff7a3c",
    mote: "#ff9a4a",
    abyss: "lava",
  },
  ossuary: {
    id: "ossuary",
    fog: 0x07141c,
    fogDensity: 0.00054,
    ambient: 0x1a3040,
    sun: 0xd8f6ff,
    sunColor: 0x9ad8ee,
    fill: 0x2a5868,
    accent: "#7ad7ff",
    mote: "#b8f0ff",
    abyss: "crystal",
  },
  vault: {
    id: "vault",
    fog: 0x08060e,
    fogDensity: 0.0006,
    ambient: 0x241830,
    sun: 0xe8c27a,
    sunColor: 0xf0d090,
    fill: 0x4a3070,
    accent: "#e8c27a",
    mote: "#e8c27a",
    abyss: "void",
  },
  spire: {
    id: "spire",
    fog: 0x070814,
    fogDensity: 0.00048,
    ambient: 0x1a1838,
    sun: 0xf0d8a0,
    sunColor: 0xffe2a8,
    fill: 0x3a2870,
    accent: "#f0c56a",
    mote: "#d8c8ff",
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

export class Worldscape {
  readonly root = new THREE.Group();
  readonly lights = new THREE.Group();
  motes: THREE.Points | null = null;
  flicker: THREE.PointLight[] = [];
  shafts: THREE.Mesh[] = [];
  vortex: THREE.Object3D[] = [];
  private built: BuiltWorld | null = null;
  key = "";

  rebuild(biome: BiomeId, pillars: Pillar[], sanctuary: boolean): void {
    this.dispose();
    const look = BIOMES[biome];
    const maps: SurfaceMaps[] = [];
    const extras: THREE.Texture[] = [];
    this.flicker = [];
    this.shafts = [];
    this.vortex = [];

    const floorMaps = sanctuary
      ? stoneTiles({ base: "#6a5648", grout: "#3a2c24", accent: "#8a6248", crack: "#241810", rune: "#ff7a3c", gold: "#d4b06a", seed: 11 })
      : biome === "ossuary"
        ? stoneTiles({ base: "#86b4b8", grout: "#4a7278", accent: "#4aa8bc", crack: "#5a848c", rune: "#d8f6ff", vein: "#9aeeff", seed: 23 })
        : biome === "vault"
          ? stoneTiles({ base: "#46364e", grout: "#241c2c", accent: "#e8c27a", crack: "#141018", rune: "#e8c27a", gold: "#f0d090", seed: 31 })
          : biome === "spire"
            ? stoneTiles({ base: "#2a2448", grout: "#141028", accent: "#f0c56a", crack: "#0c0a18", rune: "#d8c8ff", gold: "#ffe2a8", vein: "#9ad8ff", seed: 47 })
            : stoneTiles({ base: "#7a5344", grout: "#3a241c", accent: "#c46a38", crack: "#2a1812", rune: "#ff9a4a", vein: "#ff8a42", seed: 7 });
    const wallMaps = sanctuary
      ? wallStone("#4a3c38", "#ff7a3c", "#1c1412")
      : biome === "ossuary"
        ? wallStone("#c4e0e4", "#e8fbff", "#6aa0aa")
        : biome === "vault"
          ? wallStone("#2a2034", "#e8c27a", "#100c16")
          : biome === "spire"
            ? wallStone("#1c1834", "#f0c56a", "#0a0814")
            : wallStone("#6a4030", "#ff7a3c", "#241410");
    maps.push(floorMaps, wallMaps);

    const floorMat = std({
      map: floorMaps.map,
      roughnessMap: floorMaps.roughnessMap,
      normalMap: floorMaps.normalMap,
      emissive: "#ffffff",
      emissiveMap: floorMaps.emissiveMap,
      emissiveIntensity: biome === "ossuary" ? 0.22 : 0.34,
      roughness: 0.82,
      metalness: biome === "vault" || biome === "spire" ? 0.28 : 0.08,
    });
    const wallMat = std({
      map: wallMaps.map,
      roughnessMap: wallMaps.roughnessMap,
      normalMap: wallMaps.normalMap,
      roughness: biome === "ossuary" ? 0.28 : 0.74,
      metalness: biome === "ossuary" ? 0.15 : 0.16,
      transparent: biome === "ossuary",
      opacity: biome === "ossuary" ? 0.88 : 1,
    });
    const accentMat = glow(look.accent, 1.15);
    const iron = std({ color: "#5a5450", metalness: 0.78, roughness: 0.36 });

    const abyssMap = abyssTexture(look.abyss);
    extras.push(abyssMap);
    const abyss = new THREE.Mesh(
      new THREE.PlaneGeometry(3600, 3000),
      new THREE.MeshStandardMaterial({
        map: abyssMap,
        emissive: look.accent,
        emissiveIntensity: biome === "kiln" ? 0.62 : 0.28,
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

    const platform = new THREE.Mesh(new THREE.BoxGeometry(w + 48, 22, d + 48), wallMat);
    platform.position.set(cx, -12, cz);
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
      new THREE.MeshBasicMaterial({ map: aoMap, transparent: true, depthWrite: false, opacity: 0.85 }),
    );
    ao.rotation.x = -Math.PI / 2;
    ao.position.set(cx, 0.08, cz);
    this.root.add(ao);

    const medalMap = medallionTexture(look.accent, biome === "ossuary" ? "#e8fbff" : "#e8c27a");
    extras.push(medalMap);
    const medal = new THREE.Mesh(
      new THREE.CircleGeometry(118, 48),
      new THREE.MeshStandardMaterial({ map: medalMap, transparent: true, roughness: 0.55, metalness: 0.2, emissive: look.accent, emissiveIntensity: 0.18 }),
    );
    medal.rotation.x = -Math.PI / 2;
    medal.position.set(cx, 0.14, cz);
    medal.receiveShadow = true;
    this.root.add(medal);

    this.addPerimeter(cx, cz, w, d, minX, maxX, minZ, maxZ, wallMat, iron, accentMat, look.accent, sanctuary);
    for (const p of pillars) this.addPillar(p, biome, wallMat, accentMat, look.accent);
    this.addRimProps(biome, look.accent, wallMat, iron);
    this.addVista(biome, look.accent, wallMat, iron, minZ, maxZ);
    if (biome === "spire") this.addSpireObelisks();
    if (sanctuary) this.addSanctuary(wallMat, iron, look.accent);

    const moteMap = moteSprite(look.mote);
    extras.push(moteMap);
    const count = 360;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = 20 + Math.random() * 1240;
      positions[i * 3 + 1] = 8 + Math.random() * 140;
      positions[i * 3 + 2] = -40 + Math.random() * 760;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({ map: moteMap, size: 6.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.72 }),
    );
    this.root.add(this.motes);

    this.built = { maps, extras };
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
    const wallH = sanctuary ? 52 : 64;
    const walls: [number, number, number, number][] = [
      [cx, minZ - 8, w + 36, 18],
      [cx, maxZ + 8, w + 36, 18],
      [minX - 8, cz, 18, d + 36],
      [maxX + 8, cz, 18, d + 36],
    ];
    for (const [x, z, ww, dd] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, dd), wallMat);
      wall.position.set(x, wallH / 2, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.root.add(wall);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(ww + 4, 4, dd + 4), wallMat);
      cap.position.set(x, wallH + 1, z);
      this.root.add(cap);
    }

    const buttressSpots = [
      [minX + 40, minZ - 8],
      [maxX - 40, minZ - 8],
      [minX + 40, maxZ + 8],
      [maxX - 40, maxZ + 8],
      [cx, minZ - 8],
      [cx, maxZ + 8],
    ];
    for (const [x, z] of buttressSpots) {
      const b = new THREE.Mesh(GEO.box, wallMat);
      b.position.set(x!, wallH * 0.42, z!);
      b.scale.set(16, wallH * 0.84, 22);
      b.castShadow = true;
      this.root.add(b);
    }

    for (let i = 0; i < 4; i++) {
      const grate = new THREE.Mesh(GEO.box, iron);
      grate.position.set(220 + i * 280, 22, minZ - 8);
      grate.scale.set(36, 28, 4);
      this.root.add(grate);
    }

    const arch = new THREE.Group();
    arch.position.set(cx, 0, minZ - 10);
    put(arch, GEO.box, wallMat, -28, 40, 0, 12, 80, 14);
    put(arch, GEO.box, wallMat, 28, 40, 0, 12, 80, 14);
    put(arch, GEO.box, wallMat, 0, 82, 0, 70, 12, 16);
    put(arch, GEO.circle, glow(accent, 1.4, 0.35), 0, 40, 2, 18, 28, 1, false);
    this.root.add(arch);

    for (let i = 0; i < 8; i++) {
      const mono = new THREE.Mesh(GEO.cyl8, wallMat);
      const side = i < 4 ? minZ - 70 : maxZ + 70;
      mono.position.set(180 + (i % 4) * 280, 40 + (i % 3) * 12, side);
      mono.scale.set(10, 80 + (i % 3) * 18, 10);
      mono.castShadow = true;
      this.root.add(mono);
      const tip = new THREE.Mesh(GEO.cone, accentMat);
      tip.position.set(mono.position.x, mono.position.y + 46, side);
      tip.scale.set(8, 14, 8);
      this.root.add(tip);
    }
  }

  private addVista(biome: BiomeId, accent: string, wallMat: THREE.Material, iron: THREE.Material, minZ: number, maxZ: number): void {
    const sky = biome === "ossuary" ? "#0a2430" : biome === "vault" ? "#120c1c" : biome === "spire" ? "#070814" : "#2a100c";
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(2200, 520),
      new THREE.MeshBasicMaterial({ color: sky, fog: true }),
    );
    backdrop.position.set(640, 180, minZ - 280);
    this.root.add(backdrop);

    for (let i = 0; i < 6; i++) {
      const x = 40 + i * 230;
      const z = minZ - 70 - (i % 2) * 36;
      const h = 150 + (i % 3) * 28;
      put(this.root, GEO.box, wallMat, x, h * 0.5, z, 22, h, 22);
      put(this.root, GEO.box, wallMat, x + 78, h * 0.5, z, 22, h, 22);
      put(this.root, GEO.box, wallMat, x + 39, h + 8, z, 108, 16, 24);
      put(this.root, GEO.cone, wallMat, x + 39, h + 36, z, 18, 40, 18);
      put(this.root, GEO.box, glow(accent, 1.3, 0.55), x + 39, h * 0.55, z + 8, 28, 46, 4, false);
    }
    for (let i = 0; i < 7; i++) {
      const chain = new THREE.Mesh(GEO.torus, iron);
      chain.position.set(120 + i * 160, 120 + (i % 2) * 18, minZ - 48);
      chain.scale.setScalar(9);
      chain.rotation.x = Math.PI / 2.1;
      this.root.add(chain);
    }

    if (biome === "kiln" || biome === "sanctuary") {
      for (let i = 0; i < 7; i++) {
        const fissure = put(this.root, GEO.box, glow(accent, 1.8, 0.78), 90 + i * 170, 8, minZ - 36, 16, 10, 54, false);
        fissure.rotation.y = 0.25 * (i % 2 === 0 ? 1 : -1);
      }
    } else if (biome === "ossuary") {
      for (let i = 0; i < 9; i++) {
        const h = 140 + (i % 3) * 36;
        const spire = put(this.root, GEO.octa, glow("#7ad7ff", 1.35, 0.86), 40 + i * 145, h * 0.45, minZ - 64 - (i % 2) * 28, 14, h, 14, false);
        spire.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.1;
      }
    } else if (biome === "spire") {
      const veil = new THREE.Mesh(
        new THREE.PlaneGeometry(2400, 420),
        new THREE.MeshBasicMaterial({ color: "#04030a", transparent: true, opacity: 0.88, depthWrite: false, fog: false }),
      );
      veil.position.set(640, 280, minZ - 120);
      this.root.add(veil);
      for (let i = 0; i < 14; i++) {
        const star = put(this.root, GEO.sphere, glow(i % 2 ? "#8a7858" : "#5c5878", 0.35, 0.28), 60 + i * 140, 92 + (i % 3) * 10, minZ - 240 - (i % 3) * 20, 1.2, 1.2, 1.2, false);
        void star;
      }
      for (let i = 0; i < 7; i++) {
        const h = 78 + (i % 3) * 14;
        const obelisk = put(this.root, GEO.octa, glow(i % 2 ? "#6a5830" : "#3a6070", 0.38, 0.28), 90 + i * 165, 8 + (i % 2) * 6, minZ - 210, 7, h, 7, false);
        obelisk.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
        this.vortex.push(obelisk);
      }
    } else {
      for (let i = 0; i < 7; i++) {
        const h = 130 + (i % 3) * 28;
        const mono = put(this.root, GEO.box, std({ color: "#16101f", metalness: 0.45, roughness: 0.38 }), 70 + i * 180, h * 0.5 + 20, minZ - 72, 18, h, 18);
        put(this.root, GEO.octa, glow("#e8c27a", 1.6), mono.position.x, mono.position.y + h * 0.5 + 12, mono.position.z, 9, 14, 9, false);
      }
    }

    for (let i = 0; i < 4; i++) {
      put(this.root, GEO.box, wallMat, 28, 70, 80 + i * 160, 26, 140, 26);
      put(this.root, GEO.box, wallMat, 1252, 70, 80 + i * 160, 26, 140, 26);
    }
    void maxZ;
  }

  private addPillar(p: Pillar, biome: BiomeId, wallMat: THREE.Material, accentMat: THREE.Material, accent: string): void {
    const h = Math.max(62, p.h + 8);
    const mat =
      biome === "ossuary"
        ? std({ color: "#d8f4f2", roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.78, emissive: "#7ad7ff", emissiveIntensity: 0.22 })
        : wallMat;
    const group = new THREE.Group();
    group.position.set(p.x, 0, p.y);

    const plinth = put(group, GEO.cyl8, wallMat, 0, 4, 0, p.r * 1.45, 8, p.r * 1.45);
    plinth.rotation.y = Math.PI / 8;
    put(group, GEO.cyl8, wallMat, 0, 10, 0, p.r * 1.22, 5, p.r * 1.22);

    const shaft = put(group, GEO.cyl, mat, 0, h * 0.52, 0, p.r * 0.78, h * 0.78, p.r * 0.78);
    shaft.castShadow = true;
    for (let i = 0; i < 6; i++) {
      const flute = put(group, GEO.box, wallMat, Math.cos((i / 6) * Math.PI * 2) * p.r * 0.72, h * 0.52, Math.sin((i / 6) * Math.PI * 2) * p.r * 0.72, 2.2, h * 0.7, 2.2);
      flute.rotation.y = (i / 6) * Math.PI * 2;
    }
    const band = put(group, GEO.torus, glow(accent, 1.5), 0, h * 0.48, 0, p.r * 0.95, p.r * 0.95, p.r * 0.95, false);
    band.rotation.x = Math.PI / 2;

    put(group, GEO.cyl8, wallMat, 0, h - 4, 0, p.r * 1.2, 6, p.r * 1.2);
    put(group, GEO.box, wallMat, 0, h + 2, 0, p.r * 2.3, 5, p.r * 2.3);
    if (biome !== "ossuary") {
      put(group, GEO.cyl, wallMat, 0, h + 8, 0, p.r * 0.7, 5, p.r * 0.7);
      put(group, GEO.sphere, glow(accent, 2.2), 0, h + 14, 0, 4.2, 5.4, 4.2, false);
      const light = new THREE.PointLight(accent, 12, 160, 2);
      light.position.set(0, h + 16, 0);
      group.add(light);
      this.flicker.push(light);
    } else {
      put(group, GEO.octa, accentMat, 0, h + 12, 0, 6, 10, 6, false);
    }
    this.root.add(group);
  }

  private addSpireObelisks(): void {
    const spots = [
      [220, 160],
      [1060, 170],
      [240, 560],
      [1040, 550],
      [640, 140],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i]!;
      const group = new THREE.Group();
      group.position.set(x!, 16 + (i % 2) * 6, z!);
      const shaft = put(group, GEO.octa, glow(i % 2 ? "#8a7040" : "#4a7088", 0.55, 0.38), 0, 28, 0, 8, 52, 8, false);
      shaft.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.12;
      put(group, GEO.octa, glow("#c8b48a", 0.7, 0.4), 0, 58, 0, 4, 7, 4, false);
      this.root.add(group);
      this.vortex.push(group);
      const light = new THREE.PointLight(i % 2 ? 0xf0c56a : 0x9ad8ff, 8, 180, 2);
      light.position.set(x!, 70, z!);
      this.lights.add(light);
      this.flicker.push(light);
    }
  }

  private addRimProps(biome: BiomeId, accent: string, wallMat: THREE.Material, iron: THREE.Material): void {
    const spots = [
      [150, 78],
      [1130, 78],
      [150, 652],
      [1130, 652],
      [640, 68],
      [640, 662],
    ];
    for (const [x, z] of spots) {
      const brazier = new THREE.Group();
      brazier.position.set(x!, 0, z!);
      put(brazier, GEO.cyl8, wallMat, 0, 8, 0, 7, 16, 7);
      put(brazier, GEO.cyl, iron, 0, 18, 0, 9, 4, 9);
      put(brazier, GEO.sphere, glow(accent, 2.5), 0, 24, 0, 5, 7.2, 5, false);
      put(brazier, GEO.cone, glow(accent, 2.1, 0.7), 0, 30, 0, 3.2, 8, 3.2, false);
      this.root.add(brazier);
      const light = new THREE.PointLight(accent, biome === "ossuary" ? 16 : 26, 280, 2);
      light.position.set(x!, 32, z!);
      this.lights.add(light);
      this.flicker.push(light);
    }

    for (let i = 0; i < 7; i++) {
      const chain = new THREE.Mesh(GEO.torus, iron);
      chain.position.set(180 + i * 150, 56, 86);
      chain.scale.setScalar(5.5);
      chain.rotation.x = Math.PI / 2.2;
      this.root.add(chain);
    }
  }

  private addSanctuary(wallMat: THREE.Material, iron: THREE.Material, accent: string): void {
    const keeper = new THREE.Group();
    keeper.position.set(SANCTUARY_SPOTS.keeper.x, 0, SANCTUARY_SPOTS.keeper.y);
    put(keeper, GEO.cyl8, wallMat, 0, 6, 0, 36, 12, 36);
    put(keeper, GEO.cyl8, wallMat, 0, 14, 0, 28, 6, 28);
    put(keeper, GEO.cyl8, std({ color: "#3a2818", metalness: 0.4, roughness: 0.4 }), 0, 18, 0, 22, 2, 22);
    const robe = std({ color: "#241820", roughness: 0.8 });
    put(keeper, GEO.capsule, robe, 0, 44, 0, 12, 30, 11);
    put(keeper, GEO.cone, std({ color: "#1a1016", roughness: 0.84, side: THREE.DoubleSide }), 0, 30, -7, 18, 32, 12);
    put(keeper, GEO.plane, std({ color: "#2a1820", side: THREE.DoubleSide }), -10, 40, -4, 10, 28, 1).rotation.y = 0.4;
    put(keeper, GEO.plane, std({ color: "#2a1820", side: THREE.DoubleSide }), 10, 40, -4, 10, 28, 1).rotation.y = -0.4;
    put(keeper, GEO.sphere, std({ color: "#d8c0ac" }), 0, 70, 1, 7.4, 7.8, 7.4);
    put(keeper, GEO.cone, std({ color: "#1c1218" }), 0, 80, -1, 12, 18, 12);
    put(keeper, GEO.box, glow("#ffb070", 2.4), -2.3, 70.4, 7.2, 2.1, 0.55, 0.45, false);
    put(keeper, GEO.box, glow("#ffb070", 2.4), 2.3, 70.4, 7.2, 2.1, 0.55, 0.45, false);
    const halo = put(keeper, GEO.torus, glow(accent, 1.9), 0, 90, 0, 13, 13, 13, false);
    halo.rotation.x = Math.PI / 2.3;
    put(keeper, GEO.cone, glow(accent, 1.6), -10, 92, 0, 1.4, 8, 1.4, false);
    put(keeper, GEO.cone, glow(accent, 1.6), 10, 92, 0, 1.4, 8, 1.4, false);
    put(keeper, GEO.cyl, iron, 13, 42, 4, 1.15, 52, 1.15);
    put(keeper, GEO.octa, glow(accent, 2.4), 13, 70, 4, 3.6, 4.8, 3.6, false);
    put(keeper, GEO.sphere, glow("#ffd7a1", 2.1, 0.85), 13, 70, 4, 5.2, 5.2, 5.2, false);
    keeper.scale.setScalar(1.22);
    this.root.add(keeper);
    this.vortex.push(halo);
    const keeperLight = new THREE.PointLight(accent, 20, 240, 2);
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
    const portal = put(gate, GEO.circle, glow(accent, 1.8, 0.42), 0, 58, 4, 26, 40, 1, false);
    const ringA = put(gate, GEO.torus, glow(accent, 2.2), 0, 58, 6, 30, 38, 30, false);
    const ringB = put(gate, GEO.torus, glow("#ffd7a1", 1.8, 0.75), 0, 58, 8, 22, 30, 22, false);
    const ringC = put(gate, GEO.torus, glow("#ff7a3c", 1.6, 0.62), 0, 58, 10, 14, 20, 14, false);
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
      const banner = put(this.root, GEO.plane, std({ color: "#6a2418", side: THREE.DoubleSide }), x, 48, 120, 18, 36, 1);
      banner.rotation.y = x < 640 ? 0.3 : -0.3;
    }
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
    const light = new THREE.PointLight(color, 14, 180, 2);
    light.position.set(x, 42, z);
    this.lights.add(light);
  }

  tick(time: number): void {
    for (let i = 0; i < this.flicker.length; i++) {
      const l = this.flicker[i]!;
      l.intensity = 16 + Math.sin(time * 9 + i * 1.7) * 5 + Math.sin(time * 17 + i) * 2;
    }
    if (this.motes) {
      const pos = this.motes.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + 0.12;
        if (y > 130) y = 8;
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + Math.sin(time + i) * 0.04);
      }
      pos.needsUpdate = true;
    }
    for (let i = 0; i < this.vortex.length; i++) {
      this.vortex[i]!.rotation.z = time * (0.8 + i * 0.35);
    }
  }

  dispose(): void {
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
