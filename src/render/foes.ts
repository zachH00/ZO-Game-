import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { contactShadowTexture } from "./textures";
import { facingYaw } from "./coords";
import { dampAngle, expDamp, foePose } from "./motion";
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
  flashBound: boolean;
  smooth: { bob: number; lean: number; shield: number; spin: number; hop: number; squat: number; lantern: number; yaw: number; yawReady: boolean };
}

function collectFlashMats(root: THREE.Object3D): { mat: THREE.MeshStandardMaterial; emissive: THREE.Color; intensity: number }[] {
  const flashMats: { mat: THREE.MeshStandardMaterial; emissive: THREE.Color; intensity: number }[] = [];
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat && mat.isMeshStandardMaterial && !seen.has(mat)) {
      seen.add(mat);
      flashMats.push({ mat, emissive: mat.emissive.clone(), intensity: mat.emissiveIntensity });
    }
  });
  return flashMats;
}

export const HIT_FLASH = 0.08;
const HIT_TINT = new THREE.Color("#ffd2c4");

const SHADOW_MAT = new THREE.MeshBasicMaterial({
  map: typeof document !== "undefined" ? contactShadowTexture() : null,
  color: "#000000",
  transparent: true,
  opacity: 0.74,
  depthWrite: false,
});
SHADOW_MAT.userData.shared = true;
const TELEGRAPH_MAT = new THREE.MeshBasicMaterial({ color: "#ff503c", transparent: true, opacity: 0.9, side: THREE.DoubleSide });
TELEGRAPH_MAT.userData.shared = true;
const CONE_MAT = new THREE.MeshBasicMaterial({ color: "#ff7a3c", transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false });
CONE_MAT.userData.shared = true;
const CONE_GEO = new THREE.CircleGeometry(1, 16, -0.55, 1.1);
CONE_GEO.userData.shared = true;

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
  const m = new THREE.Mesh(GEO.ring, TELEGRAPH_MAT);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.6;
  m.visible = false;
  return m;
}

function telegraphCone(): THREE.Mesh {
  const m = new THREE.Mesh(CONE_GEO, CONE_MAT);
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
  const mat = glow(color, 2.15);
  put(root, GEO.sphere, mat, -spread, y, z, 0.72, 0.58, 0.42, false);
  put(root, GEO.sphere, mat, spread, y, z, 0.72, 0.58, 0.42, false);
}

function teeth(root: THREE.Object3D, mat: THREE.Material, y: number, z: number, count = 3): void {
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 1.15;
    const tooth = put(root, GEO.cone, mat, x, y, z, 0.38, 1.35, 0.32, false);
    tooth.rotation.x = Math.PI;
  }
}

function hide(color: string, rough = 0.62): THREE.MeshStandardMaterial {
  return std({ color, roughness: rough, metalness: 0.12, emissive: color, emissiveIntensity: 0.1 });
}

function plate(color: string): THREE.MeshStandardMaterial {
  return std({ color, roughness: 0.28, metalness: 0.82, emissive: color, emissiveIntensity: 0.08 });
}

