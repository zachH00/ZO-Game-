import * as THREE from "three";
import { GEO, glow, put, std } from "./kit";
import { facingYaw } from "./coords";
import type { Enemy } from "../sim/types";

export interface FoeRig {
  root: THREE.Group;
  core: THREE.Object3D;
  extras: THREE.Object3D[];
  mark: THREE.Mesh;
  telegraph: THREE.Mesh;
  hp: THREE.Mesh;
}

function hpBar(root: THREE.Group, y: number): THREE.Mesh {
  put(root, GEO.box, new THREE.MeshBasicMaterial({ color: "#1a1014" }), 0, y, 0, 22, 1.6, 1.2, false);
  return put(root, GEO.box, new THREE.MeshBasicMaterial({ color: "#ff6b4a" }), 0, y, 0.2, 22, 1.4, 1.3, false);
}

function markRing(): THREE.Mesh {
  const m = new THREE.Mesh(GEO.torus, glow("#6cf0ff", 2.2, 0.9));
  m.rotation.x = Math.PI / 2;
  m.scale.setScalar(16);
  m.visible = false;
  return m;
}

function telegraphRing(): THREE.Mesh {
  const m = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: "#ff503c", transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.6;
  m.visible = false;
  return m;
}

export function createFoe(kind: Enemy["kind"]): FoeRig {
  const root = new THREE.Group();
  const extras: THREE.Object3D[] = [];
  let core: THREE.Object3D = root;
  let barY = 28;

  if (kind === "ashWretch") {
    const hide = std({ color: "#c45a3a", roughness: 0.78 });
    const ember = glow("#ff7a3c", 1.5);
    core = put(root, GEO.sphere, hide, 0, 12, 0, 11, 9, 12);
    put(root, GEO.sphere, hide, 0, 20, 3, 7, 6, 7);
    put(root, GEO.cone, hide, -6, 18, 0, 3, 8, 3);
    put(root, GEO.cone, hide, 6, 18, 0, 3, 8, 3);
    put(root, GEO.sphere, ember, 0, 14, 8, 2.4, 2.4, 2.4, false);
    put(root, GEO.capsule, hide, -8, 8, 2, 3, 6, 3);
    put(root, GEO.capsule, hide, 8, 8, 2, 3, 6, 3);
  } else if (kind === "kilnSpitter") {
    const hide = std({ color: "#d98a3a", roughness: 0.62 });
    const ember = glow("#ffb15a", 1.7);
    core = put(root, GEO.capsule, hide, 0, 16, 0, 8, 14, 8);
    put(root, GEO.sphere, hide, 0, 28, 1, 6.5, 6, 6.5);
    const snout = put(root, GEO.cyl, ember, 0, 26, 8, 2.2, 8, 2.2, false);
    snout.rotation.x = Math.PI / 2;
    put(root, GEO.cone, hide, 0, 34, -1, 3, 8, 3);
    barY = 40;
  } else if (kind === "shieldedRusher") {
    const iron = std({ color: "#6d7380", roughness: 0.4, metalness: 0.7 });
    core = put(root, GEO.box, iron, 0, 16, 0, 14, 18, 10);
    put(root, GEO.sphere, iron, 0, 28, 0, 6, 6, 6);
    const plate = put(root, GEO.box, std({ color: "#d0d6e2", metalness: 0.8, roughness: 0.28 }), 0, 16, 8, 16, 16, 2.2);
    extras.push(plate);
    put(root, GEO.capsule, iron, -8, 8, 0, 3.4, 8, 3.4);
    put(root, GEO.capsule, iron, 8, 8, 0, 3.4, 8, 3.4);
    barY = 38;
  } else if (kind === "mortarSplitter") {
    const hide = std({ color: "#6a2a88", roughness: 0.75 });
    const mag = glow("#d08cff", 1.5);
    core = put(root, GEO.sphere, hide, 0, 12, 0, 13, 10, 13);
    const tube = put(root, GEO.cyl, mag, 0, 22, -2, 4, 12, 4, false);
    tube.rotation.x = -0.7;
    put(root, GEO.sphere, hide, 0, 20, 4, 6, 5, 6);
    barY = 36;
  } else if (kind === "riftStalker") {
    const hide = std({ color: "#3a2460", roughness: 0.6 });
    const rift = glow("#c9a0ff", 2);
    core = put(root, GEO.capsule, hide, 0, 18, 0, 5, 16, 5);
    put(root, GEO.octa, rift, 0, 30, 0, 5, 7, 5, false);
    const ring = put(root, GEO.torus, rift, 0, 18, 0, 12, 12, 12, false);
    extras.push(ring);
    barY = 40;
  } else if (kind === "kilnHeart") {
    const rock = std({ color: "#3a1810", roughness: 0.9 });
    const magma = glow("#ff6a2a", 2.4);
    core = put(root, GEO.sphereHi, magma, 0, 28, 0, 16, 16, 16, false);
    put(root, GEO.icosa, rock, 0, 28, 0, 20, 18, 20);
    for (let i = 0; i < 3; i++) {
      const ring = put(root, GEO.torus, glow("#ffb15a", 1.8), 0, 28, 0, 26 + i * 5, 26 + i * 5, 26 + i * 5, false);
      ring.rotation.x = 0.6 + i * 0.4;
      extras.push(ring);
    }
    barY = 58;
  } else if (kind === "ossuaryHeart") {
    const bone = std({ color: "#d9efe8", roughness: 0.45, metalness: 0.15 });
    const glass = glow("#7ad7ff", 1.8, 0.78);
    glass.transparent = true;
    core = put(root, GEO.sphereHi, bone, 0, 30, 0, 14, 16, 13);
    put(root, GEO.sphere, std({ color: "#102028" }), -5, 32, 10, 3, 3.4, 2);
    put(root, GEO.sphere, std({ color: "#102028" }), 5, 32, 10, 3, 3.4, 2);
    put(root, GEO.box, bone, 0, 22, 8, 8, 4, 4);
    for (let i = 0; i < 6; i++) {
      const shard = put(root, GEO.octa, glass, 0, 30, 0, 3, 10, 3, false);
      extras.push(shard);
    }
    const halo = put(root, GEO.torus, glass, 0, 42, 0, 18, 18, 18, false);
    extras.push(halo);
    barY = 58;
  } else {
    const royal = std({ color: "#2a2038", roughness: 0.5, metalness: 0.4 });
    const gold = std({ color: "#e8c27a", roughness: 0.3, metalness: 0.85 });
    const voidG = glow("#b48cff", 1.6, 0.7);
    core = put(root, GEO.capsule, royal, 0, 28, 0, 12, 22, 12);
    put(root, GEO.sphere, royal, 0, 50, 0, 9, 9, 9);
    put(root, GEO.box, gold, 0, 46, 7, 10, 2, 2);
    const crownL = put(root, GEO.cone, gold, -6, 60, 0, 4, 12, 4);
    const crownR = put(root, GEO.cone, gold, 6, 60, 0, 4, 12, 4);
    extras.push(crownL, crownR);
    const aura = put(root, GEO.torus, voidG, 0, 24, 0, 22, 22, 22, false);
    extras.push(aura);
    put(root, GEO.box, gold, -12, 36, 0, 6, 8, 8);
    put(root, GEO.box, gold, 12, 36, 0, 6, 8, 8);
    barY = 74;
  }

  const mark = markRing();
  const telegraph = telegraphRing();
  const hp = hpBar(root, barY);
  root.add(mark, telegraph);
  const shadow = put(root, GEO.circle, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.35 }), 0, 0.35, 0, 16, 9, 1, false);
  shadow.rotation.x = -Math.PI / 2;
  const boss = kind === "kilnHeart" || kind === "ossuaryHeart" || kind === "sovereign";
  root.scale.setScalar(boss ? 1.85 : 2.15);
  root.userData.baseScale = boss ? 1.85 : 2.15;
  return { root, core, extras, mark, telegraph, hp };
}

