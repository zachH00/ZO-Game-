import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { facingYaw } from "./coords";
import type { Player } from "../sim/types";

export interface HeroRig {
  root: THREE.Group;
  body: THREE.Group;
  cloak: THREE.Object3D;
  weaponL: THREE.Object3D;
  weaponR: THREE.Object3D;
  shield?: THREE.Mesh;
  sigils: THREE.Object3D[];
  clones: THREE.Group[];
  slash: THREE.Mesh;
  lastAttackCd: number;
  swing: number;
}

function limb(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number): THREE.Mesh {
  return put(parent, GEO.capsule, mat, x, y, z, sx, sy, sz);
}

export function createVex(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloth = std({ color: "#1a4a56", roughness: 0.72, metalness: 0.12 });
  const trim = std({ color: "#2f7d8c", roughness: 0.4, metalness: 0.4 });
  const skin = std({ color: "#d7c2b0", roughness: 0.55 });
  const cyan = glow("#6cf0ff", 1.8);
  const violet = glow("#b48cff", 1.5);
  const blade = glow("#9af7ff", 2.4);

  put(body, GEO.sphere, cloth, 0, 16, 0, 7.2, 8.4, 5.4);
  put(body, GEO.box, trim, 0, 20, 1.2, 10, 8, 6);
  put(body, GEO.sphere, skin, 0, 30, 0.4, 5.2, 5.6, 5.2);
  const hood = put(body, GEO.sphere, cloth, 0, 32.2, -0.6, 7.4, 6.6, 7.2);
  hood.scale.z = 7.6;
  put(body, GEO.box, cyan, 0, 30.2, 4.4, 6.4, 1.3, 1.1, false);
  put(body, GEO.cone, cloth, 0, 34, -3.4, 5, 8, 5);

  const cloak = put(body, GEO.cone, std({ color: "#0b1c22", roughness: 0.9, side: THREE.DoubleSide }), 0, 18, -5.5, 11, 26, 7);
  cloak.rotation.x = 0.18;

  limb(body, cloth, -7.2, 20, 0, 2.4, 8, 2.4);
  limb(body, cloth, 7.2, 20, 0, 2.4, 8, 2.4);
  limb(body, cloth, -3.4, 8, 0.4, 2.8, 9, 2.8);
  limb(body, cloth, 3.4, 8, 0.4, 2.8, 9, 2.8);
  put(body, GEO.box, trim, -3.4, 2.2, 1.4, 3.4, 2.2, 5);
  put(body, GEO.box, trim, 3.4, 2.2, 1.4, 3.4, 2.2, 5);

  const weaponL = new THREE.Group();
  weaponL.position.set(-8.4, 16, 2);
  body.add(weaponL);
  const bladeL = put(weaponL, GEO.torus, blade, 0, 0, 6, 7, 7, 1.2, false);
  bladeL.rotation.y = Math.PI / 2;
  bladeL.rotation.x = 0.4;
  put(weaponL, GEO.box, violet, 0, 0, 1, 1.2, 1.2, 4, false);

  const weaponR = new THREE.Group();
  weaponR.position.set(8.4, 16, 2);
  body.add(weaponR);
  const bladeR = put(weaponR, GEO.torus, blade, 0, 0, 6, 7, 7, 1.2, false);
  bladeR.rotation.y = Math.PI / 2;
  bladeR.rotation.x = -0.4;
  put(weaponR, GEO.box, violet, 0, 0, 1, 1.2, 1.2, 4, false);

  const sigils: THREE.Object3D[] = [];
  for (let i = 0; i < 3; i++) {
    const s = put(root, GEO.octa, i === 1 ? violet : cyan, 0, 28, 0, 1.6, 1.6, 1.6, false);
    sigils.push(s);
  }

  const clones: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const clone = body.clone(true);
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = glow("#6cf0ff", 0.8, 0.22);
        m.castShadow = false;
      }
    });
    clone.visible = false;
    root.add(clone);
    clones.push(clone);
  }

  const slash = new THREE.Mesh(
    new THREE.RingGeometry(10, 22, 24, 1, -0.9, 1.8),
    glow("#9af7ff", 2.2, 0.55),
  );
  slash.rotation.x = -Math.PI / 2;
  slash.position.y = 14;
  slash.visible = false;
  root.add(slash);

  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.38 }), 0, 0.4, 0, 14, 8, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(2.35);

  return { root, body, cloak, weaponL, weaponR, sigils, clones, slash, lastAttackCd: 0, swing: 0 };
}

