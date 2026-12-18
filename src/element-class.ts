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
  "paused",
  "label",
];

export class AnimatedQrElement extends Base {
  static get observedAttributes(): string[] {
    return ATTRIBUTES;
  }

  controller: QrController | null = null;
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

  /** Custom patterns from JS: el.pattern = (x, y, t, size) => ... (any PatternInput). */
  get pattern(): PatternInput | null {
    return this.customPattern ?? (this.getAttribute("pattern") as PatternInput | null);
  }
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

  play(): void {
    this.controller?.play();
  }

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
    };
  }
}
