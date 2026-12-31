import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { SCULPT } from "./sculpt";
import { modelGeo } from "./models";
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
  flashMats: { mat: THREE.MeshStandardMaterial | THREE.MeshToonMaterial; emissive: THREE.Color; intensity: number }[];
  flashBound: boolean;
  smooth: { bob: number; lean: number; shield: number; spin: number; hop: number; squat: number; lantern: number; yaw: number; yawReady: boolean };
}

function collectFlashMats(root: THREE.Object3D): { mat: THREE.MeshStandardMaterial | THREE.MeshToonMaterial; emissive: THREE.Color; intensity: number }[] {
  const flashMats: { mat: THREE.MeshStandardMaterial | THREE.MeshToonMaterial; emissive: THREE.Color; intensity: number }[] = [];
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.inkHull) return;
    const mat = mesh.material as THREE.Material & { emissive?: THREE.Color; emissiveIntensity?: number; isMeshStandardMaterial?: boolean; isMeshToonMaterial?: boolean };
    if (mat && (mat.isMeshStandardMaterial || mat.isMeshToonMaterial) && mat.emissive && !seen.has(mat)) {
      seen.add(mat);
      flashMats.push({
        mat: mat as THREE.MeshStandardMaterial | THREE.MeshToonMaterial,
        emissive: mat.emissive.clone(),
        intensity: mat.emissiveIntensity ?? 0,
      });
    }
  });
  return flashMats;
}

export const HIT_FLASH = 0.08;
const HIT_TINT = new THREE.Color("#ffd2c4");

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
  return std({ color, roughness: rough, metalness: 0.12, emissive: color, emissiveIntensity: 0.28, vertexColors: true });
}

function plate(color: string): THREE.MeshStandardMaterial {
  return std({ color, roughness: 0.28, metalness: 0.82, emissive: color, emissiveIntensity: 0.08, vertexColors: true });
}

function bodyGeo(file: string, fallback: THREE.BufferGeometry): THREE.BufferGeometry {
  return modelGeo(file, "body") ?? fallback;
}

