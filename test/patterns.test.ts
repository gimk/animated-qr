/**
 * patterns.test.ts — behaviour of the built-in patterns themselves:
 * blobs animates and decodes.
 */
import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import {
  build,
  createPattern,
  frameAt,
  toRgba,
  type Layout,
} from "../src/index.js";

/** Decode a frame: toRgba -> jsQR -> UTF-8 text. Returns null when undecodable. */
function decode(L: Layout, modules: Uint8Array): string | null {
  const { width, height, data } = toRgba(L, modules, { moduleSize: 4, quietZone: 4 });
  const result = jsQR(data, width, height, { inversionAttempts: "dontInvert" });
  if (!result) return null;
  return new TextDecoder().decode(Uint8Array.from(result.binaryData));
}

const TEXT = "https://example.com/animated-qr";

describe("blobs", () => {
  it("frames at t = 0 and t = 2 differ, and both decode", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    const pattern = createPattern("blobs");
    const a = frameAt(L, pattern, 0).slice();
    const b = frameAt(L, pattern, 2).slice();
    expect(a).not.toEqual(b); // the animation is real
    expect(decode(L, a)).toBe(TEXT);
    expect(decode(L, b)).toBe(TEXT);
  });
});
