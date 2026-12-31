import { describe, expect, it } from "vitest";
import { escapeHtml } from "../src/escapeHtml";
import { joinCodeFromSearch } from "../src/net/invite";
import { normalizeRoomCode } from "../src/net/protocol";

describe("html escaping and join codes", () => {
  it("escapes markup in dynamic UI text", () => {
    expect(escapeHtml(`<img src=x onerror=alert(1)>`)).toBe("&lt;img src=x onerror=alert(1)&gt;");
    expect(escapeHtml(`a&b"c'd`)).toBe("a&amp;b&quot;c&#39;d");
  });

  it("accepts only strict six-character join codes", () => {
    expect(normalizeRoomCode(" kiln42 ")).toBe("KILN42");
    expect(normalizeRoomCode("KILN4!")).toBeNull();
    expect(joinCodeFromSearch("?join=AB12CD")).toBe("AB12CD");
    expect(joinCodeFromSearch("?join=javascript:alert(1)")).toBeNull();
  });
});