export function createFoe(kind: Enemy["kind"]): FoeRig {
  const root = new THREE.Group();
  const extras: THREE.Object3D[] = [];
  let core: THREE.Object3D = root;
  let barY = 34;

  if (kind === "ashWretch") {
    const body = hide("#c44a32", 0.66);
    const cloth = hide("#e07048", 0.7);
    const ember = glow("#ff7a3c", 1.9);
    const bone = hide("#e8d2b0", 0.45);
    core = put(root, GEO.capsule, body, 0, 12.4, 1.1, 4.4, 9.4, 3.6);
    put(root, GEO.sphere, cloth, 0.2, 16.2, 2.4, 4.6, 3.4, 3.1);
    put(root, GEO.sphereHi, body, 0.6, 23.6, 2.4, 4.1, 3.7, 4.2);
    put(root, GEO.box, hide("#2a100c", 0.5), 0.6, 22.4, 5.6, 3.4, 1.5, 1.6);
    teeth(root, bone, 21.5, 6.3, 4);
    const hornL = put(root, GEO.cone, bone, -2.8, 28.6, 0.4, 0.95, 8.4, 0.95);
    hornL.rotation.z = 0.55;
    hornL.rotation.x = -0.35;
    const hornR = put(root, GEO.cone, bone, 3.8, 28.4, 0.4, 0.95, 8.1, 0.95);
    hornR.rotation.z = -0.62;
    hornR.rotation.x = -0.35;
    eyes(root, "#ffd0a0", 24.2, 5.8, 1.45);
    put(root, GEO.capsule, body, -5.6, 12.8, 2.2, 1.55, 6.2, 1.55).rotation.z = 0.55;
    put(root, GEO.capsule, body, 6.1, 12.4, 2.4, 1.55, 6.4, 1.55).rotation.z = -0.5;
    const dagger = put(root, GEO.cone, ember, 8.4, 9.2, 6.1, 0.85, 9.6, 0.85, false);
    dagger.rotation.x = Math.PI / 2;
    extras.push(dagger);
    put(root, GEO.capsule, body, -2.2, 5.4, 0.8, 1.7, 5.4, 1.7);
    put(root, GEO.capsule, body, 2.5, 5.4, 0.6, 1.7, 5.4, 1.7);
    put(root, GEO.cone, body, 0, 13.6, -5.2, 1.15, 8.6, 1.15).rotation.x = 1.25;
    barY = 40;
  } else if (kind === "kilnSpitter") {
    const body = hide("#e09040", 0.5);
    const ember = glow("#ffb15a", 2.1);
    core = put(root, GEO.cyl, body, 0, 12.6, 0.4, 6.2, 11.4, 5.4);
    put(root, GEO.sphere, body, 0, 18.6, 1.2, 6.4, 4.2, 5.2);
    put(root, GEO.sphereHi, body, 0.3, 25.4, 2.2, 4.6, 4.1, 4.8);
    const hornL = put(root, GEO.cone, hide("#6a3018", 0.45), -3.4, 30.2, 0.2, 1.05, 6.6, 1.05);
    hornL.rotation.z = 0.48;
    hornL.rotation.x = -0.4;
    const hornR = put(root, GEO.cone, hide("#6a3018", 0.45), 3.6, 30.1, 0.2, 1.05, 6.4, 1.05);
    hornR.rotation.z = -0.52;
    hornR.rotation.x = -0.4;
    eyes(root, "#ffe8b0", 25.8, 6.1, 1.65);
    put(root, GEO.box, hide("#3a180c", 0.5), 0.2, 23.6, 6.2, 3.6, 1.7, 2.2);
    teeth(root, hide("#f0d8b0", 0.4), 22.7, 7.1, 4);
    const snout = put(root, GEO.cyl, ember, 0.2, 24.4, 9.4, 1.55, 8.6, 1.55, false);
    snout.rotation.x = Math.PI / 2;
    extras.push(snout);
    put(root, GEO.sphere, ember, 0.2, 24.4, 14.1, 1.25, 1.25, 1.25, false);
    put(root, GEO.capsule, body, -5.1, 7.6, 0.6, 1.9, 6.2, 1.9);
    put(root, GEO.capsule, body, 5.2, 7.6, 0.6, 1.9, 6.2, 1.9);
    barY = 44;
  } else if (kind === "shieldedRusher") {
    const iron = plate("#9aa6b4");
    const rim = plate("#d5dee8");
    core = put(root, GEO.capsule, iron, 0, 15.2, 0.4, 5.1, 11.6, 4.4);
    put(root, GEO.sphere, iron, 0.2, 26.8, 0.8, 4.2, 4.3, 4.2);
    put(root, GEO.box, plate("#2a3038"), 0.2, 26.6, 4.3, 4.4, 0.7, 0.7);
    put(root, GEO.cone, rim, -2.6, 30.6, -0.4, 0.85, 4.6, 0.85).rotation.z = 0.4;
    put(root, GEO.cone, rim, 2.8, 30.5, -0.4, 0.85, 4.4, 0.85).rotation.z = -0.42;
    eyes(root, "#ffe7a3", 26.9, 4.4, 1.35);
    const shield = put(root, GEO.sphere, rim, 0, 16.2, 7.8, 8.4, 9.2, 1.6);
    put(root, GEO.sphere, glow("#e8c27a", 1.1), 0, 16.2, 8.8, 2.1, 2.1, 0.5, false);
    extras.push(shield);
    put(root, GEO.capsule, iron, -6.2, 7.6, 0, 2.4, 7.6, 2.4);
    put(root, GEO.capsule, iron, 6.2, 7.6, 0, 2.4, 7.6, 2.4);
    barY = 42;
  } else if (kind === "mortarSplitter") {
    const crystal = glow("#c9a0ff", 1.55, 0.9);
    crystal.transparent = true;
    const dark = hide("#3a1858", 0.42);
    core = put(root, GEO.octa, crystal, 0, 18, 0, 8.4, 12.4, 8.4, false);
    put(root, GEO.icosa, dark, 0, 18, 0, 5.2, 5.2, 5.2);
    eyes(root, "#f0d8ff", 20.6, 6.4, 1.8);
    teeth(root, glow("#f0d8ff", 1.4), 18.4, 7.2, 3);
    extras.push(put(root, GEO.octa, crystal, -8.8, 15.4, 2.2, 2.8, 8.8, 2.8, false));
    extras.push(put(root, GEO.octa, crystal, 8.8, 16.6, -1.2, 2.8, 9.4, 2.8, false));
    extras.push(put(root, GEO.torus, glow("#e0c0ff", 1.9), 0, 18, 0, 12.8, 12.8, 12.8, false));
    barY = 42;
  } else if (kind === "riftStalker") {
    const body = hide("#2c1850", 0.46);
    const rift = glow("#d0a8ff", 2.3);
    core = put(root, GEO.capsule, body, 0, 20, 0, 3.2, 18.4, 2.8);
    put(root, GEO.octa, rift, 0, 33.4, 0, 3.6, 6.8, 3.6, false);
    put(root, GEO.cone, rift, -2.4, 36.6, -0.4, 0.7, 5.2, 0.7, false).rotation.z = 0.45;
    put(root, GEO.cone, rift, 2.4, 36.6, -0.4, 0.7, 5.2, 0.7, false).rotation.z = -0.45;
    eyes(root, "#f0d8ff", 32.4, 3.2, 1.2);
    const scytheL = put(root, GEO.crescent, rift, -8.2, 17.2, 2.4, 9.2, 9.2, 9.2, false);
    scytheL.rotation.z = 0.9;
    const scytheR = put(root, GEO.crescent, rift, 8.2, 17.2, 2.4, 9.2, 9.2, 9.2, false);
    scytheR.rotation.z = -0.9;
    extras.push(scytheL, scytheR);
    put(root, GEO.capsule, body, -2.4, 7.2, 0, 1.5, 7.4, 1.5);
    put(root, GEO.capsule, body, 2.4, 7.2, 0, 1.5, 7.4, 1.5);
    barY = 46;
  } else if (kind === "ironPhalanx") {
    const iron = plate("#4e5866");
    const steel = plate("#d5dee8");
    const gold = plate("#d4ae62");
    core = put(root, GEO.capsule, iron, 0, 20.4, 0, 5.2, 18.4, 4.6);
    put(root, GEO.sphere, iron, 0, 34.6, 0, 4.3, 5.2, 4.3);
    put(root, GEO.box, gold, 0, 39.4, 0, 8.4, 1.2, 8.4);
    put(root, GEO.cone, gold, 0, 43.2, 0, 1.4, 5.4, 1.4);
    put(root, GEO.box, plate("#1c2228"), 0, 34.5, 4.1, 4.6, 0.7, 0.55);
    eyes(root, "#ffe7a3", 34.8, 4.2, 1.55);
    const shield = put(root, GEO.box, steel, 0, 18.5, 9.4, 15.2, 27, 1.8);
    shield.rotation.x = -0.06;
    extras.push(shield);
    put(root, GEO.capsule, iron, -6.1, 8.2, 0, 2.5, 10.2, 2.5);
    put(root, GEO.capsule, iron, 6.1, 8.2, 0, 2.5, 10.2, 2.5);
    const spear = put(root, GEO.cyl, gold, 8.8, 20, 2.2, 0.55, 32, 0.55);
    spear.rotation.z = 0.12;
    extras.push(spear);
    barY = 56;
  } else if (kind === "hexWeaver") {
    const robe = hide("#3a2060", 0.5);
    const crystal = glow("#c9a0ff", 1.9, 0.9);
    core = put(root, GEO.cone, robe, 0, 16.5, 0, 12.4, 28, 12.4);
    put(root, GEO.sphere, robe, 0, 32.4, 0, 5.1, 5.3, 5.1);
    put(root, GEO.octa, crystal, 0, 36.6, 0, 2.8, 5.6, 2.8, false);
    put(root, GEO.cone, robe, -3.2, 36.4, -0.6, 1.1, 5.4, 1.1).rotation.z = 0.5;
    put(root, GEO.cone, robe, 3.2, 36.4, -0.6, 1.1, 5.4, 1.1).rotation.z = -0.5;
    eyes(root, "#f4e0ff", 32.6, 4.4, 1.5);
    extras.push(put(root, GEO.torus, glow("#d7b8ff", 2.1), 0, 20, 0, 13.4, 13.4, 13.4, false));
    extras.push(put(root, GEO.octa, crystal, -10, 21, 2, 2.1, 6.2, 2.1, false));
    extras.push(put(root, GEO.octa, crystal, 10, 23, -1, 2.1, 7.2, 2.1, false));
    barY = 52;
  } else if (kind === "cinderMortar") {
    const bronze = plate("#a06838");
    const ember = glow("#ff7a3c", 2.1);
    core = put(root, GEO.cyl, bronze, 0, 7.4, 0, 13.2, 9.2, 13.2);
    put(root, GEO.cyl, bronze, 0, 15.2, 0, 10.2, 7.4, 10.2);
    const bowl = put(root, GEO.cyl, ember, 0, 21.4, 0, 7.6, 3.6, 7.6, false);
    extras.push(bowl);
    put(root, GEO.sphere, ember, 0, 25.2, 0, 3.6, 3.2, 3.6, false);
    eyes(root, "#ffd0a0", 16.4, 10.4, 3.4);
    put(root, GEO.cone, bronze, -6.4, 20.6, -1.2, 1.1, 5.2, 1.1).rotation.z = 0.5;
    put(root, GEO.cone, bronze, 6.4, 20.6, -1.2, 1.1, 5.2, 1.1).rotation.z = -0.5;
    put(root, GEO.sphere, bronze, -11, 6.2, 0, 3.4, 3.2, 4.2);
    put(root, GEO.sphere, bronze, 11, 6.2, 0, 3.4, 3.2, 4.2);
    barY = 40;
  } else if (kind === "chainBinder") {
    const shade = hide("#241830", 0.52);
    const lantern = glow("#d0a8ff", 2.2);
    core = put(root, GEO.capsule, shade, 0, 23, 0, 3.8, 22, 3.2);
    put(root, GEO.sphere, shade, 0, 37.4, 0, 3.5, 4.1, 3.5);
    put(root, GEO.cone, shade, 0, 42.4, -0.4, 2.4, 6.2, 2.4);
    eyes(root, "#f0d8ff", 37.6, 3.3, 1.25);
    const lamp = put(root, GEO.octa, lantern, 8.4, 16.5, 4.2, 3.6, 5.6, 3.6, false);
    extras.push(lamp);
    extras.push(put(root, GEO.torus, lantern, 4.2, 18.4, 6.2, 6.4, 6.4, 6.4, false));
    put(root, GEO.capsule, shade, -2.8, 8, 0, 1.5, 8.2, 1.5);
    put(root, GEO.capsule, shade, 2.8, 8, 0, 1.5, 8.2, 1.5);
    barY = 54;
  } else if (kind === "cinderWarden") {
    const slag = plate("#4a2a1c");
    const furnace = glow("#ff6a2a", 2);
    core = put(root, GEO.capsule, slag, 0, 24, 0, 8.4, 22, 7.2);
    const heart = put(root, GEO.sphere, furnace, 0, 26.5, 7.2, 4.6, 4.6, 2.4, false);
    extras.push(heart);
    put(root, GEO.sphere, slag, 0, 42.4, 0, 5.4, 5.2, 5.2);
    eyes(root, "#ffd0a0", 42.6, 5.1, 2);
    const halberd = put(root, GEO.cyl, plate("#d4ae62"), 13, 24, 2, 0.9, 38, 0.9);
    extras.push(halberd);
    put(root, GEO.cone, furnace, 13, 45, 2, 2.8, 8.4, 2.8, false);
    put(root, GEO.capsule, slag, -7.2, 8.4, 0, 3.3, 12.4, 3.3);
    put(root, GEO.capsule, slag, 7.2, 8.4, 0, 3.3, 12.4, 3.3);
    barY = 66;
  } else if (kind === "solis") {
    const gold = plate("#f0c56a");
    const crimson = glow("#ff5a3c", 1.95);
    core = put(root, GEO.capsule, gold, 0, 16.5, 0, 6.2, 14.2, 5.2);
    put(root, GEO.sphereHi, gold, 0, 28.4, 0, 5.4, 5.6, 5.4);
    put(root, GEO.torus, crimson, 0, 28.6, 0, 10.2, 10.2, 10.2, false);
    put(root, GEO.torus, glow("#ffe08a", 1.7), 0, 18, 0, 13.4, 13.4, 13.4, false);
    eyes(root, "#fff4d0", 28.7, 5, 1.8);
    const blade = put(root, GEO.crescent, crimson, 10.2, 16.4, 3.4, 11, 11, 11, false);
    extras.push(blade);
    put(root, GEO.capsule, gold, -3.4, 6.2, 0, 2.2, 7.2, 2.2);
    put(root, GEO.capsule, gold, 3.4, 6.2, 0, 2.2, 7.2, 2.2);
    barY = 46;
  } else if (kind === "umbra") {
    const violet = hide("#1c1848", 0.38);
    const cyan = glow("#7ad7ff", 2.05);
    core = put(root, GEO.capsule, violet, 0, 16.8, 0, 6.4, 16.2, 5.4);
    put(root, GEO.sphere, violet, 0, 29.2, 0, 4.8, 5.4, 4.8);
    put(root, GEO.cone, violet, 0, 35.2, -0.6, 3.6, 8.2, 3.6);
    eyes(root, "#d8f6ff", 29.4, 4.5, 1.65);
    const ward = put(root, GEO.sphere, cyan, 0, 16.2, 8.6, 8.6, 10.4, 1.5, false);
    extras.push(ward);
    put(root, GEO.torus, glow("#b48cff", 2.1), 0, 14, 0, 16.4, 16.4, 16.4, false);
    put(root, GEO.cone, cyan, -11, 18, 0, 2.2, 10, 2.2, false).rotation.z = 0.8;
    put(root, GEO.cone, cyan, 11, 18, 0, 2.2, 10, 2.2, false).rotation.z = -0.8;
    put(root, GEO.capsule, violet, -3.6, 6.2, 0, 2.3, 7.4, 2.3);
    put(root, GEO.capsule, violet, 3.6, 6.2, 0, 2.3, 7.4, 2.3);
    barY = 48;
  } else if (kind === "kilnHeart") {
    const rock = hide("#241410", 0.7);
    const iron = plate("#6a5348");
    const magma = glow("#ff6a28", 1.85);
    put(root, GEO.cyl, rock, 0, 4.6, 0, 22, 7.4, 22);
    put(root, GEO.cyl, iron, 0, 9.6, 0, 17.4, 3.2, 17.4);
    core = put(root, GEO.sphereHi, magma, 0, 18.5, 1.2, 13.6, 12.4, 13.6, false);
    put(root, GEO.sphereHi, glow("#ffe0a0", 1.9, 0.82), 0, 18.5, 1.2, 6.8, 6.4, 6.8, false);
    put(root, GEO.sphere, glow("#ff8a3c", 2.3, 0.7), 0, 18.2, 1.2, 16.8, 3.4, 16.8, false);
    const ventL = put(root, GEO.cone, magma, -20.5, 14.5, 1, 3.4, 13, 3.4, false);
    ventL.rotation.z = 0.85;
    const ventR = put(root, GEO.cone, magma, 20.5, 14.5, 1, 3.4, 13, 3.4, false);
    ventR.rotation.z = -0.85;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rib = put(root, GEO.capsule, iron, Math.cos(a) * 14.2, 17.5, Math.sin(a) * 14.2, 1.15, 13, 1.15);
      rib.rotation.z = Math.cos(a) * 0.28;
      rib.rotation.x = -Math.sin(a) * 0.28;
      extras.push(rib);
      put(root, GEO.cone, rock, Math.cos(a) * 19.2, 8.4, Math.sin(a) * 19.2, 2.4, 7.4, 2.4);
    }
    const crown = put(root, GEO.torus, glow("#ffb15a", 1.55), 0, 29.5, 0, 11.2, 11.2, 11.2, false);
    crown.rotation.x = Math.PI / 2;
    extras.push(crown);
    for (let i = 0; i < 2; i++) {
      const ring = put(root, GEO.torus, iron, 0, 12.5, 0, 16.5 + i * 3.6, 16.5 + i * 3.6, 16.5 + i * 3.6, false);
      ring.rotation.x = Math.PI / 2;
      extras.push(ring);
    }
    for (let i = 0; i < 6; i++) extras.push(put(root, GEO.sphere, glow("#ffb15a", 1.9, 0.88), 0, 22, 0, 1.3, 1.3, 1.3, false));
    barY = 48;
  } else if (kind === "ossuaryHeart") {
    const bone = hide("#4a3a28", 0.55);
    const glass = glow("#3ec8ff", 2.4, 0.92);
    glass.transparent = true;
    const dark = hide("#0c1820", 0.48);
    put(root, GEO.cyl, dark, 0, 4.2, 0, 18.5, 5.4, 18.5);
    put(root, GEO.torus, glass, 0, 8.2, 0, 16.8, 16.8, 16.8, false).rotation.x = Math.PI / 2;
    core = put(root, GEO.sphereHi, bone, 0, 16.5, 1.4, 16.2, 12.4, 14.2);
    put(root, GEO.sphere, bone, 0, 9.6, 4.2, 11.2, 5.6, 8.6);
    put(root, GEO.sphere, dark, -5.6, 17.2, 12.2, 3.6, 3.8, 1.8);
    put(root, GEO.sphere, dark, 5.6, 17.2, 12.2, 3.6, 3.8, 1.8);
    eyes(root, "#9af7ff", 17.4, 13.2, 5.6);
    put(root, GEO.box, dark, 0, 10.4, 12.4, 9.2, 3.2, 3.4);
    const hornL = put(root, GEO.cone, glass, -14.5, 20, -0.4, 2.8, 13, 2.8, false);
    hornL.rotation.z = 0.7;
    const hornR = put(root, GEO.cone, glass, 14.5, 20, -0.4, 2.8, 13, 2.8, false);
    hornR.rotation.z = -0.7;
    for (let i = 0; i < 5; i++) extras.push(put(root, GEO.octa, glass, 0, 16, 0, 2.4, 10, 2.4, false));
    extras.push(put(root, GEO.torus, glass, 0, 24.5, 0, 18, 18, 18, false));
    barY = 42;
  } else {
    const royal = hide("#2c1c48", 0.42);
    const gold = plate("#f0c56a");
    const voidG = glow("#b48cff", 1.95, 0.76);
    core = put(root, GEO.capsule, royal, 0, 22, 0, 11.2, 18, 9.2);
    put(root, GEO.sphere, gold, 0, 24.5, 7.2, 7.2, 5.6, 1.8);
    put(root, GEO.sphereHi, royal, 0, 38.4, 0, 7.4, 7.6, 7.4);
    eyes(root, "#f0d090", 38.6, 6.8, 2.25);
    const crownL = put(root, GEO.cone, gold, -7.4, 48.2, 0, 3.1, 14.2, 3.1);
    const crownR = put(root, GEO.cone, gold, 7.4, 48.2, 0, 3.1, 14.2, 3.1);
    extras.push(crownL, crownR);
    extras.push(put(root, GEO.torus, voidG, 0, 20, 0, 22, 22, 22, false));
    put(root, GEO.sphere, gold, -16.2, 28.5, 0, 4.4, 5.2, 4.6);
    put(root, GEO.sphere, gold, 16.2, 28.5, 0, 4.4, 5.2, 4.6);
    put(root, GEO.cone, royal, 0, 16, -8.5, 12, 22, 4.2).rotation.x = 0.2;
    put(root, GEO.capsule, royal, -6.6, 8.4, 0, 3.5, 9.4, 3.5);
    put(root, GEO.capsule, royal, 6.6, 8.4, 0, 3.5, 9.4, 3.5);
    barY = 64;
  }

  const mark = markRing();
  const telegraph = telegraphRing();
  const cone = telegraphCone();
  const { sprite, canvas } = makeHpSprite();
  sprite.position.y = barY;
  const boss = bossBar(kind);
  sprite.visible = false;
  sprite.position.y = Math.max(28, barY - 4);
  root.add(mark, telegraph, cone, sprite);
  const shadow = put(root, GEO.circle, SHADOW_MAT, 0, 0.35, 0, boss ? 26 : 18, boss ? 16 : 12, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  const scale = kind === "sovereign" ? 3.35 : kind === "cinderWarden" ? 2.85 : kind === "solis" || kind === "umbra" ? 3.4 : kind === "ossuaryHeart" ? 3.15 : kind === "kilnHeart" ? 3.05 : boss ? 2.72 : kind === "ironPhalanx" || kind === "chainBinder" ? 2.58 : 2.46;
  root.scale.setScalar(scale);
  root.userData.baseScale = scale;
  paintHp(canvas, 1, false);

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
    flashMats: collectFlashMats(root),
    flashBound: false,
    smooth: { bob: 0, lean: 0, shield: 9, spin: 0, hop: 0, squat: 0, lantern: 0, yaw: 0, yawReady: false },
  };
}

