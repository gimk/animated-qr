/**
 * readme-patterns.test.ts — the custom-pattern examples in README.md must work.
 * Copies the diamond function and the rain() factory from the README
 * "Custom patterns" section and checks that their frames decode.
 */
import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import {
  build,
  frameAt,
  resolvePattern,
  toRgba,
  type Layout,
  type Pattern,
} from "../src/index.js";

/** Decode a frame: toRgba -> jsQR -> UTF-8 text. Returns null when undecodable. */
function decode(L: Layout, modules: Uint8Array): string | null {
  const { width, height, data } = toRgba(L, modules, { moduleSize: 4, quietZone: 4 });
  const result = jsQR(data, width, height, { inversionAttempts: "dontInvert" });
  if (!result) return null;
  return new TextDecoder().decode(Uint8Array.from(result.binaryData));
}

const TEXT = "https://example.com";
const TIMES = [0, 0.5, 1.3, 4.2];

// Copied from README.md ("Custom patterns": a diamond that grows from the centre).
const diamond = (x: number, y: number, t: number, size: number): boolean => {
  const c = size / 2;
  return Math.abs(x - c) + Math.abs(y - c) < (t * 8) % size;
};

// Copied from README.md ("Custom patterns": drops that fall down each column).
function rain(): Pattern {
  let heads: number[] = [];
  let last = 0;
  return {
    name: "rain",
    update(t, size) {
      if (heads.length !== size) heads = Array.from({ length: size }, () => Math.random() * size);
      const dt = Math.max(0, t - last);
      last = t;
      for (let x = 0; x < size; x++) heads[x] = (heads[x] + dt * 10) % size;
    },
    at: (x, y) => {
      const d = heads[x] - y;
      return d >= 0 && d < 4;
    },
  };
}

describe("README custom-pattern examples", () => {
  it("the diamond function decodes at t = 0, 0.5, 1.3, 4.2 and animates", () => {
    const L = build({ text: TEXT, minVersion: 5 });
    const pattern = resolvePattern(diamond);
    const frames: Uint8Array[] = [];
    for (const t of TIMES) {
      const modules = frameAt(L, pattern, t);
      frames.push(modules.slice());
      expect(decode(L, modules), `diamond at t=${t}`).toBe(TEXT);
    }
    expect(frames[0]).not.toEqual(frames[2]); // t = 0 vs t = 1.3
  });

  it("the rain() factory decodes at t = 0, 0.5, 1.3, 4.2 and animates", () => {
    const L = build({ text: TEXT, minVersion: 5 });
    const pattern = resolvePattern(rain());
    const frames: Uint8Array[] = [];
    for (const t of TIMES) {
      const modules = frameAt(L, pattern, t);
      frames.push(modules.slice());
      expect(decode(L, modules), `rain at t=${t}`).toBe(TEXT);
    }
    expect(frames[0]).not.toEqual(frames[2]); // t = 0 vs t = 1.3
  });

  it("the low-level resolvePattern line from the README decodes", () => {
    const layout = build({ text: TEXT, minVersion: 5 });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- exact line from README.md
    const modules = frameAt(layout, resolvePattern((x, y, t) => x % 4 === 0), 1.5);
    expect(decode(layout, modules)).toBe(TEXT);
  });
});
