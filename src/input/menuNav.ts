import { MENU } from "../data/tunables";

export interface FocusItem {
  el: HTMLElement;
  x: number;
  y: number;
}

export class MenuNav {
  index = 0;
  usingPad = false;
  private holdDir: string | null = null;
  private holdTime = 0;
  private repeatAcc = 0;
  private prevButtons = new Set<number>();

  items(root: HTMLElement): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>("button, [data-boon], [data-upgrade], input, textarea")].filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden" && !el.hasAttribute("disabled");
    });
  }

  focusDefault(root: HTMLElement): void {
    const list = this.items(root);
    if (!list.length) return;
    this.index = 0;
    this.paint(list);
  }

  paint(list: HTMLElement[]): void {
    list.forEach((el, i) => el.classList.toggle("nav-focus", i === this.index));
    list[this.index]?.focus?.();
  }

  move(root: HTMLElement, dir: "up" | "down" | "left" | "right"): void {
    const list = this.items(root);
    if (!list.length) return;
    const current = list[this.index] ?? list[0]!;
    const cr = current.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const cy = cr.top + cr.height / 2;
    let best = this.index;
    let bestScore = Infinity;
    list.forEach((el, i) => {
      if (i === this.index) return;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const dx = x - cx;
      const dy = y - cy;
      if (dir === "left" && dx >= -4) return;
      if (dir === "right" && dx <= 4) return;
      if (dir === "up" && dy >= -4) return;
      if (dir === "down" && dy <= 4) return;
      const score = dir === "left" || dir === "right" ? Math.abs(dx) + Math.abs(dy) * 2 : Math.abs(dy) + Math.abs(dx) * 2;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    this.index = best;
    this.paint(list);
  }

  confirm(root: HTMLElement): void {
    const list = this.items(root);
    const el = list[this.index];
    el?.click();
  }

  tick(root: HTMLElement, dt: number, keys: Set<string>, pad: Gamepad | null): { back: boolean } {
    const list = this.items(root);
    if (list.length && !list.some((el) => el.classList.contains("nav-focus"))) this.focusDefault(root);
    let dir: "up" | "down" | "left" | "right" | null = null;
    if (keys.has("ArrowUp") || keys.has("KeyW")) dir = "up";
    if (keys.has("ArrowDown") || keys.has("KeyS")) dir = "down";
    if (keys.has("ArrowLeft") || keys.has("KeyA")) dir = "left";
    if (keys.has("ArrowRight") || keys.has("KeyD")) dir = "right";
    if (pad && pad.mapping === "standard") {
      this.usingPad = true;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (ay < -MENU.deadzone || pad.buttons[12]?.pressed) dir = "up";
      if (ay > MENU.deadzone || pad.buttons[13]?.pressed) dir = "down";
      if (ax < -MENU.deadzone || pad.buttons[14]?.pressed) dir = "left";
      if (ax > MENU.deadzone || pad.buttons[15]?.pressed) dir = "right";
    }
    if (dir) {
      if (this.holdDir !== dir) {
        this.move(root, dir);
        this.holdDir = dir;
        this.holdTime = 0;
        this.repeatAcc = 0;
      } else {
        this.holdTime += dt;
        if (this.holdTime >= MENU.repeatDelay) {
          this.repeatAcc += dt;
          if (this.repeatAcc >= MENU.repeatRate) {
            this.repeatAcc = 0;
            this.move(root, dir);
          }
        }
      }
    } else {
      this.holdDir = null;
    }
    const confirmKey = keys.has("Enter") || keys.has("Space");
    const padConfirm = !!pad?.buttons[0]?.pressed;
    const padBack = !!pad?.buttons[1]?.pressed;
    const confirmEdge = (confirmKey && !this.prevButtons.has(100)) || (padConfirm && !this.prevButtons.has(0));
    const backEdge = padBack && !this.prevButtons.has(1);
    if (confirmKey) this.prevButtons.add(100);
    else this.prevButtons.delete(100);
    if (padConfirm) this.prevButtons.add(0);
    else this.prevButtons.delete(0);
    if (padBack) this.prevButtons.add(1);
    else this.prevButtons.delete(1);
    if (confirmEdge) this.confirm(root);
    return { back: backEdge };
  }
}
