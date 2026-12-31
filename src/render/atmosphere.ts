import * as THREE from "three";
import { moteSprite } from "./textures";
import type { BiomeId } from "./worldscape";

const dummy = new THREE.Object3D();

export interface AtmosphereRig {
  root: THREE.Group;
  motes: THREE.Points | null;
  foliage: THREE.InstancedMesh | null;
  shafts: THREE.Mesh[];
  extras: THREE.Texture[];
  tick: (time: number) => void;
}

export function buildAtmosphere(
  biome: BiomeId,
  _accent: string,
  mote: string,
  density: number,
  foliageAmt: number,
  godRays: boolean,
  minZ: number,
): AtmosphereRig {
  const root = new THREE.Group();
  const extras: THREE.Texture[] = [];
  const shafts: THREE.Mesh[] = [];

  const moteMap = moteSprite(mote);
  extras.push(moteMap);
  const count = Math.max(24, Math.floor((biome === "sanctuary" ? 110 : biome === "kiln" ? 220 : 170) * density));
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = 40 + ((i * 97) % 1200);
    positions[i * 3 + 1] = 10 + ((i * 37) % 120);
    positions[i * 3 + 2] = -20 + ((i * 53) % 720);
    seeds[i] = (i * 0.173) % 1;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  moteGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: moteMap },
      uSize: { value: biome === "ossuary" ? 7.2 : 6.4 },
      uOpacity: { value: biome === "sanctuary" ? 0.62 : biome === "kiln" ? 0.88 : 0.55 },
    },
      vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uSize;
      varying float vSeed;
      void main() {
        vSeed = aSeed;
        vec3 p = position;
        float rise = 5.0 + aSeed * 10.0;
        p.y = mod(position.y + uTime * rise, 128.0) + 6.0;
        p.x += sin(uTime * 0.7 + aSeed * 18.0) * 6.0;
        p.z += cos(uTime * 0.55 + aSeed * 11.0) * 4.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (220.0 / max(40.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying float vSeed;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float twinkle = 0.65 + 0.35 * sin(vSeed * 40.0);
        gl_FragColor = vec4(tex.rgb, tex.a * uOpacity * twinkle);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  root.add(motes);

  let foliage: THREE.InstancedMesh | null = null;
  const blades = Math.floor(90 * foliageAmt);
  if (blades > 0) {
    const geo = new THREE.PlaneGeometry(2.1, 11.5, 1, 2);
    geo.translate(0, 5.6, 0);
    const color =
      biome === "ossuary" ? "#7ec8d4" : biome === "vault" ? "#6a4a38" : biome === "spire" ? "#3a4a78" : biome === "sanctuary" ? "#6a7a38" : "#5a3a22";
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
      emissive: color,
      emissiveIntensity: 0.04,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      mat.userData.wind = shader;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        float h = uv.y;
        float sway = sin(uTime * 1.7 + instanceMatrix[3][0] * 0.05 + instanceMatrix[3][2] * 0.04);
        transformed.x += sway * 0.55 * h;
        transformed.z += cos(uTime * 1.3 + instanceMatrix[3][2] * 0.06) * 0.28 * h;
        `,
      );
    };
    foliage = new THREE.InstancedMesh(geo, mat, blades);
    foliage.frustumCulled = false;
    foliage.castShadow = false;
    foliage.receiveShadow = true;
    const spots: [number, number][] = [];
    for (let i = 0; i < blades; i++) {
      const edge = i % 4;
      const t = (i * 47) % 1000;
      if (edge === 0) spots.push([80 + (t % 1120), 70 + (i % 5) * 6]);
      else if (edge === 1) spots.push([80 + (t % 1120), 640 - (i % 5) * 6]);
      else if (edge === 2) spots.push([90 + (i % 6) * 8, 90 + (t % 540)]);
      else spots.push([1180 - (i % 6) * 8, 90 + (t % 540)]);
    }
    spots.forEach(([x, z], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, (i * 0.7) % Math.PI, 0);
      dummy.scale.set(0.8 + (i % 5) * 0.12, 0.7 + (i % 7) * 0.1, 1);
      dummy.updateMatrix();
      foliage!.setMatrixAt(i, dummy.matrix);
    });
    root.add(foliage);

    const debrisCount = Math.max(4, Math.floor(10 * foliageAmt));
    const debris = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.4, 0),
      new THREE.MeshStandardMaterial({ color: biome === "ossuary" ? "#8ab8c4" : "#4a3428", roughness: 0.8, metalness: 0.08 }),
      debrisCount,
    );
    for (let i = 0; i < debrisCount; i++) {
      const edge = i % 4;
      const t = (i * 83) % 1000;
      if (edge === 0) dummy.position.set(90 + t % 1100, 1.2, 78 + (i % 4) * 5);
      else if (edge === 1) dummy.position.set(90 + t % 1100, 1.2, 642 - (i % 4) * 5);
      else if (edge === 2) dummy.position.set(86 + (i % 5) * 7, 1.2, 100 + t % 520);
      else dummy.position.set(1190 - (i % 5) * 7, 1.2, 100 + t % 520);
      dummy.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      dummy.scale.setScalar(0.7 + (i % 4) * 0.25);
      dummy.updateMatrix();
      debris.setMatrixAt(i, dummy.matrix);
    }
    debris.receiveShadow = true;
    root.add(debris);
  }

  if (density >= 0.99) {
    const fogMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(biome === "ossuary" ? "#9ad8e8" : biome === "spire" ? "#8aa0d8" : biome === "vault" ? "#d8c090" : "#ffb070") },
        uOpacity: { value: biome === "kiln" ? 0.34 : 0.26 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec2 uv = vUv * 3.0 + vec2(uTime * 0.03, uTime * 0.015);
          float n = hash(floor(uv * 8.0)) * 0.55 + hash(floor(uv * 17.0)) * 0.45;
          float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
          gl_FragColor = vec4(uColor, n * edge * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    fogMat.userData.keepGlow = true;
    const fog = new THREE.InstancedMesh(new THREE.PlaneGeometry(420, 220), fogMat, 3);
    fog.frustumCulled = false;
    fog.renderOrder = 1;
    fog.userData.noInk = true;
    for (let i = 0; i < 3; i++) {
      dummy.position.set(280 + i * 340, 4 + i * 3.5, 360);
      dummy.rotation.set(-Math.PI / 2, 0, i * 0.2);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fog.setMatrixAt(i, dummy.matrix);
    }
    fog.instanceMatrix.needsUpdate = true;
    root.add(fog);
    shafts.push(fog);
  }

  if (godRays && biome !== "sanctuary") {
    const rayMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(biome === "vault" ? "#ffe6b0" : biome === "ossuary" ? "#c8f4ff" : biome === "spire" ? "#d0dcff" : "#ffc878") },
        uTime: { value: 0 },
        uOpacity: { value: biome === "kiln" ? 0.22 : biome === "vault" ? 0.2 : 0.18 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          vUv = uv;
          vec4 local = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            local = instanceMatrix * local;
          #endif
          vPos = local.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * local;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          float taper = mix(0.16, 0.78, 1.0 - vUv.y);
          float radial = 1.0 - abs(vUv.x - 0.5) * 2.0 / max(0.08, taper);
          float shaft = pow(max(0.0, radial), 1.45);
          float core = pow(max(0.0, radial), 3.8);
          float fade = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
          float haze = 0.78 + 0.22 * sin(uTime * 0.7 + vUv.y * 7.0 + vPos.x * 0.015);
          vec3 col = uColor * (0.78 + core * 0.62);
          gl_FragColor = vec4(col, (shaft * 0.7 + core * 0.3) * fade * uOpacity * haze);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    rayMat.userData.keepGlow = true;
    const coneGeo = new THREE.PlaneGeometry(210, 520);
    coneGeo.userData.shared = true;
    const rayMesh = new THREE.InstancedMesh(coneGeo, rayMat, 8);
    rayMesh.frustumCulled = false;
    rayMesh.userData.noInk = true;
    rayMesh.userData.keepGlow = true;
    rayMesh.renderOrder = 2;
    for (let i = 0; i < 4; i++) {
      dummy.position.set(180 + i * 300, 176, minZ + 56 + (i % 2) * 36);
      dummy.rotation.set(-0.34, 0, (i - 1.5) * 0.07);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rayMesh.setMatrixAt(i, dummy.matrix);
      dummy.rotation.set(-0.34, Math.PI / 2, (i - 1.5) * 0.05);
      dummy.updateMatrix();
      rayMesh.setMatrixAt(i + 4, dummy.matrix);
    }
    rayMesh.instanceMatrix.needsUpdate = true;
    root.add(rayMesh);
    shafts.push(rayMesh);
  }

  const tick = (time: number) => {
    moteMat.uniforms.uTime!.value = time;
    if (foliage) {
      const wind = (foliage.material as THREE.MeshStandardMaterial).userData.wind as { uniforms?: { uTime?: { value: number } } } | undefined;
      if (wind?.uniforms?.uTime) wind.uniforms.uTime.value = time;
    }
    for (const shaft of shafts) {
      const mat = shaft.material as THREE.ShaderMaterial;
      if (mat.uniforms.uTime) mat.uniforms.uTime.value = time;
    }
  };

  return { root, motes, foliage, shafts, extras, tick };
}
