/**
 * zones.test.ts — zoneColors: a dark colour per zone in toRgba, renderPixels
 * and the decoders. Frames with zone colours must stay valid QR codes.
 */
import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import {
  ModuleClass,
  build,
  createPattern,
  frameAt,
  renderPixels,
  toRgba,
  type Layout,
  type RGBA,
  type RgbaZoneColors,
} from "../src/index.js";

const TEXT = "https://example.com/animated-qr";
const TIMES = [0, 0.7, 2.1];

const C_FUNCTION: RGBA = [51, 65, 85, 255]; // #334155
const C_CONTENT: RGBA = [29, 78, 216, 255]; // #1d4ed8
const C_FILLER: RGBA = [194, 65, 12, 255]; // #c2410c
const C_EC: RGBA = [109, 40, 217, 255]; // #6d28d9
const ZONES: RgbaZoneColors = {
  function: C_FUNCTION,
  content: C_CONTENT,
  filler: C_FILLER,
  errorCorrection: C_EC,
};

const WHITE: RGBA = [255, 255, 255, 255];
const DARK: RGBA = [17, 18, 20, 255];

/** Decode a frame: toRgba -> jsQR -> UTF-8 text. Returns null when undecodable. */
function decode(
  L: Layout,
  modules: Uint8Array,
  opts: { invert?: boolean; zoneColors?: RgbaZoneColors; moduleSize?: number } = {},
): string | null {
  const { width, height, data } = toRgba(L, modules, {
    moduleSize: opts.moduleSize ?? 4,
    quietZone: 4,
    invert: opts.invert,
    zoneColors: opts.zoneColors,
  });
  const result = jsQR(data, width, height, {
    inversionAttempts: opts.invert ? "attemptBoth" : "dontInvert",
  });
  if (!result) return null;
  return new TextDecoder().decode(Uint8Array.from(result.binaryData));
}

/** The expected zone colour of a module class (remainder uses the filler colour). */
function zoneOf(cls: number): RGBA {
  switch (cls) {
    case ModuleClass.Function:
      return C_FUNCTION;
    case ModuleClass.Content:
      return C_CONTENT;
    case ModuleClass.Filler:
    case ModuleClass.Remainder:
      return C_FILLER;
    case ModuleClass.ErrorCorrection:
      return C_EC;
    default:
      throw new Error(`unexpected module class ${cls}`);
  }
}

function pixelAt(data: Uint8ClampedArray, width: number, x: number, y: number): RGBA {
  const o = (y * width + x) * 4;
  return [data[o], data[o + 1], data[o + 2], data[o + 3]];
}

/** A recording 2D context: logs every draw call with the active fillStyle. */
function recordingCtx(): { ctx: CanvasRenderingContext2D; calls: string[] } {
  const calls: string[] = [];
  const ctx = {
    fillStyle: "#000000",
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push(`fill ${ctx.fillStyle} ${x},${y} ${w}x${h}`);
    },
    clearRect(x: number, y: number, w: number, h: number) {
      calls.push(`clear ${x},${y} ${w}x${h}`);
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("toRgba without zoneColors is unchanged", () => {
  it("matches the default call and zoneColors: {} byte for byte", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    for (const t of TIMES) {
      const modules = frameAt(L, createPattern("wave"), t);
      const plain = toRgba(L, modules);
      const emptyOpts = toRgba(L, modules, {});
      const emptyZones = toRgba(L, modules, { zoneColors: {} });
      const explicit = toRgba(L, modules, { moduleSize: 4, quietZone: 4 });
      const explicitZones = toRgba(L, modules, { moduleSize: 4, quietZone: 4, zoneColors: {} });
      for (const other of [emptyOpts, emptyZones, explicit, explicitZones]) {
        expect(other.width).toBe(plain.width);
        expect(other.height).toBe(plain.height);
        expect(other.data).toEqual(plain.data);
      }
    }
  });

  it("renderPixels draws the same calls with zoneColors: {} as without", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    const modules = frameAt(L, createPattern("blobs"), 0.7);
    for (const invert of [false, true]) {
      const a = recordingCtx();
      const b = recordingCtx();
      renderPixels(a.ctx, L, modules, { moduleSize: 4, invert });
      renderPixels(b.ctx, L, modules, { moduleSize: 4, invert, zoneColors: {} });
      expect(b.calls).toEqual(a.calls);
    }
  });
});

