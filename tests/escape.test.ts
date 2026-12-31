import { describe, expect, it } from "vitest";
import { escapeHtml } from "../src/escape";
import { encodeNetMessage, parseNetMessage } from "../src/net/protocol";

describe("html escaping for co-op cards", () => {
  it("turns markup in card text into plain characters", () => {
    expect(escapeHtml(`<img src=x onerror=alert(1)>`)).toBe("&lt;img src=x onerror=alert(1)&gt;");
    expect(escapeHtml(`Wide "Shatter" & slam`)).toBe("Wide &quot;Shatter&quot; &amp; slam");
    expect(escapeHtml(`bram-slam" onclick="alert(1)`)).toBe("bram-slam&quot; onclick=&quot;alert(1)");
  });
});

describe("draft offer card validation", () => {
  it("accepts a complete card and rejects a missing description", () => {
    const offer = parseNetMessage(
      encodeNetMessage({
        t: "draftOffer",
        owner: "bram",
        kind: "boon",
        picks: [{ id: "bram-slam", name: "Wide Shatter", desc: "Bigger faster Shatter" }],
      }),
    );
    expect(offer?.t).toBe("draftOffer");
    expect(
      parseNetMessage(
        JSON.stringify({
          t: "draftOffer",
          owner: "bram",
          kind: "level",
          picks: [{ id: "sword", name: "Tempered Edge" }],
        }),
      ),
    ).toBeNull();
  });

  it("rejects cards whose description is not a string", () => {
    expect(
      parseNetMessage(
        JSON.stringify({
          t: "draftOffer",
          owner: "bram",
          kind: "boon",
          picks: [{ id: "bram-slam", name: "Wide Shatter", desc: { html: "<b>x</b>" } }],
        }),
      ),
    ).toBeNull();
  });
});
