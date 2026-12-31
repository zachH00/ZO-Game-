import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { facingYaw } from "./coords";
import type { Player } from "../sim/types";
import type { WeaponId } from "../sim/weapons";
import { dampAngle, expDamp, heroPose, swingDuration } from "./motion";
import { refreshWeaponInk } from "./ink";
import { SCULPT, clothSheet, mergeStaticMeshes } from "./sculpt";
import { modelGeo } from "./models";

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
  return std({ color, roughness: 0.78, metalness: 0.04, emissive: color, emissiveIntensity: emit, vertexColors: true });
}

function metal(color: string, rough = 0.3): THREE.MeshStandardMaterial {
  return std({ color, roughness: rough, metalness: 0.78, emissive: color, emissiveIntensity: 0.08, vertexColors: true });
}

function skinMat(color: string): THREE.MeshStandardMaterial {
  return std({ color, roughness: 0.58, metalness: 0.02, vertexColors: true });
}

function limb(parent: THREE.Object3D, mat: THREE.Material, file: string, part: "arm" | "leg", y: number, r: number, len: number): THREE.Mesh {
  const meshGeo = modelGeo(file, part);
  if (meshGeo) return put(parent, meshGeo, mat, 0, 0, 0, 1, 1, 1);
  return put(parent, SCULPT.limb, mat, 0, y - len * 0.42, 0, r * 1.05, (len * 1.55) / 6.7, r * 1.05);
}

