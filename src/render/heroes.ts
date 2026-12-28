import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { facingYaw } from "./coords";
import type { Player } from "../sim/types";
import type { WeaponId } from "../sim/weapons";
import { expDamp, heroPose, swingDuration } from "./motion";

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
}

function freshSmooth(): HeroSmooth {
  return { lean: 0, bob: 0, shoulder: 0, armLX: 0, armLY: 0, armRX: 0, armRY: 0, slash: 0, brace: 0, scarf: [0, 0, 0, 0, 0, 0] };
}

function limb(parent: THREE.Object3D, mat: THREE.Material, y: number, sx: number, sy: number): THREE.Mesh {
  return put(parent, GEO.capsule, mat, 0, y, 0, sx, sy, sx);
}

function slashRibbon(color: string): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(18, 1.15, 8, 28, Math.PI * 1.15), glow(color, 2.8, 0.78));
  m.rotation.x = -Math.PI / 2.15;
  m.position.set(0, 18, 10);
  m.visible = false;
  return m;
}

function humanHead(body: THREE.Group, skin: THREE.Material, hair: THREE.Material, eye: THREE.Material, helm?: THREE.Material): void {
  put(body, GEO.cyl, skin, 0, 27.2, 0.2, 1.7, 3.2, 1.7);
  put(body, GEO.sphereHi, skin, 0, 31.4, 0.4, 3.7, 4.3, 3.8);
  put(body, GEO.sphere, skin, 0, 30.5, 3.7, 0.85, 1.05, 1.25);
  put(body, GEO.sphere, std({ color: "#f4efe8", roughness: 0.3 }), -1.25, 31.9, 3.25, 0.55, 0.42, 0.28);
  put(body, GEO.sphere, std({ color: "#f4efe8", roughness: 0.3 }), 1.25, 31.9, 3.25, 0.55, 0.42, 0.28);
  put(body, GEO.sphere, eye, -1.25, 31.9, 3.45, 0.28, 0.28, 0.18);
  put(body, GEO.sphere, eye, 1.25, 31.9, 3.45, 0.28, 0.28, 0.18);
  put(body, GEO.box, hair, -1.25, 32.45, 3.2, 1.1, 0.22, 0.18);
  put(body, GEO.box, hair, 1.25, 32.45, 3.2, 1.1, 0.22, 0.18);
  put(body, GEO.box, std({ color: "#8a4a42", roughness: 0.55 }), 0, 29.7, 3.35, 1.3, 0.28, 0.22);
  if (helm) {
    put(body, GEO.sphere, helm, 0, 32.6, -0.2, 4.1, 3.4, 4.2);
    put(body, GEO.box, helm, 0, 31.4, 3.4, 5.4, 1.1, 1.2);
  } else {
    put(body, GEO.sphere, hair, 0, 33.4, -0.4, 3.8, 2.8, 3.9);
    put(body, GEO.sphere, hair, -2.6, 31.6, -0.4, 1.5, 2.4, 2.2);
    put(body, GEO.sphere, hair, 2.6, 31.6, -0.4, 1.5, 2.4, 2.2);
  }
}

function armoredTorso(body: THREE.Group, cloth: THREE.Material, plate: THREE.Material, trim: THREE.Material, wide: number): void {
  put(body, GEO.cyl, cloth, 0, 18.6, 0, wide * 0.72, 12.8, wide * 0.55);
  put(body, GEO.box, plate, 0, 20.4, 1.6, wide * 1.15, 9.2, 3.4);
  put(body, GEO.box, trim, 0, 24.2, 2.4, wide * 0.9, 1.1, 1.1);
  put(body, GEO.box, plate, 0, 13.4, 0.2, wide * 1.2, 3.4, wide * 0.7);
  put(body, GEO.sphere, plate, -wide * 0.95, 24.2, 0.2, 3.1, 2.4, 2.8);
  put(body, GEO.sphere, plate, wide * 0.95, 24.2, 0.2, 3.1, 2.4, 2.8);
}

function makeSword(len: number, blade: THREE.Material, grip: THREE.Material, guard: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  put(g, GEO.cyl, grip, 0, 0, 1.4, 0.55, 4.4, 0.55, false);
  put(g, GEO.box, guard, 0, 0, 3.8, 5.4, 0.7, 1.1, false);
  put(g, GEO.box, blade, 0, 0, 4.2 + len * 0.5, 1.15, 0.28, len, false);
  const tip = put(g, GEO.cone, blade, 0, 0, 4.2 + len, 0.7, 2.6, 0.28, false);
  tip.rotation.x = Math.PI / 2;
  return g;
}

