/**
 * patterns.ts — the filler animations.
 *
 * A pattern decides, for each filler module (x, y) at time t (seconds),
 * whether that module is dark. The encoder (core.ts) turns those wishes into
 * codewords and recomputes the error correction, so every frame stays a
 * valid QR code. All built-in patterns are stateless. Custom patterns can
 * keep state with the optional `update` hook.
 */
import { frame, padFiller, type Layout } from "./core.js";

/** x, y in modules (0..size-1), t in seconds, size = modules per side. true = dark. */
export type PatternFn = (x: number, y: number, t: number, size: number) => boolean;

export interface Pattern {
  /** Pattern name, for display and debugging. */
  readonly name: string;
  /** Decide for each filler module (x, y) at time t whether it is dark. */
  at: PatternFn;
  /** Optional: called once per frame, before `at`, with the same t and size. Custom patterns can use it to keep state. */
  update?(t: number, size: number): void;
}

/** What the API accepts wherever a pattern is expected. "off" or null = static spec padding. */
export type PatternInput = PatternName | "off" | null | PatternFn | Pattern;
/** Names of the built-in patterns. */
export type PatternName = "wave" | "ripple" | "spiral" | "blobs";
/** All pattern names the `pattern` option and attribute accept, including "off". */
export const PATTERN_NAMES: readonly ["wave", "ripple", "spiral", "blobs", "off"] = [
  "wave",
  "ripple",
  "spiral",
  "blobs",
  "off",
];

export interface PatternOptions {
  /** Feature size multiplier (k in the formulas). Default 1. */
  scale?: number;
}

// ---- stateless patterns (formulas from the reference artifact; k = scale, S = size) ----

function wave(o: PatternOptions = {}): Pattern {
  const k = o.scale ?? 1;
  return {
    name: "wave",
    at: (x, y, t) => Math.sin((x * 0.8 + y * 0.6) / (1.6 * k) - t * 3) > 0,
  };
}

function ripple(o: PatternOptions = {}): Pattern {
  const k = o.scale ?? 1;
  return {
    name: "ripple",
    at: (x, y, t, S) => Math.sin(Math.hypot(x - S / 2, y - S / 2) / (1.1 * k) - t * 4) > 0,
  };
}

function spiral(o: PatternOptions = {}): Pattern {
  const k = o.scale ?? 1;
  return {
    name: "spiral",
    at: (x, y, t, S) => {
      const dx = x - S / 2;
      const dy = y - S / 2;
      return Math.sin(Math.atan2(dy, dx) * 3 + Math.hypot(dx, dy) / (1.6 * k) - t * 3) > 0;
    },
  };
}

/** Metaball field strength for "blobs", tuned so ~40-55% of the filler is dark. */
const BLOBS_R = 0.024;

/**
 * blobs: soft round shapes (metaballs) that move over the code, join and
 * separate. Stateless: the value depends only on x, y, t and size.
 */
function blobs(o: PatternOptions = {}): Pattern {
  const k = o.scale ?? 1;
  return {
    name: "blobs",
    at: (x, y, t, S) => {
      let v = 0;
      for (let i = 0; i < 5; i++) {
        const bx = S / 2 + Math.sin(t * (0.8 + i * 0.21) + i * 1.7) * S * 0.42;
        const by = S / 2 + Math.cos(t * (0.6 + i * 0.29) + i * 2.3) * S * 0.42;
        v += (S * S * BLOBS_R * k * k) / ((x - bx) ** 2 + (y - by) ** 2 + 1);
      }
      return v > 1;
    },
  };
}

// ---- the public factories and resolvers ----

/** Factory helpers that create a fresh Pattern instance per call. */
export const patterns = {
  wave,
  ripple,
  spiral,
  blobs,
};

/** Create a built-in pattern by name. Throws on an unknown name. */
export function createPattern(name: PatternName, opts: PatternOptions = {}): Pattern {
  switch (name) {
    case "wave":
      return wave(opts);
    case "ripple":
      return ripple(opts);
    case "spiral":
      return spiral(opts);
    case "blobs":
      return blobs(opts);
    default:
      throw new Error(`Unknown pattern: ${String(name)}`);
  }
}

/**
 * Turn any PatternInput into a Pattern, or null for "off"/null.
 *
 * @example
 * ```ts
 * import { resolvePattern } from "animated-qr";
 *
 * const pattern = resolvePattern((x, y, t) => x % 4 === 0);
 * ```
 */
export function resolvePattern(p: PatternInput, opts?: PatternOptions): Pattern | null {
  if (p === null || p === "off") return null;
  if (typeof p === "string") return createPattern(p, opts);
  if (typeof p === "function") return { name: "custom", at: p };
  return p;
}

/**
 * One frame: calls pattern.update?.(t, L.size), then frame(L, ...). With null,
 * calls padFiller(L). Returns L.modules (1 = dark), a valid QR code.
 *
 * @example
 * ```ts
 * import { build, createPattern, frameAt } from "animated-qr";
 *
 * const layout = build({ text: "https://example.com", minVersion: 5 });
 * const modules = frameAt(layout, createPattern("wave"), 0.5);
 * ```
 */
export function frameAt(L: Layout, pattern: Pattern | null, t: number): Uint8Array {
  if (!pattern) return padFiller(L);
  pattern.update?.(t, L.size);
  return frame(L, (x, y) => pattern.at(x, y, t, L.size));
}
