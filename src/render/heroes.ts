import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { facingYaw } from "./coords";
import type { Player } from "../sim/types";
import type { WeaponId } from "../sim/weapons";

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
  weapon: WeaponId;
  kits: Partial<Record<WeaponId, THREE.Object3D[]>>;
}

function limb(parent: THREE.Object3D, mat: THREE.Material, y: number, sx: number, sy: number): THREE.Mesh {
  return put(parent, GEO.capsule, mat, 0, y, 0, sx, sy, sx);
}

function crescentBlade(parent: THREE.Object3D, blade: THREE.Material, grip: THREE.Material, flip: number): void {
  put(parent, GEO.cyl, grip, 0, 0, 1.6, 0.55, 4.2, 0.55, false);
  const arc = put(parent, GEO.crescent, blade, 0, 0.15, 7.4, 7.6, 7.6, 7.6, false);
  arc.rotation.y = Math.PI / 2;
  arc.rotation.z = flip * 0.42;
  const tip = put(parent, GEO.cone, blade, 0, 0.15, 13.6, 0.55, 3.4, 0.55, false);
  tip.rotation.x = Math.PI / 2;
}

function slashRibbon(color: string): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(18, 1.15, 8, 28, Math.PI * 1.15), glow(color, 2.8, 0.78));
  m.rotation.x = -Math.PI / 2.15;
  m.position.set(0, 18, 10);
  m.visible = false;
  return m;
}

export function createVex(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloth = std({ color: "#1f6a78", roughness: 0.5, metalness: 0.2 });
  const tunic = std({ color: "#2f8ea0", roughness: 0.42, metalness: 0.28 });
  const dark = std({ color: "#0a161c", roughness: 0.78 });
  const leather = std({ color: "#244850", roughness: 0.46, metalness: 0.32 });
  const cyan = glow("#6cf0ff", 2.4);
  const violet = glow("#b48cff", 1.7);
  const blade = glow("#b8fbff", 2.05);

  put(body, GEO.cyl, tunic, 0, 16.4, 0, 4.6, 12.4, 3.6);
  put(body, GEO.box, leather, 0, 21.6, 1.4, 7.6, 5.4, 3.8);
  put(body, GEO.sphere, leather, -4.6, 22.4, 0.2, 2.4, 2.1, 2.2);
  put(body, GEO.sphere, leather, 4.6, 22.4, 0.2, 2.4, 2.1, 2.2);
  put(body, GEO.box, cyan, 0, 18.6, 3.2, 4.4, 0.9, 0.5, false);
  put(body, GEO.sphere, dark, 0, 28.6, 0.4, 3.8, 4.1, 3.8);
  const hood = put(body, GEO.sphere, cloth, 0, 30.4, -0.6, 5.6, 5.4, 5.8);
  hood.scale.y = 5.8;
  const peak = put(body, GEO.cone, cloth, 0, 36.2, -2.6, 2.6, 9.4, 2.8);
  peak.rotation.x = -0.28;
  put(body, GEO.box, dark, 0, 28.2, 3.5, 5.6, 2.8, 1.2);
  put(body, GEO.box, cyan, -1.5, 28.6, 4.3, 1.9, 0.42, 0.35, false);
  put(body, GEO.box, cyan, 1.5, 28.6, 4.3, 1.9, 0.42, 0.35, false);

  const cloak = put(body, GEO.plane, std({ color: "#0b222a", roughness: 0.86, side: THREE.DoubleSide }), 1.4, 16.5, -4.6, 14, 24, 1);
  cloak.rotation.x = 0.18;
  cloak.rotation.z = -0.28;

  const scarf: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const tail = put(body, GEO.plane, i % 2 === 0 ? cyan : violet, -3.4 + i * 1.6, 23.2, -5.2 - i * 0.35, 2.4, 14 + i * 2.4, 1, false);
    tail.rotation.x = 0.42;
    tail.rotation.z = -0.55 + i * 0.12;
    scarf.push(tail);
  }

  const armL = new THREE.Group();
  armL.position.set(-6.2, 22.2, 0.4);
  body.add(armL);
  put(armL, GEO.sphere, leather, 0, 0.4, 0, 2.1, 2.1, 2.1);
  limb(armL, cloth, -4.6, 1.85, 7.6);
  put(armL, GEO.sphere, leather, 0, -8.8, 0.4, 1.6, 1.6, 1.6);
  const weaponL = new THREE.Group();
  weaponL.position.set(0, -9.6, 1.4);
  armL.add(weaponL);
  crescentBlade(weaponL, blade, violet, 1);

  const armR = new THREE.Group();
  armR.position.set(6.2, 22.2, 0.4);
  body.add(armR);
  put(armR, GEO.sphere, leather, 0, 0.4, 0, 2.1, 2.1, 2.1);
  limb(armR, cloth, -4.6, 1.85, 7.6);
  put(armR, GEO.sphere, leather, 0, -8.8, 0.4, 1.6, 1.6, 1.6);
  const weaponR = new THREE.Group();
  weaponR.position.set(0, -9.6, 1.4);
  armR.add(weaponR);
  crescentBlade(weaponR, blade, violet, -1);

  const legL = new THREE.Group();
  legL.position.set(-2.4, 11.2, 0.2);
  body.add(legL);
  limb(legL, dark, -4.8, 2.05, 8.2);
  put(legL, GEO.box, leather, 0, -9.2, 1.2, 2.5, 1.8, 4.6);

  const legR = new THREE.Group();
  legR.position.set(2.4, 11.2, 0.2);
  body.add(legR);
  limb(legR, dark, -4.8, 2.05, 8.2);
  put(legR, GEO.box, leather, 0, -9.2, 1.2, 2.5, 1.8, 4.6);

  const sigils: THREE.Object3D[] = [];
  for (let i = 0; i < 3; i++) {
    sigils.push(put(root, GEO.octa, i === 1 ? violet : cyan, 0, 32, 0, 1.2, 1.2, 1.2, false));
  }

  const clones: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const clone = body.clone(true);
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = glow("#6cf0ff", 0.9, 0.22);
        m.castShadow = false;
      }
    });
    clone.visible = false;
    root.add(clone);
    clones.push(clone);
  }

  const slash = slashRibbon("#9af7ff");
  const slashB = slashRibbon("#6cf0ff");
  slashB.rotation.z = 0.7;
  root.add(slash, slashB);

  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.4 }), 0, 0.4, 0, 13, 8, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(2.28);

  const rig: HeroRig = { root, body, cloak, scarf, weaponL, weaponR, armL, armR, legL, legR, sigils, clones, slash, slashB, lastAttackCd: 0, swing: 0, weapon: "twinblades", kits: {} };
  dressVex(rig);
  return rig;
}

