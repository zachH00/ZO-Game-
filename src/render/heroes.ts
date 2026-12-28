import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { facingYaw } from "./coords";
import type { Player } from "../sim/types";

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
  lastAttackCd: number;
  swing: number;
}

function limb(parent: THREE.Object3D, mat: THREE.Material, y: number, sx: number, sy: number): THREE.Mesh {
  return put(parent, GEO.capsule, mat, 0, y, 0, sx, sy, sx);
}

function crescentBlade(parent: THREE.Object3D, blade: THREE.Material, grip: THREE.Material, flip: number): void {
  put(parent, GEO.cyl, grip, 0, 0, 1.4, 0.7, 3.4, 0.7, false);
  const arc = put(parent, GEO.crescent, blade, 0, 0.2, 5.2, 5.4, 5.4, 5.4, false);
  arc.rotation.y = Math.PI / 2;
  arc.rotation.z = flip * 0.35;
  put(parent, GEO.cone, blade, 0, 0.2, 9.4, 0.7, 2.4, 0.7, false).rotation.x = Math.PI / 2;
}

export function createVex(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloth = std({ color: "#2a7a8a", roughness: 0.55, metalness: 0.18 });
  const tunic = std({ color: "#3a96a8", roughness: 0.46, metalness: 0.26 });
  const dark = std({ color: "#0c1c22", roughness: 0.82 });
  const leather = std({ color: "#2a4a52", roughness: 0.5, metalness: 0.28 });
  const cyan = glow("#6cf0ff", 2.1);
  const violet = glow("#b48cff", 1.6);
  const blade = glow("#9af7ff", 1.7);

  put(body, GEO.cyl, tunic, 0, 15.5, 0, 5.2, 11, 4.2);
  put(body, GEO.box, leather, 0, 20.5, 1.6, 8.4, 6.2, 4.4);
  put(body, GEO.box, cyan, 0, 18.2, 3.6, 5.2, 1.1, 0.6, false);
  put(body, GEO.sphere, dark, 0, 27.4, 0.2, 4.4, 4.6, 4.4);
  const hood = put(body, GEO.sphere, cloth, 0, 29.2, -0.8, 6.4, 5.8, 6.6);
  hood.scale.y = 6.2;
  put(body, GEO.cone, cloth, 0, 33.4, -2.2, 3.4, 7.2, 3.6);
  put(body, GEO.box, dark, 0, 27.2, 3.6, 6.2, 3.2, 1.4);
  put(body, GEO.box, cyan, -1.6, 27.6, 4.4, 1.8, 0.55, 0.4, false);
  put(body, GEO.box, cyan, 1.6, 27.6, 4.4, 1.8, 0.55, 0.4, false);

  const cloak = put(body, GEO.plane, std({ color: "#0d242c", roughness: 0.88, side: THREE.DoubleSide }), 0, 16, -4.8, 13, 22, 1);
  cloak.rotation.x = 0.22;

  const scarf: THREE.Object3D[] = [];
  for (let i = 0; i < 3; i++) {
    const tail = put(body, GEO.plane, i === 1 ? violet : cyan, -2 + i * 2.2, 22, -5.4 - i * 0.4, 2.2, 12 + i * 2, 1, false);
    tail.rotation.x = 0.35;
    scarf.push(tail);
  }

  const armL = new THREE.Group();
  armL.position.set(-6.4, 21, 0.4);
  body.add(armL);
  limb(armL, cloth, -4.2, 2.1, 7.2);
  put(armL, GEO.sphere, leather, 0, -8.2, 0.4, 1.8, 1.8, 1.8);
  const weaponL = new THREE.Group();
  weaponL.position.set(0, -9.2, 1.2);
  armL.add(weaponL);
  crescentBlade(weaponL, blade, violet, 1);

  const armR = new THREE.Group();
  armR.position.set(6.4, 21, 0.4);
  body.add(armR);
  limb(armR, cloth, -4.2, 2.1, 7.2);
  put(armR, GEO.sphere, leather, 0, -8.2, 0.4, 1.8, 1.8, 1.8);
  const weaponR = new THREE.Group();
  weaponR.position.set(0, -9.2, 1.2);
  armR.add(weaponR);
  crescentBlade(weaponR, blade, violet, -1);

  const legL = new THREE.Group();
  legL.position.set(-2.6, 10.5, 0.2);
  body.add(legL);
  limb(legL, dark, -4.4, 2.3, 7.4);
  put(legL, GEO.box, leather, 0, -8.6, 1.1, 2.8, 2, 4.4);

  const legR = new THREE.Group();
  legR.position.set(2.6, 10.5, 0.2);
  body.add(legR);
  limb(legR, dark, -4.4, 2.3, 7.4);
  put(legR, GEO.box, leather, 0, -8.6, 1.1, 2.8, 2, 4.4);

  const sigils: THREE.Object3D[] = [];
  for (let i = 0; i < 3; i++) {
    sigils.push(put(root, GEO.octa, i === 1 ? violet : cyan, 0, 30, 0, 1.3, 1.3, 1.3, false));
  }

  const clones: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const clone = body.clone(true);
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = glow("#6cf0ff", 0.9, 0.2);
        m.castShadow = false;
      }
    });
    clone.visible = false;
    root.add(clone);
    clones.push(clone);
  }

  const slash = new THREE.Mesh(new THREE.RingGeometry(9, 20, 28, 1, -1.05, 2.1), glow("#9af7ff", 2.4, 0.62));
  slash.rotation.x = -Math.PI / 2.4;
  slash.position.set(0, 16, 8);
  slash.visible = false;
  root.add(slash);

  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.4 }), 0, 0.4, 0, 13, 8, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(2.2);

  return { root, body, cloak, scarf, weaponL, weaponR, armL, armR, legL, legR, sigils, clones, slash, lastAttackCd: 0, swing: 0 };
}

