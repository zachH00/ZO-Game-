import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { facingYaw } from "./coords";
import { expDamp, foePose } from "./motion";
import type { Enemy } from "../sim/types";

export interface FoeRig {
  root: THREE.Group;
  core: THREE.Object3D;
  extras: THREE.Object3D[];
  mark: THREE.Mesh;
  telegraph: THREE.Mesh;
  telegraphCone: THREE.Mesh;
  hp: THREE.Sprite;
  hpCanvas: HTMLCanvasElement;
  lastHp: number;
  lastFlash: boolean;
  hitFlash: number;
  flashMats: { mat: THREE.MeshStandardMaterial; emissive: THREE.Color; intensity: number }[];
  smooth: { bob: number; lean: number; shield: number; spin: number; hop: number; squat: number; lantern: number };
}

function bossBar(kind: Enemy["kind"]): boolean {
  return kind === "kilnHeart" || kind === "ossuaryHeart" || kind === "sovereign" || kind === "cinderWarden" || kind === "solis" || kind === "umbra";
}

function markRing(): THREE.Mesh {
  const m = new THREE.Mesh(GEO.torus, glow("#6cf0ff", 2.2, 0.9));
  m.rotation.x = Math.PI / 2;
  m.scale.setScalar(16);
  m.visible = false;
  return m;
}

function telegraphRing(): THREE.Mesh {
  const m = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: "#ff503c", transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.6;
  m.visible = false;
  return m;
}

function telegraphCone(): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(1, 18, -0.55, 1.1),
    new THREE.MeshBasicMaterial({ color: "#ff7a3c", transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.55;
  m.visible = false;
  return m;
}

function makeHpSprite(): { sprite: THREE.Sprite; canvas: HTMLCanvasElement } {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 20;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
  sprite.scale.set(24, 4.6, 1);
  sprite.center.set(0.5, 0.5);
  return { sprite, canvas };
}

function paintHp(canvas: HTMLCanvasElement, ratio: number, flash: boolean, enemy?: { burn: number; frost: number; marked: boolean; vulnerable: number }): void {
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, 96, 20);
  g.fillStyle = "rgba(8,6,10,0.94)";
  g.fillRect(3, 6, 90, 8);
  g.fillStyle = flash ? "#f0d48a" : ratio < 0.35 ? "#e24a3a" : "#d9783a";
  g.fillRect(4, 7, Math.max(0, 88 * ratio), 6);
  void enemy;
}

function eyes(root: THREE.Object3D, color: string, y: number, z: number, spread = 1.6): void {
  put(root, GEO.sphere, glow(color, 3.2), -spread, y, z, 0.85, 0.7, 0.55, false);
  put(root, GEO.sphere, glow(color, 3.2), spread, y, z, 0.85, 0.7, 0.55, false);
}

