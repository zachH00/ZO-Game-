import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { CombatWorld } from "../sim/world";
import { CombatFx } from "./fx";
import { createFoe, updateFoe, type FoeRig } from "./foes";
import { createBram, createVex, idleHero, updateHero, type HeroRig } from "./heroes";
import { SANCTUARY_SPOTS } from "../sim/sanctuary";
import type { WeaponId } from "../sim/weapons";
import { BIOMES, Worldscape, biomeForFloor, combatPillars, sanctuaryPillars } from "./worldscape";

export const VIEW_W = 1280;
export const VIEW_H = 720;

export class Renderer {
  scale = 1;
  offsetX = 0;
  offsetY = 0;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private sun: THREE.DirectionalLight;
  private rim: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private fill: THREE.PointLight;
  private worldscape = new Worldscape();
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
  private last = performance.now();
  private sceneKey = "";
  private useBloom = true;
  private deltaHint = 1 / 60;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x07050b, 1);

    this.camera = new THREE.PerspectiveCamera(42, 1, 8, 4000);
    this.scene.fog = new THREE.FogExp2(0x120c10, 0.0012);
    this.scene.add(this.worldscape.root, this.worldscape.lights, this.actors, this.fx.root);

    this.hemi = new THREE.HemisphereLight(0xffe8d0, 0x5a4038, 1.32);
    this.sun = new THREE.DirectionalLight(0xffc08a, 1.72);
    this.sun.position.set(420, 720, 180);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 40;
    this.sun.shadow.camera.far = 1800;
    this.sun.shadow.camera.left = -700;
    this.sun.shadow.camera.right = 700;
    this.sun.shadow.camera.top = 700;
    this.sun.shadow.camera.bottom = -700;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.intensity = 0.62;
    this.rim = new THREE.DirectionalLight(0x9ec8ff, 1.45);
    this.rim.position.set(-280, 260, 520);
    this.fill = new THREE.PointLight(0x9af7ff, 14, 280, 2);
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
    this.actors.add(this.vex.root, this.bram.root, this.hubVex.root, this.hubBram.root);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.08, 0.22, 0.96);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.rebuild("sanctuary", sanctuaryPillars(), true);
  }

  resize(canvas: HTMLCanvasElement): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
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
    this.present();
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
    this.worldscape.rebuild(biome, pillars, sanctuary);
  }

  private rebuild(biome: keyof typeof BIOMES, pillars: { x: number; y: number; r: number; h: number }[], sanctuary: boolean): void {
    this.worldscape.rebuild(biome, pillars, sanctuary);
    this.sceneKey = sanctuary ? "sanctuary" : biome;
  }

  private applyLook(biome: keyof typeof BIOMES): void {
    const look = BIOMES[biome];
    this.scene.fog = new THREE.FogExp2(look.fog, look.fogDensity);
    this.scene.background = new THREE.Color(look.fog);
    this.hemi.color.set(look.sun);
    this.hemi.groundColor.set(look.fill);
    this.hemi.intensity = biome === "ossuary" ? 1.36 : 1.32;
    this.sun.color.set(look.sunColor);
    this.rim.color.set(biome === "kiln" ? 0xffc8a0 : biome === "ossuary" ? 0xb8f0ff : biome === "spire" ? 0xf0c56a : 0xd8c8ff);
    this.renderer.setClearColor(look.fog, 1);
  }

  private frameCamera(x: number, z: number, sep: number, shake: number, dt: number, sanctuary: boolean, boss = false, dirX = 0, dirY = 0): void {
    const dist = sanctuary ? 560 : boss ? 760 : THREE.MathUtils.clamp(360 + sep * 0.28, 390, 560);
    const height = sanctuary ? 196 : boss ? dist * 0.5 : dist * 0.54;
    const back = sanctuary ? 560 : dist * 0.74;
    const sway = sanctuary ? Math.sin(performance.now() / 2400) * 18 : 0;
    const targetPos = new THREE.Vector3(x + sway, height, z + back);
    const targetLook = new THREE.Vector3(x, sanctuary ? 42 : 18, z - 10);
    const k = 1 - Math.exp(-dt * 4.2);
    this.camPos.lerp(targetPos, k);
    this.camTarget.lerp(targetLook, k);
    const weight = shake * 0.42;
    const wobble = Math.sin(performance.now() * 0.048) * weight * 0.22;
    const jx = dirX * 0.62 + wobble;
    const jz = dirY * 0.62 - wobble * 0.65;
    this.camera.position.set(this.camPos.x + jx, this.camPos.y, this.camPos.z + jz);
    this.camera.lookAt(this.camTarget);
    this.sun.position.set(x - 220, 640, z - 280);
    this.sun.target.position.set(x, 0, z);
    this.sun.target.updateMatrixWorld();
    this.rim.position.set(x + 260, 220, z + 480);
    this.rim.target.position.set(x, 18, z);
    this.rim.target.updateMatrixWorld();
  }

  private syncFoes(world: CombatWorld): void {
    const live = new Set(world.enemies.map((e) => e.id));
    for (const [id, rig] of this.foes) {
      if (!live.has(id)) {
        this.actors.remove(rig.root);
        this.foes.delete(id);
      }
    }
    for (const e of world.enemies) {
      let rig = this.foes.get(e.id);
      if (!rig) {
        rig = createFoe(e.kind);
        this.foes.set(e.id, rig);
        this.actors.add(rig.root);
      }
      updateFoe(rig, e, world.time, world.sovereignSplit, this.deltaHint);
    }
  }

  private hideFoes(): void {
    for (const rig of this.foes.values()) this.actors.remove(rig.root);
    this.foes.clear();
  }

  projectToScreen(x: number, y: number, width: number, height: number): { x: number; y: number; onScreen: boolean } {
    const v = new THREE.Vector3(x, 22, y);
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * width,
      y: (-v.y * 0.5 + 0.5) * height,
      onScreen: v.z < 1 && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15,
    };
  }

  private present(): void {
    if (this.useBloom) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}
