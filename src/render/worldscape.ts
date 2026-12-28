import * as THREE from "three";
import { ARENA_BOUNDS, type CombatWorld, type Pillar } from "../sim/world";
import { GEO, clearGroup, glow, put, std } from "./kit";
import { abyssTexture, disposeMaps, medallionTexture, moteSprite, stoneTiles, wallStone, type SurfaceMaps } from "./textures";

export type BiomeId = "sanctuary" | "kiln" | "ossuary" | "vault";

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
    fogDensity: 0.00062,
    ambient: 0x3a2a28,
    sun: 0xffc08a,
    sunColor: 0xffb070,
    fill: 0x4a2030,
    accent: "#ff7a3c",
    mote: "#ffb070",
    abyss: "sanctuary",
  },
  kiln: {
    id: "kiln",
    fog: 0x1a0804,
    fogDensity: 0.0007,
    ambient: 0x6a3020,
    sun: 0xffb070,
    sunColor: 0xff8a4a,
    fill: 0x803018,
    accent: "#ff7a3c",
    mote: "#ff9a4a",
    abyss: "lava",
  },
  ossuary: {
    id: "ossuary",
    fog: 0x07141c,
    fogDensity: 0.00064,
    ambient: 0x1a3040,
    sun: 0xd8f6ff,
    sunColor: 0x9ad8ee,
    fill: 0x204858,
    accent: "#7ad7ff",
    mote: "#b8f0ff",
    abyss: "crystal",
  },
  vault: {
    id: "vault",
    fog: 0x08060e,
    fogDensity: 0.00072,
    ambient: 0x241830,
    sun: 0xe8c27a,
    sunColor: 0xf0d090,
    fill: 0x3a2060,
    accent: "#e8c27a",
    mote: "#e8c27a",
    abyss: "void",
  },
};