function detailMonster(root: THREE.Object3D, kind: Enemy["kind"]): void {
  const hide = std({ color: "#4a2418", roughness: 0.62, metalness: 0.18 });
  const bone = std({ color: "#d8c8a8", roughness: 0.45, metalness: 0.12 });
  const claw = std({ color: "#2a2018", roughness: 0.4, metalness: 0.35 });
  const jaw = (y: number, z: number, w = 4.2) => {
    put(root, GEO.box, hide, 0, y, z, w, 1.4, 2.6);
    put(root, GEO.cone, bone, -1.2, y - 0.6, z + 1.4, 0.35, 1.6, 0.35).rotation.x = Math.PI;
    put(root, GEO.cone, bone, 1.2, y - 0.6, z + 1.4, 0.35, 1.6, 0.35).rotation.x = Math.PI;
  };
  const horns = (y: number, spread = 3.4, h = 8) => {
    const l = put(root, GEO.cone, bone, -spread, y, -0.4, 1.1, h, 1.1);
    const r = put(root, GEO.cone, bone, spread, y, -0.4, 1.1, h, 1.1);
    l.rotation.z = 0.45;
    r.rotation.z = -0.45;
  };
  const claws = (y: number, z: number) => {
    for (const x of [-6.6, 6.6]) {
      put(root, GEO.cone, claw, x, y, z, 0.45, 3.4, 0.45).rotation.x = 1.1;
    }
  };
  if (kind === "ashWretch" || kind === "shieldedRusher") {
    horns(30, 3.2, 7.4);
    jaw(22.4, 4.6, 3.8);
    claws(8, 4.2);
    put(root, GEO.cone, hide, 0, 16, -5.4, 1.4, 10, 1.4).rotation.x = 1.2;
  } else if (kind === "kilnSpitter") {
    horns(33, 3.6, 6.2);
    jaw(25.4, 7.4, 4.4);
    put(root, GEO.cone, hide, 0, 18, -6, 1.6, 12, 1.6).rotation.x = 1.15;
    claws(9, 3.4);
  } else if (kind === "ironPhalanx") {
    horns(40, 3.8, 6);
    jaw(32.6, 5.2, 4);
    claws(10, 3);
  } else if (kind === "hexWeaver" || kind === "chainBinder" || kind === "riftStalker") {
    horns(kind === "chainBinder" ? 40 : 36, 2.8, 7);
    jaw(kind === "chainBinder" ? 34 : 27, 4.4, 3.4);
    claws(10, 3.6);
  } else if (kind === "cinderMortar" || kind === "mortarSplitter") {
    horns(24, 6, 5);
    jaw(14, 8, 6);
  } else if (kind === "cinderWarden" || kind === "sovereign" || kind === "solis" || kind === "umbra") {
    horns(kind === "sovereign" ? 58 : 46, 5.2, 10);
    jaw(kind === "sovereign" ? 48 : 40, 6.4, 5.4);
    claws(12, 5);
  } else if (kind === "kilnHeart" || kind === "ossuaryHeart") {
    horns(50, 8, 9);
    jaw(28, 10, 7);
  }
}

