/**
 * stats.ts — getStats(L): how much of a QR layout the pattern can animate.
 * Pure computation on a Layout, no DOM. The animatable modules are the
 * filler codewords (ModuleClass.Filler) and the remainder bits
 * (ModuleClass.Remainder).
 */
import { ModuleClass, type Ecl, type Layout } from "./core.js";

export interface QrStats {
  version: number; // L.version
  size: number; // L.size, modules per side
  ecl: Ecl; // L.ecl
  modules: number; // L.N, all modules
  animatedModules: number; // L.counts[2] + L.counts[4] (filler + remainder)
  animatedShare: number; // animatedModules / modules, 0..1
  usedBytes: number; // L.C, codewords used by the content (mode, length, text, terminator)
  freeBytes: number; // L.cap - L.C, filler codewords
}

/** How much of a layout can animate. Pure, no DOM. */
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