export function createFoe(kind: Enemy["kind"]): FoeRig {
  const root = new THREE.Group();
  const extras: THREE.Object3D[] = [];
  let core: THREE.Object3D = root;
  let barY = 34;

  if (kind === "ashWretch") {
    const body = hide("#3a2a24", 0.66);
    const cloth = hide("#5a4030", 0.7);
    const ember = glow("#ff9a4a", 2.15);
    const bone = hide("#f0dcc0", 0.42);
    const hunch = modelGeo("ashWretch.glb", "body");
    core = hunch ? put(root, hunch, body, 0, 0, 0, 1, 1, 1) : put(root, SCULPT.foeHunch, body, 0.8, 4.4, 3.2, 1.05, 1.02, 0.92);
    if (!hunch) core.rotation.x = 0.68;
    if (!hunch) put(root, GEO.sphere, cloth, 1.1, 16.2, 5.1, 4.2, 2.6, 2.8);
    if (!hunch) put(root, GEO.sphereHi, body, 1.8, 22.6, 5.8, 3.15, 2.85, 3.85);
    put(root, GEO.box, hide("#2a100c", 0.5), 1.9, 20.6, 8.8, 4.4, 1.55, 2.05);
    teeth(root, bone, 19.8, 9.4, 4);
    const hornGeoL = modelGeo("ashWretch.glb", "hornL");
    const hornGeoR = modelGeo("ashWretch.glb", "hornR");
    if (hornGeoL && hornGeoR) {
      put(root, hornGeoL, bone, 0, 0, 0, 1, 1, 1);
      put(root, hornGeoR, bone, 0, 0, 0, 1, 1, 1);
    } else {
      const hornL = put(root, GEO.cone, bone, -4.6, 31.2, 1.1, 1.25, 16.8, 1.25);
      hornL.rotation.z = 0.95;
      hornL.rotation.x = -0.58;
      const hornR = put(root, GEO.cone, bone, 6.2, 30.2, 0.8, 1.25, 15.6, 1.25);
      hornR.rotation.z = -1.02;
      hornR.rotation.x = -0.55;
    }
    eyes(root, "#ffd0a0", hunch ? 20.4 : 24.1, hunch ? 4.6 : 7.4, 1.55);
    if (!hunch) {
      put(root, GEO.capsule, body, -7.2, 12.4, 3.1, 1.45, 8.2, 1.45).rotation.z = 0.82;
      put(root, GEO.capsule, body, 7.6, 11.8, 3.2, 1.45, 8.4, 1.45).rotation.z = -0.78;
      put(root, GEO.capsule, body, -2.6, 4.8, 1.2, 1.55, 6.2, 1.55);
      put(root, GEO.capsule, body, 3.0, 4.8, 0.9, 1.55, 6.2, 1.55);
      put(root, GEO.cone, cloth, 0.3, 13.4, -6.6, 1.55, 12.6, 1.55).rotation.x = 1.42;
      put(root, GEO.cone, body, -1.8, 17.6, -4.1, 2.7, 7.4, 1.75).rotation.x = 0.92;
    }
    const dagger = put(root, GEO.cone, ember, 8.4, 8.2, 6.2, 0.7, 11.4, 0.7, false);
    dagger.rotation.x = Math.PI / 2;
    extras.push(dagger);
    barY = 42;
  } else if (kind === "kilnSpitter") {
    const body = hide("#4a3024", 0.5);
    const ember = glow("#ffb15a", 2.25);
    const pot = modelGeo("kilnSpitter.glb", "body");
    core = pot ? put(root, pot, body, 0, 0, 0, 1, 1, 1) : put(root, SCULPT.foePot, body, 0, 4.6, 0.2, 1.08, 1.05, 0.98);
    if (!pot) put(root, GEO.sphere, body, 0, 18.4, 1.2, 7.4, 4.6, 6.1);
    if (!pot) put(root, GEO.sphereHi, body, 0.3, 25.8, 2.6, 4.6, 4.1, 4.9);
    if (!pot) {
      const hornL = put(root, GEO.cone, hide("#6a3018", 0.45), -4.4, 32.2, 0.1, 1.35, 10.6, 1.35);
      hornL.rotation.z = 0.68;
      hornL.rotation.x = -0.48;
      const hornR = put(root, GEO.cone, hide("#6a3018", 0.45), 4.6, 31.8, 0.1, 1.35, 10.1, 1.35);
      hornR.rotation.z = -0.72;
      hornR.rotation.x = -0.48;
    }
    eyes(root, "#ffe8b0", pot ? 21.2 : 26.3, pot ? 4.8 : 6.6, 1.75);
    put(root, GEO.box, hide("#3a180c", 0.5), 0.2, pot ? 18.4 : 23.6, pot ? 5.2 : 6.8, 4.2, 1.65, 2.3);
    teeth(root, hide("#f0d8b0", 0.4), pot ? 17.4 : 22.6, pot ? 6.2 : 7.7, 4);
    const snoutGeo = modelGeo("kilnSpitter.glb", "snout");
    const snout = snoutGeo ? put(root, snoutGeo, ember, 0, 0, 0, 1, 1, 1, false) : put(root, GEO.cyl, ember, 0.2, 24.6, 12.4, 1.95, 14.2, 1.95, false);
    if (!snoutGeo) snout.rotation.x = Math.PI / 2;
    extras.push(snout);
    if (!snoutGeo) put(root, GEO.sphere, ember, 0.2, 24.6, 19.6, 1.7, 1.7, 1.7, false);
    if (!pot) {
      put(root, GEO.capsule, body, -5.6, 7.2, 0.5, 2.05, 6.6, 2.05);
      put(root, GEO.capsule, body, 5.7, 7.2, 0.5, 2.05, 6.6, 2.05);
      put(root, GEO.cone, hide("#6a3018", 0.5), 0, 16.4, -5.4, 3.2, 7.4, 2.4).rotation.x = 1.1;
    }
    barY = 46;
  } else if (kind === "shieldedRusher") {
    const iron = plate("#9aa6b4");
    const rim = plate("#d5dee8");
    const armor = modelGeo("armored.glb", "body");
    core = armor ? put(root, armor, iron, 0, 0, 0, 1, 1, 1) : put(root, SCULPT.foeArmor, iron, 0, 5.2, 0.4, 1.02, 1.0, 0.92);
    if (!armor) put(root, GEO.sphere, iron, 0.2, 26.8, 0.8, 4.2, 4.3, 4.2);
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
    core = put(root, bodyGeo("wisp.glb", SCULPT.foeWisp), body, 0, modelGeo("wisp.glb", "body") ? 0 : 8.4, 0, modelGeo("wisp.glb", "body") ? 1 : 1.15, modelGeo("wisp.glb", "body") ? 1 : 1.12, modelGeo("wisp.glb", "body") ? 1 : 1.05);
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
    const phalanx = modelGeo("armored.glb", "body");
    core = phalanx ? put(root, phalanx, iron, 0, 0, 0, 1.15, 1.2, 1.05) : put(root, SCULPT.foeArmor, iron, 0, 8.2, 0, 1.12, 1.18, 1.02);
    if (!phalanx) put(root, GEO.sphere, iron, 0, 34.6, 0, 4.3, 5.2, 4.3);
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
    const bronze = plate("#6a5a48");
    const ember = glow("#ff9a4a", 2.1);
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
    core = put(root, bodyGeo("wisp.glb", SCULPT.foeWisp), shade, 0, modelGeo("wisp.glb", "body") ? 0 : 9.2, 0, modelGeo("wisp.glb", "body") ? 1.2 : 1.35, modelGeo("wisp.glb", "body") ? 1.15 : 1.28, modelGeo("wisp.glb", "body") ? 1.1 : 1.15);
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
    const slag = plate("#3a3028");
    const furnace = glow("#ff8a3c", 2);
    const bulk = modelGeo("boss.glb", "body");
    core = bulk ? put(root, bulk, slag, 0, 0, 0, 1, 1.15, 0.92) : put(root, SCULPT.bossBulk, slag, 0, 8.4, 0, 0.78, 1.15, 0.72);
    const heart = put(root, GEO.sphere, furnace, 0, 26.5, 7.2, 4.6, 4.6, 2.4, false);
    extras.push(heart);
    if (!bulk) put(root, GEO.sphere, slag, 0, 42.4, 0, 5.4, 5.2, 5.2);
    eyes(root, "#ffd0a0", 42.6, 5.1, 2);
    const halberd = put(root, GEO.cyl, plate("#d4ae62"), 13, 24, 2, 0.9, 38, 0.9);
    extras.push(halberd);
    put(root, GEO.cone, furnace, 13, 45, 2, 2.8, 8.4, 2.8, false);
    put(root, GEO.capsule, slag, -7.2, 8.4, 0, 3.3, 12.4, 3.3);
    put(root, GEO.capsule, slag, 7.2, 8.4, 0, 3.3, 12.4, 3.3);
    barY = 66;
  } else if (kind === "solis") {
    const gold = plate("#f0c56a");
    const crimson = glow("#ffb060", 1.95);
    const solisBody = modelGeo("armored.glb", "body");
    core = solisBody ? put(root, solisBody, gold, 0, 0, 0, 1.2, 1.05, 1.08) : put(root, SCULPT.foeArmor, gold, 0, 6.4, 0, 1.22, 1.05, 1.08);
    if (!solisBody) put(root, GEO.sphereHi, gold, 0, 28.4, 0, 5.4, 5.6, 5.4);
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
    const umbraBody = modelGeo("armored.glb", "body");
    core = umbraBody ? put(root, umbraBody, violet, 0, 0, 0, 1.22, 1.12, 1.08) : put(root, SCULPT.foeArmor, violet, 0, 6.2, 0, 1.24, 1.12, 1.08);
    if (!umbraBody) put(root, GEO.sphere, violet, 0, 29.2, 0, 4.8, 5.4, 4.8);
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
    const magma = glow("#ff8a3c", 1.85);
    put(root, GEO.cyl, rock, 0, 4.6, 0, 22, 7.4, 22);
    put(root, GEO.cyl, iron, 0, 9.6, 0, 17.4, 3.2, 17.4);
    core = put(root, GEO.sphereHi, magma, 0, 18.5, 1.2, 13.6, 12.4, 13.6, false);
    put(root, GEO.sphereHi, glow("#ffe0a0", 1.9, 0.82), 0, 18.5, 1.2, 6.8, 6.4, 6.8, false);
    put(root, GEO.sphere, glow("#ff8a3c", 2.3, 0.7), 0, 18.2, 1.2, 16.8, 3.4, 16.8, false);
    const ventL = put(root, GEO.cone, magma, -20.5, 14.5, 1, 3.4, 13, 3.4, false);
    ventL.rotation.z = 0.85;
    const ventR = put(root, GEO.cone, magma, 20.5, 14.5, 1, 3.4, 13, 3.4, false);
    ventR.rotation.z = -0.85;
    const ribs = new THREE.InstancedMesh(GEO.capsule, iron, 6);
    const ribDummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ribDummy.position.set(Math.cos(a) * 14.2, 17.5, Math.sin(a) * 14.2);
      ribDummy.rotation.set(-Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28);
      ribDummy.scale.set(1.15, 13, 1.15);
      ribDummy.updateMatrix();
      ribs.setMatrixAt(i, ribDummy.matrix);
    }
    ribs.instanceMatrix.needsUpdate = true;
    ribs.castShadow = false;
    root.add(ribs);
    extras.push(ribs);
    const spikes = new THREE.InstancedMesh(GEO.cone, rock, 6);
    const spikeDummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      spikeDummy.position.set(Math.cos(a) * 19.2, 8.4, Math.sin(a) * 19.2);
      spikeDummy.scale.set(2.4, 7.4, 2.4);
      spikeDummy.rotation.set(0, 0, 0);
      spikeDummy.updateMatrix();
      spikes.setMatrixAt(i, spikeDummy.matrix);
    }
    spikes.castShadow = false;
    spikes.instanceMatrix.needsUpdate = true;
    root.add(spikes);
    const crown = put(root, GEO.torus, glow("#ffb15a", 1.55), 0, 29.5, 0, 11.2, 11.2, 11.2, false);
    crown.rotation.x = Math.PI / 2;
    extras.push(crown);
    for (let i = 0; i < 2; i++) {
      const ring = put(root, GEO.torus, iron, 0, 12.5, 0, 16.5 + i * 3.6, 16.5 + i * 3.6, 16.5 + i * 3.6, false);
      ring.rotation.x = Math.PI / 2;
      extras.push(ring);
    }
    const orbs = new THREE.InstancedMesh(GEO.sphere, glow("#ffb15a", 1.9, 0.88), 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      spikeDummy.position.set(Math.cos(a) * 12, 22, Math.sin(a) * 12);
      spikeDummy.scale.set(1.3, 1.3, 1.3);
      spikeDummy.rotation.set(0, 0, 0);
      spikeDummy.updateMatrix();
      orbs.setMatrixAt(i, spikeDummy.matrix);
    }
    orbs.userData.noInk = true;
    orbs.instanceMatrix.needsUpdate = true;
    root.add(orbs);
    extras.push(orbs);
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
    const sov = modelGeo("boss.glb", "body");
    core = sov ? put(root, sov, royal, 0, 0, 0, 1.05, 1.12, 0.95) : put(root, SCULPT.bossBulk, royal, 0, 7.6, 0, 0.92, 1.08, 0.82);
    put(root, GEO.sphere, gold, 0, 24.5, 7.2, 7.2, 5.6, 1.8);
    if (!sov) put(root, GEO.sphereHi, royal, 0, 38.4, 0, 7.4, 7.6, 7.4);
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
  const scale = kind === "sovereign" ? 3.45 : kind === "cinderWarden" ? 2.95 : kind === "solis" || kind === "umbra" ? 3.5 : kind === "ossuaryHeart" ? 3.25 : kind === "kilnHeart" ? 3.15 : boss ? 2.82 : kind === "ironPhalanx" || kind === "chainBinder" ? 2.92 : 2.84;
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
      if (i === 0) return;
      if (i === 1) {
        r.rotation.z = time * 0.4;
        return;
      }
      if (i < 4) {
        r.rotation.z = time * (0.55 + (i - 2) * 0.22);
        r.rotation.y = time * (0.35 + (i - 2) * 0.18);
      } else if ((r as THREE.InstancedMesh).isInstancedMesh) {
        const mesh = r as THREE.InstancedMesh;
        const dummy = new THREE.Object3D();
        for (let n = 0; n < mesh.count; n++) {
          const a = time * 1.4 + n * 0.9;
          dummy.position.set(Math.cos(a) * 14, 20 + Math.sin(time * 3 + n) * 5, Math.sin(a) * 14);
          dummy.scale.set(1.3, 1.3, 1.3);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(n, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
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
