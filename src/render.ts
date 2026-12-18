/**
 * render.ts — draws a frame (Layout + modules) on a canvas as square pixels
 * (renderPixels), plus a pure RGBA buffer version (toRgba) that needs no DOM
 * at all.
 */
import { ModuleClass, type Layout } from "./core.js";

/** Dark colour per zone. A zone you leave out uses `dark`. Remainder modules use the filler colour. */
export interface ZoneColors {
  /** Finder, timing, alignment, format and version patterns (ModuleClass.Function). */
  function?: string;
  /** Mode, length, text bytes, terminator (ModuleClass.Content). */
  content?: string;
  /** Filler and remainder modules: where the pattern draws (ModuleClass.Filler, ModuleClass.Remainder). */
  filler?: string;
  /** Reed–Solomon error-correction modules (ModuleClass.ErrorCorrection). */
  errorCorrection?: string;
}

export interface ColorOptions {
  /** Dark module colour, any CSS colour. Default "#111214". */
  dark?: string;
  /** Light module and quiet-zone colour, CSS colour or "transparent". Default "#ffffff". */
  light?: string;
  /** Swap dark and light (light modules on a dark ground). Default false. */
  invert?: boolean;
  /** Quiet zone in modules. Default 4. */
  quietZone?: number;
  /**
   * Dark colour per zone. A zone you leave out uses `dark`.
   * Default: undefined — all zones use `dark`.
   * Dark colours must stay much darker than `light`, or the code is harder to scan.
   */
  zoneColors?: ZoneColors;
}

export interface PixelRenderOptions extends ColorOptions {
  /** Device pixels per module. */
  moduleSize: number;
}

/** One RGBA colour, each channel 0..255. */
export type RGBA = [number, number, number, number];

/** Zone colours for toRgba, as RGBA tuples. */
export interface RgbaZoneColors {
  function?: RGBA;
  content?: RGBA;
  filler?: RGBA;
  errorCorrection?: RGBA;
}

const DEFAULT_DARK = "#111214";
const DEFAULT_LIGHT = "#ffffff";

/** Canvas side in device pixels for a layout: (L.size + 2 * quietZone) * moduleSize. */
export function canvasSide(L: Layout, moduleSize: number, quietZone = 4): number {
  return (L.size + 2 * quietZone) * moduleSize;
}

/** The ZoneColors key of a module class, or null when the class has no zone. */
function zoneKeyOf(cls: number): keyof ZoneColors | null {
  switch (cls) {
    case ModuleClass.Function:
      return "function";
    case ModuleClass.Content:
      return "content";
    case ModuleClass.Filler:
    case ModuleClass.Remainder:
      return "filler";
    case ModuleClass.ErrorCorrection:
      return "errorCorrection";
    default:
      return null;
  }
}

/** Dark colour of a module class: its zone colour, or `dark` when the zone is not set. */
function zoneColorOf(cls: number, dark: string, zones?: ZoneColors): string {
  const key = zoneKeyOf(cls);
  return (key === null ? undefined : zones?.[key]) ?? dark;
}

/**
 * Draw modules as square pixels at (0, 0) of ctx. Runs of equal modules in a
 * row are filled in one rect, so the result stays crisp. A "transparent"
 * colour clears instead of filling.
 *
 * The ground is the light colour everywhere (quiet zone included), or the
 * dark colour when inverted. A dark module is drawn in its zone colour (the
 * `dark` colour when the zone is not set). When inverted, dark modules use
 * the light colour, and a light module is drawn in its zone colour only when
 * `zoneColors` sets one for its zone; otherwise it keeps the dark ground.
 * Without `zoneColors`, the output is the same as before zone colours existed.
 */