export function createBram(): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const iron = std({ color: "#4a4248", roughness: 0.38, metalness: 0.78 });
  const gold = std({ color: "#e0b45e", roughness: 0.28, metalness: 0.88 });
  const cloth = std({ color: "#6a3c1c", roughness: 0.8 });
  const ember = glow("#f0b35a", 1.6);
  const shieldMat = glow("#ffd27a", 1.3, 0.72);
  shieldMat.side = THREE.DoubleSide;
  shieldMat.transparent = true;

  put(body, GEO.box, iron, 0, 18, 0, 16, 16, 10);
  put(body, GEO.box, gold, 0, 24, 4.6, 12, 3, 1.4);
  put(body, GEO.box, iron, 0, 12, 0, 14, 6, 9);
  put(body, GEO.sphere, iron, 0, 32, 0, 6.4, 6.2, 6.4);
  put(body, GEO.box, gold, 0, 33.4, 4.2, 7, 1.4, 1.2);
  put(body, GEO.cone, gold, 0, 39, -0.4, 2.2, 8, 2.2);
  put(body, GEO.box, gold, -10.5, 26, 0, 7, 5, 8);
  put(body, GEO.box, gold, 10.5, 26, 0, 7, 5, 8);
  put(body, GEO.sphere, iron, -10.5, 26, 0, 4.4, 3.2, 4.6);
  put(body, GEO.sphere, iron, 10.5, 26, 0, 4.4, 3.2, 4.6);

  const cape = put(body, GEO.plane, cloth, 0, 18, -6.4, 18, 26, 1);
  cape.rotation.x = 0.12;

  limb(body, iron, -8.4, 18, 1, 3.4, 9, 3.4);
  limb(body, iron, 8.4, 18, 1, 3.4, 9, 3.4);
  limb(body, iron, -4.2, 7, 0.6, 3.8, 10, 3.8);
  limb(body, iron, 4.2, 7, 0.6, 3.8, 10, 3.8);
  put(body, GEO.box, gold, -4.2, 1.6, 1.6, 4.4, 2.4, 6);
  put(body, GEO.box, gold, 4.2, 1.6, 1.6, 4.4, 2.4, 6);

  const weaponR = new THREE.Group();
  weaponR.position.set(10, 14, 3);
  body.add(weaponR);
  put(weaponR, GEO.cyl, gold, 0, 0, 4, 1.3, 10, 1.3);
  put(weaponR, GEO.box, iron, 0, 0, 10, 6, 4, 5);
  put(weaponR, GEO.octa, ember, 0, 0, 13, 2.2, 2.2, 2.2, false);

  const weaponL = new THREE.Group();
  weaponL.position.set(-11, 16, 4);
  body.add(weaponL);
  const shield = put(weaponL, GEO.hex, shieldMat, 0, 0, 3, 11, 11, 11, false);
  shield.rotation.x = Math.PI / 2;
  put(weaponL, GEO.torus, gold, 0, 0, 3.4, 8, 8, 8, false);
  weaponL.visible = true;

  const slash = new THREE.Mesh(new THREE.RingGeometry(12, 26, 20, 1, -0.7, 1.4), glow("#f0b35a", 1.8, 0.5));
  slash.rotation.x = -Math.PI / 2;
  slash.position.y = 8;
  slash.visible = false;
  root.add(slash);

  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.42 }), 0, 0.4, 0, 18, 10, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  root.scale.setScalar(2.45);

  return { root, body, cloak: cape, weaponL, weaponR, shield, sigils: [], clones: [], slash, lastAttackCd: 0, swing: 0 };
}

export function updateHero(rig: HeroRig, p: Player, time: number, dt: number): void {
  rig.root.position.set(p.x, 0, p.y);
  rig.root.rotation.y = facingYaw(p.facing);
  const speed = Math.hypot(p.vx, p.vy);
  const moving = speed > 18;
  const breathe = Math.sin(time * 2.4) * 0.035;
  rig.body.position.y = moving ? Math.abs(Math.sin(time * 10)) * 1.4 : breathe * 8;
  rig.body.rotation.x = moving ? Math.min(0.22, speed / 900) : 0;
  rig.body.rotation.z = moving ? Math.sin(time * 10) * 0.05 : 0;
  rig.cloak.rotation.x = 0.16 + Math.sin(time * 3.1) * 0.06 + (moving ? 0.12 : 0);

  if (p.attackCd > rig.lastAttackCd + 0.04) rig.swing = 0.22;
  rig.lastAttackCd = p.attackCd;
  if (rig.swing > 0) {
    rig.swing -= dt;
    const t = 1 - rig.swing / 0.22;
    rig.weaponR.rotation.y = -0.8 + t * 1.8;
    rig.weaponL.rotation.y = 0.8 - t * 1.8;
    rig.slash.visible = true;
    rig.slash.rotation.z = p.id === "vex" ? t * 1.4 : t * 0.8;
    (rig.slash.material as THREE.MeshStandardMaterial).opacity = 0.7 * (1 - t);
  } else {
    rig.slash.visible = false;
    rig.weaponR.rotation.y *= 0.8;
    rig.weaponL.rotation.y *= 0.8;
  }

  for (let i = 0; i < rig.sigils.length; i++) {
    const s = rig.sigils[i]!;
    const a = time * 1.8 + (i / rig.sigils.length) * Math.PI * 2;
    s.position.set(Math.cos(a) * 12, 30 + Math.sin(time * 3 + i) * 2.4, Math.sin(a) * 12);
    s.rotation.y += dt * 2;
  }

  const dashing = p.dashTimer > 0;
  for (let i = 0; i < rig.clones.length; i++) {
    const c = rig.clones[i]!;
    c.visible = dashing;
    if (dashing) {
      const back = (i + 1) * 10;
      c.position.set(-Math.cos(p.facing) * back, 0, -Math.sin(p.facing) * back);
      c.rotation.y = 0;
    }
  }

  if (rig.shield) {
    const mat = rig.shield.material as THREE.MeshStandardMaterial;
    const up = p.shieldUp || p.parryWindow > 0;
    rig.weaponL.visible = true;
    mat.opacity = up ? 0.88 : 0.28;
    mat.emissiveIntensity = p.parryWindow > 0 ? 3.4 : up ? 2.1 : 0.7;
    rig.shield.scale.setScalar(up ? 1.12 : 0.92);
  }

  rig.root.visible = p.state !== "dead";
  if (p.state === "soulBleed") rig.body.position.y = 2;
  const flash = p.hurtFlash > 0 ? 1.08 : 1;
  const base = p.id === "bram" ? 2.45 : 2.35;
  rig.root.scale.setScalar(base * (p.iframe > 0 ? 1.02 : 1) * flash);
}