function dressVex(rig: HeroRig): void {
  const blade = glow("#ffb15a", 1.8);
  const haft = std({ color: "#5a3420", roughness: 0.5, metalness: 0.3 });
  const glaive = new THREE.Group();
  put(glaive, GEO.cyl, haft, 0, 0, 10, 0.7, 28, 0.7);
  const head = put(glaive, GEO.crescent, blade, 0, 0, 26, 8, 8, 8, false);
  head.rotation.y = Math.PI / 2;
  glaive.visible = false;
  rig.weaponR.add(glaive);

  const chakL = new THREE.Group();
  const chakR = new THREE.Group();
  const disc = glow("#ff9a4a", 2);
  const ringL = put(chakL, GEO.torus, disc, 0, 0, 2, 5.2, 5.2, 5.2, false);
  ringL.rotation.x = Math.PI / 2;
  const ringR = put(chakR, GEO.torus, disc, 0, 0, 2, 5.2, 5.2, 5.2, false);
  ringR.rotation.x = Math.PI / 2;
  chakL.visible = false;
  chakR.visible = false;
  rig.weaponL.add(chakL);
  rig.weaponR.add(chakR);
  rig.kits.glaive = [glaive];
  rig.kits.chakrams = [chakL, chakR];
  rig.kits.twinblades = rig.weaponL.children.filter((c) => c !== chakL).concat(rig.weaponR.children.filter((c) => c !== glaive && c !== chakR));
}