export function renderPixels(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  modules: Uint8Array,
  opts: PixelRenderOptions,
): void {
  const ms = Math.max(1, Math.round(opts.moduleSize));
  const qz = opts.quietZone ?? 4;
  const S = L.size;
  const side = canvasSide(L, ms, qz);
  // The option values before any swap.
  const darkOpt = opts.dark ?? DEFAULT_DARK;
  const lightOpt = opts.light ?? DEFAULT_LIGHT;
  const zones = opts.zoneColors;
  const inverted = opts.invert === true;

  // The ground: the light colour everywhere (quiet zone included), the dark
  // colour when inverted.
  const ground = inverted ? darkOpt : lightOpt;
  if (ground === "transparent") ctx.clearRect(0, 0, side, side);
  else {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, side, side);
  }

  // The colour to draw module i in, or null when the module shows the ground.
  const colourOf = (i: number): string | null => {
    const isDark = modules[i] === 1;
    if (!inverted) return isDark ? zoneColorOf(L.cls[i], darkOpt, zones) : null;
    if (isDark) return lightOpt;
    // Inverted: a light module keeps the dark ground unless its zone has a colour.
    const key = zoneKeyOf(L.cls[i]);
    return key !== null && zones?.[key] !== undefined ? zoneColorOf(L.cls[i], darkOpt, zones) : null;
  };

  const fill = (colour: string, x: number, y: number, run: number): void => {
    if (colour === "transparent") ctx.clearRect((x + qz) * ms, (y + qz) * ms, run * ms, ms);
    else {
      ctx.fillStyle = colour;
      ctx.fillRect((x + qz) * ms, (y + qz) * ms, run * ms, ms);
    }
  };

  // A run ends when the colour or the module value changes.
  for (let y = 0; y < S; y++) {
    let x = 0;
    while (x < S) {
      const colour = colourOf(y * S + x);
      let run = 1;
      while (x + run < S && colourOf(y * S + x + run) === colour) run++;
      if (colour !== null) fill(colour, x, y, run);
      x += run;
    }
  }
}

/**
 * Pure, no DOM: the RGBA buffer of the pixel rendering. dark/light are
 * [r, g, b, a] arrays (0..255). Defaults: moduleSize 4, quietZone 4,
 * dark [17, 18, 20, 255], light [255, 255, 255, 255]. `zoneColors` gives a
 * dark RGBA colour per zone, with the same rules as `renderPixels`.
 *
 * @example
 * ```ts
 * import { build, frameAt, createPattern, toRgba } from "animated-qr";
 *
 * const layout = build({ text: "https://example.com" });
 * const modules = frameAt(layout, createPattern("wave"), 0.5);
 * const { width, height, data } = toRgba(layout, modules, { moduleSize: 4 });
 * ```
 */
export function toRgba(
  L: Layout,
  modules: Uint8Array,
  opts: {
    moduleSize?: number;
    quietZone?: number;
    dark?: RGBA;
    light?: RGBA;
    invert?: boolean;
    zoneColors?: RgbaZoneColors;
  } = {},
): { width: number; height: number; data: Uint8ClampedArray } {
  const ms = Math.max(1, Math.round(opts.moduleSize ?? 4));
  const qz = opts.quietZone ?? 4;
  // The option values before any swap.
  const darkOpt: RGBA = opts.dark ?? [17, 18, 20, 255];
  const lightOpt: RGBA = opts.light ?? [255, 255, 255, 255];
  const zones = opts.zoneColors;
  const inverted = opts.invert === true;
  const W = L.size + qz * 2;
  const width = W * ms;
  const height = W * ms;
  const data = new Uint8ClampedArray(width * height * 4);
  // The ground: the light colour everywhere (quiet zone included), the dark
  // colour when inverted.
  const ground = inverted ? darkOpt : lightOpt;
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    data[o] = ground[0];
    data[o + 1] = ground[1];
    data[o + 2] = ground[2];
    data[o + 3] = ground[3];
  }
  const S = L.size;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const isDark = modules[i] === 1;
      const key = zoneKeyOf(L.cls[i]);
      const zone = key === null ? undefined : zones?.[key];
      let colour: RGBA | null;
      if (!inverted) colour = isDark ? (zone ?? darkOpt) : null;
      else if (isDark) colour = lightOpt;
      else colour = zone ?? null; // a light module keeps the dark ground unless its zone has a colour
      if (colour === null) continue;
      for (let dy = 0; dy < ms; dy++)
        for (let dx = 0; dx < ms; dx++) {
          const o = (((y + qz) * ms + dy) * width + (x + qz) * ms + dx) * 4;
          data[o] = colour[0];
          data[o + 1] = colour[1];
          data[o + 2] = colour[2];
          data[o + 3] = colour[3];
        }
    }
  return { width, height, data };
}