function kiteShield(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 11);
  s.lineTo(8.5, 4);
  s.lineTo(7, -7);
  s.lineTo(0, -12);
  s.lineTo(-7, -7);
  s.lineTo(-8.5, 4);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.35, bevelSegments: 1 });
  geo.center();
  return geo;
}

export function createBram(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const iron = std({ color: "#3a343c", roughness: 0.36, metalness: 0.82 });
  const plate = std({ color: "#4a4450", roughness: 0.32, metalness: 0.86 });
  const gold = std({ color: "#e0b45e", roughness: 0.26, metalness: 0.9 });
  const cloth = std({ color: "#5a3018", roughness: 0.78 });
  const ember = glow("#f0b35a", 1.9);
  const shieldFace = glow("#ffd27a", 1.4, 0.78);
  shieldFace.side = THREE.DoubleSide;
  shieldFace.transparent = true;

  put(body, GEO.box, plate, 0, 18.5, 0.4, 13.5, 14, 8.2);
  put(body, GEO.box, gold, 0, 24.2, 4.4, 11, 1.6, 1.1);
  put(body, GEO.box, gold, 0, 13.4, 4.2, 10, 1.4, 1);
  put(body, GEO.sphere, ember, 0, 19.2, 4.8, 2.2, 2.2, 1.4, false);
  put(body, GEO.box, iron, 0, 11.2, 0, 12, 4.4, 7.4);

  const helm = put(body, GEO.cyl8, iron, 0, 30.4, 0.2, 5.2, 6.4, 5.4);
  helm.rotation.y = Math.PI / 8;
  put(body, GEO.box, gold, 0, 30.6, 4.4, 6.4, 1.1, 0.7);
  put(body, GEO.box, ember, 0, 30.6, 4.9, 4.6, 0.45, 0.35, false);
  put(body, GEO.cone, gold, 0, 36.2, -0.4, 1.6, 6.4, 1.6);
  put(body, GEO.box, gold, 0, 33.6, -2.8, 1.4, 4.2, 3.2);

  const pauldron = (x: number) => {
    const p = put(body, GEO.sphere, plate, x, 24.6, 0, 5.2, 3.2, 4.6);
    p.rotation.z = x > 0 ? -0.45 : 0.45;
    put(body, GEO.box, gold, x, 25.4, 1.4, 5.4, 1.1, 3.4);
  };
  pauldron(-9.2);
  pauldron(9.2);

  const cape = put(body, GEO.plane, cloth, 0, 17, -5.6, 16, 24, 1);
  cape.rotation.x = 0.14;

  const armL = new THREE.Group();
  armL.position.set(-8.2, 21, 0.6);
  body.add(armL);
  limb(armL, iron, -4.6, 2.8, 8);
  put(armL, GEO.box, gold, 0, -8.6, 0.6, 3.4, 2.4, 3.2);
  const weaponL = new THREE.Group();
  weaponL.position.set(-1.2, -8.4, 3.2);
  armL.add(weaponL);
  const shield = new THREE.Mesh(kiteShield(), shieldFace);
  shield.castShadow = true;
  weaponL.add(shield);
  const frame = new THREE.Mesh(kiteShield(), gold);
  frame.scale.set(1.08, 1.08, 0.45);
  frame.position.z = -0.4;
  weaponL.add(frame);
  put(weaponL, GEO.octa, ember, 0, 0.4, 1.2, 1.6, 1.6, 0.8, false);

  const armR = new THREE.Group();
  armR.position.set(8.2, 21, 0.6);
  body.add(armR);
  limb(armR, iron, -4.6, 2.8, 8);
  put(armR, GEO.box, gold, 0, -8.6, 0.6, 3.4, 2.4, 3.2);
  const weaponR = new THREE.Group();
  weaponR.position.set(0.4, -9.2, 1.4);
  armR.add(weaponR);
  put(weaponR, GEO.cyl, gold, 0, 0, 5.5, 1.1, 12, 1.1);
  put(weaponR, GEO.box, iron, 0, 0, 12.4, 7.2, 4.4, 4.6);
  put(weaponR, GEO.box, gold, 0, 0, 12.4, 7.6, 1.2, 5);
  put(weaponR, GEO.octa, ember, 0, 0, 15.2, 2, 2, 2, false);

  const legL = new THREE.Group();
  legL.position.set(-3.4, 10.2, 0.3);
  body.add(legL);
  limb(legL, iron, -4.6, 3.1, 8);
  put(legL, GEO.box, gold, 0, -9, 1.2, 3.8, 2.2, 5);

  const legR = new THREE.Group();
  legR.position.set(3.4, 10.2, 0.3);
  body.add(legR);
  limb(legR, iron, -4.6, 3.1, 8);
  put(legR, GEO.box, gold, 0, -9, 1.2, 3.8, 2.2, 5);

  const slash = new THREE.Mesh(new THREE.RingGeometry(11, 24, 22, 1, -0.8, 1.6), glow("#f0b35a", 1.9, 0.52));
  slash.rotation.x = -Math.PI / 2.3;
  slash.position.set(4, 10, 8);
  slash.visible = false;
  root.add(slash);

  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.44 }), 0, 0.4, 0, 17, 10, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(2.28);

  return {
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
  };
}

