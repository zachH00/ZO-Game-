import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { facingYaw } from "./coords";
import type { Player } from "../sim/types";
import type { WeaponId } from "../sim/weapons";
import { dampAngle, expDamp, heroPose, swingDuration } from "./motion";
import { contactShadowTexture } from "./textures";

export interface HeroRig {
  root: THREE.Group;
  body: THREE.Group;
  cloak: THREE.Object3D;
  scarf: THREE.Object3D[];
  weaponL: THREE.Object3D;
  weaponR: THREE.Object3D;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shield?: THREE.Mesh;
  sigils: THREE.Object3D[];
  clones: THREE.Group[];
  slash: THREE.Mesh;
  slashB?: THREE.Mesh;
  lastAttackCd: number;
  swing: number;
  swingDur: number;
  weapon: WeaponId;
  kits: Partial<Record<WeaponId, THREE.Object3D[]>>;
  gearTiers: THREE.Object3D[];
  smooth: HeroSmooth;
}

export interface HeroSmooth {
  lean: number;
  bob: number;
  shoulder: number;
  armLX: number;
  armLY: number;
  armRX: number;
  armRY: number;
  slash: number;
  brace: number;
  scarf: number[];
  yaw: number;
  yawReady: boolean;
}

const SHADOW_MAT = new THREE.MeshBasicMaterial({
  map: typeof document !== "undefined" ? contactShadowTexture() : null,
  color: "#000000",
  transparent: true,
  opacity: 0.78,
  depthWrite: false,
});
SHADOW_MAT.userData.shared = true;
const BROW_MAT = std({ color: "#2a1a14", roughness: 0.7 });
const EYE_WHITE = std({ color: "#f7f1ea", roughness: 0.28 });
const LIP_MAT = std({ color: "#8a4a42", roughness: 0.55 });
BROW_MAT.userData.shared = true;
EYE_WHITE.userData.shared = true;
LIP_MAT.userData.shared = true;

function freshSmooth(): HeroSmooth {
  return { lean: 0, bob: 0, shoulder: 0, armLX: 0, armLY: 0, armRX: 0, armRY: 0, slash: 0, brace: 0, scarf: [0, 0, 0, 0, 0, 0], yaw: 0, yawReady: false };
}

function cloth(color: string, emit = 0.12): THREE.MeshStandardMaterial {
  return std({ color, roughness: 0.78, metalness: 0.04, emissive: color, emissiveIntensity: emit });
}

function metal(color: string, rough = 0.3): THREE.MeshStandardMaterial {
  return std({ color, roughness: rough, metalness: 0.78, emissive: color, emissiveIntensity: 0.08 });
}

function skinMat(color: string): THREE.MeshStandardMaterial {
  return std({ color, roughness: 0.58, metalness: 0.02 });
}

function limb(parent: THREE.Object3D, mat: THREE.Material, y: number, r: number, len: number): THREE.Mesh {
  return put(parent, GEO.capsule, mat, 0, y, 0, r, len, r);
}

function slashRibbon(color: string, radius: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 1.05, 6, 22, Math.PI * 1.2), glow(color, 2.4, 0.72));
  m.rotation.x = -Math.PI / 2.15;
  m.position.set(0, 18, 12);
  m.visible = false;
  return m;
}

function addShadow(root: THREE.Group, sx: number, sz: number): void {
  const shadow = put(root, GEO.circle, SHADOW_MAT, 0, 0.4, 0, sx, sz, 1, false);
  shadow.rotation.x = -Math.PI / 2;
}