export function createFoe(kind: Enemy["kind"]): FoeRig {
  const root = new THREE.Group();
  const extras: THREE.Object3D[] = [];
  let core: THREE.Object3D = root;
  let barY = 34;

  if (kind === "ashWretch") {
    const hide = std({ color: "#8a4030", roughness: 0.68 });
    const cloth = std({ color: "#c45a3a", roughness: 0.7 });
    const ember = glow("#ff7a3c", 1.8);
    core = put(root, GEO.capsule, hide, 0, 14, 0, 5.6, 12.4, 4.8);
    put(root, GEO.box, cloth, 0, 16.4, 1.5, 8.4, 8.2, 4.6);
    put(root, GEO.sphere, hide, 0, 24.4, 0.6, 4.2, 4.4, 4.2);
    put(root, GEO.cone, hide, -3.2, 29.2, -0.6, 1.3, 7.2, 1.3);
    put(root, GEO.cone, hide, 3.2, 29.2, -0.6, 1.3, 7.2, 1.3);
    eyes(root, "#ffb070", 24.6, 4.1, 1.5);
    put(root, GEO.capsule, hide, -6.4, 13.2, 0.4, 2, 7.4, 2);
    put(root, GEO.capsule, hide, 6.4, 13.2, 0.4, 2, 7.4, 2);
    const dagger = put(root, GEO.cone, ember, 7.6, 10.2, 4.4, 1.05, 8.2, 1.05, false);
    dagger.rotation.x = Math.PI / 2;
    put(root, GEO.capsule, hide, -2.5, 6, 0.3, 2.1, 6.2, 2.1);
    put(root, GEO.capsule, hide, 2.5, 6, 0.3, 2.1, 6.2, 2.1);
    barY = 38;
  } else if (kind === "kilnSpitter") {
    const hide = std({ color: "#c87838", roughness: 0.52 });
    const ember = glow("#ffb15a", 2);
    core = put(root, GEO.capsule, hide, 0, 16, 0, 6.2, 13.4, 5.8);
    put(root, GEO.sphere, hide, 0, 27.4, 0.4, 5, 4.8, 5);
    put(root, GEO.cone, hide, -3.1, 32, -0.6, 1.25, 6.2, 1.25);
    put(root, GEO.cone, hide, 3.1, 32, -0.6, 1.25, 6.2, 1.25);
    eyes(root, "#ffe0a0", 27.6, 4.6, 1.7);
    const snout = put(root, GEO.cyl, ember, 0, 26.2, 6.8, 1.7, 8.4, 1.7, false);
    snout.rotation.x = Math.PI / 2;
    put(root, GEO.cyl, hide, 0, 14, -3, 1.4, 16, 1.4);
    put(root, GEO.octa, ember, 0, 23.4, -3.2, 2.4, 2.4, 2.4, false);
    barY = 42;
  } else if (kind === "shieldedRusher") {
    const iron = std({ color: "#8a93a0", roughness: 0.32, metalness: 0.78 });
    const plate = std({ color: "#c5ccd6", metalness: 0.84, roughness: 0.24 });
    core = put(root, GEO.box, iron, 0, 16.4, 0, 11.2, 16.4, 8.2);
    put(root, GEO.cyl8, iron, 0, 28, 0, 4.5, 6, 4.5);
    put(root, GEO.cone, iron, -3.1, 32.6, 0, 1.35, 5.6, 1.35);
    put(root, GEO.cone, iron, 3.1, 32.6, 0, 1.35, 5.6, 1.35);
    eyes(root, "#ffe7a3", 28.2, 4.2, 1.5);
    const shield = put(root, GEO.box, plate, 0, 16.4, 7.6, 13.4, 16.2, 1.8);
    shield.rotation.x = -0.22;
    put(root, GEO.box, std({ color: "#e8c27a", metalness: 0.8, roughness: 0.3 }), 0, 16.4, 8.6, 10, 1.2, 0.5);
    extras.push(shield);
    put(root, GEO.capsule, iron, -6.6, 8, 0, 2.7, 8.2, 2.7);
    put(root, GEO.capsule, iron, 6.6, 8, 0, 2.7, 8.2, 2.7);
    barY = 42;
  } else if (kind === "mortarSplitter") {
    const crystal = glow("#b48cff", 1.45, 0.88);
    crystal.transparent = true;
    const dark = std({ color: "#3a1858", roughness: 0.42, metalness: 0.32 });
    core = put(root, GEO.octa, crystal, 0, 18, 0, 9.2, 13, 9.2, false);
    put(root, GEO.icosa, dark, 0, 18, 0, 5.6, 5.6, 5.6);
    eyes(root, "#f0d8ff", 20.4, 6.2, 1.8);
    const shardA = put(root, GEO.octa, crystal, -8.4, 16, 2, 3.1, 8.4, 3.1, false);
    const shardB = put(root, GEO.octa, crystal, 8.4, 17, -1, 3.1, 9.2, 3.1, false);
    extras.push(shardA, shardB);
    const rune = put(root, GEO.torus, glow("#e0c0ff", 1.9), 0, 18, 0, 12.4, 12.4, 12.4, false);
    extras.push(rune);
    barY = 40;
  } else if (kind === "riftStalker") {
    const hide = std({ color: "#2a1848", roughness: 0.48, metalness: 0.3 });
    const rift = glow("#c9a0ff", 2.2);
    core = put(root, GEO.capsule, hide, 0, 18.4, 0, 3.8, 16.4, 3.2);
    put(root, GEO.octa, rift, 0, 31, 0, 4, 6.4, 4, false);
    eyes(root, "#e8c8ff", 30.2, 3.4, 1.3);
    const scytheL = put(root, GEO.crescent, rift, -7.4, 16.4, 2.2, 8, 8, 8, false);
    scytheL.rotation.z = 0.85;
    const scytheR = put(root, GEO.crescent, rift, 7.4, 16.4, 2.2, 8, 8, 8, false);
    scytheR.rotation.z = -0.85;
    extras.push(scytheL, scytheR);
    put(root, GEO.capsule, hide, -2.8, 7, 0, 1.7, 7.2, 1.7);
    put(root, GEO.capsule, hide, 2.8, 7, 0, 1.7, 7.2, 1.7);
    barY = 42;
  } else if (kind === "ironPhalanx") {
    const iron = std({ color: "#6d7380", metalness: 0.82, roughness: 0.28 });
    const plate = std({ color: "#d5dbe4", metalness: 0.88, roughness: 0.2 });
    const gold = std({ color: "#c9a15a", metalness: 0.8, roughness: 0.3 });
    core = put(root, GEO.box, iron, 0, 20, 0, 10, 22, 8);
    put(root, GEO.cyl8, iron, 0, 34, 0, 4.2, 8, 4.2);
    put(root, GEO.box, gold, 0, 38.5, 0, 9, 1.4, 9);
    eyes(root, "#ffe7a3", 34.4, 4.4, 1.6);
    const shield = put(root, GEO.box, plate, 0, 18, 9.2, 16, 26, 2.2);
    shield.rotation.x = -0.08;
    put(root, GEO.box, gold, 0, 18, 10.5, 11, 2, 0.6);
    extras.push(shield);
    put(root, GEO.capsule, iron, -6.2, 8, 0, 2.6, 10, 2.6);
    put(root, GEO.capsule, iron, 6.2, 8, 0, 2.6, 10, 2.6);
    const spear = put(root, GEO.cyl, gold, 8.4, 18, 2, 0.7, 28, 0.7);
    spear.rotation.z = 0.15;
    barY = 52;
  } else if (kind === "hexWeaver") {
    const robe = std({ color: "#2a1848", roughness: 0.5, metalness: 0.25 });
    const crystal = glow("#b48cff", 1.8, 0.9);
    core = put(root, GEO.cone, robe, 0, 18, 0, 11, 26, 11);
    put(root, GEO.sphere, robe, 0, 32, 0, 5.2, 5.4, 5.2);
    put(root, GEO.octa, crystal, 0, 34, 0, 3.2, 5.4, 3.2, false);
    eyes(root, "#f0d8ff", 28.4, 4.2, 1.5);
    const ring = put(root, GEO.torus, glow("#d7b8ff", 2), 0, 18, 0, 12, 12, 12, false);
    extras.push(ring);
    put(root, GEO.octa, crystal, -9, 20, 2, 2.2, 6, 2.2, false);
    put(root, GEO.octa, crystal, 9, 22, -1, 2.2, 7, 2.2, false);
    barY = 48;
  } else if (kind === "cinderMortar") {
    const bronze = std({ color: "#8a5a32", metalness: 0.7, roughness: 0.38 });
    const ember = glow("#ff7a3c", 2);
    core = put(root, GEO.cyl, bronze, 0, 8, 0, 12, 10, 12);
    put(root, GEO.cyl, bronze, 0, 16, 0, 9, 8, 9);
    const bowl = put(root, GEO.cyl, ember, 0, 22, 0, 7, 4, 7, false);
    extras.push(bowl);
    put(root, GEO.sphere, ember, 0, 26, 0, 3.4, 3.4, 3.4, false);
    put(root, GEO.box, bronze, -10, 6, 0, 4, 6, 8);
    put(root, GEO.box, bronze, 10, 6, 0, 4, 6, 8);
    barY = 40;
  } else if (kind === "chainBinder") {
    const shade = std({ color: "#1c1428", roughness: 0.55, metalness: 0.2 });
    const lantern = glow("#c9a0ff", 2.1);
    core = put(root, GEO.capsule, shade, 0, 22, 0, 4.2, 20, 3.6);
    put(root, GEO.sphere, shade, 0, 36, 0, 3.6, 4, 3.6);
    eyes(root, "#e8c8ff", 36.2, 3.4, 1.3);
    const lamp = put(root, GEO.octa, lantern, 8, 16, 4, 3.4, 5.2, 3.4, false);
    extras.push(lamp);
    const chain = put(root, GEO.torus, lantern, 4, 18, 6, 6, 6, 6, false);
    extras.push(chain);
    put(root, GEO.capsule, shade, -3, 8, 0, 1.6, 8, 1.6);
    put(root, GEO.capsule, shade, 3, 8, 0, 1.6, 8, 1.6);
    barY = 50;
  } else if (kind === "cinderWarden") {
    const slag = std({ color: "#3a2218", metalness: 0.55, roughness: 0.42 });
    const furnace = glow("#ff6a2a", 1.8);
    core = put(root, GEO.box, slag, 0, 24, 0, 16, 26, 12);
    put(root, GEO.sphere, furnace, 0, 26, 6.4, 4.2, 4.2, 2.2, false);
    put(root, GEO.box, slag, 0, 42, 0, 10, 8, 9);
    eyes(root, "#ffb070", 42.4, 5, 2);
    const halberd = put(root, GEO.cyl, std({ color: "#c9a15a", metalness: 0.8, roughness: 0.28 }), 12, 24, 2, 1, 36, 1);
    extras.push(halberd);
    put(root, GEO.cone, furnace, 12, 44, 2, 3, 8, 3, false);
    put(root, GEO.capsule, slag, -7, 8, 0, 3.4, 12, 3.4);
    put(root, GEO.capsule, slag, 7, 8, 0, 3.4, 12, 3.4);
    barY = 64;
  } else if (kind === "solis") {
    const gold = std({ color: "#e8c27a", metalness: 0.75, roughness: 0.28 });
    const crimson = glow("#ff5a3c", 1.7);
    core = put(root, GEO.capsule, gold, 0, 22, 0, 6, 18, 5);
    put(root, GEO.sphere, gold, 0, 36, 0, 5, 5.2, 5);
    eyes(root, "#fff1c8", 36.4, 4.6, 1.7);
    const blade = put(root, GEO.crescent, crimson, 8, 20, 3, 8, 8, 8, false);
    extras.push(blade);
    put(root, GEO.torus, crimson, 0, 24, 0, 12, 12, 12, false);
    barY = 54;
  } else if (kind === "umbra") {
    const violet = std({ color: "#2a2458", metalness: 0.45, roughness: 0.36 });
    const cyan = glow("#7ad7ff", 1.8);
    core = put(root, GEO.box, violet, 0, 22, 0, 12, 24, 9);
    put(root, GEO.cyl8, violet, 0, 38, 0, 4.4, 7, 4.4);
    eyes(root, "#d8f6ff", 38.2, 4.4, 1.6);
    const ward = put(root, GEO.box, cyan, 0, 20, 8, 14, 20, 1.6, false);
    extras.push(ward);
    put(root, GEO.torus, glow("#b48cff", 1.8), 0, 24, 0, 13, 13, 13, false);
    barY = 56;
  } else if (kind === "kilnHeart") {
    const rock = std({ color: "#1c1214", roughness: 0.7, metalness: 0.42 });
    const iron = std({ color: "#4a403c", roughness: 0.34, metalness: 0.86 });
    const magma = glow("#ff6a28", 1.15);
    put(root, GEO.cyl8, rock, 0, 8, 0, 16, 14, 16);
    put(root, GEO.cyl8, iron, 0, 16, 0, 13, 4, 13);
    core = put(root, GEO.sphereHi, magma, 0, 32, 0, 7.6, 8.4, 7.6, false);
    put(root, GEO.sphereHi, glow("#ffb15a", 0.75, 0.65), 0, 32, 0, 4.6, 5, 4.6, false);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = put(root, GEO.box, iron, Math.cos(a) * 12.5, 32, Math.sin(a) * 12.5, 2.1, 28, 2.4);
      rib.rotation.z = Math.cos(a) * 0.18;
      rib.rotation.x = -Math.sin(a) * 0.18;
      extras.push(rib);
      const tip = put(root, GEO.cone, rock, Math.cos(a) * 11.2, 48, Math.sin(a) * 11.2, 1.8, 8, 1.8);
      tip.rotation.z = Math.cos(a) * 0.35;
      tip.rotation.x = -Math.sin(a) * 0.35;
      put(root, GEO.icosa, rock, Math.cos(a) * 16.5, 18, Math.sin(a) * 16.5, 4.2, 5.2, 4.2);
      put(root, GEO.cone, rock, Math.cos(a) * 18.5, 14, Math.sin(a) * 18.5, 2.2, 10, 2.2);
      const spike = put(root, GEO.cone, iron, Math.cos(a) * 15.5, 40, Math.sin(a) * 15.5, 1.5, 12, 1.5);
      spike.rotation.z = Math.cos(a) * 0.9;
      spike.rotation.x = -Math.sin(a) * 0.9;
    }
    const crown = put(root, GEO.torus, iron, 0, 46, 0, 12.5, 12.5, 12.5, false);
    crown.rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const ring = put(root, GEO.torus, iron, 0, 30, 0, 17 + i * 3.2, 17 + i * 3.2, 17 + i * 3.2, false);
      ring.rotation.x = Math.PI / 2.15 + i * 0.28;
      const plate = put(root, GEO.box, glow("#ffb15a", 1.15), 17 + i * 3.2, 0, 0, 3.4, 1.3, 2.4, false);
      ring.add(plate);
      extras.push(ring);
    }
    for (let i = 0; i < 10; i++) {
      extras.push(put(root, GEO.sphere, glow("#ffb15a", 1.5, 0.82), 0, 30, 0, 1.05, 1.05, 1.05, false));
    }
    barY = 64;
  } else if (kind === "ossuaryHeart") {
    const bone = std({ color: "#d9efe8", roughness: 0.4, metalness: 0.18 });
    const glass = glow("#7ad7ff", 1.7, 0.78);
    glass.transparent = true;
    const dark = std({ color: "#163038", roughness: 0.5 });
    core = put(root, GEO.sphereHi, bone, 0, 34, 0, 11, 13, 10);
    put(root, GEO.box, bone, 0, 22, 1.4, 12, 10, 9);
    put(root, GEO.cyl8, dark, 0, 12, 0, 14, 8, 14);
    put(root, GEO.sphere, dark, -4.2, 35.4, 8.4, 2.4, 2.8, 1.6);
    put(root, GEO.sphere, dark, 4.2, 35.4, 8.4, 2.4, 2.8, 1.6);
    eyes(root, "#b8f0ff", 35.6, 9.4, 4.2);
    put(root, GEO.box, bone, 0, 25, 8.2, 7.4, 3.2, 3.2);
    put(root, GEO.cone, bone, 0, 48, 0, 4, 10, 4);
    for (let i = 0; i < 6; i++) extras.push(put(root, GEO.octa, glass, 0, 34, 0, 2.4, 10, 2.4, false));
    extras.push(put(root, GEO.torus, glass, 0, 46, 0, 16, 16, 16, false));
    extras.push(put(root, GEO.torus, glow("#e8fbff", 1.4, 0.7), 0, 20, 0, 18, 18, 18, false));
    barY = 64;
  } else {
    const royal = std({ color: "#4a3858", roughness: 0.42, metalness: 0.5 });
    const gold = std({ color: "#e8c27a", roughness: 0.26, metalness: 0.9 });
    const voidG = glow("#b48cff", 1.8, 0.74);
    core = put(root, GEO.capsule, royal, 0, 30, 0, 10.4, 24, 9.2);
    put(root, GEO.box, gold, 0, 32, 6.2, 13, 11, 2.2);
    put(root, GEO.sphere, glow("#e8c27a", 0.7), 0, 34, 6.6, 3.2, 3.2, 1.4, false);
    put(root, GEO.sphere, royal, 0, 50, 0, 7.2, 7.4, 7.2);
    put(root, GEO.box, gold, 0, 49.2, 6.2, 8.2, 1.3, 1);
    eyes(root, "#f0d090", 50.2, 6.6, 2.2);
    const crownL = put(root, GEO.cone, gold, -5.4, 61, 0, 3.1, 13, 3.1);
    const crownR = put(root, GEO.cone, gold, 5.4, 61, 0, 3.1, 13, 3.1);
    extras.push(crownL, crownR);
    extras.push(put(root, GEO.torus, voidG, 0, 28, 0, 21, 21, 21, false));
    put(root, GEO.box, gold, -12, 38, 0, 5.4, 9, 7.4);
    put(root, GEO.box, gold, 12, 38, 0, 5.4, 9, 7.4);
    put(root, GEO.capsule, royal, -6.2, 12, 0, 3.5, 11, 3.5);
    put(root, GEO.capsule, royal, 6.2, 12, 0, 3.5, 11, 3.5);
    put(root, GEO.box, gold, 0, 18, 5.4, 10, 1.4, 1.2);
    barY = 80;
  }

  detailMonster(root, kind);

  const mark = markRing();
  const telegraph = telegraphRing();
  const cone = telegraphCone();
  const { sprite, canvas } = makeHpSprite();
  sprite.position.y = barY;
  const boss = bossBar(kind);
  sprite.visible = false;
  sprite.position.y = Math.max(28, barY - 4);
  root.add(mark, telegraph, cone, sprite);
  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.35 }), 0, 0.35, 0, 14, 8, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  const scale = kind === "sovereign" || kind === "cinderWarden" ? 2.25 : kind === "solis" || kind === "umbra" ? 2.45 : boss ? 2.05 : kind === "ironPhalanx" || kind === "chainBinder" ? 2.2 : 2.08;
  root.scale.setScalar(scale);
  root.userData.baseScale = scale;
  paintHp(canvas, 1, false);

  const flashMats: { mat: THREE.MeshStandardMaterial; emissive: THREE.Color; intensity: number }[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat && mat.isMeshStandardMaterial) flashMats.push({ mat, emissive: mat.emissive.clone(), intensity: mat.emissiveIntensity });
  });

  return {
    root,
    core,
    extras,
    mark,
    telegraph,
    telegraphCone: cone,
    hp: sprite,
    hpCanvas: canvas,
    lastHp: 1,
    lastFlash: false,
    hitFlash: 0,
    flashMats,
    smooth: { bob: 0, lean: 0, shield: 9, spin: 0, hop: 0, squat: 0, lantern: 0 },
  };
}

