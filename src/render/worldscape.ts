import * as THREE from "three";
import { ARENA_BOUNDS, type CombatWorld, type Pillar } from "../sim/world";
import { GEO, clearGroup, glow, put, std } from "./kit";
import { abyssTexture, disposeMaps, moteSprite, stoneTiles, wallStone, type SurfaceMaps } from "./textures";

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
    fogDensity: 0.00072,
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
    fogDensity: 0.00078,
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
    fogDensity: 0.0007,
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
    fogDensity: 0.0008,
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
  lights: THREE.Light[];
}

export class Worldscape {
  readonly root = new THREE.Group();
  readonly lights = new THREE.Group();
  motes: THREE.Points | null = null;
  flicker: THREE.PointLight[] = [];
  shafts: THREE.Mesh[] = [];
  private built: BuiltWorld | null = null;
  key = "";

  rebuild(biome: BiomeId, pillars: Pillar[], sanctuary: boolean): void {
    this.dispose();
    const look = BIOMES[biome];
    const maps: SurfaceMaps[] = [];
    const extras: THREE.Texture[] = [];
    this.flicker = [];
    this.shafts = [];

    const floorMaps = sanctuary
      ? stoneTiles({ base: "#3a2c28", grout: "#1a1210", accent: "#6a4a38", crack: "#120c0a", rune: "#ff7a3c", gold: "#c9a15a" })
      : biome === "ossuary"
        ? stoneTiles({ base: "#d7ece8", grout: "#1a3038", accent: "#7ad7ff", crack: "#8fb8c0", rune: "#e8fbff", vein: "#7ad7ff" })
        : biome === "vault"
          ? stoneTiles({ base: "#24182c", grout: "#100c16", accent: "#e8c27a", crack: "#0a0810", rune: "#e8c27a", gold: "#e8c27a" })
          : stoneTiles({ base: "#5a3424", grout: "#2a1610", accent: "#ff7a3c", crack: "#1a0c08", rune: "#ff9a4a", vein: "#ff5a20" });
    const wallMaps = sanctuary
      ? wallStone("#2a2224", "#ff7a3c", "#120e10")
      : biome === "ossuary"
        ? wallStone("#b7d8de", "#e8fbff", "#6aa0aa")
        : biome === "vault"
          ? wallStone("#1c1424", "#e8c27a", "#0c0812")
          : wallStone("#4a2418", "#ff7a3c", "#1a0c08");
    maps.push(floorMaps, wallMaps);

    const floorMat = std({
      map: floorMaps.map,
      roughnessMap: floorMaps.roughnessMap,
      normalMap: floorMaps.normalMap,
      roughness: 0.86,
      metalness: biome === "vault" ? 0.28 : 0.08,
    });
    const wallMat = std({
      map: wallMaps.map,
      roughnessMap: wallMaps.roughnessMap,
      normalMap: wallMaps.normalMap,
      roughness: biome === "ossuary" ? 0.28 : 0.8,
      metalness: biome === "ossuary" ? 0.15 : 0.12,
      transparent: biome === "ossuary",
      opacity: biome === "ossuary" ? 0.82 : 1,
    });
    const accentMat = glow(look.accent, 1.3);

    const abyssMap = abyssTexture(look.abyss);
    extras.push(abyssMap);
    const abyss = new THREE.Mesh(
      new THREE.PlaneGeometry(2800, 2200),
      new THREE.MeshStandardMaterial({ map: abyssMap, emissive: look.accent, emissiveIntensity: biome === "kiln" ? 0.55 : 0.18, roughness: 1 }),
    );
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.set(640, -70, 360);
    this.root.add(abyss);

    const minX = ARENA_BOUNDS.minX - 18;
    const maxX = ARENA_BOUNDS.maxX + 18;
    const minZ = ARENA_BOUNDS.minY - 18;
    const maxZ = ARENA_BOUNDS.maxY + 18;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const w = maxX - minX;
    const d = maxZ - minZ;

    const platform = new THREE.Mesh(new THREE.BoxGeometry(w + 36, 18, d + 36), wallMat);
    platform.position.set(cx, -10, cz);
    platform.receiveShadow = true;
    platform.castShadow = true;
    this.root.add(platform);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.05, cz);
    floor.receiveShadow = true;
    this.root.add(floor);

