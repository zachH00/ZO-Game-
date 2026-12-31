import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { FXAAPass } from "three/examples/jsm/postprocessing/FXAAPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import type { CombatWorld } from "../sim/world";
import { CombatFx } from "./fx";
import { createFoe, updateFoe, type FoeRig } from "./foes";
import { createBram, createVex, idleHero, updateHero, type HeroRig } from "./heroes";
import { SANCTUARY_SPOTS } from "../sim/sanctuary";
import type { WeaponId } from "../sim/weapons";
import { BIOMES, Worldscape, biomeForFloor, combatPillars, sanctuaryPillars } from "./worldscape";
import { disposeTree } from "./kit";
import { settingsFor, type QualitySettings, type QualityTier } from "./quality";
import { batchStaticMeshes, markDynamic, sceneCacheKey, shareMaterials } from "./batch";

export const VIEW_W = 1280;
export const VIEW_H = 720;

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    lift: { value: new THREE.Vector3(0.02, 0.015, 0.03) },
    gain: { value: new THREE.Vector3(1.04, 1.0, 0.96) },
    sat: { value: 1.08 },
    contrast: { value: 1.06 },
    vignette: { value: 0.28 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 lift;
    uniform vec3 gain;
    uniform float sat;
    uniform float contrast;
    uniform float vignette;
    varying vec2 vUv;
    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 c = src.rgb;
      c = (c - 0.5) * contrast + 0.5;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(luma), c, sat);
      c = c * gain + lift;
      vec2 vc = vUv * 2.0 - 1.0;
      float vig = smoothstep(1.35, 0.35, dot(vc, vc));
      c *= mix(1.0, vig, vignette);
      gl_FragColor = vec4(c, src.a);
    }
  `,
};

const GRADE: Record<keyof typeof BIOMES, { lift: [number, number, number]; gain: [number, number, number]; sat: number; contrast: number; exposure: number; bloom: number; rim: number }> = {
  sanctuary: { lift: [0.018, 0.012, 0.02], gain: [1.06, 1.0, 0.94], sat: 1.1, contrast: 1.07, exposure: 1.04, bloom: 0.055, rim: 1.55 },
  kiln: { lift: [0.03, 0.012, 0.008], gain: [1.08, 0.98, 0.9], sat: 1.1, contrast: 1.07, exposure: 1.05, bloom: 0.06, rim: 1.48 },
  ossuary: { lift: [0.01, 0.02, 0.03], gain: [0.94, 1.04, 1.1], sat: 1.06, contrast: 1.05, exposure: 1.03, bloom: 0.055, rim: 1.7 },
  vault: { lift: [0.016, 0.01, 0.028], gain: [1.02, 0.96, 1.08], sat: 1.08, contrast: 1.07, exposure: 1.02, bloom: 0.05, rim: 1.6 },
  spire: { lift: [0.02, 0.016, 0.03], gain: [1.05, 1.0, 1.08], sat: 1.1, contrast: 1.08, exposure: 1.03, bloom: 0.065, rim: 1.72 },
};

export class Renderer {
  scale = 1;
  offsetX = 0;
  offsetY = 0;
  particleDensity = 1;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private fxaa: FXAAPass;
  private grade: ShaderPass;
  private sun: THREE.DirectionalLight;
  private rim: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private fill: THREE.PointLight;
  private worldscape = new Worldscape();
  private scapeCache = new Map<string, Worldscape>();
  private fx = new CombatFx();
  private vex: HeroRig;
  private bram: HeroRig;
  private hubVex: HeroRig;
  private hubBram: HeroRig;
  hubWeapons: Record<"vex" | "bram", WeaponId> = { vex: "sword", bram: "rifle" };
  hubTiers: Record<"vex" | "bram", number> = { vex: 1, bram: 1 };
  private foes = new Map<number, FoeRig>();
  private actors = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ndc = new THREE.Vector2();
  private hit = new THREE.Vector3();
  private aim = { x: 640, y: 360 };
  private aimMark: THREE.Mesh;
  private camTarget = new THREE.Vector3(640, 0, 380);
  private camPos = new THREE.Vector3(640, 520, 980);
  private camPosTarget = new THREE.Vector3();
  private camLookTarget = new THREE.Vector3();
  private projectScratch = new THREE.Vector3();
  private lightWorld = new THREE.Vector3();
  private last = performance.now();
  private sceneKey = "";
  private useBloom = true;
  private deltaHint = 1 / 60;
  private canvas: HTMLCanvasElement;
  private quality: QualitySettings = settingsFor("high");
  private pointLights: THREE.PointLight[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x07050b, 1);

    this.camera = new THREE.PerspectiveCamera(42, 1, 8, 4000);
    this.scene.fog = new THREE.FogExp2(0x120c10, 0.0012);
    this.scene.add(this.worldscape.root, this.worldscape.lights, this.actors, this.fx.root);

    this.hemi = new THREE.HemisphereLight(0xffe8d0, 0x5a4038, 1.28);
    this.sun = new THREE.DirectionalLight(0xffc08a, 1.78);
    this.sun.position.set(420, 720, 180);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 80;
    this.sun.shadow.camera.far = 1400;
    this.sun.shadow.camera.left = -520;
    this.sun.shadow.camera.right = 520;
    this.sun.shadow.camera.top = 420;
    this.sun.shadow.camera.bottom = -420;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.intensity = 0.58;
    this.sun.shadow.radius = 2.4;
    this.rim = new THREE.DirectionalLight(0x9ec8ff, 1.55);
    this.rim.position.set(-280, 260, 520);
    this.fill = new THREE.PointLight(0x9af7ff, 10, 240, 2);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.rim, this.rim.target, this.fill);
    this.aimMark = new THREE.Mesh(
      new THREE.RingGeometry(7, 11, 24),
      new THREE.MeshBasicMaterial({ color: "#ffe7a3", transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.aimMark.rotation.x = -Math.PI / 2;
    this.aimMark.visible = false;
    this.scene.add(this.aimMark);

    this.vex = createVex();
    this.bram = createBram();
    this.hubVex = createVex();
    this.hubBram = createBram();
    this.batchHero(this.vex);
    this.batchHero(this.bram);
    this.batchHero(this.hubVex);
    this.batchHero(this.hubBram);
    this.actors.add(this.vex.root, this.bram.root, this.hubVex.root, this.hubBram.root);
    this.renderer.info.autoReset = false;

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.1, 0.28, 0.88);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.fxaa = new FXAAPass();
    this.composer.addPass(this.fxaa);

    this.rebuild("sanctuary", sanctuaryPillars(), true);
    this.applyQuality(settingsFor("high"));
  }

  applyQuality(settings: QualitySettings): void {
    this.quality = settings;
    this.particleDensity = settings.particleDensity;
    this.useBloom = settings.bloom;
    this.bloom.enabled = settings.bloom;
    this.fxaa.enabled = settings.smaa;
    this.renderer.shadowMap.enabled = settings.shadows;
    this.sun.castShadow = settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    if (this.sun.shadow.mapSize.x !== settings.shadowMapSize) {
      this.sun.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.tuneShadows();
    this.resize(this.canvas);
    this.budgetLights(this.camTarget.x, this.camTarget.z);
  }

  getQuality(): QualitySettings {
    return this.quality;
  }

  resize(canvas: HTMLCanvasElement): void {
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatioCap);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    const bloomW = Math.max(1, Math.floor(w * this.quality.bloomScale));
    const bloomH = Math.max(1, Math.floor(h * this.quality.bloomScale));
    this.bloom.setSize(bloomW, bloomH);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    this.scale = Math.min(w / VIEW_W, h / VIEW_H);
    this.offsetX = (w - VIEW_W * this.scale) / 2;
    this.offsetY = (h - VIEW_H * this.scale) / 2;
  }

  toView(clientX: number, clientY: number, canvas: HTMLCanvasElement): { x: number; y: number } {
    const r = canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
    this.ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const ok = this.raycaster.ray.intersectPlane(this.ground, this.hit);
    if (!ok) return { x: 640, y: 360 };
    this.aim.x = this.hit.x;
    this.aim.y = this.hit.z;
    return { x: this.hit.x, y: this.hit.z };
  }

  clearMenu(): void {
    this.drawSanctuaryBackdrop(0.82);
  }

  drawSanctuaryBackdrop(_alpha = 1): void {
    const dt = this.delta();
    this.ensureScene("sanctuary", sanctuaryPillars(), true, "sanctuary");
    this.applyLook("sanctuary");
    this.vex.root.visible = false;
    this.bram.root.visible = false;
    this.hubVex.root.visible = true;
    this.hubBram.root.visible = true;
    this.hubVex.root.position.set(SANCTUARY_SPOTS.vex.x, 0, SANCTUARY_SPOTS.vex.y);
    this.hubBram.root.position.set(SANCTUARY_SPOTS.bram.x, 0, SANCTUARY_SPOTS.bram.y);
    this.hubVex.root.rotation.y = 0.35;
    this.hubBram.root.rotation.y = -0.35;
    const now = performance.now() / 1000;
    idleHero(this.hubVex, "vex", this.hubWeapons.vex, now, dt, this.hubTiers.vex);
    idleHero(this.hubBram, "bram", this.hubWeapons.bram, now, dt, this.hubTiers.bram);
    this.hubVex.root.position.set(SANCTUARY_SPOTS.vex.x, 0, SANCTUARY_SPOTS.vex.y);
    this.hubBram.root.position.set(SANCTUARY_SPOTS.bram.x, 0, SANCTUARY_SPOTS.bram.y);
    this.hubVex.root.rotation.y = 0.35;
    this.hubBram.root.rotation.y = -0.35;
    this.hideFoes();
    this.fx.root.visible = false;
    this.aimMark.visible = false;
    this.frameCamera(640, 400, 220, 0, dt, true);
    this.worldscape.tick(performance.now() / 1000);
    this.budgetLights(640, 400);
    this.present();
  }

  drawWorld(world: CombatWorld, camShake: number): void {
    const dt = this.delta();
    const biome = biomeForFloor(world.floor);
    this.ensureScene(`combat:${world.floor}:${world.room}:${world.boss ? 1 : 0}`, combatPillars(world), false, biome);
    this.applyLook(biome);
    this.fx.root.visible = true;
    this.hubVex.root.visible = false;
    this.hubBram.root.visible = false;
    this.vex.root.visible = true;
    this.bram.root.visible = true;
    updateHero(this.vex, world.players.vex, world.time, dt, world.weapons.vex, !!world.evolved.vex, world.progress.swordTier);
    updateHero(this.bram, world.players.bram, world.time, dt, world.weapons.bram, !!world.evolved.bram, world.progress.gunTier);
    this.syncFoes(world);
    this.fx.sync(world, world.time);
    this.aimMark.visible = true;
    this.aimMark.position.set(this.aim.x, 1.1, this.aim.y);
    const midX = (world.players.vex.x + world.players.bram.x) / 2;
    const midZ = (world.players.vex.y + world.players.bram.y) / 2;
    const sep = Math.hypot(world.players.vex.x - world.players.bram.x, world.players.vex.y - world.players.bram.y);
    const boss = world.enemies.find((e) => e.kind === "kilnHeart" || e.kind === "ossuaryHeart" || e.kind === "sovereign" || e.kind === "cinderWarden" || e.kind === "solis" || e.kind === "umbra");
    const lookX = boss ? (midX + boss.x) / 2 : midX;
    const lookZ = boss ? (midZ + boss.y) / 2 : midZ;
    this.frameCamera(lookX, lookZ, world.boss ? Math.max(sep, 420) : sep, camShake, dt, false, world.boss, world.shakeX, world.shakeY);
    this.fill.position.set(world.players.vex.x, 40, world.players.vex.y);
    this.worldscape.tick(world.time);
    this.budgetLights(lookX, lookZ);
    this.present();
  }

  perfInfo(): { calls: number; triangles: number; geometries: number; textures: number; programs: number; lights: number; pixelRatio: number; tier: QualityTier; meshes: number; instanced: number } {
    const info = this.renderer.info;
    const counts = this.countMeshes();
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      lights: this.pointLights.filter((l) => l.visible).length,
      pixelRatio: this.renderer.getPixelRatio(),
      tier: this.quality.tier,
      meshes: counts.meshes,
      instanced: counts.instanced,
    };
  }

  private delta(): number {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.deltaHint = dt;
    return dt;
  }

  private ensureScene(key: string, pillars: { x: number; y: number; r: number; h: number }[], sanctuary: boolean, biome: keyof typeof BIOMES): void {
    if (this.sceneKey === key) return;
    this.sceneKey = key;
    this.activateScape(biome, pillars, sanctuary);
  }

  private rebuild(biome: keyof typeof BIOMES, pillars: { x: number; y: number; r: number; h: number }[], sanctuary: boolean): void {
    this.sceneKey = sanctuary ? "sanctuary" : biome;
    this.activateScape(biome, pillars, sanctuary);
  }

  private activateScape(biome: keyof typeof BIOMES, pillars: { x: number; y: number; r: number; h: number }[], sanctuary: boolean): void {
    const cacheKey = sceneCacheKey(biome, sanctuary, pillars);
    let next = this.scapeCache.get(cacheKey);
    if (!next) {
      next = this.scapeCache.size === 0 ? this.worldscape : new Worldscape();
      next.rebuild(biome, pillars, sanctuary);
      this.batchWorld(next);
      this.scapeCache.set(cacheKey, next);
    }
    if (next !== this.worldscape) {
      this.scene.remove(this.worldscape.root, this.worldscape.lights);
      this.worldscape = next;
      this.scene.add(next.root, next.lights);
    }
    this.afterSceneBuild();
  }

  private afterSceneBuild(): void {
    this.collectLights();
    this.tuneShadows();
    this.budgetLights(this.camTarget.x, this.camTarget.z);
    this.renderer.compile(this.scene, this.camera);
  }

  private batchWorld(scape: Worldscape): void {
    const dynamic: THREE.Object3D[] = [...scape.vortex];
    if (scape.motes) dynamic.push(scape.motes);
    for (const shaft of scape.shafts) dynamic.push(shaft);
    shareMaterials(scape.root);
    batchStaticMeshes(scape.root, dynamic);
  }

  private batchHero(rig: HeroRig): void {
    const skip: THREE.Object3D[] = [rig.cloak, ...rig.scarf, rig.slash, rig.weaponL, rig.weaponR];
    if (rig.slashB) skip.push(rig.slashB);
    if (rig.shield) skip.push(rig.shield);
    for (const part of skip) markDynamic(part);
    shareMaterials(rig.root);
    batchStaticMeshes(rig.body, skip);
    batchStaticMeshes(rig.armL);
    batchStaticMeshes(rig.armR);
    batchStaticMeshes(rig.legL);
    batchStaticMeshes(rig.legR);
    for (const parts of Object.values(rig.kits)) {
      for (const part of parts ?? []) batchStaticMeshes(part);
    }
  }

  private batchFoe(rig: FoeRig): void {
    markDynamic(rig.core);
    markDynamic(rig.mark);
    markDynamic(rig.telegraph);
    markDynamic(rig.telegraphCone);
    markDynamic(rig.hp);
    for (const extra of rig.extras) markDynamic(extra);
    shareMaterials(rig.root);
    batchStaticMeshes(rig.root);
  }

  private collectLights(): void {
    this.pointLights = [];
    this.scene.traverse((obj) => {
      if ((obj as THREE.PointLight).isPointLight) this.pointLights.push(obj as THREE.PointLight);
    });
  }

  private tuneShadows(): void {
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.userData.wantShadow === undefined) mesh.userData.wantShadow = mesh.castShadow;
      mesh.receiveShadow = this.quality.shadows;
      if (!this.quality.shadows) {
        mesh.castShadow = false;
        return;
      }
      mesh.getWorldScale(this.lightWorld);
      const mag = Math.max(this.lightWorld.x, this.lightWorld.y, this.lightWorld.z);
      const small = this.quality.pruneSmallShadows && mag < 7;
      mesh.castShadow = !!mesh.userData.wantShadow && !small;
    });
    this.sun.castShadow = this.quality.shadows;
    this.actors.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = false;
    });
  }

  private budgetLights(x: number, z: number): void {
    if (!this.pointLights.length) this.collectLights();
    const ranked = this.pointLights
      .filter((light) => light !== this.fill)
      .map((light) => {
        light.getWorldPosition(this.lightWorld);
        const dx = this.lightWorld.x - x;
        const dz = this.lightWorld.z - z;
        return { light, d: dx * dx + dz * dz };
      })
      .sort((a, b) => a.d - b.d);
    const keep = this.quality.maxPointLights;
    for (let i = 0; i < ranked.length; i++) ranked[i]!.light.visible = i < keep;
    this.fill.visible = true;
  }

  private applyLook(biome: keyof typeof BIOMES): void {
    const look = BIOMES[biome];
    const grade = GRADE[biome];
    this.scene.fog = new THREE.FogExp2(look.fog, look.fogDensity * 0.92);
    this.scene.background = new THREE.Color(look.fog);
    this.hemi.color.set(look.sun);
    this.hemi.groundColor.set(look.fill);
    this.hemi.intensity = biome === "ossuary" ? 1.22 : 1.18;
    this.sun.color.set(look.sunColor);
    this.sun.intensity = biome === "ossuary" ? 1.62 : 1.78;
    this.rim.color.set(biome === "kiln" ? 0xffc8a0 : biome === "ossuary" ? 0xb8f0ff : biome === "spire" ? 0xf0c56a : 0xd8c8ff);
    this.rim.intensity = grade.rim;
    this.fill.intensity = 9;
    this.renderer.setClearColor(look.fog, 1);
    this.renderer.toneMappingExposure = grade.exposure;
    this.bloom.strength = this.quality.bloom ? grade.bloom : 0;
    this.bloom.radius = 0.22;
    this.bloom.threshold = 0.94;
    const lift = this.grade.uniforms.lift;
    const gain = this.grade.uniforms.gain;
    const sat = this.grade.uniforms.sat;
    const contrast = this.grade.uniforms.contrast;
    const vignette = this.grade.uniforms.vignette;
    if (lift) lift.value.set(...grade.lift);
    if (gain) gain.value.set(...grade.gain);
    if (sat) sat.value = grade.sat;
    if (contrast) contrast.value = grade.contrast;
    if (vignette) vignette.value = this.quality.tier === "low" ? 0.16 : 0.26;
  }

  private frameCamera(x: number, z: number, sep: number, shake: number, dt: number, sanctuary: boolean, boss = false, dirX = 0, dirY = 0): void {
    const dist = sanctuary ? 560 : boss ? 760 : THREE.MathUtils.clamp(360 + sep * 0.28, 390, 560);
    const height = sanctuary ? 196 : boss ? dist * 0.5 : dist * 0.54;
    const back = sanctuary ? 560 : dist * 0.74;
    const sway = sanctuary ? Math.sin(performance.now() / 2400) * 18 : 0;
    this.camPosTarget.set(x + sway, height, z + back);
    this.camLookTarget.set(x, sanctuary ? 42 : 18, z - 10);
    const follow = sanctuary ? 3.4 : boss ? 3.8 : 4.6;
    const k = 1 - Math.exp(-dt * follow);
    this.camPos.lerp(this.camPosTarget, k);
    this.camTarget.lerp(this.camLookTarget, k);
    const weight = shake * 0.38;
    const wobble = Math.sin(performance.now() * 0.048) * weight * 0.18;
    const jx = dirX * 0.55 + wobble;
    const jz = dirY * 0.55 - wobble * 0.6;
    this.camera.position.set(this.camPos.x + jx, this.camPos.y, this.camPos.z + jz);
    this.camera.lookAt(this.camTarget);
    this.sun.position.set(x - 220, 640, z - 280);
    this.sun.target.position.set(x, 0, z);
    this.sun.target.updateMatrixWorld();
    this.rim.position.set(x + 280, 240, z + 500);
    this.rim.target.position.set(x, 22, z);
    this.rim.target.updateMatrixWorld();
  }

  private syncFoes(world: CombatWorld): void {
    const live = new Set(world.enemies.map((e) => e.id));
    for (const [id, rig] of this.foes) {
      if (!live.has(id)) {
        this.actors.remove(rig.root);
        disposeTree(rig.root);
        this.foes.delete(id);
      }
    }
    for (const e of world.enemies) {
      let rig = this.foes.get(e.id);
      if (!rig) {
        rig = createFoe(e.kind);
        this.batchFoe(rig);
        this.foes.set(e.id, rig);
        this.actors.add(rig.root);
        this.tuneShadows();
      }
      updateFoe(rig, e, world.time, world.sovereignSplit, this.deltaHint);
    }
  }

  private hideFoes(): void {
    for (const rig of this.foes.values()) {
      this.actors.remove(rig.root);
      disposeTree(rig.root);
    }
    this.foes.clear();
  }

  projectToScreen(x: number, y: number, width: number, height: number): { x: number; y: number; onScreen: boolean } {
    this.projectScratch.set(x, 22, y);
    this.projectScratch.project(this.camera);
    return {
      x: (this.projectScratch.x * 0.5 + 0.5) * width,
      y: (-this.projectScratch.y * 0.5 + 0.5) * height,
      onScreen: this.projectScratch.z < 1 && this.projectScratch.x > -1.15 && this.projectScratch.x < 1.15 && this.projectScratch.y > -1.15 && this.projectScratch.y < 1.15,
    };
  }

  private present(): void {
    this.renderer.info.reset();
    if (this.useBloom || this.fxaa.enabled) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  countMeshes(): { meshes: number; instanced: number } {
    let meshes = 0;
    let instanced = 0;
    this.scene.traverse((obj) => {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) instanced += 1;
      else if ((obj as THREE.Mesh).isMesh) meshes += 1;
    });
    return { meshes, instanced };
  }
}
