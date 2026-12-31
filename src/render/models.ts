import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { paintVertexAo } from "./sculpt";

const geos = new Map<string, THREE.BufferGeometry>();
let ready = false;

const FILES = ["vex.glb", "bram.glb", "ashWretch.glb", "kilnSpitter.glb", "armored.glb", "wisp.glb", "boss.glb"];

export function modelsReady(): boolean {
  return ready;
}

export function modelGeo(file: string, name: string): THREE.BufferGeometry | null {
  return geos.get(`${file}:${name}`) ?? null;
}

export async function preloadModels(): Promise<void> {
  if (ready || typeof window === "undefined") return;
  const loader = new GLTFLoader();
  try {
    await Promise.all(
      FILES.map(async (file) => {
        const gltf = await loader.loadAsync(`/models/${file}`);
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh || !mesh.geometry) return;
          const geo = mesh.geometry.clone();
          geo.applyMatrix4(mesh.matrixWorld);
          geo.computeVertexNormals();
          paintVertexAo(geo, 0.58);
          geo.userData.shared = true;
          geos.set(`${file}:${mesh.name}`, geo);
        });
      }),
    );
    ready = geos.size > 0;
  } catch (err) {
    console.warn("Model preload failed, using sculpt fallback", err);
    ready = false;
  }
}
