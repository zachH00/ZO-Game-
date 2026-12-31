import { emptyIntent, type Intent } from "../input/input";

export const EDGE_BUTTONS = ["dash", "ability", "flask", "pulse", "ping"] as const;
export type EdgeButton = (typeof EDGE_BUTTONS)[number];

export interface PressCounts {
  dash: number;
  ability: number;
  flask: number;
  pulse: number;
  ping: number;
}

export function emptyPresses(): PressCounts {
  return { dash: 0, ability: 0, flask: 0, pulse: 0, ping: 0 };
}

export function isPressCounts(value: unknown): value is PressCounts {
  if (!value || typeof value !== "object") return false;
  const o = value as Partial<PressCounts>;
  return EDGE_BUTTONS.every((key) => typeof o[key] === "number" && Number.isFinite(o[key]));
}

/** Guest keeps held state and bumps a counter on each rising edge. */
export class GuestPressLog {
  counts: PressCounts = emptyPresses();
  private prev: Intent = emptyIntent();

  pack(held: Intent): { intent: Intent; presses: PressCounts } {
    for (const key of EDGE_BUTTONS) {
      if (held[key] && !this.prev[key]) this.counts[key] += 1;
    }
    this.prev = { ...held };
    return { intent: { ...held }, presses: { ...this.counts } };
  }
}

/**
 * Host keeps the newest held axes/buttons and queues every unseen press.
 * Each take() emits at most one edge per button, in arrival order.
 */
export class HostPressBuffer {
  lastSeq = 0;
  private held: Intent = emptyIntent();
  private lastCounts: PressCounts = emptyPresses();
  private queued: { seq: number; button: EdgeButton }[] = [];
  private prevHeld: Intent = emptyIntent();

  ingest(seq: number, intent: Intent, presses?: PressCounts): void {
    if (seq < this.lastSeq) return;
    this.held = { ...emptyIntent(), ...intent };
    if (presses) {
      for (const button of EDGE_BUTTONS) {
        const delta = Math.max(0, Math.floor(presses[button] - this.lastCounts[button]));
        for (let i = 0; i < delta; i++) this.queued.push({ seq, button });
      }
      this.lastCounts = { ...presses };
    } else {
      for (const button of EDGE_BUTTONS) {
        if (intent[button] && !this.prevHeld[button]) this.queued.push({ seq, button });
      }
    }
    this.prevHeld = { ...intent };
    this.lastSeq = Math.max(this.lastSeq, seq);
  }

  take(): Intent {
    const out: Intent = {
      ...this.held,
      dash: false,
      ability: false,
      flask: false,
      pulse: false,
      ping: false,
    };
    for (const button of EDGE_BUTTONS) {
      const idx = this.queued.findIndex((item) => item.button === button);
      if (idx < 0) continue;
      out[button] = true;
      this.queued.splice(idx, 1);
    }
    return out;
  }

  reset(): void {
    this.lastSeq = 0;
    this.held = emptyIntent();
    this.lastCounts = emptyPresses();
    this.queued = [];
    this.prevHeld = emptyIntent();
  }
}