export function biomeForFloor(floor: number): BiomeId {
  if (floor === 2) return "ossuary";
  if (floor >= 3) return "vault";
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
      ? stoneTiles({ base: "#3e322c", grout: "#1c1412", accent: "#6a4a38", crack: "#140e0c", rune: "#ff7a3c", gold: "#c9a15a" })
      : biome === "ossuary"
        ? stoneTiles({ base: "#8fb8be", grout: "#1c343c", accent: "#4aa8bc", crack: "#6a98a0", rune: "#d8f6ff", vein: "#7ad7ff" })
        : biome === "vault"
          ? stoneTiles({ base: "#2a1c32", grout: "#120e18", accent: "#e8c27a", crack: "#0c0a12", rune: "#e8c27a", gold: "#e8c27a" })
          : stoneTiles({ base: "#6a4330", grout: "#2e1c14", accent: "#c46a38", crack: "#241410", rune: "#ff9a4a", vein: "#ff7a3c" });
    const wallMaps = sanctuary
      ? wallStone("#2e2628", "#ff7a3c", "#141012")
      : biome === "ossuary"
        ? wallStone("#b7d8de", "#e8fbff", "#6aa0aa")
        : biome === "vault"
          ? wallStone("#1e1628", "#e8c27a", "#0c0812")
          : wallStone("#4a281c", "#ff7a3c", "#1a0e0a");
    maps.push(floorMaps, wallMaps);

    const floorMat = std({
      map: floorMaps.map,
      roughnessMap: floorMaps.roughnessMap,
      normalMap: floorMaps.normalMap,
      roughness: 0.84,
      metalness: biome === "vault" ? 0.26 : 0.08,
    });
    const wallMat = std({
      map: wallMaps.map,
      roughnessMap: wallMaps.roughnessMap,
      normalMap: wallMaps.normalMap,
      roughness: biome === "ossuary" ? 0.28 : 0.78,
      metalness: biome === "ossuary" ? 0.15 : 0.14,
      transparent: biome === "ossuary",
      opacity: biome === "ossuary" ? 0.84 : 1,
    });
    const accentMat = glow(look.accent, 1.15);
    const iron = std({ color: "#4a4440", metalness: 0.78, roughness: 0.38 });

    const abyssMap = abyssTexture(look.abyss);
    extras.push(abyssMap);
    const abyss = new THREE.Mesh(
      new THREE.PlaneGeometry(3200, 2600),
      new THREE.MeshStandardMaterial({
        map: abyssMap,
        emissive: look.accent,
        emissiveIntensity: biome === "kiln" ? 0.7 : 0.28,
        roughness: 1,
      }),
    );
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.set(640, -90, 360);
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

    const medalMap = medallionTexture(look.accent, biome === "ossuary" ? "#e8fbff" : "#e8c27a");
    extras.push(medalMap);
    const medal = new THREE.Mesh(
      new THREE.CircleGeometry(118, 48),
      new THREE.MeshStandardMaterial({ map: medalMap, transparent: true, roughness: 0.55, metalness: 0.2, emissive: look.accent, emissiveIntensity: 0.18 }),
    );
    medal.rotation.x = -Math.PI / 2;
    medal.position.set(cx, 0.12, cz);
    medal.receiveShadow = true;
    this.root.add(medal);

    this.addPerimeter(cx, cz, w, d, minX, maxX, minZ, maxZ, wallMat, iron, accentMat, look.accent, sanctuary);
    for (const p of pillars) this.addPillar(p, biome, wallMat, accentMat, look.accent);
    this.addRimProps(biome, look.accent, wallMat, iron);
    if (sanctuary) this.addSanctuary(wallMat, iron, look.accent);

    const moteMap = moteSprite(look.mote);
    extras.push(moteMap);
    const count = 320;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = 40 + Math.random() * 1200;
      positions[i * 3 + 1] = 8 + Math.random() * 110;
      positions[i * 3 + 2] = 40 + Math.random() * 620;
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

  private addPillar(p: Pillar, biome: BiomeId, wallMat: THREE.Material, accentMat: THREE.Material, accent: string): void {
    const h = Math.max(62, p.h + 8);
    const mat =
      biome === "ossuary"
        ? std({ color: "#d8f4f2", roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.74, emissive: "#7ad7ff", emissiveIntensity: 0.28 })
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
      const light = new THREE.PointLight(accent, 10, 140, 2);
      light.position.set(0, h + 16, 0);
      group.add(light);
      this.flicker.push(light);
    } else {
      put(group, GEO.octa, accentMat, 0, h + 12, 0, 6, 10, 6, false);
    }
    this.root.add(group);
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
    keeper.position.set(640, 0, 348);
    put(keeper, GEO.cyl8, wallMat, 0, 6, 0, 34, 12, 34);
    put(keeper, GEO.cyl8, wallMat, 0, 14, 0, 26, 6, 26);
    put(keeper, GEO.capsule, std({ color: "#2a1c24", roughness: 0.78 }), 0, 42, 0, 13, 28, 12);
    put(keeper, GEO.cone, std({ color: "#1a1016", roughness: 0.84, side: THREE.DoubleSide }), 0, 28, -6, 16, 28, 10);
    put(keeper, GEO.sphere, std({ color: "#e0c8b4" }), 0, 68, 1, 8, 8.4, 8);
    put(keeper, GEO.cone, std({ color: "#24161c" }), 0, 78, -1, 11, 16, 11);
    put(keeper, GEO.box, glow("#ffb070", 2.2), -2.4, 68.4, 7.4, 2.2, 0.7, 0.5, false);
    put(keeper, GEO.box, glow("#ffb070", 2.2), 2.4, 68.4, 7.4, 2.2, 0.7, 0.5, false);
    const halo = put(keeper, GEO.torus, glow(accent, 1.8), 0, 86, 0, 12, 12, 12, false);
    halo.rotation.x = Math.PI / 2.4;
    put(keeper, GEO.cyl, iron, 12, 40, 4, 1.2, 48, 1.2);
    put(keeper, GEO.octa, glow(accent, 2.3), 12, 66, 4, 3.4, 4.4, 3.4, false);
    keeper.scale.setScalar(1.2);
    this.root.add(keeper);
    const keeperLight = new THREE.PointLight(accent, 18, 220, 2);
    keeperLight.position.set(640, 70, 280);
    this.lights.add(keeperLight);
    this.flicker.push(keeperLight);

    const gate = new THREE.Group();
    gate.position.set(640, 0, 575);
    gate.scale.setScalar(0.82);
    put(gate, GEO.box, wallMat, -40, 42, 0, 16, 84, 16);
    put(gate, GEO.box, wallMat, 40, 42, 0, 16, 84, 16);
    put(gate, GEO.box, wallMat, 0, 88, 0, 98, 16, 18);
    put(gate, GEO.cyl8, wallMat, 0, 4, 10, 36, 8, 22);
    const portal = put(gate, GEO.circle, glow(accent, 2.3, 0.5), 0, 40, 3, 22, 30, 1, false);
    const ringA = put(gate, GEO.torus, glow(accent, 2), 0, 40, 4, 24, 24, 24, false);
    const ringB = put(gate, GEO.torus, glow("#ffd7a1", 1.6, 0.7), 0, 40, 5, 18, 18, 18, false);
    this.vortex.push(ringA, ringB, portal);
    this.root.add(gate);

    for (const [x, color] of [
      [430, "#6cf0ff"],
      [850, "#f0b35a"],
    ] as const) {
      put(this.root, GEO.cyl8, glow(color, 1.1, 0.45), x, 1.1, 430, 20, 1.6, 20, false);
    }

    for (const x of [250, 1030]) {
      const banner = put(this.root, GEO.plane, std({ color: "#6a2418", side: THREE.DoubleSide }), x, 48, 120, 18, 36, 1);
      banner.rotation.y = x < 640 ? 0.3 : -0.3;
    }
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
        if (y > 110) y = 8;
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