function kiteShield(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 12);
  s.lineTo(9.2, 4.4);
  s.lineTo(7.4, -7.4);
  s.lineTo(0, -13);
  s.lineTo(-7.4, -7.4);
  s.lineTo(-9.2, 4.4);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.55, bevelSize: 0.42, bevelSegments: 2 });
  geo.center();
  return geo;
}

export function createBram(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const iron = std({ color: "#6a6270", roughness: 0.34, metalness: 0.78 });
  const plate = std({ color: "#7c7484", roughness: 0.28, metalness: 0.84 });
  const gold = std({ color: "#e8c27a", roughness: 0.24, metalness: 0.92 });
  const cloth = std({ color: "#6a3820", roughness: 0.76 });
  const ember = glow("#f0b35a", 2.05);
  const rune = glow("#c9842a", 0.85, 0.95);
  rune.side = THREE.DoubleSide;

  put(body, GEO.cyl8, plate, 0, 20.2, 0.3, 7.4, 15.2, 5.6);
  put(body, GEO.box, gold, 0, 26.4, 4.6, 10.4, 1.4, 1);
  put(body, GEO.box, gold, 0, 14.2, 4.4, 11.2, 1.8, 1.2);
  put(body, GEO.sphere, ember, 0, 20.4, 5.1, 2.3, 2.3, 1.5, false);
  put(body, GEO.box, iron, 0, 12.2, 0, 12.4, 4.2, 7.2);

  const helm = put(body, GEO.cyl8, iron, 0, 32.6, 0.2, 5.1, 7.2, 5.3);
  helm.rotation.y = Math.PI / 8;
  put(body, GEO.box, gold, 0, 32.8, 4.5, 6.6, 1.15, 0.7);
  put(body, GEO.box, ember, 0, 32.8, 5.05, 4.8, 0.42, 0.32, false);
  put(body, GEO.cone, gold, 0, 39.2, -0.2, 1.5, 7.4, 1.5);
  put(body, GEO.box, gold, 0, 36.2, -2.8, 1.3, 4.6, 3.4);

  const pauldron = (x: number) => {
    const p = put(body, GEO.sphere, plate, x, 26.4, 0, 5.4, 3.4, 4.8);
    p.rotation.z = x > 0 ? -0.48 : 0.48;
    put(body, GEO.box, gold, x, 27.2, 1.5, 5.6, 1.15, 3.5);
    put(body, GEO.cone, gold, x, 29.4, 0.2, 1.1, 3.2, 1.1);
  };
  pauldron(-9.6);
  pauldron(9.6);

  const cape = put(body, GEO.plane, cloth, 0, 18.4, -5.8, 17, 26, 1);
  cape.rotation.x = 0.12;

  const armL = new THREE.Group();
  armL.position.set(-8.6, 22.4, 0.6);
  body.add(armL);
  put(armL, GEO.sphere, plate, 0, 0.2, 0, 2.6, 2.4, 2.4);
  limb(armL, iron, -5, 2.7, 8.6);
  put(armL, GEO.box, gold, 0, -9.2, 0.6, 3.5, 2.5, 3.3);
  const weaponL = new THREE.Group();
  weaponL.position.set(-1.4, -8.8, 3.4);
  armL.add(weaponL);
  const frame = new THREE.Mesh(kiteShield(), std({ color: "#2a2428", roughness: 0.38, metalness: 0.82 }));
  frame.castShadow = true;
  weaponL.add(frame);
  const rim = new THREE.Mesh(kiteShield(), gold);
  rim.scale.set(1.08, 1.08, 0.38);
  rim.position.z = -0.42;
  weaponL.add(rim);
  const face = new THREE.Mesh(kiteShield(), std({ color: "#3a3034", roughness: 0.42, metalness: 0.7 }));
  face.scale.set(0.78, 0.78, 0.55);
  face.position.z = 0.85;
  weaponL.add(face);
  const shield = new THREE.Mesh(GEO.hex, rune);
  shield.scale.set(4.2, 4.2, 6);
  shield.position.z = 1.35;
  shield.rotation.x = Math.PI / 2;
  weaponL.add(shield);
  put(weaponL, GEO.octa, ember, 0, 0.2, 1.5, 1.5, 1.5, 0.7, false);
  const hexRing = put(weaponL, GEO.torus, gold, 0, 0, 1.2, 5.4, 5.4, 5.4, false);
  hexRing.rotation.x = Math.PI / 2;

  const armR = new THREE.Group();
  armR.position.set(8.6, 22.4, 0.6);
  body.add(armR);
  put(armR, GEO.sphere, plate, 0, 0.2, 0, 2.6, 2.4, 2.4);
  limb(armR, iron, -5, 2.7, 8.6);
  put(armR, GEO.box, gold, 0, -9.2, 0.6, 3.5, 2.5, 3.3);
  const weaponR = new THREE.Group();
  weaponR.position.set(0.4, -9.6, 1.5);
  armR.add(weaponR);
  put(weaponR, GEO.cyl, gold, 0, 0, 6.2, 1.05, 13.4, 1.05);
  put(weaponR, GEO.box, iron, 0, 0, 13.6, 8.2, 5, 5.2);
  put(weaponR, GEO.box, gold, 0, 0, 13.6, 8.6, 1.3, 5.6);
  put(weaponR, GEO.octa, ember, 0, 0, 16.8, 2.2, 2.2, 2.2, false);

  const legL = new THREE.Group();
  legL.position.set(-3.5, 11.2, 0.3);
  body.add(legL);
  limb(legL, iron, -5, 3.05, 8.8);
  put(legL, GEO.box, plate, 0, -6.4, 0.8, 3.6, 5.2, 3.4);
  put(legL, GEO.box, gold, 0, -9.6, 1.3, 3.9, 2.3, 5.2);

  const legR = new THREE.Group();
  legR.position.set(3.5, 11.2, 0.3);
  body.add(legR);
  limb(legR, iron, -5, 3.05, 8.8);
  put(legR, GEO.box, plate, 0, -6.4, 0.8, 3.6, 5.2, 3.4);
  put(legR, GEO.box, gold, 0, -9.6, 1.3, 3.9, 2.3, 5.2);

  const slash = new THREE.Mesh(new THREE.TorusGeometry(20, 1.4, 8, 22, Math.PI * 0.95), glow("#f0b35a", 2.1, 0.58));
  slash.rotation.x = -Math.PI / 2.2;
  slash.position.set(4, 12, 9);
  slash.visible = false;
  root.add(slash);

  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.44 }), 0, 0.4, 0, 18, 11, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(2.36);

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
    shield,
    sigils: [],
    clones: [],
    slash,
    lastAttackCd: 0,
    swing: 0,
    weapon: "aegis",
    kits: {},
  };
  dressBram(rig);
  return rig;
}