function humanHead(
  body: THREE.Group,
  skin: THREE.Material,
  hair: THREE.Material,
  eye: THREE.Material,
  helm?: THREE.Material,
  crest?: THREE.Material,
): void {
  const brow = BROW_MAT;
  const white = EYE_WHITE;
  const lip = LIP_MAT;
  put(body, GEO.cyl, skin, 0, 28.1, 0.2, 1.7, 2.6, 1.7);
  put(body, GEO.sphereHi, skin, 0, 33.15, 0.45, 4.35, 5.05, 4.35);
  put(body, GEO.sphere, skin, 0, 31.85, 4.35, 0.82, 1.05, 1.25);
  put(body, GEO.sphere, white, -1.45, 33.55, 3.85, 0.72, 0.52, 0.28);
  put(body, GEO.sphere, white, 1.45, 33.55, 3.85, 0.72, 0.52, 0.28);
  put(body, GEO.sphere, eye, -1.45, 33.5, 4.08, 0.34, 0.36, 0.18);
  put(body, GEO.sphere, eye, 1.45, 33.5, 4.08, 0.34, 0.36, 0.18);
  const browL = put(body, GEO.box, brow, -1.45, 34.35, 3.95, 1.35, 0.28, 0.28);
  const browR = put(body, GEO.box, brow, 1.45, 34.35, 3.95, 1.35, 0.28, 0.28);
  browL.rotation.z = 0.18;
  browR.rotation.z = -0.18;
  put(body, GEO.box, lip, 0, 30.85, 4.05, 1.35, 0.26, 0.2);
  if (helm) {
    put(body, GEO.sphere, helm, 0, 34.55, -0.2, 4.85, 3.55, 4.85);
    put(body, GEO.cyl, helm, 0, 33.15, 2.15, 4.15, 0.85, 2.6);
    put(body, GEO.box, helm, 0, 34.85, 3.55, 5.2, 0.42, 0.55);
    if (crest) put(body, GEO.box, crest, 0, 37.35, -0.35, 0.75, 2.8, 3.6);
  } else {
    put(body, GEO.sphere, hair, 0, 35.35, -0.5, 4.7, 3.15, 4.65);
    put(body, GEO.sphere, hair, -3.15, 32.85, -0.75, 1.75, 3.05, 2.55);
    put(body, GEO.sphere, hair, 3.15, 32.85, -0.75, 1.75, 3.05, 2.55);
    put(body, GEO.sphere, hair, 0, 33.15, -3.25, 3.15, 2.85, 2.45);
    put(body, GEO.capsule, hair, 0, 30.4, -3.55, 1.45, 4.8, 1.45);
  }
}

function layeredTorso(
  body: THREE.Group,
  clothMat: THREE.Material,
  plate: THREE.Material,
  trim: THREE.Material,
  leather: THREE.Material,
  pauldron: THREE.Material,
  wide: number,
  heavy: boolean,
): void {
  put(body, GEO.capsule, clothMat, 0, 16.6, 0, wide * 0.48, heavy ? 7.4 : 8.2, wide * 0.4);
  put(body, GEO.capsule, clothMat, 0, 22.4, 0.15, wide * 0.7, heavy ? 8.4 : 8.8, wide * 0.52);
  put(body, GEO.box, plate, 0, 22.2, 2.15, wide * 1.15, heavy ? 5.6 : 4.8, 1.15);
  put(body, GEO.cyl, leather, 0, 13.8, 0.15, wide * 0.58, 2.2, wide * 0.44);
  put(body, GEO.box, trim, 0, 13.9, wide * 0.36, wide * 0.48, 0.62, 0.48);
  const left = put(body, GEO.box, pauldron, -wide * 0.98, 24.55, 0.15, heavy ? 3.5 : 2.9, heavy ? 1.05 : 0.85, heavy ? 4.1 : 3.5);
  const right = put(body, GEO.box, pauldron, wide * 0.98, 24.55, 0.15, heavy ? 3.5 : 2.9, heavy ? 1.05 : 0.85, heavy ? 4.1 : 3.5);
  left.rotation.z = 0.48;
  left.rotation.x = -0.16;
  right.rotation.z = -0.48;
  right.rotation.x = -0.16;
  put(body, GEO.box, trim, -wide * 0.98, 24.85, 0.15, heavy ? 3.7 : 3.05, 0.28, heavy ? 4.25 : 3.65).rotation.z = 0.48;
  put(body, GEO.box, trim, wide * 0.98, 24.85, 0.15, heavy ? 3.7 : 3.05, 0.28, heavy ? 4.25 : 3.65).rotation.z = -0.48;
  put(body, GEO.box, trim, 0, 25.15, 1.55, wide * 0.55, 0.55, 0.7);
  if (!heavy) put(body, GEO.cone, clothMat, 0, 12.4, 0.2, wide * 0.7, 5.2, wide * 0.48);
}

