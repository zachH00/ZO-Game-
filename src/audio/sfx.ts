import { AUDIO, FEATURES } from "../data/tunables";
import type { GameSettings } from "../settings";
import { FLOOR_GROOVES, MASTER_CHAIN, RECIPES, cueForEvent, grooveFor, pitched, type FloorGroove, type ToneRecipe } from "./catalog";

export class Sfx {
  muted = false;
  unlocked = false;
  readonly chain = MASTER_CHAIN;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private musicVol = 0.8;
  private sfxVol = 1;
  private uiVol = 0.9;
  private listenerX = 640;
  private bedFloor = 0;
  private bedSanctuary = true;
  private bedBoss = false;
  private bedStep = 0;
  private nextBeat = 0;
  private bedTimer: number | null = null;
  private groove: FloorGroove = FLOOR_GROOVES[0]!;
  private intensity = 0;

  applySettings(settings: GameSettings): void {
    this.musicVol = settings.music;
    this.sfxVol = settings.sfx;
    this.uiVol = settings.ui;
    const t = this.ctx?.currentTime ?? 0;
    this.musicBus?.gain.setTargetAtTime(this.musicVol, t, 0.03);
    this.sfxBus?.gain.setTargetAtTime(this.sfxVol, t, 0.03);
    this.uiBus?.gain.setTargetAtTime(this.uiVol, t, 0.03);
  }

  unlock(): void {
    const first = !this.unlocked;
    this.unlocked = true;
    const ctx = this.ensure();
    if (ctx?.state === "suspended") void ctx.resume().then(() => this.kickBed());
    else this.kickBed();
    if (first && !this.muted) this.play("ui.unlock");
  }

  resumeIfNeeded(): void {
    if (!this.unlocked || this.muted) return;
    const ctx = this.ensure();
    if (ctx?.state === "suspended") void ctx.resume();
  }

