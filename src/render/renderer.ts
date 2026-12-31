import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { FXAAPass } from "three/examples/jsm/postprocessing/FXAAPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { CopyShader } from "three/examples/jsm/shaders/CopyShader.js";
import { CombatWorld, type CombatWorld as CombatWorldType } from "../sim/world";
import { CombatFx } from "./fx";
import { createFoe, updateFoe, type FoeRig } from "./foes";
import { createBram, createVex, idleHero, updateHero, type HeroRig } from "./heroes";
import { SANCTUARY_SPOTS } from "../sim/sanctuary";
import type { WeaponId } from "../sim/weapons";
import { BIOMES, Worldscape, biomeForFloor, combatPillars, sanctuaryPillars } from "./worldscape";
import { disposeTree } from "./kit";
import { settingsFor, type QualitySettings, type QualityTier } from "./quality";
import { batchStaticMeshes, markDynamic, sceneCacheKey, shareMaterials } from "./batch";
import { applyMaterialCost, BlobShadows, capGlow, softenFloorMaps, tameAbilityRings, trimOverdraw } from "./polish";
import { BiomeEnvironment } from "./env";
import { N8AOPass } from "n8ao";
import { traumaShake } from "../juice";
import { applyFresnelRim, setRimStrength } from "./rim";
import { DecalPool } from "./decals";
import { DEFAULT_TUNE, type LookTune } from "./look";
import { inkFoe, inkHero } from "./ink";
import { collectOccluders, fadeOccluders, fadePillars, type Occluder } from "./occlusion";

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
    flash: { value: 0 },
    gradeAmt: { value: 1 },
    grain: { value: 0.035 },
    time: { value: 0 },
    volume: { value: 0 },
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
    uniform float flash;
    uniform float gradeAmt;
    uniform float grain;
    uniform float time;
    uniform float volume;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7)) + time) * 43758.5453);
    }
    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 c = src.rgb;
      vec3 graded = (c - 0.5) * contrast + 0.5;
      float luma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
      graded = mix(vec3(luma), graded, sat);
      graded = graded * gain + lift;
      c = mix(c, graded, gradeAmt);
      vec2 vc = vUv * 2.0 - 1.0;
      float vig = smoothstep(1.35, 0.35, dot(vc, vc));
      c *= mix(1.0, vig, vignette);
      c += vec3(1.0, 0.92, 0.82) * flash;
      vec2 px = vec2(1.0 / 1280.0, 1.0 / 720.0);
      float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float lx = dot(texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
      float ly = dot(texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
      float edge = smoothstep(0.06, 0.22, abs(l0 - lx) + abs(l0 - ly));
      c *= 1.0 - edge * 0.64;
      c += (hash(vUv * vec2(1280.0, 720.0)) - 0.5) * grain;
      if (volume > 0.5) {
        float fog = 0.0;
        for (int i = 0; i < 8; i++) {
          float t = float(i) / 8.0;
          vec2 p = vUv + vec2(sin(time * 0.17 + t * 5.0) * 0.012, t * 0.035);
          fog += hash(p * 14.0 + vec2(t, time * 0.05)) * (1.0 - t);
        }
        fog *= smoothstep(0.02, 0.88, 1.0 - vUv.y) * 0.28;
        float shaft = pow(max(0.0, 1.0 - abs(vUv.x - 0.5) * 1.6), 2.4) * smoothstep(0.15, 0.85, vUv.y);
        c = mix(c, c * 0.9 + vec3(0.18, 0.13, 0.09), fog);
        c += vec3(0.16, 0.12, 0.07) * shaft * 0.08;
      }
      gl_FragColor = vec4(c, src.a);
    }
  `,
};

const GRADE: Record<keyof typeof BIOMES, { lift: [number, number, number]; gain: [number, number, number]; sat: number; contrast: number; exposure: number; bloom: number; rim: number }> = {
  sanctuary: { lift: [0.004, 0.003, 0.006], gain: [1.02, 0.99, 0.96], sat: 1.08, contrast: 1.14, exposure: 0.96, bloom: 0.09, rim: 1.62 },
  kiln: { lift: [0.008, 0.004, 0.003], gain: [1.03, 0.98, 0.94], sat: 1.12, contrast: 1.18, exposure: 1.0, bloom: 0.12, rim: 1.86 },
  ossuary: { lift: [0.002, 0.006, 0.012], gain: [0.96, 1.02, 1.07], sat: 1.06, contrast: 1.14, exposure: 0.96, bloom: 0.085, rim: 1.76 },
  vault: { lift: [0.003, 0.002, 0.01], gain: [1.0, 0.97, 1.06], sat: 1.07, contrast: 1.16, exposure: 0.94, bloom: 0.085, rim: 1.7 },
  spire: { lift: [0.004, 0.004, 0.012], gain: [1.01, 0.99, 1.06], sat: 1.07, contrast: 1.15, exposure: 0.95, bloom: 0.085, rim: 1.78 },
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
  private blitQuad: FullScreenQuad;
  private blitMat: THREE.ShaderMaterial;
  private sceneTarget: THREE.WebGLRenderTarget | null = null;
  private drawSize = new THREE.Vector2();
  private blobs = new BlobShadows();
  private prefetching = false;
  private prefetchQueued = false;
  private renderPass: RenderPass;
  private n8ao: N8AOPass;
  private env: BiomeEnvironment;
  private decals = new DecalPool();
  private tune: LookTune = { ...DEFAULT_TUNE };
  private lookBiome: keyof typeof BIOMES = "sanctuary";
  private flash = 0;
  private lastHit = new Map<number, number>();
  private lastDash: Record<"vex" | "bram", number> = { vex: 0, bram: 0 };
  private footAcc = 0;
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
  private occluders: Occluder[] = [];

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
    this.scene.add(this.worldscape.root, this.worldscape.lights, this.actors, this.fx.root, this.blobs.root, this.decals.root);
    this.env = new BiomeEnvironment(this.renderer);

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
    applyFresnelRim(this.actors, 0xffe0c8, 0.42);
    this.renderer.info.autoReset = false;

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.n8ao = new N8AOPass(this.scene, this.camera, 640, 360);
    this.n8ao.configuration.gammaCorrection = false;
    this.n8ao.configuration.halfRes = true;
    this.n8ao.configuration.aoRadius = 14;
    this.n8ao.configuration.distanceFalloff = 1.15;
    this.n8ao.configuration.intensity = 2.3;
    this.n8ao.setQualityMode("Medium");
    this.n8ao.enabled = false;
    this.composer.addPass(this.n8ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.16, 0.32, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.fxaa = new FXAAPass();
    this.composer.addPass(this.fxaa);
    this.blitMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms),
      vertexShader: CopyShader.vertexShader,
      fragmentShader: CopyShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    this.blitQuad = new FullScreenQuad(this.blitMat);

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
    this.sun.shadow.radius = settings.shadowSoft ? 3.4 : 1;
    this.n8ao.enabled = settings.ssao;
    this.renderPass.enabled = !settings.ssao;
    this.decals.enabled = settings.decals;
    for (const scape of this.scapeCache.values()) scape.setAtmosphere(settings);
    if (!this.scapeCache.size) this.worldscape.setAtmosphere(settings);
    if (this.sun.shadow.mapSize.x !== settings.shadowMapSize) {
      this.sun.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.blobs.setEnabled(settings.blobShadows);
    this.tuneShadows();
    this.applySceneCost();
    this.resize(this.canvas);
    this.budgetLights(this.camTarget.x, this.camTarget.z);
    this.applyLook(this.lookBiome);
  }

  setTune(tune: LookTune): void {
    this.tune = tune;
    this.applyLook(this.lookBiome);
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
    const postDpr = Math.max(0.35, dpr * this.quality.postScale);
    this.composer.setPixelRatio(postDpr);
    this.composer.setSize(w, h);
    this.n8ao.setSize(Math.max(1, Math.floor(w * postDpr)), Math.max(1, Math.floor(h * postDpr)));
    const bloomW = Math.max(1, Math.floor(w * dpr * this.quality.bloomScale));
    const bloomH = Math.max(1, Math.floor(h * dpr * this.quality.bloomScale));
    this.bloom.setSize(bloomW, bloomH);
    this.ensureSceneTarget(Math.max(1, Math.floor(w * dpr)), Math.max(1, Math.floor(h * dpr)));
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
    this.decals.tick(dt);
    this.budgetLights(640, 400);
    this.syncBlobsSanctuary();
    fadeOccluders(this.occluders, this.camera, [
      { x: this.hubVex.root.position.x, z: this.hubVex.root.position.z },
      { x: this.hubBram.root.position.x, z: this.hubBram.root.position.z },
    ], dt);
    fadePillars(this.worldscape.pillarFade, this.camera, [
      { x: this.hubVex.root.position.x, z: this.hubVex.root.position.z },
      { x: this.hubBram.root.position.x, z: this.hubBram.root.position.z },
    ], dt);
    capGlow(this.scene);
    this.present();
    this.schedulePrefetch();
  }

  drawWorld(world: CombatWorldType, camShake: number): void {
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
    this.syncDecals(world, dt);
    this.flash = Math.max(this.flash * Math.exp(-dt * 14), world.hitstop > 0 ? 0.18 : 0);
    this.aimMark.visible = true;
    this.aimMark.position.set(this.aim.x, 1.1, this.aim.y);
    const midX = (world.players.vex.x + world.players.bram.x) / 2;
    const midZ = (world.players.vex.y + world.players.bram.y) / 2;
    const sep = Math.hypot(world.players.vex.x - world.players.bram.x, world.players.vex.y - world.players.bram.y);
    const boss = world.enemies.find((e) => e.kind === "kilnHeart" || e.kind === "ossuaryHeart" || e.kind === "sovereign" || e.kind === "cinderWarden" || e.kind === "solis" || e.kind === "umbra");
    const lookX = boss ? midX * 0.38 + boss.x * 0.62 : midX;
    const lookZ = boss ? midZ * 0.34 + boss.y * 0.66 : midZ;
    this.frameCamera(lookX, lookZ, world.boss ? Math.max(sep, 420) : sep, camShake, dt, false, world.boss, world.shakeX, world.shakeY);
    this.fill.position.set(world.players.vex.x, 40, world.players.vex.y);
    this.worldscape.tick(world.time);
    this.decals.tick(dt);
    this.budgetLights(lookX, lookZ);
    this.syncBlobsCombat(world);
    fadeOccluders(this.occluders, this.camera, [
      { x: world.players.vex.x, z: world.players.vex.y },
      { x: world.players.bram.x, z: world.players.bram.y },
    ], dt);
    fadePillars(this.worldscape.pillarFade, this.camera, [
      { x: world.players.vex.x, z: world.players.vex.y },
      { x: world.players.bram.x, z: world.players.bram.y },
    ], dt);
    tameAbilityRings(this.fx.root);
    tameAbilityRings(this.actors);
    capGlow(this.scene);
    this.present();
    this.schedulePrefetch();
  }

  perfInfo(): {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    programs: number;
    lights: number;
    pixelRatio: number;
    postScale: number;
    shadowMapSize: number;
    cheapMaterials: boolean;
    cachedLayouts: number;
    tier: QualityTier;
    meshes: number;
    instanced: number;
    visible: number;
    hulls: number;
    casters: number;
  } {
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
      postScale: this.quality.postScale,
      shadowMapSize: this.quality.shadows ? this.quality.shadowMapSize : 0,
      cheapMaterials: this.quality.cheapMaterials,
      cachedLayouts: this.scapeCache.size,
      tier: this.quality.tier,
      meshes: counts.meshes,
      instanced: counts.instanced,
      visible: counts.visible,
      hulls: counts.hulls,
      casters: counts.casters,
    };
  }

  hasCachedLayout(biome: keyof typeof BIOMES, sanctuary: boolean, pillars: { x: number; y: number; r: number; h: number }[]): boolean {
    return this.scapeCache.has(sceneCacheKey(biome, sanctuary, pillars));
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
      next.occluders = collectOccluders(next.root);
      this.batchWorld(next);
      this.polishScape(next);
      this.scapeCache.set(cacheKey, next);
    }
    next.setAtmosphere(this.quality);
    if (next !== this.worldscape) {
      this.scene.remove(this.worldscape.root, this.worldscape.lights);
      this.worldscape = next;
      this.scene.add(next.root, next.lights);
    }
    this.afterSceneBuild();
    this.occluders = next.occluders;
    this.decals.clear();
    this.lastHit.clear();
  }

  private afterSceneBuild(): void {
    this.collectLights();
    this.tuneShadows();
    this.applySceneCost();
    this.budgetLights(this.camTarget.x, this.camTarget.z);
    this.renderer.compile(this.scene, this.camera);
  }

  private batchWorld(scape: Worldscape): void {
    const dynamic: THREE.Object3D[] = [...scape.vortex];
    if (scape.motes) dynamic.push(scape.motes);
    if (scape.atmosphere) dynamic.push(scape.atmosphere.root);
    for (const shaft of scape.shafts) dynamic.push(shaft);
    scape.root.traverse((obj) => {
      if (!obj.userData.occluder) return;
      dynamic.push(obj);
      batchStaticMeshes(obj);
    });
    shareMaterials(scape.root);
    batchStaticMeshes(scape.root, dynamic);
  }

  private polishScape(scape: Worldscape): void {
    softenFloorMaps(scape.root);
    trimOverdraw(scape.root, this.quality.tier);
    applyMaterialCost(scape.root, this.quality.cheapMaterials);
    capGlow(scape.root);
  }

  private applySceneCost(): void {
    for (const scape of this.scapeCache.values()) {
      trimOverdraw(scape.root, this.quality.tier);
      applyMaterialCost(scape.root, this.quality.cheapMaterials);
    }
  }

  private syncBlobsSanctuary(): void {
    this.blobs.sync([
      { x: this.hubVex.root.position.x, z: this.hubVex.root.position.z, r: 24 },
      { x: this.hubBram.root.position.x, z: this.hubBram.root.position.z, r: 30 },
    ]);
  }

  private syncBlobsCombat(world: CombatWorldType): void {
    const spots = [
      { x: world.players.vex.x, z: world.players.vex.y, r: 24 },
      { x: world.players.bram.x, z: world.players.bram.y, r: 30 },
    ];
    for (const enemy of world.enemies) spots.push({ x: enemy.x, z: enemy.y, r: Math.max(20, enemy.radius * 1.08) });
    this.blobs.sync(spots);
  }

  private schedulePrefetch(): void {
    if (this.prefetchQueued || this.prefetching) return;
    this.prefetchQueued = true;
    const run = () => {
      this.prefetchQueued = false;
      this.prefetchNextLayouts();
    };
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(run, { timeout: 1400 });
    else setTimeout(run, 900);
  }

  private prefetchNextLayouts(): void {
    if (this.prefetching) return;
    const jobs = this.upcomingLayouts();
    const next = jobs.find((job) => !this.scapeCache.has(sceneCacheKey(job.biome, job.sanctuary, job.pillars)));
    if (!next) return;
    this.prefetching = true;
    const build = () => {
      try {
        const cacheKey = sceneCacheKey(next.biome, next.sanctuary, next.pillars);
        if (!this.scapeCache.has(cacheKey)) {
          const scape = new Worldscape();
          scape.rebuild(next.biome, next.pillars, next.sanctuary);
          scape.occluders = collectOccluders(scape.root);
          this.batchWorld(scape);
          this.polishScape(scape);
          this.scapeCache.set(cacheKey, scape);
          void this.compileScape(scape);
        }
      } finally {
        this.prefetching = false;
        if (this.upcomingLayouts().some((job) => !this.scapeCache.has(sceneCacheKey(job.biome, job.sanctuary, job.pillars)))) {
          this.schedulePrefetch();
        }
      }
    };
    setTimeout(build, 0);
  }

  private upcomingLayouts(): { biome: keyof typeof BIOMES; sanctuary: boolean; pillars: { x: number; y: number; r: number; h: number }[] }[] {
    const jobs: { biome: keyof typeof BIOMES; sanctuary: boolean; pillars: { x: number; y: number; r: number; h: number }[] }[] = [
      { biome: "sanctuary", sanctuary: true, pillars: sanctuaryPillars() },
    ];
    const floorMatch = /^combat:(\d+):/.exec(this.sceneKey);
    const floor = floorMatch ? Number(floorMatch[1]) : 1;
    for (const n of [floor, Math.min(4, floor + 1)]) {
      const biome = biomeForFloor(n);
      jobs.push({ biome, sanctuary: false, pillars: pillarsForFloor(n) });
      jobs.push({ biome, sanctuary: false, pillars: [] });
    }
    return jobs;
  }

  private async compileScape(scape: Worldscape): Promise<void> {
    const dummy = new THREE.Scene();
    const hemi = this.hemi.clone();
    const sun = this.sun.clone();
    const rim = this.rim.clone();
    const fill = this.fill.clone();
    dummy.add(scape.root, scape.lights, hemi, sun, rim, fill);
    try {
      const compileAsync = (this.renderer as THREE.WebGLRenderer & { compileAsync?: (scene: THREE.Scene, camera: THREE.Camera) => Promise<unknown> }).compileAsync;
      if (compileAsync) await compileAsync.call(this.renderer, dummy, this.camera);
      else this.renderer.compile(dummy, this.camera);
    } finally {
      dummy.remove(scape.root, scape.lights, hemi, sun, rim, fill);
    }
  }

  private batchHero(rig: HeroRig): void {
    const skip: THREE.Object3D[] = [rig.cloak, ...rig.scarf, rig.slash, rig.weaponL, rig.weaponR, rig.armL, rig.armR, rig.legL, rig.legR];
    const tailMesh = rig.root.userData.tailMesh as THREE.Object3D | undefined;
    if (tailMesh) skip.push(tailMesh);
    if (rig.slashB) skip.push(rig.slashB);
    if (rig.shield) skip.push(rig.shield);
    for (const part of skip) markDynamic(part);
    shareMaterials(rig.root);
    batchStaticMeshes(rig.body, skip, true);
    batchStaticMeshes(rig.armL, [rig.weaponL], true);
    batchStaticMeshes(rig.armR, [rig.weaponR], true);
    batchStaticMeshes(rig.legL, [], true);
    batchStaticMeshes(rig.legR, [], true);
    for (const parts of Object.values(rig.kits)) {
      for (const part of parts ?? []) batchStaticMeshes(part, [], true);
    }
    inkHero(rig);
    shareMaterials(rig.root);
    batchStaticMeshes(rig.body, skip, true);
    batchStaticMeshes(rig.armL, [rig.weaponL], true);
    batchStaticMeshes(rig.armR, [rig.weaponR], true);
    batchStaticMeshes(rig.legL, [], true);
    batchStaticMeshes(rig.legR, [], true);
    for (const parts of Object.values(rig.kits)) {
      for (const part of parts ?? []) batchStaticMeshes(part, [], true);
    }
  }

  private batchFoe(rig: FoeRig, kind?: string): void {
    if (kind === "kilnHeart") markDynamic(rig.core);
    markDynamic(rig.mark);
    markDynamic(rig.telegraph);
    markDynamic(rig.telegraphCone);
    markDynamic(rig.hp);
    for (const extra of rig.extras) markDynamic(extra);
    shareMaterials(rig.root);
    batchStaticMeshes(rig.root, [], true);
    inkFoe(rig.root, rig.core);
    shareMaterials(rig.root);
    batchStaticMeshes(rig.root, [], true);
    rig.flashBound = false;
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
      const small = this.quality.pruneSmallShadows && mag < 10;
      mesh.castShadow = !!mesh.userData.wantShadow && !small && !mesh.userData.inkHull;
    });
    this.sun.castShadow = this.quality.shadows;
    this.actors.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = this.quality.actorShadows && mesh.userData.wantShadow !== false;
      mesh.receiveShadow = this.quality.shadows;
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
    this.lookBiome = biome;
    const look = BIOMES[biome];
    const grade = GRADE[biome];
    this.scene.fog = new THREE.FogExp2(look.fog, look.fogDensity * 0.92 * this.tune.fog);
    if (this.quality.envIbl) {
      this.scene.environment = this.env.envMap(biome);
      this.scene.background = new THREE.Color(look.fog);
      this.scene.environmentIntensity = 0.48;
    } else {
      this.scene.environment = null;
      this.scene.background = new THREE.Color(look.fog);
    }
    this.hemi.color.set(look.sun);
    this.hemi.groundColor.set(look.fill);
    this.hemi.intensity = biome === "ossuary" ? 0.92 : biome === "kiln" ? 1.0 : 0.98;
    this.sun.color.set(look.sunColor);
    this.sun.intensity = biome === "ossuary" ? 1.52 : biome === "kiln" ? 1.54 : 1.68;
    const rimColor = biome === "kiln" ? 0xffc8a0 : biome === "ossuary" ? 0xb8f0ff : biome === "spire" ? 0xf0c56a : 0xd8c8ff;
    this.rim.color.set(rimColor);
    this.rim.intensity = grade.rim * this.tune.rim;
    this.fill.intensity = 9;
    this.renderer.setClearColor(look.fog, 1);
    this.renderer.toneMappingExposure = grade.exposure * this.tune.exposure;
    this.bloom.strength = this.quality.bloom ? grade.bloom * this.tune.bloom : 0;
    this.bloom.radius = 0.24;
    this.bloom.threshold = 1.0;
    const grain = this.grade.uniforms.grain;
    const time = this.grade.uniforms.time;
    if (grain) grain.value = this.quality.tier === "low" ? 0.012 : 0.032;
    if (time) time.value = performance.now() / 1000;
    const volume = this.grade.uniforms.volume;
    if (volume) volume.value = this.quality.tier === "high" ? 1 : 0;
    const lift = this.grade.uniforms.lift;
    const gain = this.grade.uniforms.gain;
    const sat = this.grade.uniforms.sat;
    const contrast = this.grade.uniforms.contrast;
    const vignette = this.grade.uniforms.vignette;
    const gradeAmt = this.grade.uniforms.gradeAmt;
    if (lift) lift.value.set(...grade.lift);
    if (gain) gain.value.set(...grade.gain);
    if (sat) sat.value = grade.sat;
    if (contrast) contrast.value = grade.contrast;
    if (vignette) vignette.value = this.quality.tier === "low" ? 0.2 : 0.36;
    if (gradeAmt) gradeAmt.value = this.tune.grade;
    if (this.quality.rim) setRimStrength(this.actors, 0.62 * this.tune.rim);
    else setRimStrength(this.actors, 0);
  }

  private frameCamera(x: number, z: number, sep: number, shake: number, dt: number, sanctuary: boolean, boss = false, dirX = 0, dirY = 0): void {
    const dist = sanctuary ? 560 : boss ? 860 : THREE.MathUtils.clamp(360 + sep * 0.28, 390, 560);
    const height = sanctuary ? 196 : boss ? dist * 0.54 : dist * 0.54;
    const back = sanctuary ? 560 : boss ? dist * 0.8 : dist * 0.78;
    const sway = sanctuary ? Math.sin(performance.now() / 2400) * 18 : 0;
    this.camPosTarget.set(x + sway, height, z + back);
    this.camLookTarget.set(x, sanctuary ? 42 : boss ? 38 : 34, z - (boss ? 42 : 28));
    const follow = sanctuary ? 3.4 : boss ? 3.8 : 4.6;
    const k = 1 - Math.exp(-dt * follow);
    this.camPos.lerp(this.camPosTarget, k);
    this.camTarget.lerp(this.camLookTarget, k);
    const amp = traumaShake(shake) * this.tune.shake;
    const t = performance.now() / 1000;
    const nx = Math.sin(t * 37.1) * Math.sin(t * 19.7);
    const ny = Math.cos(t * 31.3) * Math.sin(t * 23.9);
    const jx = (nx * 16 + dirX * 7) * amp;
    const jz = (ny * 12 - dirY * 5) * amp;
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
        this.batchFoe(rig, e.kind);
        if (this.quality.rim) applyFresnelRim(rig.root, 0xffe0c8, 0.38 * this.tune.rim);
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

  private syncDecals(world: CombatWorld, dt: number): void {
    if (!this.quality.decals) return;
    this.footAcc += dt;
    for (const id of ["vex", "bram"] as const) {
      const p = world.players[id];
      if (p.dashTimer > this.lastDash[id] + 0.02) {
        this.decals.spawn("scorch", p.x, p.y, id === "bram" ? 28 : 22, 2.4, p.facing);
      }
      this.lastDash[id] = p.dashTimer;
      if (this.footAcc > 0.18 && Math.hypot(p.vx, p.vy) > 40) {
        this.decals.spawn("foot", p.x, p.y, 16, 1.6, p.facing);
      }
    }
    if (this.footAcc > 0.18) this.footAcc = 0;
    for (const e of world.enemies) {
      const prev = this.lastHit.get(e.id) ?? e.hp;
      if (e.hp < prev - 0.5) {
        this.decals.spawn(e.hp <= 0 ? "ichor" : "scorch", e.x, e.y, e.hp <= 0 ? 26 : 18, e.hp <= 0 ? 3.2 : 1.8);
      }
      this.lastHit.set(e.id, e.hp);
    }
  }

  private present(): void {
    this.renderer.info.reset();
    const flash = this.grade.uniforms.flash;
    if (flash) flash.value = this.flash;
    this.n8ao.enabled = this.quality.ssao;
    this.renderPass.enabled = !this.quality.ssao;
    this.bloom.enabled = this.useBloom;
    if (this.useBloom || this.fxaa.enabled || this.quality.ssao) {
      if (this.quality.postScale < 0.99) this.presentHalfPost();
      else this.composer.render();
    } else this.renderer.render(this.scene, this.camera);
  }

  private presentHalfPost(): void {
    const size = this.renderer.getDrawingBufferSize(this.drawSize);
    this.ensureSceneTarget(size.x, size.y);
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.render(this.scene, this.camera);

    const composer = this.composer as EffectComposer & {
      readBuffer: THREE.WebGLRenderTarget;
      writeBuffer: THREE.WebGLRenderTarget;
    };
    this.blit(this.sceneTarget!.texture, composer.readBuffer);

    let readBuffer = composer.readBuffer;
    let writeBuffer = composer.writeBuffer;
    const passes = this.composer.passes.filter((pass, index) => index > 0 && pass.enabled);
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i]!;
      const last = i === passes.length - 1;
      pass.renderToScreen = last;
      pass.render(this.renderer, writeBuffer, readBuffer, this.deltaHint, false);
      if (pass.needsSwap && !last) {
        const tmp = readBuffer;
        readBuffer = writeBuffer;
        writeBuffer = tmp;
      }
    }
    this.renderer.setRenderTarget(null);
  }

  private blit(texture: THREE.Texture, target: THREE.WebGLRenderTarget | null): void {
    const uniform = this.blitMat.uniforms.tDiffuse;
    if (uniform) uniform.value = texture;
    this.renderer.setRenderTarget(target);
    this.blitQuad.render(this.renderer);
  }

  private ensureSceneTarget(width: number, height: number): void {
    if (this.sceneTarget && this.sceneTarget.width === width && this.sceneTarget.height === height) return;
    this.sceneTarget?.dispose();
    this.sceneTarget = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType });
  }

  countMeshes(): { meshes: number; instanced: number; visible: number; hulls: number; casters: number } {
    let meshes = 0;
    let instanced = 0;
    let visible = 0;
    let hulls = 0;
    let casters = 0;
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if ((obj as THREE.InstancedMesh).isInstancedMesh) instanced += 1;
      else if (mesh.isMesh) meshes += 1;
      else return;
      if (!mesh.visible) return;
      let node: THREE.Object3D | null = mesh;
      while (node) {
        if (!node.visible) return;
        node = node.parent;
      }
      visible += 1;
      if (mesh.userData.inkHull) hulls += 1;
      if (mesh.castShadow) casters += 1;
    });
    return { meshes, instanced, visible, hulls, casters };
  }
}

function pillarsForFloor(floor: number): { x: number; y: number; r: number; h: number }[] {
  const world = new CombatWorld();
  world.startRoom(floor, 1, false, []);
  return combatPillars(world);
}