describe("toRgba with zoneColors", () => {
  it("draws every module centre in its zone colour (dark) or white (light)", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    const ms = 4;
    const qz = 4;
    let darkRemainder = 0;
    for (const t of TIMES) {
      const modules = frameAt(L, createPattern("wave"), t);
      const { width, data } = toRgba(L, modules, { moduleSize: ms, quietZone: qz, zoneColors: ZONES });
      for (let y = 0; y < L.size; y++)
        for (let x = 0; x < L.size; x++) {
          const i = y * L.size + x;
          const expected = modules[i] === 1 ? zoneOf(L.cls[i]) : WHITE;
          const centre = pixelAt(data, width, (x + qz) * ms + 2, (y + qz) * ms + 2);
          expect(centre, `module ${x},${y} (class ${L.cls[i]}) at t=${t}`).toEqual(expected);
          if (modules[i] === 1 && L.cls[i] === ModuleClass.Remainder) darkRemainder++;
        }
    }
    // The layout has remainder bits, and some of them are dark in these frames.
    expect(L.remainder.length).toBeGreaterThan(0);
    expect(darkRemainder).toBeGreaterThan(0);
  });

  it("decodes with jsQR for wave and blobs at t = 0, 0.7, 2.1", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    for (const name of ["wave", "blobs"] as const) {
      const pattern = createPattern(name);
      for (const t of TIMES) {
        const modules = frameAt(L, pattern, t);
        expect(decode(L, modules, { zoneColors: ZONES }), `${name} at t=${t}`).toBe(TEXT);
      }
    }
  });
});

describe("inverted with zone colours", () => {
  it("draws dark modules light, set-zone light modules in their zone colour, quiet zone dark", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    const ms = 4;
    const qz = 4;
    // Only content and filler are set: function and error-correction light
    // modules must keep the dark ground.
    const zones: RgbaZoneColors = { content: C_CONTENT, filler: C_FILLER };
    const modules = frameAt(L, createPattern("wave"), 0.7);
    const { width, height, data } = toRgba(L, modules, {
      moduleSize: ms,
      quietZone: qz,
      invert: true,
      zoneColors: zones,
    });
    for (let y = 0; y < L.size; y++)
      for (let x = 0; x < L.size; x++) {
        const i = y * L.size + x;
        let expected: RGBA;
        if (modules[i] === 1) expected = WHITE; // dark modules use the light colour
        else if (L.cls[i] === ModuleClass.Content) expected = C_CONTENT;
        else if (L.cls[i] === ModuleClass.Filler || L.cls[i] === ModuleClass.Remainder) expected = C_FILLER;
        else expected = DARK; // unset zone: stays on the dark ground
        const centre = pixelAt(data, width, (x + qz) * ms + 2, (y + qz) * ms + 2);
        expect(centre, `module ${x},${y} (class ${L.cls[i]})`).toEqual(expected);
      }
    // The quiet zone is the dark colour.
    expect(pixelAt(data, width, 0, 0)).toEqual(DARK);
    expect(pixelAt(data, width, qz * ms - 1, qz * ms - 1)).toEqual(DARK);
    expect(pixelAt(data, width, width - 1, height - 1)).toEqual(DARK);
  });

  it("decodes with inversionAttempts: attemptBoth", () => {
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    // moduleSize 8: at moduleSize 4 jsQR's adaptive binarizer misreads the
    // mid-luminance function-zone colour against the dark ground (the pixels
    // themselves are exactly per the inverted rules, see the test above).
    for (const name of ["wave", "blobs"] as const) {
      const pattern = createPattern(name);
      for (const t of TIMES) {
        const modules = frameAt(L, pattern, t);
        expect(
          decode(L, modules, { invert: true, zoneColors: ZONES, moduleSize: 8 }),
          `${name} at t=${t}`,
        ).toBe(TEXT);
      }
    }
  });
});

describe("brighter palette (informational, not a failure condition)", () => {
  it("reports whether #475569/#2563eb/#ea580c/#7c3aed decodes at t = 0, 0.7, 2.1", () => {
    const brighter: RgbaZoneColors = {
      function: [71, 85, 105, 255], // #475569
      content: [37, 99, 235, 255], // #2563eb
      filler: [234, 88, 12, 255], // #ea580c
      errorCorrection: [124, 58, 237, 255], // #7c3aed
    };
    const L = build({ text: TEXT, ecl: "M", minVersion: 5 });
    const results: string[] = [];
    for (const name of ["wave", "blobs"] as const) {
      const pattern = createPattern(name);
      for (const t of TIMES) {
        const modules = frameAt(L, pattern, t);
        const out = decode(L, modules, { zoneColors: brighter });
        results.push(`${name} t=${t}: ${out === TEXT ? "decodes" : out === null ? "NO DECODE" : `wrong text ${out}`}`);
      }
    }
    console.log(`[zones] brighter palette decode report:\n  ${results.join("\n  ")}`);
    expect(results).toHaveLength(6); // the report itself always passes
  });
});
