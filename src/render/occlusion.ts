import * as THREE from "three";

export interface Occluder {
  root: THREE.Object3D;
  mats: THREE.Material[];
  fade: number;
}

const _box = new THREE.Box3();
const _hero = new THREE.Vector3();
const _cam = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _dir = new THREE.Vector3();

export function collectOccluders(root: THREE.Object3D): Occluder[] {
  const out: Occluder[] = [];
  root.traverse((obj) => {
    if (!obj.userData.occluder) return;
    const mats: THREE.Material[] = [];
    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) {
        if (!mat || mats.includes(mat)) continue;
        const cloned = mat.clone();
        cloned.transparent = true;
        cloned.userData.baseOpacity = mat.opacity;
        cloned.userData.baseDepthWrite = mat.depthWrite;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => (m === mat ? cloned : m)) : cloned;
        mats.push(cloned);
      }
    });
    if (mats.length) out.push({ root: obj, mats, fade: 1 });
  });
  return out;
}

function segmentHitsBox(cam: THREE.Vector3, hero: THREE.Vector3, box: THREE.Box3): boolean {
  _dir.copy(hero).sub(cam);
  const len = _dir.length();
  if (len < 1) return false;
  _dir.multiplyScalar(1 / len);
  const ray = new THREE.Ray(cam, _dir);
  if (!ray.intersectBox(box, _hit)) return false;
  const dist = cam.distanceTo(_hit);
  return dist > 18 && dist < len - 12;
}

export interface PillarFade {
  meshes: THREE.InstancedMesh[];
  fades: Float32Array;
  boxes: THREE.Box3[];
}

export function enableInstanceFade(mat: THREE.Material): void {
  if (mat.userData.instanceFade) return;
  mat.userData.instanceFade = true;
  mat.transparent = false;
  const previous = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    previous?.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float instanceFade;\nvarying float vInstanceFade;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInstanceFade = instanceFade;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vInstanceFade;")
      .replace(
        "#include <dithering_fragment>",
        "if (vInstanceFade < 0.98) {\n  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);\n  if (dither > vInstanceFade) discard;\n}\n#include <dithering_fragment>",
      );
  };
  mat.customProgramCacheKey = () => `${mat.type}-instance-fade`;
  mat.needsUpdate = true;
}

export function fadePillars(rig: PillarFade | null, camera: THREE.Camera, heroes: { x: number; z: number }[], dt: number): void {
  if (!rig) return;
  camera.getWorldPosition(_cam);
  let dirty = false;
  for (let i = 0; i < rig.boxes.length; i++) {
    let blocked = false;
    for (const hero of heroes) {
      _hero.set(hero.x, 28, hero.z);
      if (segmentHitsBox(_cam, _hero, rig.boxes[i]!)) {
        blocked = true;
        break;
      }
    }
    const target = blocked ? 0.22 : 1;
    const next = rig.fades[i]! + (target - rig.fades[i]!) * (1 - Math.exp(-dt * 10));
    if (Math.abs(next - rig.fades[i]!) > 0.002) dirty = true;
    rig.fades[i] = next;
  }
  if (!dirty) return;
  for (const mesh of rig.meshes) {
    const attr = mesh.geometry.getAttribute("instanceFade") as THREE.InstancedBufferAttribute;
    attr.array.set(rig.fades);
    attr.needsUpdate = true;
  }
}

export function fadeOccluders(occluders: Occluder[], camera: THREE.Camera, heroes: { x: number; z: number }[], dt: number): void {
  camera.getWorldPosition(_cam);
  for (const occ of occluders) {
    occ.root.updateMatrixWorld(true);
    _box.setFromObject(occ.root);
    _box.expandByScalar(8);
    let blocked = false;
    for (const hero of heroes) {
      _hero.set(hero.x, 28, hero.z);
      if (segmentHitsBox(_cam, _hero, _box)) {
        blocked = true;
        break;
      }
    }
    const target = blocked ? 0.22 : 1;
    occ.fade += (target - occ.fade) * (1 - Math.exp(-dt * 10));
    for (const mat of occ.mats) {
      const base = (mat.userData.baseOpacity as number) ?? 1;
      mat.opacity = base * occ.fade;
      mat.depthWrite = occ.fade > 0.85 ? ((mat.userData.baseDepthWrite as boolean) ?? true) : false;
      mat.transparent = occ.fade < 0.98 || base < 0.99;
    }
  }
}
