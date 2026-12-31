import { describe, expect, it } from "vitest";
import {
  freshAutoScale,
  graphicsLabel,
  loadGraphicsMode,
  nextGraphicsMode,
  saveGraphicsMode,
  settingsFor,
  stepAutoQuality,
  tierForMode,
} from "../src/render/quality";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

describe("graphics quality settings", () => {
  it("caps high pixel ratio at 1.5 and lowers cost on low", () => {
    expect(settingsFor("high").pixelRatioCap).toBe(1.25);
    expect(settingsFor("medium").pixelRatioCap).toBeLessThan(settingsFor("high").pixelRatioCap);
    expect(settingsFor("low").pixelRatioCap).toBeLessThan(1);
    expect(settingsFor("low").shadows).toBe(false);
    expect(settingsFor("low").bloom).toBe(false);
    expect(settingsFor("high").bloom).toBe(true);
    expect(settingsFor("high").maxPointLights).toBeGreaterThan(settingsFor("low").maxPointLights);
    expect(settingsFor("low").particleDensity).toBeLessThan(1);
  });

  it("persists Auto / Low / Medium / High and cycles the short labels", () => {
    const storage = memoryStorage();
    expect(loadGraphicsMode(storage)).toBe("auto");
    saveGraphicsMode("medium", storage);
    expect(loadGraphicsMode(storage)).toBe("medium");
    expect(nextGraphicsMode("auto")).toBe("low");
    expect(nextGraphicsMode("low")).toBe("medium");
    expect(nextGraphicsMode("medium")).toBe("high");
    expect(nextGraphicsMode("high")).toBe("auto");
    expect(graphicsLabel("auto")).toBe("Auto");
    expect(graphicsLabel("medium")).toBe("Med");
    expect(tierForMode("auto", "low")).toBe("low");
    expect(tierForMode("high", "low")).toBe("high");
  });

  it("drops auto quality after sustained slow frames and recovers when fast", () => {
    let state = freshAutoScale("high");
    for (let i = 0; i < 20; i++) state = stepAutoQuality(state, 28, 50);
    expect(state.tier).toBe("medium");
    for (let i = 0; i < 20; i++) state = stepAutoQuality(state, 28, 50);
    expect(state.tier).toBe("low");
    for (let i = 0; i < 80; i++) state = stepAutoQuality(state, 12, 50);
    expect(state.tier).toBe("medium");
    for (let i = 0; i < 80; i++) state = stepAutoQuality(state, 12, 50);
    expect(state.tier).toBe("high");
  });
});