function makeGun(len: number, metal: THREE.Material, wood: THREE.Material, glowMat?: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  put(g, GEO.box, wood, 0, -1.4, 1.2, 1.5, 3.4, 3.2, false);
  put(g, GEO.cyl, metal, 0, 0.4, 4 + len * 0.35, 0.7, len, 0.7, false).rotation.x = Math.PI / 2;
  put(g, GEO.box, metal, 0, 0.6, 2.2, 1.8, 1.6, 4.2, false);
  put(g, GEO.cyl, metal, 0, 0.4, 4 + len * 0.7, 0.95, 1.4, 0.95, false).rotation.x = Math.PI / 2;
  if (glowMat) put(g, GEO.sphere, glowMat, 0, 0.4, 4 + len * 0.78, 0.35, 0.35, 0.35, false);
  return g;
}

export function createVex(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skin = std({ color: "#d7a07a", roughness: 0.62, metalness: 0.04 });
  const hair = std({ color: "#2a1a12", roughness: 0.78 });
  const eye = std({ color: "#1a2430", roughness: 0.25, metalness: 0.2 });
  const cloth = std({ color: "#2a4a58", roughness: 0.7 });
  const plate = std({ color: "#6d7c86", roughness: 0.32, metalness: 0.78 });
  const trim = std({ color: "#c9a15a", roughness: 0.28, metalness: 0.86 });
  const leather = std({ color: "#3a2a22", roughness: 0.58, metalness: 0.18 });
  const boot = std({ color: "#2a221c", roughness: 0.5, metalness: 0.22 });

  armoredTorso(body, cloth, plate, trim, 6.4);
  humanHead(body, skin, hair, eye);

  const cloak = put(body, GEO.plane, std({ color: "#1a3038", roughness: 0.82, side: THREE.DoubleSide }), 0.4, 17.2, -4.4, 12, 20, 1);
  cloak.rotation.x = 0.16;

  const scarf: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const tail = put(body, GEO.plane, std({ color: i % 2 ? "#3d6a78" : "#c9a15a", roughness: 0.7, side: THREE.DoubleSide }), -2.2 + i * 1.4, 24.4, -4.6, 1.8, 10, 1, false);
    tail.rotation.x = 0.4;
    scarf.push(tail);
  }

  const armL = new THREE.Group();
  armL.position.set(-6.4, 23.4, 0.3);
  body.add(armL);
  put(armL, GEO.sphere, plate, 0, 0.2, 0, 2.2, 2.1, 2.1);
  limb(armL, cloth, -4.4, 1.7, 7.2);
  put(armL, GEO.sphere, skin, 0, -8.6, 0.3, 1.45, 1.45, 1.45);
  const weaponL = new THREE.Group();
  weaponL.position.set(0, -9.4, 1.2);
  armL.add(weaponL);

  const armR = new THREE.Group();
  armR.position.set(6.4, 23.4, 0.3);
  body.add(armR);
  put(armR, GEO.sphere, plate, 0, 0.2, 0, 2.2, 2.1, 2.1);
  limb(armR, cloth, -4.4, 1.7, 7.2);
  put(armR, GEO.sphere, skin, 0, -8.6, 0.3, 1.45, 1.45, 1.45);
  const weaponR = new THREE.Group();
  weaponR.position.set(0, -9.4, 1.2);
  armR.add(weaponR);

  const legL = new THREE.Group();
  legL.position.set(-2.5, 12.2, 0.2);
  body.add(legL);
  limb(legL, leather, -4.6, 2.15, 8.4);
  put(legL, GEO.box, boot, 0, -9.4, 1.1, 2.6, 2.1, 4.8);

  const legR = new THREE.Group();
  legR.position.set(2.5, 12.2, 0.2);
  body.add(legR);
  limb(legR, leather, -4.6, 2.15, 8.4);
  put(legR, GEO.box, boot, 0, -9.4, 1.1, 2.6, 2.1, 4.8);

  const slash = slashRibbon("#d8f4ff");
  const slashB = slashRibbon("#ffe7a3");
  slashB.rotation.z = 0.7;
  root.add(slash, slashB);

  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.42 }), 0, 0.4, 0, 13, 8, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(2.55);

  const rig: HeroRig = {
    root,
    body,
    cloak,
    scarf,
    weaponL,
    weaponR,
    armL,
    armR,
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
  const steel = std({ color: "#c5d0d8", roughness: 0.22, metalness: 0.92 });
  const iron = std({ color: "#8a9098", roughness: 0.34, metalness: 0.8 });
  const gold = std({ color: "#e8c27a", roughness: 0.24, metalness: 0.9 });
  const ember = glow("#ffb15a", 1.6);
  const grip = std({ color: "#3a2418", roughness: 0.6 });

  const tiers = [
    makeSword(16, iron, grip, iron),
    makeSword(18, steel, grip, gold),
    makeSword(20, steel, grip, gold),
    makeSword(22, glow("#d8f4ff", 0.7), grip, gold),
    makeSword(24, ember, grip, gold),
  ];
  for (const sword of tiers) {
    sword.visible = false;
    rig.weaponR.add(sword);
    rig.gearTiers.push(sword);
  }

  const blade = glow("#b8fbff", 1.6);
  const twinL = makeSword(10, blade, grip, gold);
  const twinR = makeSword(10, blade, grip, gold);
  twinL.visible = false;
  twinR.visible = false;
  rig.weaponL.add(twinL);
  rig.weaponR.add(twinR);

  const glaive = new THREE.Group();
  put(glaive, GEO.cyl, grip, 0, 0, 10, 0.7, 28, 0.7);
  put(glaive, GEO.box, steel, 0, 0, 26, 1.2, 0.3, 10, false);
  glaive.visible = false;
  rig.weaponR.add(glaive);

  const chakL = new THREE.Group();
  const chakR = new THREE.Group();
  put(chakL, GEO.torus, ember, 0, 0, 2, 5.2, 5.2, 5.2, false).rotation.x = Math.PI / 2;
  put(chakR, GEO.torus, ember, 0, 0, 2, 5.2, 5.2, 5.2, false).rotation.x = Math.PI / 2;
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

  const skin = std({ color: "#c48a62", roughness: 0.6, metalness: 0.04 });
  const hair = std({ color: "#1c1410", roughness: 0.8 });
  const eye = std({ color: "#1a2030", roughness: 0.25, metalness: 0.2 });
  const cloth = std({ color: "#4a3020", roughness: 0.72 });
  const plate = std({ color: "#7a746c", roughness: 0.3, metalness: 0.82 });
  const trim = std({ color: "#e8c27a", roughness: 0.24, metalness: 0.9 });
  const leather = std({ color: "#3a281c", roughness: 0.55 });
  const boot = std({ color: "#241c16", roughness: 0.48, metalness: 0.25 });
  const helm = std({ color: "#5c5854", roughness: 0.28, metalness: 0.84 });

  armoredTorso(body, cloth, plate, trim, 7.4);
  humanHead(body, skin, hair, eye, helm);

  const cape = put(body, GEO.plane, std({ color: "#5a3018", roughness: 0.8, side: THREE.DoubleSide }), 0, 17.6, -5.2, 16, 24, 1);
  cape.rotation.x = 0.12;

  const armL = new THREE.Group();
  armL.position.set(-7.6, 23.6, 0.4);
  body.add(armL);
  put(armL, GEO.sphere, plate, 0, 0.2, 0, 2.5, 2.3, 2.3);
  limb(armL, plate, -4.8, 2.15, 8);
  put(armL, GEO.sphere, skin, 0, -9.2, 0.3, 1.6, 1.6, 1.6);
  const weaponL = new THREE.Group();
  weaponL.position.set(-0.6, -9.4, 2.2);
  armL.add(weaponL);

  const armR = new THREE.Group();
  armR.position.set(7.6, 23.6, 0.4);
  body.add(armR);
  put(armR, GEO.sphere, plate, 0, 0.2, 0, 2.5, 2.3, 2.3);
  limb(armR, plate, -4.8, 2.15, 8);
  put(armR, GEO.sphere, skin, 0, -9.2, 0.3, 1.6, 1.6, 1.6);
  const weaponR = new THREE.Group();
  weaponR.position.set(0.3, -9.6, 1.4);
  armR.add(weaponR);

  const legL = new THREE.Group();
  legL.position.set(-3.2, 12.2, 0.3);
  body.add(legL);
  limb(legL, leather, -5, 2.6, 8.8);
  put(legL, GEO.box, plate, 0, -6.2, 0.6, 3.3, 4.6, 3.2);
  put(legL, GEO.box, boot, 0, -9.6, 1.2, 3.5, 2.3, 5.2);

  const legR = new THREE.Group();
  legR.position.set(3.2, 12.2, 0.3);
  body.add(legR);
  limb(legR, leather, -5, 2.6, 8.8);
  put(legR, GEO.box, plate, 0, -6.2, 0.6, 3.3, 4.6, 3.2);
  put(legR, GEO.box, boot, 0, -9.6, 1.2, 3.5, 2.3, 5.2);

  const slash = new THREE.Mesh(new THREE.TorusGeometry(20, 1.4, 8, 22, Math.PI * 0.95), glow("#f0b35a", 2.1, 0.58));
  slash.rotation.x = -Math.PI / 2.2;
  slash.position.set(4, 12, 9);
  slash.visible = false;
  root.add(slash);

  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.46 }), 0, 0.4, 0, 18, 11, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(2.62);

  const rig: HeroRig = {
    root,
    body,
    cloak: cape,
    scarf: [],
    weaponL,
    weaponR,
    armL,
    armR,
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
  const iron = std({ color: "#6a727a", roughness: 0.3, metalness: 0.84 });
  const steel = std({ color: "#b8c0c8", roughness: 0.22, metalness: 0.9 });
  const wood = std({ color: "#5a3420", roughness: 0.55 });
  const gold = std({ color: "#e8c27a", roughness: 0.26, metalness: 0.88 });
  const ember = glow("#ffb15a", 1.5);
  const frost = glow("#9ad8ff", 1.3);

  const guns = [
    makeGun(14, iron, wood),
    makeGun(17, steel, wood),
    makeGun(19, steel, wood, gold),
    makeGun(16, iron, wood, ember),
    makeGun(22, steel, wood, ember),
  ];
  for (const gun of guns) {
    gun.visible = false;
    rig.weaponR.add(gun);
    rig.gearTiers.push(gun);
  }

  const shield = new THREE.Mesh(GEO.hex, std({ color: "#3a3034", roughness: 0.4, metalness: 0.7 }));
  shield.scale.set(8, 10, 1.4);
  shield.visible = false;
  rig.weaponL.add(shield);
  rig.shield = shield;

  const hammer = new THREE.Group();
  put(hammer, GEO.cyl, iron, 0, 0, 8, 1.2, 18, 1.2);
  put(hammer, GEO.box, iron, 0, 0, 18, 12, 7, 7);
  put(hammer, GEO.box, frost, 0, 0, 18, 12.6, 1.4, 7.4, false);
  hammer.visible = false;
  rig.weaponR.add(hammer);

  const halberd = new THREE.Group();
  put(halberd, GEO.cyl, gold, 0, 0, 14, 0.7, 34, 0.7);
  put(halberd, GEO.cone, glow("#e8c27a", 1.5), 0, 0, 32, 2.2, 8, 2.2, false).rotation.x = Math.PI / 2;
  halberd.visible = false;
  rig.weaponR.add(halberd);

  const bash = new THREE.Group();
  put(bash, GEO.cyl, gold, 0, 0, 6.2, 1.05, 13.4, 1.05);
  put(bash, GEO.box, iron, 0, 0, 13.6, 8.2, 5, 5.2);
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
  rig.root.rotation.y = facingYaw(p.facing);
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
  });
  dampHero(rig, pose, dt);

  if (rig.shield) {
    const mat = rig.shield.material as THREE.MeshStandardMaterial;
    const up = p.shieldUp || p.parryWindow > 0;
    mat.opacity = up ? 0.95 : 0.72;
    mat.emissiveIntensity = p.parryWindow > 0 ? 3.8 : up ? 2.5 : 1.35;
    rig.weaponL.scale.setScalar(up ? 1.12 : 1);
  }

  rig.root.visible = p.state !== "dead";
  if (p.state === "soulBleed") rig.body.position.y = 2;
  const flash = p.hurtFlash > 0 ? 1.07 : 1;
  const base = p.id === "bram" ? 2.62 : 2.55;
  rig.root.scale.setScalar(base * (p.iframe > 0 ? 1.02 : 1) * flash);
}