function makeSword(len: number, blade: THREE.Material, grip: THREE.Material, guard: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  put(g, GEO.sphere, guard, 0, 0, 0.2, 0.7, 0.7, 0.7, false);
  put(g, GEO.cyl, grip, 0, 0, 2.1, 0.48, 3.6, 0.48, false);
  put(g, GEO.box, guard, 0, 0, 4.15, 5.8, 0.55, 1.05, false);
  put(g, GEO.box, blade, 0, 0, 4.4 + len * 0.48, 1.05, 0.22, len, false);
  const tip = put(g, GEO.cone, blade, 0, 0, 4.4 + len, 0.62, 2.8, 0.22, false);
  tip.rotation.x = Math.PI / 2;
  return g;
}

function makeGun(len: number, metalMat: THREE.Material, wood: THREE.Material, glowMat?: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  put(g, GEO.box, wood, 0, -1.55, 0.6, 1.35, 3.1, 3.6, false);
  put(g, GEO.box, wood, 0, -0.2, -1.4, 1.2, 1.5, 2.4, false);
  put(g, GEO.box, metalMat, 0, 0.55, 2.4, 1.7, 1.45, 4.4, false);
  put(g, GEO.cyl, metalMat, 0, 0.45, 4.2 + len * 0.38, 0.62, len, 0.62, false).rotation.x = Math.PI / 2;
  put(g, GEO.cyl, metalMat, 0, 0.45, 4.2 + len * 0.78, 0.88, 1.5, 0.88, false).rotation.x = Math.PI / 2;
  put(g, GEO.box, metalMat, 0, 1.45, 2.1, 0.35, 0.7, 1.4, false);
  if (glowMat) put(g, GEO.sphere, glowMat, 0, 0.45, 4.2 + len * 0.86, 0.32, 0.32, 0.32, false);
  return g;
}

function makeArm(body: THREE.Group, x: number, clothMat: THREE.Material, plate: THREE.Material, skin: THREE.Material, thick: number): { arm: THREE.Group; weapon: THREE.Group } {
  const arm = new THREE.Group();
  arm.position.set(x, 23.6, 0.25);
  body.add(arm);
  put(arm, GEO.cyl, plate, 0, 0.05, 0, thick * 0.72, thick * 0.7, thick * 0.72);
  limb(arm, clothMat, -4.5, thick * 0.78, thick * 3.5);
  put(arm, GEO.sphere, skin, 0, -8.85, 0.35, thick * 0.98, thick * 0.86, thick * 1.08);
  const weapon = new THREE.Group();
  weapon.position.set(0, -9.5, 1.15);
  arm.add(weapon);
  return { arm, weapon };
}

function makeLeg(body: THREE.Group, x: number, clothMat: THREE.Material, plate: THREE.Material, boot: THREE.Material, thick: number, greave: boolean): THREE.Group {
  const leg = new THREE.Group();
  leg.position.set(x, 12.4, 0.2);
  body.add(leg);
  limb(leg, clothMat, -4.7, thick, thick * 3.7);
  if (greave) put(leg, GEO.capsule, plate, 0, -6.4, 0.35, thick * 1.05, thick * 1.8, thick * 1.05);
  put(leg, GEO.sphere, boot, 0, -9.5, 1.15, thick * 1.15, thick * 0.85, thick * 1.7);
  return leg;
}

