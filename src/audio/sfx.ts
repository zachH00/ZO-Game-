export class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  toggle(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain = 0.05, slide = 0): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  private noise(dur: number, gain = 0.04): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 900;
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start();
  }

  hit(): void {
    this.noise(0.06, 0.05);
    this.tone(180, 0.07, "square", 0.03, -80);
  }

  mark(): void {
    this.tone(740, 0.08, "triangle", 0.04, 220);
  }

  shatter(): void {
    this.noise(0.16, 0.08);
    this.tone(90, 0.2, "sawtooth", 0.05, -40);
  }

  dash(): void {
    this.tone(420, 0.09, "sine", 0.035, 280);
  }

  beam(): void {
    this.tone(220, 0.18, "sawtooth", 0.04, 640);
  }

  parry(): void {
    this.tone(880, 0.1, "square", 0.04, -200);
  }

  flask(): void {
    this.tone(520, 0.14, "sine", 0.04, 160);
  }

  hurt(): void {
    this.tone(140, 0.12, "square", 0.045, -60);
  }

  ui(): void {
    this.tone(360, 0.06, "triangle", 0.03, 40);
  }

  boom(): void {
    this.noise(0.22, 0.09);
    this.tone(70, 0.24, "sawtooth", 0.05, -20);
  }

  chime(): void {
    this.tone(660, 0.12, "triangle", 0.04, 180);
    this.tone(990, 0.18, "sine", 0.03, 80);
  }
}