export function updateFoe(rig: FoeRig, e: Enemy, time: number, split: boolean): void {
  rig.root.position.set(e.x, 0, e.y);
  rig.root.rotation.y = facingYaw(e.facing);
  rig.root.scale.setScalar((rig.root.userData.baseScale as number) ?? 2.15);
  const bob = Math.sin(time * 3 + e.id) * 1.1;
  rig.root.position.y = bob * 0.15;
  rig.mark.visible = e.marked;
  rig.mark.rotation.z = time * 2;
  rig.mark.position.y = e.kind === "sovereign" || e.kind === "kilnHeart" || e.kind === "ossuaryHeart" ? 8 : 4;
  rig.telegraph.visible = e.telegraph > 0;
  const tScale = e.radius + 18 + (e.telegraph > 0 ? (1 - Math.min(1, e.telegraph)) * 10 : 0);
  rig.telegraph.scale.setScalar(tScale);
  const ratio = Math.max(0, e.hp / e.maxHp);
  rig.hp.scale.x = 22 * ratio;
  rig.hp.position.x = -11 * (1 - ratio);

  if (e.kind === "kilnHeart") {
    rig.core.scale.setScalar(16 + Math.sin(time * 4) * 0.8);
    rig.extras.forEach((r, i) => {
      r.rotation.z = time * (0.6 + i * 0.25);
      r.rotation.y = time * (0.4 + i * 0.2);
    });
  } else if (e.kind === "ossuaryHeart") {
    rig.root.position.y = 6 + Math.sin(time * 2.2) * 2.4;
    rig.extras.forEach((s, i) => {
      if (i < 6) {
        const a = time * 0.8 + (i / 6) * Math.PI * 2;
        s.position.set(Math.cos(a) * 20, 30 + Math.sin(time * 2 + i) * 3, Math.sin(a) * 20);
      } else {
        s.rotation.z = time * 0.7;
      }
    });
  } else if (e.kind === "sovereign") {
    const open = split || e.phase >= 2 ? 10 : 4;
    if (rig.extras[0]) rig.extras[0].position.x = -open;
    if (rig.extras[1]) rig.extras[1].position.x = open;
    if (rig.extras[2]) rig.extras[2].rotation.z = time * 0.8;
  } else if (e.kind === "riftStalker" && rig.extras[0]) {
    rig.extras[0].rotation.z = time * 2.4;
  } else if (e.kind === "shieldedRusher" && rig.extras[0]) {
    rig.extras[0].position.z = 8 + Math.sin(time * 6) * 0.3;
  }

  const flash = e.stunned > 0;
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (flash && mat.emissive) mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 0.6);
  });
}
