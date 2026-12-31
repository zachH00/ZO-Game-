import { clampTune, DEFAULT_TUNE, type LookTune } from "./look";

export class DebugPanel {
  readonly root: HTMLDivElement;
  private open = false;
  tune: LookTune = { ...DEFAULT_TUNE };
  onChange: ((tune: LookTune) => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "debugPanel";
    this.root.hidden = true;
    const title = document.createElement("strong");
    title.textContent = "Look tune · F9";
    this.root.append(
      title,
      slider("exposure", "Exposure", 0.4, 2.2, 0.01, 1),
      slider("bloom", "Bloom", 0, 2.5, 0.01, 1),
      slider("grade", "Grade", 0, 2, 0.01, 1),
      slider("fog", "Fog", 0, 2.5, 0.01, 1),
      slider("rim", "Rim", 0, 3, 0.01, 1),
      slider("shake", "Shake", 0, 1.5, 0.01, 1),
    );
    parent.append(this.root);
    this.root.addEventListener("input", (e) => {
      const input = e.target as HTMLInputElement;
      if (!input?.dataset.key) return;
      const key = input.dataset.key as keyof LookTune;
      this.tune[key] = Number(input.value);
      this.tune = clampTune(this.tune);
      this.onChange?.(this.tune);
    });
  }

  syncSliders(): void {
    for (const input of this.root.querySelectorAll("input[data-key]")) {
      const el = input as HTMLInputElement;
      const key = el.dataset.key as keyof LookTune;
      if (key) el.value = String(this.tune[key]);
    }
  }

  toggle(): void {
    this.open = !this.open;
    this.root.hidden = !this.open;
    if (this.open) this.syncSliders();
  }

  isOpen(): boolean {
    return this.open;
  }
}

function slider(key: string, label: string, min: number, max: number, step: number, value: number): HTMLLabelElement {
  const wrap = document.createElement("label");
  wrap.append(label);
  const input = document.createElement("input");
  input.dataset.key = key;
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  wrap.append(input);
  return wrap;
}
