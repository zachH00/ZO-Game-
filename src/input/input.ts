export interface Intent {
  mx: number;
  my: number;
  ax: number;
  ay: number;
  attack: boolean;
  dash: boolean;
  ability: boolean;
  flask: boolean;
  shield: boolean;
  pulse: boolean;
  ping: boolean;
}

export function emptyIntent(): Intent {
  return { mx: 0, my: 0, ax: 0, ay: 0, attack: false, dash: false, ability: false, flask: false, shield: false, pulse: false, ping: false };
}

export class Input {
  keys = new Set<string>();
  mouse = { x: 0, y: 0, down: false, right: false };
  just = new Set<string>();
  padsConnected = 0;
  keysFor: Record<string, string> = {
    attack: "KeyJ",
    dash: "KeyK",
    ability: "KeyL",
    flask: "Space",
    pulse: "KeyR",
    ping: "KeyG",
  };

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener("keydown", (e) => {
      if (["Tab", "Space", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
      if (!this.keys.has(e.code)) this.just.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    canvas.addEventListener("mousemove", (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener("mousedown", (e) => {
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this.mouse.right = true;
    });
    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.mouse.down = false;
      if (e.button === 2) this.mouse.right = false;
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  consume(code: string): boolean {
    if (this.just.has(code)) {
      this.just.delete(code);
      return true;
    }
    return false;
  }

  endFrame(): void {
    this.just.clear();
  }

  pollPads(): (Gamepad | null)[] {
    const pads = navigator.getGamepads?.() ?? [];
    const live = [...pads].filter((p): p is Gamepad => !!p);
    this.padsConnected = live.length;
    return [live[0] ?? null, live[1] ?? null];
  }

  private axis(pad: Gamepad | null, i: number): number {
    if (!pad) return 0;
    const v = pad.axes[i] ?? 0;
    return Math.abs(v) < 0.22 ? 0 : v;
  }

  private pressed(pad: Gamepad | null, i: number): boolean {
    return !!pad?.buttons[i]?.pressed;
  }

  p1(aimFrom: { x: number; y: number }, screenToWorld: (x: number, y: number) => { x: number; y: number }): Intent {
    const intent = emptyIntent();
    if (this.keys.has("KeyA")) intent.mx -= 1;
    if (this.keys.has("KeyD")) intent.mx += 1;
    if (this.keys.has("KeyW")) intent.my -= 1;
    if (this.keys.has("KeyS")) intent.my += 1;
    const worldMouse = screenToWorld(this.mouse.x, this.mouse.y);
    intent.ax = worldMouse.x - aimFrom.x;
    intent.ay = worldMouse.y - aimFrom.y;
    intent.attack = this.mouse.down || this.keys.has(this.keysFor.attack ?? "KeyJ");
    intent.dash = this.keys.has(this.keysFor.dash ?? "KeyK") || this.keys.has("ShiftLeft") || this.mouse.right;
    intent.ability = this.keys.has(this.keysFor.ability ?? "KeyL") || this.keys.has("KeyQ");
    intent.flask = this.keys.has(this.keysFor.flask ?? "Space") || this.keys.has("KeyE");
    intent.shield = intent.dash;
    intent.pulse = this.keys.has(this.keysFor.pulse ?? "KeyR");
    intent.ping = this.keys.has(this.keysFor.ping ?? "KeyG");

    const pad = this.pollPads()[0];
    if (pad) {
      intent.mx += this.axis(pad, 0);
      intent.my += this.axis(pad, 1);
      const rx = this.axis(pad, 2);
      const ry = this.axis(pad, 3);
      if (rx || ry) {
        intent.ax = rx;
        intent.ay = ry;
      }
      const attack = this.pressed(pad, 0) || this.pressed(pad, 7);
      const dash = this.pressed(pad, 1) || this.pressed(pad, 5);
      const ability = this.pressed(pad, 2);
      const flask = this.pressed(pad, 3);
      intent.attack = intent.attack || attack;
      intent.dash = intent.dash || dash;
      intent.ability = intent.ability || ability;
      intent.flask = intent.flask || flask;
      intent.shield = intent.shield || dash;
      intent.pulse = intent.pulse || this.pressed(pad, 5);
      intent.ping = intent.ping || this.pressed(pad, 11);
    }
    return intent;
  }

  p2(): Intent {
    const intent = emptyIntent();
    if (this.keys.has("ArrowLeft")) intent.mx -= 1;
    if (this.keys.has("ArrowRight")) intent.mx += 1;
    if (this.keys.has("ArrowUp")) intent.my -= 1;
    if (this.keys.has("ArrowDown")) intent.my += 1;
    intent.ax = intent.mx;
    intent.ay = intent.my;
    intent.attack = this.keys.has("KeyI") || this.keys.has("Numpad1") || this.keys.has("Numpad5");
    intent.dash = this.keys.has("KeyU") || this.keys.has("Numpad2") || this.keys.has("Numpad0");
    intent.ability = this.keys.has("KeyO") || this.keys.has("Numpad3");
    intent.flask = this.keys.has("NumpadDecimal") || this.keys.has("ShiftRight") || this.keys.has("NumpadEnter");
    intent.shield = this.keys.has("KeyU") || this.keys.has("Numpad0") || this.keys.has("Numpad2");
    intent.pulse = this.keys.has("KeyO") || this.keys.has("Numpad3");
    intent.ping = this.keys.has("Numpad7");
    intent.ability = this.keys.has("KeyI") || this.keys.has("Numpad1");
    intent.attack = this.keys.has("Numpad5") || this.keys.has("Numpad6") || this.keys.has("KeyP");

    const usePad = this.pollPads()[1];
    if (usePad) {
      intent.mx += this.axis(usePad, 0);
      intent.my += this.axis(usePad, 1);
      const rx = this.axis(usePad, 2);
      const ry = this.axis(usePad, 3);
      if (rx || ry) {
        intent.ax = rx;
        intent.ay = ry;
      }
      intent.attack = intent.attack || this.pressed(usePad, 0) || this.pressed(usePad, 7);
      intent.dash = intent.dash || this.pressed(usePad, 1);
      intent.ability = intent.ability || this.pressed(usePad, 2);
      intent.flask = intent.flask || this.pressed(usePad, 3);
      intent.shield = intent.shield || this.pressed(usePad, 1) || this.pressed(usePad, 4);
      intent.pulse = intent.pulse || this.pressed(usePad, 5);
      intent.ping = intent.ping || this.pressed(usePad, 11);
    }
    return intent;
  }
}
