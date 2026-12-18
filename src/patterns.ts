/**
 * patterns.ts — the filler animations.
 *
 * A pattern decides, for each filler module (x, y) at time t (seconds),
 * whether that module is dark. The encoder (core.ts) turns those wishes into
 * codewords and recomputes the error correction, so every frame stays a
 * valid QR code. Stateless patterns are small objects; life is the only
 * stateful pattern and has its own private state (two instances never share).
 */
import { frame, padFiller, type Layout } from "./core.js";

/** x, y in modules (0..size-1), t in seconds, size = modules per side. true = dark. */
export type PatternFn = (x: number, y: number, t: number, size: number) => boolean;

export interface Pattern {
  /** Pattern name, for display and debugging. */
  readonly name: string;
  /** Decide for each filler module (x, y) at time t whether it is dark. */
  at: PatternFn;
  /** Optional: called once per frame, before `at`, with the same t and size. For stateful patterns. */
  update?(t: number, size: number): void;
}

/** What the API accepts wherever a pattern is expected. "off" or null = static spec padding. */
export type PatternInput = PatternName | "off" | null | PatternFn | Pattern;
/** Names of the built-in patterns. */
export type PatternName = "wave" | "ripple" | "spiral" | "life";
/** All pattern names the `pattern` option and attribute accept, including "off". */
export const PATTERN_NAMES: readonly ["wave", "ripple", "spiral", "life", "off"] = [
  "wave",
  "ripple",
  "spiral",
  "life",
  "off",
];

export interface PatternOptions {
  /** Feature size multiplier (k in the formulas). Default 1. */
  scale?: number;
  /** For "life": random source in [0, 1). Default Math.random. */
  random?: () => number;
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

// ---- life: Conway's game of life on the size×size grid, one step per 0.12 s ----

function life(o: PatternOptions = {}): Pattern {
  const random = o.random ?? Math.random;
  let grid: Uint8Array | null = null;
  let gridSize = 0;
  let lastT = 0; // t at the previous update
  let stepT = 0; // t up to which steps have been applied

  const seed = (s: number): void => {
    gridSize = s;
    const g = new Uint8Array(s * s);
    for (let i = 0; i < g.length; i++) g[i] = random() < 0.33 ? 1 : 0;
    grid = g;
  };

  // One life step, with wrap-around edges. Re-seed a few cells when the
  // population gets low or the grid stops changing.
  const step = (): void => {
    const g = grid;
    if (!g) return;
    const s = gridSize;
    const n = new Uint8Array(s * s);
    let pop = 0;
    let changed = 0;
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        let c = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if (dx || dy) c += g[((y + dy + s) % s) * s + ((x + dx + s) % s)];
        const v = g[y * s + x];
        const nv = c === 3 || (v === 1 && c === 2) ? 1 : 0;
        n[y * s + x] = nv;
        pop += nv;
        if (nv !== v) changed++;
      }
    grid = n;
    if (pop < s * s * 0.04 || changed < s * 0.6) {
      for (let i = 0; i < s * s * 0.08; i++) n[(random() * s * s) | 0] = 1;
    }
  };

  return {
    name: "life",
    update(t, size) {
      if (!grid || size !== gridSize) {
        seed(size);
        lastT = t;
        stepT = t;
        return;
      }
      if (t < lastT) {
        // Time went backwards: start over.
        seed(size);
        lastT = t;
        stepT = t;
        return;
      }
      const steps = Math.min(10, Math.floor((t - stepT) / 0.12));
      for (let i = 0; i < steps; i++) step();
      if (steps > 0) stepT += steps * 0.12;
      lastT = t;
    },
    at(x, y, _t, size) {
      const g = grid;
      if (!g || size !== gridSize) return false;
      return g[y * size + x] === 1;
    },
  };
}

// ---- the public factories and resolvers ----

/** Factory helpers that create a fresh Pattern instance per call. */
export const patterns = {
  wave,
  ripple,
  spiral,
  life,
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
    case "life":
      return life(opts);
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