    const wallH = sanctuary ? 38 : 44;
    const walls: [number, number, number, number][] = [
      [cx, minZ, w + 20, 16],
      [cx, maxZ, w + 20, 16],
      [minX, cz, 16, d + 20],
      [maxX, cz, 16, d + 20],
    ];
    for (const [x, z, ww, dd] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, dd), wallMat);
      wall.position.set(x, wallH / 2, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.root.add(wall);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(ww + 1, 1.4, dd + 1), std({ color: look.accent, roughness: 0.45, metalness: 0.35, emissive: look.accent, emissiveIntensity: 0.35 }));
      trim.position.set(x, wallH + 0.6, z);
      this.root.add(trim);
    }

    for (const p of pillars) this.addPillar(p, biome, wallMat, accentMat);
    this.addRimProps(biome, look.accent, accentMat, wallMat);
    if (sanctuary) this.addSanctuary(wallMat, look.accent);

    const moteMap = moteSprite(look.mote);
    extras.push(moteMap);
    const count = 280;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = 80 + Math.random() * 1120;
      positions[i * 3 + 1] = 8 + Math.random() * 90;
      positions[i * 3 + 2] = 80 + Math.random() * 560;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({ map: moteMap, size: 7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }),
    );
    this.root.add(this.motes);

    for (let i = 0; i < 3; i++) {
      const shaft = new THREE.Mesh(
        new THREE.ConeGeometry(10, 90, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: look.accent, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false }),
      );
      shaft.position.set(320 + i * 320, 70, 180);
      this.root.add(shaft);
      this.shafts.push(shaft);
    }

    this.built = { maps, extras, lights: [] };
  }

  private addPillar(p: Pillar, biome: BiomeId, wallMat: THREE.Material, accentMat: THREE.Material): void {
    const h = Math.max(48, p.h);
    const mat =
      biome === "ossuary"
        ? std({ color: "#d8f4f2", roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.72, emissive: "#7ad7ff", emissiveIntensity: 0.25 })
        : wallMat;
    const col = new THREE.Mesh(GEO.cyl, mat);
    col.position.set(p.x, h / 2, p.y);
    col.scale.set(p.r, h, p.r);
    col.castShadow = true;
    col.receiveShadow = true;
    this.root.add(col);
    const cap = new THREE.Mesh(GEO.cyl, accentMat);
    cap.position.set(p.x, h + 2, p.y);
    cap.scale.set(p.r * 1.15, 4, p.r * 1.15);
    this.root.add(cap);
    const base = new THREE.Mesh(GEO.cyl, wallMat);
    base.position.set(p.x, 3, p.y);
    base.scale.set(p.r * 1.25, 6, p.r * 1.25);
    this.root.add(base);
  }

  private addRimProps(biome: BiomeId, accent: string, accentMat: THREE.Material, wallMat: THREE.Material): void {
    const spots = [
      [140, 70],
      [1140, 70],
      [140, 660],
      [1140, 660],
      [640, 60],
      [640, 670],
    ];
    for (const [x, z] of spots) {
      const brazier = new THREE.Group();
      brazier.position.set(x!, 0, z!);
      put(brazier, GEO.cyl, wallMat, 0, 10, 0, 6, 20, 6);
      put(brazier, GEO.cyl, accentMat, 0, 22, 0, 8, 4, 8, false);
      const flame = put(brazier, GEO.sphere, glow(accent, 2.4), 0, 28, 0, 5, 7, 5, false);
      flame.name = "flame";
      this.root.add(brazier);
      const light = new THREE.PointLight(accent, biome === "ossuary" ? 18 : 28, 260, 2);
      light.position.set(x!, 34, z!);
      light.castShadow = false;
      this.lights.add(light);
      this.flicker.push(light);
    }

    for (let i = 0; i < 5; i++) {
      const ob = new THREE.Mesh(GEO.box, wallMat);
      ob.position.set(180 + i * 230, 18, i % 2 === 0 ? 40 : 690);
      ob.scale.set(10, 36 + (i % 3) * 10, 10);
      ob.rotation.z = (i - 2) * 0.08;
      ob.castShadow = true;
      this.root.add(ob);
    }

    const chainMat = std({ color: "#6a6258", metalness: 0.8, roughness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const chain = new THREE.Mesh(GEO.torus, chainMat);
      chain.position.set(200 + i * 170, 48, 78);
      chain.scale.setScalar(6);
      chain.rotation.x = Math.PI / 2;
      this.root.add(chain);
    }
  }

  private addSanctuary(wallMat: THREE.Material, accent: string): void {
    const keeper = new THREE.Group();
    keeper.position.set(640, 0, 250);
    put(keeper, GEO.cyl, wallMat, 0, 10, 0, 28, 20, 28);
    put(keeper, GEO.capsule, std({ color: "#3a2428", roughness: 0.8 }), 0, 48, 0, 16, 30, 16);
    put(keeper, GEO.sphere, std({ color: "#e0c8b4" }), 0, 82, 1, 11, 11, 11);
    put(keeper, GEO.cone, std({ color: "#24161c" }), 0, 96, -1, 16, 22, 16);
    put(keeper, GEO.sphere, glow(accent, 2.4), 0, 54, 12, 6, 6, 6, false);
    keeper.scale.setScalar(1.45);
    this.root.add(keeper);

    const gate = new THREE.Group();
    gate.position.set(640, 0, 560);
    put(gate, GEO.box, wallMat, -34, 36, 0, 14, 72, 14);
    put(gate, GEO.box, wallMat, 34, 36, 0, 14, 72, 14);
    put(gate, GEO.box, wallMat, 0, 76, 0, 82, 14, 16);
    const portal = put(gate, GEO.circle, glow(accent, 2.2, 0.55), 0, 34, 3, 18, 26, 1, false);
    portal.rotation.x = 0;
    this.root.add(gate);

    const seatV = put(this.root, GEO.cyl, glow("#6cf0ff", 1.2, 0.55), 430, 1.2, 430, 18, 1.4, 18, false);
    const seatB = put(this.root, GEO.cyl, glow("#f0b35a", 1.2, 0.55), 850, 1.2, 430, 18, 1.4, 18, false);
    seatV.rotation.x = 0;
    seatB.rotation.x = 0;
  }

  tick(time: number): void {
    for (let i = 0; i < this.flicker.length; i++) {
      const l = this.flicker[i]!;
      l.intensity = 22 + Math.sin(time * 9 + i * 1.7) * 6 + Math.sin(time * 17 + i) * 2;
    }
    if (this.motes) {
      const pos = this.motes.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + 0.12;
        if (y > 100) y = 8;
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + Math.sin(time + i) * 0.04);
      }
      pos.needsUpdate = true;
    }
    for (const s of this.shafts) s.rotation.y = time * 0.05;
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
  }
}

export function sanctuaryPillars(): Pillar[] {
  return [
    { x: 300, y: 220, r: 18, h: 64 },
    { x: 980, y: 220, r: 18, h: 64 },
    { x: 320, y: 500, r: 16, h: 52 },
    { x: 960, y: 500, r: 16, h: 52 },
  ];
}

export function combatPillars(world: CombatWorld): Pillar[] {
  return world.pillars;
}