function dressBram(rig: HeroRig): void {
  const iron = std({ color: "#6a7c88", roughness: 0.32, metalness: 0.8 });
  const frost = glow("#9ad8ff", 1.4);
  const gold = std({ color: "#e8c27a", roughness: 0.28, metalness: 0.88 });
  const hammer = new THREE.Group();
  put(hammer, GEO.cyl, iron, 0, 0, 8, 1.2, 18, 1.2);
  put(hammer, GEO.box, iron, 0, 0, 18, 12, 7, 7);
  put(hammer, GEO.box, frost, 0, 0, 18, 12.6, 1.4, 7.4, false);
  hammer.visible = false;
  rig.weaponR.add(hammer);

  const halberd = new THREE.Group();
  put(halberd, GEO.cyl, gold, 0, 0, 14, 0.7, 34, 0.7);
  put(halberd, GEO.cone, glow("#e8c27a", 1.5), 0, 0, 32, 2.2, 8, 2.2, false).rotation.x = Math.PI / 2;
  put(halberd, GEO.box, iron, 2.4, 0, 28, 6, 1.2, 3);
  halberd.visible = false;
  rig.weaponR.add(halberd);

  const aegisBits = [...rig.weaponL.children, ...rig.weaponR.children.filter((c) => c !== hammer && c !== halberd)];
  rig.kits.aegis = aegisBits;
  rig.kits.greathammer = [hammer];
  rig.kits.halberd = [halberd];
}

export function applyWeapon(rig: HeroRig, weapon: WeaponId): void {
  if (rig.weapon === weapon) return;
  rig.weapon = weapon;
  for (const [id, parts] of Object.entries(rig.kits)) {
    const on = id === weapon;
    for (const part of parts ?? []) part.visible = on;
  }
}

