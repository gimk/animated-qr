/**
 * decode.test.ts — every frame must stay a valid, scannable QR code.
 * Renders frames to RGBA with toRgba and decodes them with jsQR.
 */
import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import {
  ModuleClass,
  PATTERN_NAMES,
  build,
  createPattern,
  frameAt,
  padFiller,
  patterns,
  resolvePattern,
  toRgba,
  type Layout,
  type PatternOptions,
} from "../src/index.js";

/** Decode a frame: toRgba -> jsQR -> UTF-8 text. Returns null when undecodable. */
function decode(L: Layout, modules: Uint8Array, invert = false): string | null {
  const { width, height, data } = toRgba(L, modules, { moduleSize: 4, quietZone: 4, invert });
  const result = jsQR(data, width, height, { inversionAttempts: invert ? "attemptBoth" : "dontInvert" });
  if (!result) return null;
  return new TextDecoder().decode(Uint8Array.from(result.binaryData));
}

/** A seeded random source in [0, 1), so stateful patterns are deterministic. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const TEXT = "https://example.com/animated-qr";
const TIMES = [0, 0.37, 1.1, 2.5, 7.3];

describe("every pattern frame decodes", () => {
  for (const name of PATTERN_NAMES) {
    it(`pattern "${name}" decodes at t = ${TIMES.join(", ")}`, () => {
      const opts: PatternOptions | undefined = name === "life" ? { random: mulberry32(42) } : undefined;
      const pattern = resolvePattern(name, opts);
      const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
      // Stateful patterns: frames are drawn in time order on the same instance.
      for (const t of TIMES) {
        const modules = frameAt(L, pattern, t);
        expect(decode(L, modules), `pattern "${name}" at t=${t}`).toBe(TEXT);
      }
    });
  }
});

describe("more decode cases", () => {
  it("a custom PatternFn decodes", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    const pattern = resolvePattern((x, y, t) => (x + y + Math.floor(t * 4)) % 3 === 0);
    for (const t of TIMES) {
      expect(decode(L, frameAt(L, pattern, t)), `custom pattern at t=${t}`).toBe(TEXT);
    }
  });

  it("explicit versions 1, 2, 7, 10, 20, 40 decode (wave, t = 1.3)", () => {
    for (const version of [1, 2, 7, 10, 20, 40]) {
      const L = build({ text: "HELLO", ecl: "L", version });
      expect(decode(L, frameAt(L, createPattern("wave"), 1.3)), `version ${version}`).toBe("HELLO");
    }
  });

  it("error-correction levels L, M, Q, H each decode (wave, t = 0.8)", () => {
    for (const ecl of ["L", "M", "Q", "H"] as const) {
      const L = build({ text: "HELLO", ecl });
      expect(decode(L, frameAt(L, createPattern("wave"), 0.8)), `ecl ${ecl}`).toBe("HELLO");
    }
  });

  it("UTF-8 text decodes exactly", () => {
    const text = "héllo wörld — 日本語 🌍";
    const L = build({ text, ecl: "M" });
    expect(decode(L, frameAt(L, createPattern("wave"), 0.5))).toBe(text);
  });

  it("inverted output decodes with inversionAttempts: attemptBoth", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    const modules = frameAt(L, createPattern("wave"), 1.1);
    expect(decode(L, modules, true)).toBe(TEXT);
  });

  it("padFiller (off) decodes; two wave frames differ but decode the same text", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    expect(decode(L, padFiller(L))).toBe(TEXT);
    expect(decode(L, frameAt(L, null, 0))).toBe(TEXT); // resolvePattern("off") === null
    const wave = createPattern("wave");
    const a = frameAt(L, wave, 0).slice();
    const b = frameAt(L, wave, 1.7).slice();
    expect(a).not.toEqual(b); // the animation is real
    expect(decode(L, a)).toBe(TEXT);
    expect(decode(L, b)).toBe(TEXT);
  });

  it("two patterns.life() instances with different seeds keep separate state", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    const l1 = patterns.life({ random: mulberry32(1) });
    const l2 = patterns.life({ random: mulberry32(2) });
    const f1 = frameAt(L, l1, 0).slice();
    const f2 = frameAt(L, l2, 0).slice();
    expect(f1).not.toEqual(f2);
    expect(decode(L, f1)).toBe(TEXT);
    expect(decode(L, f2)).toBe(TEXT);
    for (const t of [0.5, 1.1, 2.5, 7.3]) {
      const a = frameAt(L, l1, t).slice();
      const b = frameAt(L, l2, t).slice();
      expect(a).not.toEqual(b);
      expect(decode(L, a)).toBe(TEXT);
      expect(decode(L, b)).toBe(TEXT);
    }
  });

  it("build throws when the text is too long, and names the needed version", () => {
    expect(() => build({ text: "x".repeat(3000), ecl: "H" })).toThrow();
    expect(() => build({ text: TEXT, ecl: "H", version: 2 })).toThrow(/needs/);
  });

  it("a version-5 M layout with a short text has over 100 filler modules", () => {
    const L = build({ text: "Hi", ecl: "M", version: 5 });
    let fillers = 0;
    for (let i = 0; i < L.cls.length; i++) if (L.cls[i] === ModuleClass.Filler) fillers++;
    expect(fillers).toBeGreaterThan(100);
  });
});