  toggle(): boolean {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx?.currentTime ?? 0, 0.02);
    if (this.muted) this.stopBed();
    else this.kickBed();
    return this.muted;
  }

  setIntensity(value: number): void {
    this.intensity = Math.max(0, Math.min(1, value));
  }

  setBed(scene: string, floor: number, boss: boolean): void {
    const sanctuary = scene !== "combat";
    const nextFloor = sanctuary ? 0 : floor;
    if (this.bedSanctuary === sanctuary && this.bedFloor === nextFloor && this.bedBoss === boss) return;
    this.bedSanctuary = sanctuary;
    this.bedFloor = nextFloor;
    this.bedBoss = boss && !sanctuary;
    this.groove = grooveFor(nextFloor, sanctuary, boss && !sanctuary);
    this.bedStep = 0;
    if (this.unlocked && !this.muted) this.kickBed();
  }

  play(id: string, x?: number): void {
    const recipe = RECIPES[id];
    if (!recipe) return;
    this.voice(recipe, id.startsWith("ui.") ? "ui" : "sfx", x);
  }

  playEvent(ev: { type: string; cue?: string }, x?: number): void {
    const id = cueForEvent(ev);
    if (id) this.play(id, x);
    if (ev.type === "hurt" || ev.type === "boom" || ev.type === "phase") this.duck();
  }

  hit(): void {
    this.play("weapon.twinblades");
  }
  mark(): void {
    this.play("ability.mark");
  }
  shatter(): void {
    this.play("ability.shatter");
  }
  dash(): void {
    this.play("ability.dash");
  }
  beam(): void {
    this.play("ability.beam");
  }
  parry(): void {
    this.play("ability.parry");
  }
  flask(): void {
    this.play("ability.flask");
  }
  hurt(): void {
    this.play("ability.hurt");
  }
  ui(): void {
    this.play("ui.click");
  }
  boom(): void {
    this.play("ui.boom");
  }
  chime(): void {
    this.play("ui.puzzle");
  }

  private duck(): void {
    if (!FEATURES.audioBuses || !this.musicBus || !this.ctx) return;
    const t = this.ctx.currentTime;
    const ducked = this.musicVol * Math.pow(10, -AUDIO.duckDb / 20);
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(ducked, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.musicVol, t + 0.05, AUDIO.duckRelease);
  }

  private ensure(): AudioContext | null {
    if (!this.unlocked || typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 1;
      this.sfxBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.uiBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxVol;
      this.musicBus.gain.value = this.musicVol;
      this.uiBus.gain.value = this.uiVol;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 20;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.22;
      const limit = this.ctx.createDynamicsCompressor();
      limit.threshold.value = -2.5;
      limit.knee.value = 0;
      limit.ratio.value = 18;
      limit.attack.value = 0.001;
      limit.release.value = 0.06;
      this.sfxBus.connect(this.master);
      this.musicBus.connect(this.master);
      this.uiBus.connect(this.master);
      this.master.connect(comp);
      comp.connect(limit);
      limit.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  private dest(kind: "sfx" | "music" | "ui"): AudioNode | null {
    if (!FEATURES.audioBuses) return this.master;
    if (kind === "music") return this.musicBus;
    if (kind === "ui") return this.uiBus;
    return this.sfxBus;
  }

  private voice(recipe: ToneRecipe, kind: "sfx" | "ui", x?: number): void {
    if (this.muted) return;
    const ctx = this.ensure();
    const out = this.dest(kind);
    if (!ctx || !out) return;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, recipe.gain), t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.03, recipe.dur));
    let tail: AudioNode = gain;
    if (FEATURES.audioBuses && kind === "sfx" && typeof x === "number" && ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      const raw = (x - this.listenerX) / 640;
      pan.pan.value = Math.max(-AUDIO.panClamp, Math.min(AUDIO.panClamp, raw));
      const dist = Math.abs(x - this.listenerX);
      gain.gain.value *= Math.max(0.35, 1 - dist / 1400);
      gain.connect(pan);
      pan.connect(out);
    } else {
      gain.connect(out);
    }
    tail = gain;

    const osc = ctx.createOscillator();
    osc.type = recipe.wave;
    const freq = pitched(recipe.freq);
    osc.frequency.setValueAtTime(freq, t);
    if (recipe.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(32, freq + recipe.slide), t + recipe.dur);
    osc.connect(tail);
    osc.start(t);
    osc.stop(t + recipe.dur + 0.02);

    if (recipe.noise > 0) {
      const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * recipe.dur)), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = recipe.filter;
      filter.Q.value = 0.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.exponentialRampToValueAtTime(recipe.noise, t + 0.01);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + recipe.dur);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(out);
      src.start(t);
      src.stop(t + recipe.dur + 0.02);
    }
  }

  private stopBed(): void {
    if (this.bedTimer !== null) {
      window.clearTimeout(this.bedTimer);
      this.bedTimer = null;
    }
  }

  private kickBed(): void {
    this.stopBed();
    if (!this.unlocked || this.muted) return;
    this.nextBeat = 0;
    this.scheduleBed();
  }

  private scheduleBed(): void {
    if (!this.unlocked || this.muted) return;
    const ctx = this.ensure();
    const out = this.dest("music");
    if (!ctx || !out) return;
    const bpm = this.groove.bpm * (this.bedBoss ? 1.12 : 1);
    const beat = 60 / bpm;
    const t = Math.max(ctx.currentTime + 0.05, this.nextBeat || ctx.currentTime + 0.05);
    const note = this.groove.notes[this.bedStep % this.groove.notes.length] ?? 220;
    const gain = this.groove.gain * (this.bedBoss ? 1.35 : 1) * (this.bedSanctuary ? 0.85 : 1);
    this.bedVoice(note, t, beat * 0.92, gain, this.groove.wave);
    if (this.bedStep % 2 === 0) this.bedVoice(this.groove.bass, t, beat * 1.7, gain * 1.15, this.groove.wave === "sine" ? "triangle" : "sine");
    if (this.bedBoss && this.bedStep % 4 === 0) this.bedVoice(note * 2, t, beat * 0.4, gain * 0.45, "sawtooth");
    if (FEATURES.adaptiveMusic && this.intensity > 0.35 && this.bedStep % 2 === 1) this.bedVoice(note * 1.5, t, beat * 0.35, gain * this.intensity * 0.4, "square");
    if (FEATURES.adaptiveMusic && this.intensity > 0.7) this.bedVoice(this.groove.bass * 2, t, beat * 0.25, gain * 0.25, "sawtooth");
    this.bedStep += 1;
    this.nextBeat = t + beat;
    const wait = Math.max(20, (this.nextBeat - ctx.currentTime - 0.06) * 1000);
    this.bedTimer = window.setTimeout(() => this.scheduleBed(), wait);
  }

  private bedVoice(freq: number, t: number, dur: number, gainValue: number, wave: OscillatorType): void {
    const ctx = this.ctx;
    const out = this.dest("music");
    if (!ctx || !out) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(pitched(freq), t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}