export function updateHero(rig: HeroRig, p: Player, time: number, dt: number, weapon?: WeaponId, evolved = false): void {
  if (weapon) applyWeapon(rig, weapon);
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
  const moving = speed > 18;
  const dashing = p.dashTimer > 0;
  const stride = moving || dashing ? Math.sin(time * (dashing ? 16 : 11)) : 0;
  const breathe = Math.sin(time * 2.4) * 0.04;
  rig.body.position.y = moving ? Math.abs(stride) * 1.15 : breathe * 7;
  rig.body.rotation.x = dashing ? 0.4 : moving ? Math.min(0.22, speed / 980) : 0;
  rig.cloak.rotation.x = 0.16 + Math.sin(time * 3.1) * 0.08 + (moving ? 0.18 : 0) + (dashing ? 0.22 : 0);
  for (let i = 0; i < rig.scarf.length; i++) {
    rig.scarf[i]!.rotation.x = 0.46 + Math.sin(time * 4.2 + i) * 0.16 + (moving ? 0.2 : 0);
    rig.scarf[i]!.rotation.z = -0.5 + Math.sin(time * 3.6 + i) * 0.14;
  }

  rig.legL.rotation.x = stride * 0.58;
  rig.legR.rotation.x = -stride * 0.58;
  rig.armL.rotation.x = -stride * 0.42;
  rig.armR.rotation.x = stride * 0.36;

  if (p.attackCd > rig.lastAttackCd + 0.04) rig.swing = 0.26;
  rig.lastAttackCd = p.attackCd;
  if (rig.swing > 0) {
    rig.swing -= dt;
    const t = 1 - rig.swing / 0.26;
    rig.armR.rotation.x = -1.15 + t * 2.3;
    rig.armR.rotation.y = -0.45 + t * 1.15;
    if (p.id === "vex") {
      rig.armL.rotation.x = 1.05 - t * 2.1;
      rig.armL.rotation.y = 0.45 - t * 1.05;
    }
    rig.slash.visible = true;
    rig.slash.rotation.z = t * 1.6;
    (rig.slash.material as THREE.MeshStandardMaterial).opacity = 0.82 * (1 - t);
    if (rig.slashB) {
      rig.slashB.visible = true;
      rig.slashB.rotation.z = 0.8 - t * 1.5;
      (rig.slashB.material as THREE.MeshStandardMaterial).opacity = 0.7 * (1 - t);
    }
  } else {
    rig.slash.visible = false;
    if (rig.slashB) rig.slashB.visible = false;
    rig.armR.rotation.y *= 0.82;
    rig.armL.rotation.y *= 0.82;
  }

  for (let i = 0; i < rig.sigils.length; i++) {
    const s = rig.sigils[i]!;
    const a = time * 1.8 + (i / rig.sigils.length) * Math.PI * 2;
    s.position.set(Math.cos(a) * 11, 31 + Math.sin(time * 3 + i) * 2.2, Math.sin(a) * 11);
    s.rotation.y += dt * 2;
  }

  for (let i = 0; i < rig.clones.length; i++) {
    const c = rig.clones[i]!;
    c.visible = dashing;
    if (dashing) {
      const back = (i + 1) * 9;
      c.position.set(-Math.cos(p.facing) * back, 0, -Math.sin(p.facing) * back);
    }
  }

  if (rig.shield) {
    const mat = rig.shield.material as THREE.MeshStandardMaterial;
    const up = p.shieldUp || p.parryWindow > 0;
    mat.opacity = up ? 0.95 : 0.72;
    mat.emissiveIntensity = p.parryWindow > 0 ? 3.8 : up ? 2.5 : 1.35;
    rig.weaponL.scale.setScalar(up ? 1.16 : 1);
  }

  rig.root.visible = p.state !== "dead";
  if (p.state === "soulBleed") rig.body.position.y = 2;
  const flash = p.hurtFlash > 0 ? 1.07 : 1;
  const base = p.id === "bram" ? 2.36 : 2.28;
  rig.root.scale.setScalar(base * (p.iframe > 0 ? 1.02 : 1) * flash);
}