export function dampHero(rig: HeroRig, pose: ReturnType<typeof heroPose>, dt: number): void {
  const s = rig.smooth;
  const leanRate = rig.weapon === "greathammer" ? 7 : 10;
  s.lean = expDamp(s.lean, pose.lean - pose.brace * 0.22, leanRate, dt);
  s.bob = expDamp(s.bob, pose.bob, 9, dt);
  s.shoulder = expDamp(s.shoulder, pose.shoulder, 6, dt);
  s.armLX = expDamp(s.armLX, pose.armLX, 14, dt);
  s.armLY = expDamp(s.armLY, pose.armLY, 14, dt);
  s.armRX = expDamp(s.armRX, pose.armRX, 14, dt);
  s.armRY = expDamp(s.armRY, pose.armRY, 14, dt);
  s.slash = expDamp(s.slash, pose.slash, 16, dt);
  s.brace = expDamp(s.brace, pose.brace, 12, dt);
  rig.body.position.y = s.bob * (pose.style.startsWith("grounded") ? 4.2 : 6.4);
  rig.body.rotation.x = s.lean;
  rig.body.rotation.z = s.shoulder;
  rig.cloak.rotation.x = 0.14 + s.lean * 0.8;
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
  rig.legL.rotation.x = expDamp(rig.legL.rotation.x, pose.stride * 0.62, 12, dt);
  rig.legR.rotation.x = expDamp(rig.legR.rotation.x, -pose.stride * 0.62, 12, dt);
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