export function createVex(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skin = skinMat("#e0ae86");
  const hair = std({ color: "#24160f", roughness: 0.82 });
  const eye = std({ color: "#163044", roughness: 0.22, metalness: 0.18 });
  const tunic = cloth("#2f7f96", 0.16);
  const plate = metal("#8aa0aa", 0.28);
  const trim = metal("#e0b45c", 0.24);
  const leather = cloth("#3a2a22", 0.04);
  const boot = cloth("#2a221c", 0.03);

  layeredTorso(body, tunic, plate, trim, leather, metal("#3d8ea0", 0.32), 6.1, false);
  humanHead(body, skin, hair, eye);

  const cloak = put(body, GEO.cone, cloth("#1a6274", 0.18), 0.2, 17.4, -3.8, 7.8, 21.5, 2.6);
  cloak.rotation.x = 0.28;

  const scarf: THREE.Object3D[] = [];
  for (let i = 0; i < 6; i++) {
    const tail = put(
      body,
      GEO.plane,
      cloth(i % 2 ? "#4aa0b4" : "#e0b45c", 0.18),
      -2.4 + (i % 3) * 1.6,
      24.6 - i * 0.15,
      -4.9,
      1.7,
      9.5 + i * 0.4,
      1,
      false,
    );
    tail.rotation.x = 0.42;
    (tail.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    scarf.push(tail);
  }

  const left = makeArm(body, -6.15, tunic, plate, skin, 1.85);
  const right = makeArm(body, 6.15, tunic, plate, skin, 1.85);
  const legL = makeLeg(body, -2.35, leather, plate, boot, 1.95, true);
  const legR = makeLeg(body, 2.35, leather, plate, boot, 1.95, true);

  const slash = slashRibbon("#d8f4ff", 18);
  const slashB = slashRibbon("#ffe7a3", 16);
  slashB.rotation.z = 0.7;
  root.add(slash, slashB);
  addShadow(root, 18, 12);
  root.scale.setScalar(3.22);

  const rig: HeroRig = {
    root,
    body,
    cloak,
    scarf,
    weaponL: left.weapon,
    weaponR: right.weapon,
    armL: left.arm,
    armR: right.arm,
    legL,
    legR,
    sigils: [],
    clones: [],
    slash,
    slashB,
    lastAttackCd: 0,
    swing: 0,
    swingDur: 0.24,
    weapon: "sword",
    kits: {},
    gearTiers: [],
    smooth: freshSmooth(),
  };
  dressVex(rig);
  applyWeapon(rig, "sword");
  return rig;
}

function dressVex(rig: HeroRig): void {
  const steel = metal("#d5dee6", 0.2);
  const iron = metal("#9aa3ab", 0.32);
  const gold = metal("#ecc56a", 0.22);
  const ember = glow("#ffb15a", 1.7);
  const grip = cloth("#3a2418", 0.02);

  const tiers = [
    makeSword(22, iron, grip, iron),
    makeSword(24, steel, grip, gold),
    makeSword(26, steel, grip, gold),
    makeSword(28, glow("#d8f4ff", 0.85), grip, gold),
    makeSword(30, ember, grip, gold),
  ];
  for (const sword of tiers) {
    sword.visible = false;
    rig.weaponR.add(sword);
    rig.gearTiers.push(sword);
  }

  const blade = glow("#b8fbff", 1.7);
  const twinL = makeSword(12, blade, grip, gold);
  const twinR = makeSword(12, blade, grip, gold);
  twinL.visible = false;
  twinR.visible = false;
  rig.weaponL.add(twinL);
  rig.weaponR.add(twinR);

  const glaive = new THREE.Group();
  put(glaive, GEO.cyl, grip, 0, 0, 12, 0.62, 32, 0.62);
  put(glaive, GEO.box, steel, 0, 0, 29.5, 1.15, 0.24, 11, false);
  const glaiveTip = put(glaive, GEO.cone, steel, 0, 0, 36, 0.7, 3.2, 0.24, false);
  glaiveTip.rotation.x = Math.PI / 2;
  put(glaive, GEO.crescent, gold, 1.6, 0, 28, 3.4, 3.4, 3.4, false).rotation.z = 0.4;
  glaive.visible = false;
  rig.weaponR.add(glaive);

  const chakL = new THREE.Group();
  const chakR = new THREE.Group();
  put(chakL, GEO.torus, ember, 0, 0, 2.2, 5.6, 5.6, 5.6, false).rotation.x = Math.PI / 2;
  put(chakR, GEO.torus, ember, 0, 0, 2.2, 5.6, 5.6, 5.6, false).rotation.x = Math.PI / 2;
  put(chakL, GEO.sphere, gold, 0, 0, 2.2, 0.7, 0.7, 0.7, false);
  put(chakR, GEO.sphere, gold, 0, 0, 2.2, 0.7, 0.7, 0.7, false);
  chakL.visible = false;
  chakR.visible = false;
  rig.weaponL.add(chakL);
  rig.weaponR.add(chakR);

  rig.kits.sword = tiers;
  rig.kits.twinblades = [twinL, twinR];
  rig.kits.glaive = [glaive];
  rig.kits.chakrams = [chakL, chakR];
}

export function createBram(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skin = skinMat("#c99268");
  const hair = std({ color: "#1c1410", roughness: 0.84 });
  const eye = std({ color: "#1a2030", roughness: 0.22, metalness: 0.18 });
  const coat = cloth("#8a4a28", 0.12);
  const plate = metal("#8a8176", 0.28);
  const trim = metal("#ecc56a", 0.22);
  const leather = cloth("#3d2a1c", 0.04);
  const boot = cloth("#241c16", 0.03);
  const helm = metal("#6a645c", 0.26);

  layeredTorso(body, coat, plate, trim, leather, metal("#a33a22", 0.3), 7.3, true);
  humanHead(body, skin, hair, eye, helm, trim);

  const cape = put(body, GEO.cone, cloth("#b43c1c", 0.16), 0, 17.2, -4.6, 9.8, 25.5, 2.8);
  cape.rotation.x = 0.24;
  const capeTails: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const tail = put(body, GEO.plane, cloth(i % 2 ? "#9a3018" : "#c44a24", 0.14), -3.2 + i * 2.1, 16.4, -6.4, 2.4, 14 + i * 0.6, 1, false);
    tail.rotation.x = 0.38;
    (tail.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    capeTails.push(tail);
  }

  const left = makeArm(body, -7.5, plate, plate, skin, 2.15);
  const right = makeArm(body, 7.5, plate, plate, skin, 2.15);
  left.weapon.position.set(-0.4, -9.5, 2.1);
  const legL = makeLeg(body, -3.05, leather, plate, boot, 2.35, true);
  const legR = makeLeg(body, 3.05, leather, plate, boot, 2.35, true);

  const slash = new THREE.Mesh(new THREE.TorusGeometry(20, 1.25, 6, 20, Math.PI * 0.95), glow("#f0b35a", 2.1, 0.58));
  slash.rotation.x = -Math.PI / 2.2;
  slash.position.set(4, 12, 10);
  slash.visible = false;
  root.add(slash);
  addShadow(root, 22, 14);
  root.scale.setScalar(3.28);

  const rig: HeroRig = {
    root,
    body,
    cloak: cape,
    scarf: capeTails,
    weaponL: left.weapon,
    weaponR: right.weapon,
    armL: left.arm,
    armR: right.arm,
    legL,
    legR,
    sigils: [],
    clones: [],
    slash,
    lastAttackCd: 0,
    swing: 0,
    swingDur: 0.28,
    weapon: "rifle",
    kits: {},
    gearTiers: [],
    smooth: freshSmooth(),
  };
  dressBram(rig);
  applyWeapon(rig, "rifle");
  return rig;
}

function dressBram(rig: HeroRig): void {
  const iron = metal("#6e7680", 0.3);
  const steel = metal("#c5ced6", 0.2);
  const wood = cloth("#5a3420", 0.03);
  const gold = metal("#ecc56a", 0.24);
  const ember = glow("#ffb15a", 1.55);
  const frost = glow("#9ad8ff", 1.35);

  const guns = [
    makeGun(20, iron, wood),
    makeGun(22, steel, wood),
    makeGun(24, steel, wood, gold),
    makeGun(21, iron, wood, ember),
    makeGun(27, steel, wood, ember),
  ];
  for (const gun of guns) {
    gun.visible = false;
    rig.weaponR.add(gun);
    rig.gearTiers.push(gun);
  }

  const shield = new THREE.Group();
  const kite = put(shield, GEO.sphere, metal("#3f3834", 0.38), 0, 0.4, 0.4, 7.4, 9.6, 1.5);
  put(shield, GEO.sphere, gold, 0, 0.4, 1.3, 2.2, 2.2, 0.5, false);
  put(shield, GEO.cyl, gold, 0, 0.4, 1.15, 5.4, 0.35, 5.4, false).rotation.x = Math.PI / 2;
  shield.visible = false;
  rig.weaponL.add(shield);
  rig.shield = kite;

  const hammer = new THREE.Group();
  put(hammer, GEO.cyl, wood, 0, 0, 9, 0.95, 20, 0.95);
  put(hammer, GEO.sphere, iron, 0, 0, 19.4, 5.4, 3.6, 3.6);
  put(hammer, GEO.box, frost, 0, 0, 19.4, 11.4, 1.2, 6.6, false);
  hammer.visible = false;
  rig.weaponR.add(hammer);

  const halberd = new THREE.Group();
  put(halberd, GEO.cyl, gold, 0, 0, 16, 0.62, 38, 0.62);
  put(halberd, GEO.cone, glow("#e8c27a", 1.45), 0, 0, 36.5, 1.8, 8.4, 1.8, false).rotation.x = Math.PI / 2;
  put(halberd, GEO.box, steel, 2.4, 0, 32.5, 4.6, 0.28, 3.4, false);
  halberd.visible = false;
  rig.weaponR.add(halberd);

  const bash = new THREE.Group();
  put(bash, GEO.cyl, gold, 0, 0, 6.4, 0.95, 14, 0.95);
  put(bash, GEO.sphere, iron, 0, 0, 14.2, 3.6, 2.6, 2.8);
  bash.visible = false;
  rig.weaponR.add(bash);

  rig.kits.rifle = guns;
  rig.kits.aegis = [shield, bash];
  rig.kits.greathammer = [hammer];
  rig.kits.halberd = [halberd];
}

export function applyWeapon(rig: HeroRig, weapon: WeaponId, tier = 1): void {
  rig.weapon = weapon;
  for (const [id, parts] of Object.entries(rig.kits)) {
    const on = id === weapon;
    for (const part of parts ?? []) part.visible = on;
  }
  if (weapon === "sword" || weapon === "rifle") {
    const parts = rig.kits[weapon] ?? [];
    parts.forEach((part, i) => {
      part.visible = i === Math.max(0, Math.min(parts.length - 1, tier - 1));
    });
  }
}

export function updateHero(rig: HeroRig, p: Player, time: number, dt: number, weapon?: WeaponId, evolved = false, tier = 1): void {
  if (weapon) applyWeapon(rig, weapon, tier);
  rig.root.userData.evolved = evolved;
  const aura = rig.root.getObjectByName("evo-aura");
  if (evolved && !aura) {
    const ring = new THREE.Mesh(GEO.torus, glow(p.id === "vex" ? "#ffb15a" : "#9ad8ff", 2.2, 0.8));
    ring.name = "evo-aura";
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 8;
    ring.scale.setScalar(16);
    rig.root.add(ring);
  }
  if (aura) {
    aura.visible = evolved;
    aura.rotation.z = time * 2.4;
  }
  rig.root.position.set(p.x, 0, p.y);
  const yaw = facingYaw(p.facing);
  if (!rig.smooth.yawReady) {
    rig.smooth.yaw = yaw;
    rig.smooth.yawReady = true;
  } else {
    rig.smooth.yaw = dampAngle(rig.smooth.yaw, yaw, 12, dt);
  }
  rig.root.rotation.y = rig.smooth.yaw;
  const speed = Math.hypot(p.vx, p.vy);
  const dur = swingDuration(weapon ?? rig.weapon);
  if (p.attackCd > rig.lastAttackCd + 0.04) {
    rig.swing = dur;
    rig.swingDur = dur;
  }
  rig.lastAttackCd = p.attackCd;
  if (rig.swing > 0) rig.swing = Math.max(0, rig.swing - dt);
  const swinging = rig.swing > 0 && rig.swingDur > 0;
  const pose = heroPose({
    id: p.id,
    weapon: weapon ?? rig.weapon,
    moving: speed > 18,
    speed,
    dashing: p.dashTimer > 0,
    guarding: p.shieldUp || p.parryWindow > 0,
    swingT: swinging ? 1 - rig.swing / rig.swingDur : 0,
    swinging,
    combo: p.combo,
    time,
    hurt: p.hurtFlash > 0,
    downed: p.state === "soulBleed",
  });
  dampHero(rig, pose, dt);

  if (rig.shield) {
    const mat = rig.shield.material as THREE.MeshStandardMaterial;
    const up = p.shieldUp || p.parryWindow > 0;
    mat.opacity = up ? 0.95 : 0.78;
    mat.emissiveIntensity = p.parryWindow > 0 ? 3.8 : up ? 2.5 : 1.2;
    rig.weaponL.scale.setScalar(up ? 1.12 : 1);
  }

  rig.root.visible = p.state !== "dead";
  const squash = p.hurtFlash > 0 ? Math.min(1, p.hurtFlash / 0.08) : 0;
  const dash = p.dashTimer > 0 ? Math.min(1, p.dashTimer / 0.14) : 0;
  const land = speed < 8 && rig.smooth.bob < -0.02 ? 0.08 : 0;
  const base = p.id === "bram" ? 3.28 : 3.22;
  const grow = (p.iframe > 0 ? 1.02 : 1) * (1 + squash * 0.05);
  rig.root.scale.set(
    base * grow * (1 + dash * 0.1 + land),
    base * grow * (1 - squash * 0.1 - dash * 0.08 - land * 0.7),
    base * grow * (1 + dash * 0.14),
  );
}

export function dampHero(rig: HeroRig, pose: ReturnType<typeof heroPose>, dt: number): void {
  const s = rig.smooth;
  const leanRate = rig.weapon === "greathammer" ? 7 : 11;
  s.lean = expDamp(s.lean, pose.lean - pose.brace * 0.22, leanRate, dt);
  s.bob = expDamp(s.bob, pose.bob, 10, dt);
  s.shoulder = expDamp(s.shoulder, pose.shoulder, 7, dt);
  s.armLX = expDamp(s.armLX, pose.armLX, 15, dt);
  s.armLY = expDamp(s.armLY, pose.armLY, 15, dt);
  s.armRX = expDamp(s.armRX, pose.armRX, 15, dt);
  s.armRY = expDamp(s.armRY, pose.armRY, 15, dt);
  s.slash = expDamp(s.slash, pose.slash, 16, dt);
  s.brace = expDamp(s.brace, pose.brace, 12, dt);
  rig.body.position.y = s.bob * (pose.style.startsWith("grounded") ? 4.2 : 6.2) + pose.drop;
  rig.body.rotation.x = s.lean;
  rig.body.rotation.z = s.shoulder;
  rig.cloak.rotation.x = 0.16 + s.lean * 0.95;
  rig.cloak.rotation.z = s.shoulder * 0.55 + Math.sin(performance.now() / 280) * 0.03;
  let lead = s.lean;
  for (let i = 0; i < rig.scarf.length; i++) {
    const target = (pose.scarf[i] ?? 0.4) + lead * 0.35;
    const prev = s.scarf[i] ?? target;
    const next = expDamp(prev, i === 0 ? target : (s.scarf[i - 1] ?? target) * 0.72 + target * 0.28, i === 0 ? 8 : 4.2, dt);
    s.scarf[i] = next;
    const seg = rig.scarf[i];
    if (!seg) continue;
    seg.rotation.x = next;
    lead = next;
  }
  rig.legL.rotation.x = expDamp(rig.legL.rotation.x, pose.stride * 0.68 + pose.drop * 0.04, 13, dt);
  rig.legR.rotation.x = expDamp(rig.legR.rotation.x, -pose.stride * 0.68 + pose.drop * 0.04, 13, dt);
  rig.armL.rotation.x = s.armLX;
  rig.armL.rotation.y = s.armLY;
  rig.armR.rotation.x = s.armRX;
  rig.armR.rotation.y = s.armRY;
  const show = s.slash > 0.08;
  rig.slash.visible = show;
  rig.slash.rotation.z = s.slash * 1.4;
  (rig.slash.material as THREE.MeshStandardMaterial).opacity = Math.min(0.9, s.slash * 0.7);
  if (rig.slashB) {
    rig.slashB.visible = show;
    rig.slashB.rotation.z = 0.8 - s.slash;
    (rig.slashB.material as THREE.MeshStandardMaterial).opacity = Math.min(0.8, s.slash * 0.55);
  }
}

export function idleHero(rig: HeroRig, id: "vex" | "bram", weapon: WeaponId, time: number, dt: number, tier = 1): void {
  applyWeapon(rig, weapon, tier);
  const pose = heroPose({
    id,
    weapon,
    moving: false,
    speed: 0,
    dashing: false,
    guarding: false,
    swingT: 0,
    swinging: false,
    combo: 0,
    time,
  });
  dampHero(rig, pose, dt);
}