export function updateFoe(rig: FoeRig, e: Enemy, time: number, split: boolean, dt = 1 / 60): void {
  if (!rig.flashBound) {
    rig.flashMats = collectFlashMats(rig.root);
    rig.flashBound = true;
  }
  rig.root.position.set(e.x, 0, e.y);
  const yaw = facingYaw(e.facing);
  if (!rig.smooth.yawReady) {
    rig.smooth.yaw = yaw;
    rig.smooth.yawReady = true;
  } else {
    rig.smooth.yaw = dampAngle(rig.smooth.yaw, yaw, 10, dt);
  }
  rig.root.rotation.y = rig.smooth.yaw;
  const ratio = Math.max(0, e.hp / e.maxHp);
  if (ratio < rig.lastHp - 0.004) rig.hitFlash = HIT_FLASH;
  if (rig.hitFlash > 0) rig.hitFlash -= dt;
  const hitAmt = rig.hitFlash > 0 ? Math.min(1, rig.hitFlash / HIT_FLASH) : 0;
  const stunAmt = e.stunned > 0 ? 0.32 : 0;
  const tint = Math.max(hitAmt, stunAmt);
  for (const slot of rig.flashMats) {
    if (tint > 0) {
      slot.mat.emissive.copy(slot.emissive).lerp(HIT_TINT, 0.45 * tint);
      slot.mat.emissiveIntensity = slot.intensity + 0.42 * tint;
    } else {
      slot.mat.emissive.copy(slot.emissive);
      slot.mat.emissiveIntensity = slot.intensity;
    }
  }
  const squash = hitAmt;
  const base = (rig.root.userData.baseScale as number) ?? 2.2;
  rig.root.scale.set(base * (1 + squash * 0.12), base * (1 - squash * 0.16), base * (1 + squash * 0.12));
  const pose = foePose(e.kind, time, e.telegraph, e.phase, e.id);
  const smooth = rig.smooth;
  smooth.bob = expDamp(smooth.bob, pose.bob, 9, dt);
  smooth.lean = expDamp(smooth.lean, pose.lean, 9, dt);
  smooth.shield = expDamp(smooth.shield, pose.shield, 10, dt);
  smooth.spin = expDamp(smooth.spin, pose.spin, 7, dt);
  smooth.hop = expDamp(smooth.hop, pose.hop, 12, dt);
  smooth.squat = expDamp(smooth.squat, pose.squat, 11, dt);
  smooth.lantern = expDamp(smooth.lantern, pose.lantern, 10, dt);
  rig.root.position.y = smooth.bob + smooth.hop - smooth.squat * 1.6 + (rig.hitFlash > 0 ? 1.1 : 0);
  rig.root.rotation.x = smooth.lean * 0.38;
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
      if (i < 6) return;
      if (i === 6) {
        r.rotation.z = time * 0.4;
        return;
      }
      if (i < 9) {
        r.rotation.z = time * (0.55 + (i - 7) * 0.22);
        r.rotation.y = time * (0.35 + (i - 7) * 0.18);
      } else {
        const a = time * 1.4 + (i - 9) * 0.9;
        r.position.set(Math.cos(a) * 14, 20 + Math.sin(time * 3 + i) * 5, Math.sin(a) * 14);
      }
    });
    if (rig.core) {
      const pulse = 1 + Math.sin(time * 3.2) * 0.05 + (e.telegraph > 0 ? 0.12 : 0);
      rig.core.scale.set(13.6 * pulse, 12.4 * pulse, 13.6 * pulse);
    }
  } else if (e.kind === "ossuaryHeart") {
    rig.root.position.y = 4 + Math.sin(time * 2.2) * 2.2;
    rig.extras.forEach((s, i) => {
      if (i < 5) {
        const a = time * 0.8 + (i / 5) * Math.PI * 2;
        s.position.set(Math.cos(a) * 19, 16 + Math.sin(time * 2 + i) * 3, Math.sin(a) * 19);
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
    rig.extras[0].position.z = smooth.shield;
  } else if (e.kind === "ironPhalanx") {
    if (rig.extras[0]) {
      rig.extras[0].visible = e.shielded;
      rig.extras[0].position.z = smooth.shield;
      rig.extras[0].position.y = 18.5 - smooth.squat * 5;
    }
    if (rig.extras[1]) rig.extras[1].rotation.x = e.telegraph > 0 ? -0.55 : 0;
  } else if (e.kind === "hexWeaver") {
    rig.root.position.y = smooth.bob;
    if (rig.extras[0]) rig.extras[0].rotation.z = smooth.spin;
    if (rig.extras[1]) rig.extras[1].position.y = 21 + Math.sin(time * 2.4) * 1.4 + (e.telegraph > 0 ? 3 : 0);
    if (rig.extras[2]) rig.extras[2].position.y = 23 + Math.cos(time * 2.1) * 1.4 + (e.telegraph > 0 ? 3 : 0);
  } else if (e.kind === "cinderMortar" && rig.extras[0]) {
    rig.extras[0].position.y = 21.4 + Math.sin(time * 6) * 0.2 - smooth.squat * 3 + smooth.hop;
  } else if (e.kind === "chainBinder") {
    rig.root.position.y = smooth.bob;
    if (rig.extras[0]) {
      rig.extras[0].position.z = 4 + smooth.lantern * 0.85;
      rig.extras[0].rotation.x = smooth.lean * 0.8;
    }
    if (rig.extras[1]) rig.extras[1].rotation.y = time * 1.4;
  } else if (e.kind === "cinderWarden" && rig.extras[0]) {
    const pulse = e.shielded ? 1 : 1.18 + Math.sin(time * 6) * 0.06;
    rig.extras[0].scale.setScalar(pulse);
  } else if (e.kind === "solis" && rig.extras[0]) {
    rig.extras[0].rotation.z = time * 2.4;
  } else if (e.kind === "ashWretch" && rig.extras[0]) {
    rig.extras[0].rotation.x = Math.PI / 2 + (e.telegraph > 0 ? -0.7 : 0);
  } else if (e.kind === "kilnSpitter" && rig.extras[0]) {
    rig.extras[0].scale.y = e.telegraph > 0 ? 10.4 : 8.6;
  } else if (e.kind === "umbra" && rig.extras[0]) {
    rig.extras[0].scale.setScalar(e.telegraph > 0 ? 1.18 : 1);
  }
}