function clothTails(
  body: THREE.Group,
  colors: string[],
  count: number,
  origin: { x: number; y: number; z: number; w: number; h: number; step: number },
): { tails: THREE.Object3D[]; mesh: THREE.InstancedMesh } {
  const mat = cloth(colors[0]!, 0.18);
  (mat as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  const mesh = new THREE.InstancedMesh(GEO.plane, mat, count);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  mesh.frustumCulled = false;
  mesh.userData.dynamic = true;
  mesh.castShadow = false;
  const tails: THREE.Object3D[] = [];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const tail = new THREE.Object3D();
    tail.position.set(origin.x + i * origin.step, origin.y - i * 0.15, origin.z);
    tail.rotation.x = 0.4;
    tail.scale.set(origin.w, origin.h + i * 0.45, 1);
    body.add(tail);
    tails.push(tail);
    tint.set(colors[i % colors.length]!);
    mesh.setColorAt(i, tint);
    dummy.position.copy(tail.position);
    dummy.rotation.copy(tail.rotation);
    dummy.scale.copy(tail.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  body.add(mesh);
  return { tails, mesh };
}

function syncClothTails(rig: HeroRig): void {
  const mesh = rig.root.userData.tailMesh as THREE.InstancedMesh | undefined;
  if (!mesh) return;
  for (let i = 0; i < rig.scarf.length; i++) {
    const tail = rig.scarf[i]!;
    tail.updateMatrix();
    mesh.setMatrixAt(i, tail.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function slashRibbon(color: string, radius: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 1.05, 6, 22, Math.PI * 1.2), glow(color, 2.4, 0.72));
  m.rotation.x = -Math.PI / 2.15;
  m.position.set(0, 18, 12);
  m.visible = false;
  return m;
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
  const vexHead = modelGeo("vex.glb", "head");
  const bramHelm = modelGeo("bram.glb", "helm");
  if (helm && bramHelm) {
    put(body, bramHelm, helm, 0, 0, 0, 1, 1, 1);
  } else if (!helm && vexHead) {
    put(body, vexHead, skin, 0, 0, 0, 1, 1, 1);
  } else {
    put(body, GEO.cyl, skin, 0, 28.4, 0.15, 1.55, 2.8, 1.55);
    put(body, SCULPT.vexHead, skin, 0, 29.4, 0.28, 1.08, 1.12, 1.08);
    put(body, GEO.sphere, skin, 0, 31.95, 4.15, 0.72, 0.95, 1.15);
  }
  put(body, GEO.sphere, white, -1.15, 32.4, 2.55, 0.62, 0.48, 0.24);
  put(body, GEO.sphere, white, 1.15, 32.4, 2.55, 0.62, 0.48, 0.24);
  put(body, GEO.sphere, eye, -1.15, 32.35, 2.75, 0.3, 0.32, 0.16);
  put(body, GEO.sphere, eye, 1.15, 32.35, 2.75, 0.3, 0.32, 0.16);
  const browL = put(body, GEO.box, brow, -1.15, 33.15, 2.6, 1.2, 0.2, 0.2);
  const browR = put(body, GEO.box, brow, 1.15, 33.15, 2.6, 1.2, 0.2, 0.2);
  browL.rotation.z = 0.22;
  browR.rotation.z = -0.22;
  put(body, GEO.box, lip, 0, 30.55, 2.7, 1.05, 0.16, 0.14);
  if (helm) {
    if (!bramHelm) {
      put(body, SCULPT.bramHelm, helm, 0, 30.4, -0.1, 1.12, 1.08, 1.12);
      put(body, GEO.box, helm, 0, 33.15, 4.35, 9.4, 1.35, 2.1);
      put(body, GEO.box, BROW_MAT, 0, 33.55, 5.15, 7.6, 0.72, 0.36);
      put(body, SCULPT.pauldron, helm, -5.35, 32.2, 0.15, 1.15, 1.35, 1.2);
      put(body, SCULPT.pauldron, helm, 5.35, 32.2, 0.15, 1.15, 1.35, 1.2);
      put(body, GEO.cyl, helm, 0, 38.35, -0.25, 4.4, 1.05, 4.1);
      put(body, SCULPT.bramHelm, helm, 0, 31.1, -3.6, 0.92, 0.72, 0.55);
      if (crest) {
        put(body, GEO.box, crest, 0, 39.55, -0.1, 8.6, 0.42, 7.2);
        put(body, GEO.box, crest, 0, 41.7, -0.15, 1.25, 5.4, 6.4);
        put(body, GEO.cone, crest, 0, 45.1, -0.15, 0.92, 3.1, 0.92);
      }
    }
  } else if (modelGeo("vex.glb", "hair")) {
    put(body, modelGeo("vex.glb", "hair")!, hair, 0, 0, 0, 1, 1, 1);
  } else {
    put(body, GEO.cone, hair, -0.35, 39.4, -0.55, 2.15, 10.4, 2.05).rotation.z = 0.22;
    put(body, GEO.cone, hair, -3.85, 34.6, -0.25, 1.15, 8.2, 1.15).rotation.z = 0.72;
    put(body, GEO.cone, hair, 3.45, 34.8, -0.35, 1.05, 7.4, 1.05).rotation.z = -0.66;
    put(body, GEO.cone, hair, 0.15, 34.6, -4.15, 1.85, 9.2, 1.55).rotation.x = 0.72;
    put(body, GEO.capsule, hair, 0.1, 28.4, -4.55, 0.82, 8.6, 0.82);
    put(body, GEO.cone, hair, 1.95, 37.4, 1.55, 0.92, 5.4, 0.72).rotation.x = -0.62;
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
  const sculpted = modelGeo(heavy ? "bram.glb" : "vex.glb", "torso");
  if (sculpted) put(body, sculpted, clothMat, 0, 0, 0, 1, 1, 1);
  else put(body, heavy ? SCULPT.bramTorso : SCULPT.vexTorso, clothMat, 0, heavy ? 8.2 : 9.0, 0.08, heavy ? 0.92 : 0.96, heavy ? 0.94 : 1.02, heavy ? 0.82 : 0.78);
  if (!sculpted) put(body, heavy ? SCULPT.bramTorso : SCULPT.vexTorso, plate, 0, heavy ? 14.8 : 16.6, 1.55, heavy ? 0.72 : 0.62, heavy ? 0.42 : 0.38, 0.28);
  put(body, GEO.cyl, leather, 0, 13.4, 0.12, wide * (heavy ? 0.62 : 0.38), 1.6, wide * (heavy ? 0.46 : 0.28));
  put(body, GEO.box, trim, 0, 13.55, wide * 0.34, wide * 0.4, 0.42, 0.32);
  const pad = modelGeo(heavy ? "bram.glb" : "vex.glb", "pauldron") ?? SCULPT.pauldron;
  const padScale = modelGeo(heavy ? "bram.glb" : "vex.glb", "pauldron") ? 1 : heavy ? 1.55 : 0.85;
  const left = put(body, pad, pauldron, -wide * (heavy ? 1.12 : 0.98), 23.6, 0.1, padScale, modelGeo(heavy ? "bram.glb" : "vex.glb", "pauldron") ? 1 : heavy ? 1.15 : 0.72, modelGeo(heavy ? "bram.glb" : "vex.glb", "pauldron") ? 1 : heavy ? 1.45 : 0.95);
  const right = put(body, pad, pauldron, wide * (heavy ? 1.12 : 0.98), 23.6, 0.1, padScale, modelGeo(heavy ? "bram.glb" : "vex.glb", "pauldron") ? 1 : heavy ? 1.15 : 0.72, modelGeo(heavy ? "bram.glb" : "vex.glb", "pauldron") ? 1 : heavy ? 1.45 : 0.95);
  left.rotation.z = heavy ? 0.18 : 0.72;
  left.rotation.x = -0.16;
  right.rotation.z = heavy ? -0.18 : -0.72;
  right.rotation.x = -0.16;
  if (!sculpted) {
    put(body, GEO.torus, trim, -wide * (heavy ? 1.12 : 0.98), 24.7, 0.1, heavy ? 2.4 : 1.15, heavy ? 2.4 : 1.15, heavy ? 2.4 : 1.15).rotation.x = Math.PI / 2;
    put(body, GEO.torus, trim, wide * (heavy ? 1.12 : 0.98), 24.7, 0.1, heavy ? 2.4 : 1.15, heavy ? 2.4 : 1.15, heavy ? 2.4 : 1.15).rotation.x = Math.PI / 2;
  }
  put(body, GEO.box, trim, 0, 25.55, 1.55, wide * 0.42, 0.32, 0.4);
  if (!sculpted) {
    if (heavy) {
      put(body, SCULPT.bramTorso, plate, 0, 13.4, 2.15, 0.62, 0.28, 0.22);
      put(body, SCULPT.bramTorso, plate, 0, 8.8, -1.85, 0.88, 0.55, 0.42);
    } else {
      put(body, GEO.cone, clothMat, 0, 27.1, 0.35, wide * 0.36, 4.1, wide * 0.28);
      put(body, GEO.cone, clothMat, 0, 10.8, 0.12, wide * 0.52, 7.6, wide * 0.32);
    }
  } else if (heavy) {
    put(body, GEO.box, plate, 0, 16.2, 3.4, 7.4, 5.2, 0.7);
  } else {
    put(body, GEO.box, plate, 0, 18.4, 2.15, 3.6, 4.4, 0.45);
  }
}

function makeSword(len: number, blade: THREE.Material, grip: THREE.Material, guard: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  put(g, GEO.sphere, guard, 0, 0, 0.2, 0.62, 0.62, 0.62, false);
  put(g, GEO.cyl, grip, 0, 0, 2.1, 0.38, 3.6, 0.38, false);
  put(g, GEO.box, guard, 0, 0, 4.15, 4.4, 0.38, 0.72, false);
  put(g, GEO.box, blade, 0, 0, 4.4 + len * 0.48, 0.28, 0.08, len, false);
  const tip = put(g, GEO.cone, blade, 0, 0, 4.4 + len, 0.2, 2.4, 0.08, false);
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
  put(arm, SCULPT.pauldron, plate, 0, -0.4, 0, thick * 0.55, thick * 0.42, thick * 0.55);
  limb(arm, clothMat, thick > 2 ? "bram.glb" : "vex.glb", "arm", -4.5, thick * 0.78, thick * 3.5);
  put(arm, GEO.sphereHi, skin, 0, -8.85, 0.35, thick * 0.72, thick * 0.64, thick * 0.78);
  const weapon = new THREE.Group();
  weapon.position.set(0, -9.5, 1.15);
  arm.add(weapon);
  return { arm, weapon };
}

function makeLeg(body: THREE.Group, x: number, clothMat: THREE.Material, plate: THREE.Material, boot: THREE.Material, thick: number, greave: boolean): THREE.Group {
  const leg = new THREE.Group();
  leg.position.set(x, 12.4, 0.2);
  body.add(leg);
  const file = thick > 2 ? "bram.glb" : "vex.glb";
  limb(leg, clothMat, file, "leg", -4.7, thick, thick * 3.7);
  if (greave && !modelGeo(file, "leg")) put(leg, SCULPT.limb, plate, 0, -7.2, 0.28, thick * 1.05, (thick * 2.4) / 6.7, thick * 1.05);
  const bootGeo = modelGeo(file, "boot");
  if (bootGeo) put(leg, bootGeo, boot, 0, -9.2, 0.15, 1, 1, 1);
  else put(leg, SCULPT.boot, boot, 0, -10.2, 0.7, thick * 1.05, thick * 0.72, thick * 1.2);
  return leg;
}

export function createVex(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skin = skinMat("#e0ae86");
  const hair = std({ color: "#24160f", roughness: 0.82 });
  const eye = std({ color: "#163044", roughness: 0.22, metalness: 0.18 });
  const tunic = cloth("#1f96a8", 0.24);
  const plate = metal("#7aa8b0", 0.28);
  const trim = metal("#d8c48a", 0.18);
  const leather = cloth("#243038", 0.04);
  const boot = cloth("#1a2428", 0.03);

  layeredTorso(body, tunic, plate, trim, leather, metal("#2aa0b0", 0.32), 4.15, false);
  humanHead(body, skin, hair, eye);

  const cloak = new THREE.Mesh(clothSheet(3.2, 11.2, 5, 7, 0.16), cloth("#146878", 0.18));
  cloak.position.set(0.05, 18.6, -2.6);
  cloak.rotation.x = 0.22;
  cloak.userData.noInk = true;
  cloak.castShadow = true;
  cloak.userData.dynamic = true;
  body.add(cloak);

  const scarfKit = clothTails(body, ["#d8f4f8", "#3cb4c4"], 5, { x: -1.6, y: 24.2, z: -3.6, w: 0.85, h: 8.4, step: 0.7 });
  const scarf = scarfKit.tails;
  root.userData.tailMesh = scarfKit.mesh;

  const left = makeArm(body, -4.85, tunic, plate, skin, 1.38);
  const right = makeArm(body, 4.85, tunic, plate, skin, 1.38);
  const legL = makeLeg(body, -1.85, leather, plate, boot, 1.42, true);
  const legR = makeLeg(body, 1.85, leather, plate, boot, 1.42, true);

  const slash = slashRibbon("#d8f4ff", 18);
  const slashB = slashRibbon("#ffe7a3", 16);
  slashB.rotation.z = 0.7;
  slashB.visible = false;
  root.add(slash, slashB);
  root.scale.set(3.15, 3.55, 3.15);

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
  mergeStaticMeshes(body, [cloak, left.arm, right.arm, legL, legR, scarfKit.mesh]);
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
  const coat = cloth("#c42228", 0.2);
  const plate = metal("#8a7068", 0.28);
  const trim = metal("#e8c27a", 0.18);
  const leather = cloth("#3a1814", 0.04);
  const boot = cloth("#241210", 0.03);
  const helm = metal("#6a4038", 0.26);

  layeredTorso(body, coat, plate, trim, leather, metal("#d42828", 0.28), 11.2, true);
  humanHead(body, skin, hair, eye, helm, trim);
  put(body, GEO.box, leather, 0, 16.8, 0.15, 12.4, 1.35, 8.6);

  const cape = new THREE.Mesh(clothSheet(8.4, 12.2, 6, 7, 0.2), cloth("#c41e24", 0.16));
  cape.position.set(0, 16.2, -4.2);
  cape.rotation.x = 0.16;
  cape.userData.noInk = true;
  cape.castShadow = true;
  cape.userData.dynamic = true;
  body.add(cape);
  put(body, modelGeo("bram.glb", "torso") ?? SCULPT.bramTorso, plate, 0, modelGeo("bram.glb", "torso") ? 0 : 10.2, modelGeo("bram.glb", "torso") ? -0.15 : -4.4, modelGeo("bram.glb", "torso") ? 1.02 : 0.92, modelGeo("bram.glb", "torso") ? 0.92 : 0.78, modelGeo("bram.glb", "torso") ? 0.42 : 0.38);
  const capeKit = clothTails(body, ["#e03030", "#9a181c"], 4, { x: -3.4, y: 14.8, z: -5.2, w: 2.1, h: 10.4, step: 2.2 });
  const capeTails = capeKit.tails;
  root.userData.tailMesh = capeKit.mesh;

  const left = makeArm(body, -9.15, plate, plate, skin, 2.72);
  const right = makeArm(body, 9.15, plate, plate, skin, 2.72);
  left.weapon.position.set(-0.4, -9.5, 2.1);
  const legL = makeLeg(body, -3.85, leather, plate, boot, 2.95, true);
  const legR = makeLeg(body, 3.85, leather, plate, boot, 2.95, true);

  const slash = new THREE.Mesh(new THREE.TorusGeometry(20, 1.25, 6, 20, Math.PI * 0.95), glow("#f0b35a", 2.1, 0.58));
  slash.rotation.x = -Math.PI / 2.2;
  slash.position.set(4, 12, 10);
  slash.visible = false;
  root.add(slash);
  root.scale.set(3.45, 3.35, 3.35);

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
  mergeStaticMeshes(body, [cape, left.arm, right.arm, legL, legR, capeKit.mesh]);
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
  if (rig.root.userData.inked) refreshWeaponInk(rig);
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
    const mat = rig.shield.material as THREE.MeshStandardMaterial | THREE.MeshToonMaterial;
    const up = p.shieldUp || p.parryWindow > 0;
    mat.opacity = up ? 0.95 : 0.78;
    mat.emissiveIntensity = p.parryWindow > 0 ? 3.8 : up ? 2.5 : 1.2;
    rig.weaponL.scale.setScalar(up ? 1.12 : 1);
  }

  rig.root.visible = p.state !== "dead";
  const squash = p.hurtFlash > 0 ? Math.min(1, p.hurtFlash / 0.08) : 0;
  const dash = p.dashTimer > 0 ? Math.min(1, p.dashTimer / 0.14) : 0;
  const land = speed < 8 && rig.smooth.bob < -0.02 ? 0.08 : 0;
  const grow = (p.iframe > 0 ? 1.02 : 1) * (1 + squash * 0.05);
  const sx = p.id === "bram" ? 3.45 : 3.15;
  const sy = p.id === "bram" ? 3.35 : 3.55;
  const sz = p.id === "bram" ? 3.35 : 3.15;
  rig.root.scale.set(
    sx * grow * (1 + dash * 0.1 + land),
    sy * grow * (1 - squash * 0.1 - dash * 0.08 - land * 0.7),
    sz * grow * (1 + dash * 0.14),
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
  syncClothTails(rig);
  rig.legL.rotation.x = expDamp(rig.legL.rotation.x, pose.stride * 0.68 + pose.drop * 0.04, 13, dt);
  rig.legR.rotation.x = expDamp(rig.legR.rotation.x, -pose.stride * 0.68 + pose.drop * 0.04, 13, dt);
  rig.armL.rotation.x = s.armLX;
  rig.armL.rotation.y = s.armLY;
  rig.armR.rotation.x = s.armRX;
  rig.armR.rotation.y = s.armRY;
  const show = s.slash > 0.08;
  rig.slash.visible = show;
  rig.slash.rotation.z = s.slash * 1.4;
  (rig.slash.material as THREE.MeshStandardMaterial).opacity = Math.min(0.82, s.slash * 0.68);
  if (rig.slashB) rig.slashB.visible = false;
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
