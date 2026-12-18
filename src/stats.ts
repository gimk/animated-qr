/**
 * stats.ts — getStats(L): how much of a QR layout the pattern can animate.
 * Pure computation on a Layout, no DOM. The animatable modules are the
 * filler codewords (ModuleClass.Filler) and the remainder bits
 * (ModuleClass.Remainder).
 */
import { ModuleClass, type Ecl, type Layout } from "./core.js";

export interface QrStats {
  /** QR version of the layout (L.version). */
  version: number;
  /** Modules per side (L.size). */
  size: number;
  /** Error correction level (L.ecl). */
  ecl: Ecl;
  /** All modules in the code (L.N = size * size). */
  modules: number;
  /** Modules the pattern can draw: filler + remainder (L.counts[2] + L.counts[4]). */
  animatedModules: number;
  /** Share of modules that can animate: animatedModules / modules, 0..1. */
  animatedShare: number;
  /** Codewords used by the content: mode, length, text, terminator (L.C). */
  usedBytes: number;
  /** Filler codewords: L.cap - L.C. */
  freeBytes: number;
}

/**
 * How much of a layout can animate. Pure, no DOM.
 *
 * @example
 * ```ts
 * import { build, getStats } from "animated-qr";
 *
 * const stats = getStats(build({ text: "https://example.com", minVersion: 5 }));
 * stats.animatedShare; // 0.385: 38.5% of the modules can animate
 * ```
 */
export function getStats(L: Layout): QrStats {
  const animatedModules = L.counts[ModuleClass.Filler] + L.counts[ModuleClass.Remainder];
  return {
    version: L.version,
    size: L.size,
    ecl: L.ecl,
    modules: L.N,
    animatedModules,
    animatedShare: L.N > 0 ? animatedModules / L.N : 0,
    usedBytes: L.C,
    freeBytes: L.cap - L.C,
  };
}
