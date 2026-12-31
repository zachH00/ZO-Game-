export interface TelemetryEvent {
  name: string;
  props?: Record<string, string | number | boolean>;
}

export class Telemetry {
  enabled = false;
  events: TelemetryEvent[] = [];

  constructor(key = typeof localStorage === "undefined" ? "" : localStorage.getItem("vex-bram-telemetry-key") ?? "") {
    this.enabled = key.trim().length > 0;
  }

  track(name: string, props?: TelemetryEvent["props"]): void {
    if (!this.enabled) return;
    this.events.push({ name, props });
  }
}
