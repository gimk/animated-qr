/**
 * render.ts — draws a frame (Layout + modules) on a canvas as square pixels
 * (renderPixels), plus a pure RGBA buffer version (toRgba) that needs no DOM
 * at all.
 */
import type { Layout } from "./core.js";

export interface ColorOptions {
  /** Dark module colour, any CSS colour. Default "#111214". */
  dark?: string;
  /** Light module and quiet-zone colour, CSS colour or "transparent". Default "#ffffff". */
  light?: string;
  /** Swap dark and light (light modules on a dark ground). Default false. */
  invert?: boolean;
  /** Quiet zone in modules. Default 4. */
  quietZone?: number;
}

export interface PixelRenderOptions extends ColorOptions {
  /** Device pixels per module. */
  moduleSize: number;
}

const DEFAULT_DARK = "#111214";
const DEFAULT_LIGHT = "#ffffff";

/** Canvas side in device pixels for a layout: (L.size + 2 * quietZone) * moduleSize. */
export function canvasSide(L: Layout, moduleSize: number, quietZone = 4): number {
  return (L.size + 2 * quietZone) * moduleSize;
}

/** Swap the two colours when inverting. */
function colours(opts: ColorOptions): { dark: string; light: string } {
  const dark = opts.dark ?? DEFAULT_DARK;
  const light = opts.light ?? DEFAULT_LIGHT;
  return opts.invert ? { dark: light, light: dark } : { dark, light };
}

/**
 * Draw modules as square pixels at (0, 0) of ctx. Runs of equal modules in a
 * row are filled in one rect, so the result stays crisp. A "transparent"
 * light colour clears instead of filling; the quiet zone uses the light
 * colour (the dark colour when inverted).
 */
export function renderPixels(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  modules: Uint8Array,
  opts: PixelRenderOptions,
): void {
  const ms = Math.max(1, Math.round(opts.moduleSize));
  const qz = opts.quietZone ?? 4;
  const { dark, light } = colours(opts);
  const S = L.size;
  const side = canvasSide(L, ms, qz);
  // The ground: the light colour everywhere, quiet zone included.
  if (light === "transparent") ctx.clearRect(0, 0, side, side);
  else {
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, side, side);
  }
  // Only the dark runs need drawing; light runs already show the ground.
  for (let y = 0; y < S; y++) {
    let x = 0;
    while (x < S) {
      const isDark = modules[y * S + x] === 1;
      let run = 1;
      while (x + run < S && (modules[y * S + x + run] === 1) === isDark) run++;
      if (isDark) {
        if (dark === "transparent") ctx.clearRect((x + qz) * ms, (y + qz) * ms, run * ms, ms);
        else {
          ctx.fillStyle = dark;
          ctx.fillRect((x + qz) * ms, (y + qz) * ms, run * ms, ms);
        }
      }
      x += run;
    }
  }
}

/**
 * Pure, no DOM: the RGBA buffer of the pixel rendering. dark/light are
 * [r, g, b, a] arrays (0..255). Defaults: moduleSize 4, quietZone 4,
 * dark [17, 18, 20, 255], light [255, 255, 255, 255].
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
    dark?: [number, number, number, number];
    light?: [number, number, number, number];
    invert?: boolean;
  } = {},
): { width: number; height: number; data: Uint8ClampedArray } {
  const ms = Math.max(1, Math.round(opts.moduleSize ?? 4));
  const qz = opts.quietZone ?? 4;
  let dark: [number, number, number, number] = opts.dark ?? [17, 18, 20, 255];
  let light: [number, number, number, number] = opts.light ?? [255, 255, 255, 255];
  if (opts.invert) {
    const tmp = dark;
    dark = light;
    light = tmp;
  }
  const W = L.size + qz * 2;
  const width = W * ms;
  const height = W * ms;
  const data = new Uint8ClampedArray(width * height * 4);
  // The ground: the light colour everywhere (quiet zone included).
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    data[o] = light[0];
    data[o + 1] = light[1];
    data[o + 2] = light[2];
    data[o + 3] = light[3];
  }
  const S = L.size;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      if (modules[y * S + x] !== 1) continue;
      for (let dy = 0; dy < ms; dy++)
        for (let dx = 0; dx < ms; dx++) {
          const o = (((y + qz) * ms + dy) * width + (x + qz) * ms + dx) * 4;
          data[o] = dark[0];
          data[o + 1] = dark[1];
          data[o + 2] = dark[2];
          data[o + 3] = dark[3];
        }
    }
  return { width, height, data };
}
