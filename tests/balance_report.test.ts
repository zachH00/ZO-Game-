import { describe, expect, it } from "vitest";
import { runBalance } from "../src/sim/balance";

describe("balance report", () => {
  it("prints novice, standard, and aggressive seeded results", () => {
    for (const skill of ["novice", "standard", "aggressive"] as const) {
      const report = runBalance({ runs: 2, skill, seed: 11, maxSeconds: 180 });
      expect(report.avgSeconds).toBeGreaterThan(1);
      console.log(skill, report.winRate, report.avgSeconds.toFixed(1), report.deaths);
    }
  });
});
