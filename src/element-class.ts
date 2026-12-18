/**
 * element-class.ts — the <animated-qr> custom element class.
 *
 * This module does not register the element (element.ts does that), and it
 * must import cleanly in Node: when HTMLElement is missing, the class
 * extends an empty base instead. Attributes are parsed with fallbacks;
 * invalid values are ignored (the default is used). Bursts of attribute
 * changes are coalesced into one microtask before setOptions is called. If
 * building the code throws (text too long), nothing is drawn and an "error"
 * CustomEvent is dispatched on the element instead of throwing.
 */
import { animateQr, type AnimateOptions, type QrController } from "./animate.js";
import type { Ecl, Layout } from "./core.js";
import { PATTERN_NAMES, type PatternInput, type PatternOptions } from "./patterns.js";
import type { ZoneColors } from "./render.js";

const Base = (typeof HTMLElement !== "undefined" ? HTMLElement : class {}) as typeof HTMLElement;

const ATTRIBUTES = [
  "text",
  "pattern",
  "ecl",
  "version",
  "min-version",
  "mask",
  "size",
  "fps",
  "speed",
  "scale",
  "dark",
  "light",
  "invert",
  "quiet-zone",
  "function-color",
  "content-color",
  "filler-color",
  "error-correction-color",
  "paused",
  "label",
];

/**
 * The <animated-qr> custom element. Import "animated-qr/element" (or load
 * dist/element.js from a CDN) to register it; this class alone does not
 * register anything.
 *
 * Attributes (all optional except `text`, all react to live changes):
 * - `text`: content encoded in the QR code. Required.
 * - `pattern`: "wave" | "ripple" | "spiral" | "blobs" | "off". Default: "wave".
 * - `ecl`: "L" | "M" | "Q" | "H". Default: "M".
 * - `version`: fixed QR version (1-40) or "auto". Default: "auto".
 * - `min-version`: minimum QR version. Default: 5.
 * - `mask`: fixed mask (0-7) or "auto". Default: "auto".
 * - `size`: target CSS side length in pixels. Default: 256.
 * - `fps`: maximum frames per second. Default: 12.
 * - `speed`: time multiplier. Default: 1.
 * - `scale`: pattern scale multiplier. Default: 1.
 * - `dark`: dark module colour (any CSS colour). Default: "#111214".
 * - `light`: light module and quiet-zone colour, or "transparent". Default: "#ffffff".
 * - `invert`: boolean attribute, swap dark and light colours. Default: false.
 * - `quiet-zone`: quiet zone width in modules. Default: 4.
 * - `function-color`: dark colour of the function patterns (finder, timing, alignment, format, version). Default: `dark`.
 * - `content-color`: dark colour of the content modules (mode, length, text bytes, terminator). Default: `dark`.
 * - `filler-color`: dark colour of the filler and remainder modules. Default: `dark`.
 * - `error-correction-color`: dark colour of the Reed–Solomon error-correction modules. Default: `dark`.
 * - `paused`: boolean attribute, pause the animation when present. Default: false.
 * - `label`: aria-label on the internal canvas. Default: "QR code: " + text.
 *
 * Events: when the text does not fit in a QR code, the element draws nothing
 * and dispatches an "error" CustomEvent whose `detail` holds the Error.
 *
 * @example
 * ```html
 * <script type="module" src="https://cdn.jsdelivr.net/npm/animated-qr@0.1/dist/element.js"></script>
 * <animated-qr text="https://example.com" pattern="wave"></animated-qr>
 * ```
 *
 * @example
 * ```ts
 * const el = document.querySelector("animated-qr")!;
 * el.pattern = (x, y, t) => (x + y + Math.floor(t)) % 2 === 0;
 * el.addEventListener("error", (e) => console.warn((e as CustomEvent).detail));
 * ```
 */
export class AnimatedQrElement extends Base {
  static get observedAttributes(): string[] {
    return ATTRIBUTES;
  }

  /** The animation controller, or null before connect and after an error. */
  controller: QrController | null = null;
  /** The current QR layout, or null when there is no controller. */
  layout: Layout | null = null;

  private canvas: HTMLCanvasElement | null = null;
  private customPattern: PatternInput | null = null;
  private queued = false;
  private pausedAttr = false;

  constructor() {
    super();
    if (typeof HTMLElement === "undefined" || typeof document === "undefined") return;
    const root = this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = ":host { display: inline-block; line-height: 0 }";
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", "img");
    root.appendChild(style);
    root.appendChild(canvas);
    this.canvas = canvas;
  }

  /** Active pattern: the custom PatternInput set from JS, or the pattern attribute. */
  get pattern(): PatternInput | null {
    return this.customPattern ?? (this.getAttribute("pattern") as PatternInput | null);
  }
  /** Set a custom pattern from JS: el.pattern = (x, y, t, size) => ... (any PatternInput). Null clears it. */
  set pattern(p: PatternInput | null) {
    this.customPattern = p;
    if (!this.controller) return;
    try {
      this.controller.setPattern(p ?? "off", this.patternOptions());
      this.layout = this.controller.layout;
    } catch (err) {
      this.emitError(err);
    }
  }

