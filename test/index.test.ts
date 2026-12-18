/**
 * index.test.ts — the library entry point must import in plain Node,
 * with no DOM: no HTMLElement, no document, no canvas at import time.
 */
import { describe, expect, it } from "vitest";
import * as lib from "../src/index.ts";

describe("the library imports in Node (no DOM)", () => {
  it("exposes the public API", () => {
    expect(typeof lib.animateQr).toBe("function");
    expect(typeof lib.AnimatedQrElement).toBe("function");
    expect(typeof lib.build).toBe("function");
    expect(typeof lib.patterns).toBe("object");
    expect(Array.isArray(lib.PATTERN_NAMES)).toBe(true);
    expect(typeof lib.toRgba).toBe("function");
    // The removed glyph renderer must not be exported.
    expect("renderAscii" in lib).toBe(false);
  });

  it("does not register the <animated-qr> element on import", () => {
    expect(typeof customElements).toBe("undefined");
  });
});