export function updateFoe(rig: FoeRig, e: Enemy, time: number, split: boolean, dt = 1 / 60): void {
  rig.root.position.set(e.x, 0, e.y);
  rig.root.rotation.y = facingYaw(e.facing);
  const ratio = Math.max(0, e.hp / e.maxHp);
  if (ratio < rig.lastHp - 0.004) rig.hitFlash = 0.16;
  if (rig.hitFlash > 0) rig.hitFlash -= 0.016;
  const flashOn = rig.hitFlash > 0 || e.stunned > 0;
  for (const slot of rig.flashMats) {
    if (flashOn) {
      slot.mat.emissive.set("#fff4d0");
      slot.mat.emissiveIntensity = Math.max(slot.intensity, 1.6);
    } else {
      slot.mat.emissive.copy(slot.emissive);
      slot.mat.emissiveIntensity = slot.intensity;
    }
  }
  const stagger = rig.hitFlash > 0 ? 1.06 : 1;
  rig.root.scale.setScalar(((rig.root.userData.baseScale as number) ?? 2.05) * stagger);
  const pose = foePose(e.kind, time, e.telegraph, e.phase, e.id);
  const smooth = rig.smooth;
  smooth.bob = expDamp(smooth.bob, pose.bob, 8, dt);
  smooth.lean = expDamp(smooth.lean, pose.lean, 8, dt);
  smooth.shield = expDamp(smooth.shield, pose.shield, 9, dt);
  smooth.spin = expDamp(smooth.spin, pose.spin, 6, dt);
  smooth.hop = expDamp(smooth.hop, pose.hop, 12, dt);
  smooth.squat = expDamp(smooth.squat, pose.squat, 10, dt);
  smooth.lantern = expDamp(smooth.lantern, pose.lantern, 9, dt);
  rig.root.position.y = smooth.bob + smooth.hop - smooth.squat * 1.6 + (rig.hitFlash > 0 ? 1.1 : 0);
  rig.root.rotation.x = smooth.lean * 0.35;
  rig.mark.visible = e.marked;
  rig.mark.rotation.z = time * 2;
  rig.mark.position.y = e.kind === "sovereign" || e.kind === "kilnHeart" || e.kind === "ossuaryHeart" || e.kind === "cinderWarden" || e.kind === "solis" || e.kind === "umbra" ? 8 : 4;
  rig.telegraph.visible = e.telegraph > 0;
  rig.telegraphCone.visible = e.telegraph > 0;
  const tScale = e.radius + 18 + (e.telegraph > 0 ? (1 - Math.min(1, e.telegraph)) * 10 : 0);
  rig.telegraph.scale.setScalar(tScale);
  rig.telegraphCone.scale.set(tScale * 1.6, tScale * 2.2, 1);
  rig.telegraphCone.rotation.z = -e.facing;

  const flash = e.stunned > 0 || rig.hitFlash > 0;
  const statusKey = `${e.burn}|${e.frost}|${e.marked}|${e.vulnerable}`;
  const showHp = !bossBar(e.kind) && (ratio < 0.995 || flash);
  rig.hp.visible = showHp;
  if (showHp && (Math.abs(ratio - rig.lastHp) > 0.01 || flash !== rig.lastFlash || rig.root.userData.statusKey !== statusKey)) {
    paintHp(rig.hpCanvas, ratio, flash, e);
    rig.root.userData.statusKey = statusKey;
    const mat = rig.hp.material as THREE.SpriteMaterial;
    mat.map!.needsUpdate = true;
    rig.lastFlash = flash;
  }
  rig.lastHp = ratio;

  if (e.kind === "kilnHeart") {
    rig.extras.forEach((r, i) => {
      if (i < 8) return;
      if (i < 11) {
        r.rotation.z = time * (0.55 + (i - 8) * 0.22);
        r.rotation.y = time * (0.35 + (i - 8) * 0.18);
      } else {
        const a = time * 1.4 + (i - 11) * 0.7;
        r.position.set(Math.cos(a) * 9, 34 + Math.sin(time * 3 + i) * 10, Math.sin(a) * 9);
      }
    });
    if (rig.core) rig.core.scale.setScalar(8.4 + Math.sin(time * 3.2) * 0.45);
  } else if (e.kind === "ossuaryHeart") {
    rig.root.position.y = 6 + Math.sin(time * 2.2) * 2.4;
    rig.extras.forEach((s, i) => {
      if (i < 6) {
        const a = time * 0.8 + (i / 6) * Math.PI * 2;
        s.position.set(Math.cos(a) * 18, 34 + Math.sin(time * 2 + i) * 3, Math.sin(a) * 18);
      } else s.rotation.z = time * (0.6 + i * 0.1);
    });
  } else if (e.kind === "sovereign") {
    const open = split || e.phase >= 2 ? 12 : 4.4;
    if (rig.extras[0]) rig.extras[0].position.x = -open;
    if (rig.extras[1]) rig.extras[1].position.x = open;
    if (rig.extras[2]) rig.extras[2].rotation.z = time * 0.8;
  } else if (e.kind === "mortarSplitter") {
    rig.root.position.y = 4 + Math.sin(time * 2.6 + e.id) * 1.6;
    if (rig.extras[2]) rig.extras[2].rotation.z = time * 1.4;
  } else if (e.kind === "riftStalker") {
    if (rig.extras[0]) rig.extras[0].rotation.y = time * 1.6;
    if (rig.extras[1]) rig.extras[1].rotation.y = -time * 1.6;
  } else if (e.kind === "shieldedRusher" && rig.extras[0]) {
    rig.extras[0].position.z = 7.6 + Math.sin(time * 6) * 0.25;
  } else if (e.kind === "ironPhalanx" && rig.extras[0]) {
    rig.extras[0].visible = e.shielded;
    rig.extras[0].position.z = smooth.shield;
    rig.extras[0].position.y = 18 - smooth.squat * 5;
  } else if (e.kind === "hexWeaver") {
    rig.root.position.y = smooth.bob;
    if (rig.extras[0]) rig.extras[0].rotation.z = smooth.spin;
  } else if (e.kind === "cinderMortar" && rig.extras[0]) {
    rig.extras[0].position.y = 22 + Math.sin(time * 6) * 0.2 - smooth.squat * 3 + smooth.hop;
  } else if (e.kind === "chainBinder") {
    rig.root.position.y = smooth.bob;
    if (rig.extras[0]) {
      rig.extras[0].position.z = 4 + smooth.lantern * 0.85;
      rig.extras[0].rotation.x = smooth.lean * 0.8;
    }
    if (rig.extras[1]) rig.extras[1].rotation.y = time * 1.4;
  } else if (e.kind === "cinderWarden" && rig.core) {
    rig.core.scale.setScalar(e.shielded ? 1 : 1.08);
  } else if (e.kind === "solis" && rig.extras[0]) {
    rig.extras[0].rotation.z = time * 2.4;
  }
}