export function updateHero(rig: HeroRig, p: Player, time: number, dt: number): void {
  rig.root.position.set(p.x, 0, p.y);
  rig.root.rotation.y = facingYaw(p.facing);
  const speed = Math.hypot(p.vx, p.vy);
  const moving = speed > 18;
  const dashing = p.dashTimer > 0;
  const stride = moving || dashing ? Math.sin(time * (dashing ? 16 : 11)) : 0;
  const breathe = Math.sin(time * 2.4) * 0.04;
  rig.body.position.y = moving ? Math.abs(stride) * 1.1 : breathe * 7;
  rig.body.rotation.x = dashing ? 0.38 : moving ? Math.min(0.2, speed / 980) : 0;
  rig.cloak.rotation.x = 0.18 + Math.sin(time * 3.1) * 0.07 + (moving ? 0.16 : 0) + (dashing ? 0.2 : 0);
  for (let i = 0; i < rig.scarf.length; i++) {
    rig.scarf[i]!.rotation.x = 0.4 + Math.sin(time * 4 + i) * 0.12 + (moving ? 0.18 : 0);
    rig.scarf[i]!.rotation.z = Math.sin(time * 3.4 + i) * 0.1;
  }

  rig.legL.rotation.x = stride * 0.55;
  rig.legR.rotation.x = -stride * 0.55;
  rig.armL.rotation.x = -stride * 0.4;
  rig.armR.rotation.x = stride * 0.35;

  if (p.attackCd > rig.lastAttackCd + 0.04) rig.swing = 0.24;
  rig.lastAttackCd = p.attackCd;
  if (rig.swing > 0) {
    rig.swing -= dt;
    const t = 1 - rig.swing / 0.24;
    rig.armR.rotation.x = -1.1 + t * 2.2;
    rig.armR.rotation.y = -0.4 + t * 1.1;
    if (p.id === "vex") {
      rig.armL.rotation.x = 1.0 - t * 2.0;
      rig.armL.rotation.y = 0.4 - t * 1.0;
    }
    rig.slash.visible = true;
    rig.slash.rotation.z = t * 1.5;
    (rig.slash.material as THREE.MeshStandardMaterial).opacity = 0.75 * (1 - t);
  } else {
    rig.slash.visible = false;
    rig.armR.rotation.y *= 0.82;
    rig.armL.rotation.y *= 0.82;
  }

  for (let i = 0; i < rig.sigils.length; i++) {
    const s = rig.sigils[i]!;
    const a = time * 1.8 + (i / rig.sigils.length) * Math.PI * 2;
    s.position.set(Math.cos(a) * 11, 29 + Math.sin(time * 3 + i) * 2.2, Math.sin(a) * 11);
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
    mat.opacity = up ? 0.92 : 0.42;
    mat.emissiveIntensity = p.parryWindow > 0 ? 3.6 : up ? 2.3 : 0.85;
    rig.weaponL.scale.setScalar(up ? 1.14 : 1);
  }

  rig.root.visible = p.state !== "dead";
  if (p.state === "soulBleed") rig.body.position.y = 2;
  const flash = p.hurtFlash > 0 ? 1.07 : 1;
  const base = p.id === "bram" ? 2.28 : 2.2;
  rig.root.scale.setScalar(base * (p.iframe > 0 ? 1.02 : 1) * flash);
}