  connectedCallback(): void {
    this.start();
  }

  disconnectedCallback(): void {
    this.controller?.stop();
    this.controller = null;
    this.layout = null;
  }

  attributeChangedCallback(): void {
    // Coalesce many attribute changes in one microtask.
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.apply();
    });
  }

  /** Start or resume the animation loop. */
  play(): void {
    this.controller?.play();
  }

  /** Pause the animation loop. */
  pause(): void {
    this.controller?.pause();
  }

  private start(): void {
    if (!this.canvas || this.controller) return;
    try {
      this.controller = animateQr(this.canvas, this.options());
      this.layout = this.controller.layout;
      this.updateLabel();
      this.pausedAttr = this.hasAttribute("paused");
      if (this.pausedAttr) this.controller.pause();
    } catch (err) {
      // Text too long (or a bad option): draw nothing, report the error.
      this.controller = null;
      this.layout = null;
      this.emitError(err);
    }
  }

  private apply(): void {
    if (!this.controller) {
      if (this.isConnected) this.start();
      return;
    }
    try {
      this.controller.setOptions(this.options());
      this.layout = this.controller.layout;
      this.updateLabel();
      const paused = this.hasAttribute("paused");
      if (paused !== this.pausedAttr) {
        this.pausedAttr = paused;
        if (paused) this.controller.pause();
        else this.controller.play();
      }
    } catch (err) {
      this.emitError(err);
    }
  }

  private emitError(err: unknown): void {
    if (typeof CustomEvent === "undefined") return;
    this.dispatchEvent(new CustomEvent("error", { detail: err }));
  }

  private updateLabel(): void {
    if (!this.canvas) return;
    const label = this.getAttribute("label") ?? `QR code: ${this.getAttribute("text") ?? ""}`;
    this.canvas.setAttribute("aria-label", label);
  }

  private patternOptions(): PatternOptions {
    const raw = this.getAttribute("scale");
    const scale = raw === null ? 1 : Number(raw);
    return {
      scale: Number.isFinite(scale) ? scale : 1,
    };
  }

  // Parse the attributes into AnimateOptions. Numeric attributes fall back to
  // their default when missing or invalid; enum attributes ignore bad values.
  private options(): AnimateOptions {
    const num = (name: string, fallback: number): number => {
      const raw = this.getAttribute(name);
      if (raw === null || raw.trim() === "") return fallback;
      const n = Number(raw);
      return Number.isFinite(n) ? n : fallback;
    };
    const eclAttr = (this.getAttribute("ecl") ?? "").toUpperCase();
    const ecl: Ecl = eclAttr === "L" || eclAttr === "Q" || eclAttr === "H" ? eclAttr : "M";
    const versionRaw = this.getAttribute("version");
    const versionNum = versionRaw === null ? NaN : Number(versionRaw);
    const maskRaw = this.getAttribute("mask");
    const maskNum = maskRaw === null ? NaN : Number(maskRaw);
    const patternAttr = this.getAttribute("pattern");
    const patternKnown = patternAttr !== null && (PATTERN_NAMES as readonly string[]).includes(patternAttr);
    // Zone colours: build zoneColors only from the attributes that are present.
    const zones: ZoneColors = {};
    let hasZones = false;
    const zoneAttr = (attr: string, key: keyof ZoneColors): void => {
      const value = this.getAttribute(attr);
      if (value !== null) {
        zones[key] = value;
        hasZones = true;
      }
    };
    zoneAttr("function-color", "function");
    zoneAttr("content-color", "content");
    zoneAttr("filler-color", "filler");
    zoneAttr("error-correction-color", "errorCorrection");
    return {
      text: this.getAttribute("text") ?? "",
      pattern: this.customPattern ?? (patternKnown ? (patternAttr as PatternInput) : "wave"),
      patternOptions: this.patternOptions(),
      ecl,
      version: Number.isInteger(versionNum) && versionNum >= 1 && versionNum <= 40 ? versionNum : "auto",
      minVersion: num("min-version", 5),
      mask: Number.isInteger(maskNum) && maskNum >= 0 && maskNum <= 7 ? maskNum : "auto",
      size: num("size", 256),
      fps: num("fps", 12),
      speed: num("speed", 1),
      dark: this.getAttribute("dark") ?? undefined,
      light: this.getAttribute("light") ?? undefined,
      invert: this.hasAttribute("invert"),
      quietZone: num("quiet-zone", 4),
      zoneColors: hasZones ? zones : undefined,
    };
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "animated-qr": AnimatedQrElement;
  }
  // The "error" event is a CustomEvent, so HTMLElementEventMap stays unchanged.
}
