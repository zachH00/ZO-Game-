import * as THREE from "three";
import { decalTexture } from "./textures";

interface DecalSlot {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class DecalPool {
  readonly root = new THREE.Group();
  private slots: DecalSlot[] = [];
  private maps = {
    scorch: decalTexture("scorch"),
    foot: decalTexture("foot"),
    ichor: decalTexture("ichor"),
  };
  private cursor = 0;
  enabled = true;

  constructor(cap = 28) {
    for (let i = 0; i < cap; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.maps.scorch,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 1;
      this.root.add(mesh);
      this.slots.push({ mesh, life: 0, maxLife: 1 });
    }
  }

  spawn(kind: "scorch" | "foot" | "ichor", x: number, z: number, scale: number, life: number, yaw = 0): void {
    if (!this.enabled) return;
    const slot = this.slots[this.cursor]!;
    this.cursor = (this.cursor + 1) % this.slots.length;
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.map = this.maps[kind];
    mat.opacity = kind === "foot" ? 0.42 : 0.7;
    mat.needsUpdate = true;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, 0.22, z);
    slot.mesh.rotation.z = yaw;
    slot.mesh.scale.setScalar(scale);
    slot.life = life;
    slot.maxLife = life;
  }

  tick(dt: number): void {
    for (const slot of this.slots) {
      if (slot.life <= 0) continue;
      slot.life -= dt;
      const mat = slot.mesh.material as THREE.MeshBasicMaterial;
      const t = Math.max(0, slot.life / slot.maxLife);
      mat.opacity = t * (mat.map === this.maps.foot ? 0.42 : 0.7);
      if (slot.life <= 0) slot.mesh.visible = false;
    }
  }

  clear(): void {
    for (const slot of this.slots) {
      slot.life = 0;
      slot.mesh.visible = false;
    }
  }
}
