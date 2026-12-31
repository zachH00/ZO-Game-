import * as THREE from "three";

const RIM_KEY = "zoRim";

export function applyFresnelRim(root: THREE.Object3D, color: THREE.ColorRepresentation, strength: number): void {
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      injectRim(mat, color, strength);
    }
  });
}

export function setRimStrength(root: THREE.Object3D, strength: number): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const shader = mat.userData[RIM_KEY] as { uniforms?: { rimStrength?: { value: number } } } | undefined;
      if (shader?.uniforms?.rimStrength) shader.uniforms.rimStrength.value = strength;
    }
  });
}

function injectRim(mat: THREE.Material, color: THREE.ColorRepresentation, strength: number): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial && !(mat as THREE.MeshToonMaterial).isMeshToonMaterial) return;
  if (mat.userData[RIM_KEY]) {
    const shader = mat.userData[RIM_KEY] as { uniforms: { rimStrength: { value: number }; rimColor: { value: THREE.Color } } };
    shader.uniforms.rimStrength.value = strength;
    shader.uniforms.rimColor.value.set(color);
    return;
  }
  const prev = std.onBeforeCompile;
  std.onBeforeCompile = (shader, renderer) => {
    prev?.(shader, renderer);
    shader.uniforms.rimColor = { value: new THREE.Color(color) };
    shader.uniforms.rimStrength = { value: strength };
    mat.userData[RIM_KEY] = shader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      float rim = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.15);
      outgoingLight += rimColor * rim * rimStrength;
      #include <opaque_fragment>
      `,
    );
    if (!shader.fragmentShader.includes("uniform vec3 rimColor")) {
      shader.fragmentShader = `uniform vec3 rimColor;\nuniform float rimStrength;\n${shader.fragmentShader}`;
    }
  };
  std.customProgramCacheKey = () => `rim-${std.uuid}`;
  std.needsUpdate = true;
}
