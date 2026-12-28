import * as THREE from "three";

export function simToWorld(x: number, y: number, height = 0): THREE.Vector3 {
  return new THREE.Vector3(x, height, y);
}

export function facingYaw(facing: number): number {
  return Math.PI / 2 - facing;
}

export function hexColor(hex: string): THREE.Color {
  return new THREE.Color(hex);
}
