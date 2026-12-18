/**
 * animate.ts — animateQr(canvas, options): builds the layout, resolves the
 * pattern and runs the frame loop on a canvas.
 *
 * The loop uses requestAnimationFrame and draws at most `fps` times a second.
 * It pauses when the canvas is off screen (IntersectionObserver) or the tab
 * is hidden (visibilitychange), and resumes when visible again, unless the
 * user called pause(). `t` advances by real time × speed only while playing.
 * With prefers-reduced-motion (and reducedMotion: "respect"), one static
 * frame at t = 0 is drawn and the loop never runs. When the pattern is null
 * ("off"), one static frame is drawn and there is no loop. Everything that
 * touches window/document/observers is guarded, so the module imports fine
 * in Node.
 */
import { build, type Ecl, type Layout } from "./core.js";
import { frameAt, resolvePattern, type Pattern, type PatternInput, type PatternOptions } from "./patterns.js";
import { canvasSide, renderPixels, type ColorOptions } from "./render.js";
import { getStats } from "./stats.js";

export interface AnimateOptions extends ColorOptions {
  text: string;
  pattern?: PatternInput; // default "wave"
  patternOptions?: PatternOptions;
  ecl?: Ecl; // default "M"
  version?: number | "auto"; // default "auto"
  minVersion?: number; // default 5 (so the filler has room to animate)
  mask?: number | "auto"; // default "auto"
  size?: number; // CSS pixels of the canvas side, default 256
  fps?: number; // frames per second, default 12
  speed?: number; // time multiplier, default 1
  reducedMotion?: "respect" | "ignore"; // default "respect"
  onFrame?: (modules: Uint8Array, layout: Layout, t: number) => void;
  warnings?: boolean; // default true: warn once in the console when less than 10% of the code can animate
}

export interface QrController {
  readonly layout: Layout;
  readonly playing: boolean; // true when the loop runs
  play(): void;
  pause(): void;
  stop(): void; // pause + disconnect all observers/listeners; the controller is dead after this
  setText(text: string): void; // rebuilds the layout, redraws
  setPattern(p: PatternInput, opts?: PatternOptions): void;
  setOptions(o: Partial<AnimateOptions>): void;
  /** Draw one frame now at time t (seconds) without changing play state. */
  renderAt(t: number): void;
}

export function animateQr(canvas: HTMLCanvasElement, options: AnimateOptions): QrController {
  const opts: AnimateOptions = {
    pattern: "wave",
    ecl: "M",
    version: "auto",
    minVersion: 5,
    mask: "auto",
    size: 256,
    fps: 12,
    speed: 1,
    reducedMotion: "respect",
    ...options,
  };
  const ctx = canvas.getContext("2d");
  const layoutOpts = () => ({
    text: opts.text,
    ecl: opts.ecl,
    version: opts.version,
    minVersion: opts.minVersion,
    mask: opts.mask,
  });
  let L: Layout = build(layoutOpts());
  let pattern: Pattern | null = resolvePattern(opts.pattern === undefined ? "wave" : opts.pattern, opts.patternOptions);
  let moduleSize = 2;
  let ratio = 1;
  let t = 0;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let userPaused = false;
  let inView = true;
  let pageVisible = typeof document === "undefined" ? true : !document.hidden;
  let reduced = false;
  let stopped = false;
  let warned = false;

  // Low-filler warning: at most once per controller, only after a build.
  function maybeWarn(): void {
    if (warned || opts.warnings === false || pattern === null || typeof console === "undefined") return;
    const s = getStats(L);
    if (s.animatedShare >= 0.1) return;
    warned = true;
    console.warn(
      `[animated-qr] Only ${Math.round(s.animatedShare * 100)}% of the code can animate (version ${s.version}, level ${s.ecl}, ${s.usedBytes} bytes used). For more room: use a shorter text, ecl "L", or a higher minVersion. Set warnings: false to hide this message.`,
    );
  }

  const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const dpr = (): number =>
    typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1;

  // Size the canvas backing store in device pixels and its CSS box.
  function resize(): void {
    const qz = opts.quietZone ?? 4;
    const W = L.size + qz * 2;
    const size = opts.size ?? 256;
    ratio = dpr();
    moduleSize = Math.max(2, Math.round((size * ratio) / W));
    const side = canvasSide(L, moduleSize, qz);
    canvas.width = side;
    canvas.height = side;
    canvas.style.width = `${side / ratio}px`;
    canvas.style.height = `${side / ratio}px`;
  }

  function draw(atT: number): void {
    if (!ctx) return;
    const modules = frameAt(L, pattern, atT);
    const colors = { dark: opts.dark, light: opts.light, invert: opts.invert, quietZone: opts.quietZone };
    renderPixels(ctx, L, modules, { ...colors, moduleSize });
    opts.onFrame?.(modules, L, atT);
  }

  function loopWanted(): boolean {
    return (
      !stopped &&
      !userPaused &&
      inView &&
      pageVisible &&
      !reduced &&
      pattern !== null &&
      ctx !== null &&
      typeof requestAnimationFrame === "function"
    );
  }

  function tick(n: number): void {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (n - last) / 1000);
    last = n;
    t += dt * (opts.speed ?? 1);
    acc += dt;
    const interval = 1 / (opts.fps ?? 12);
    if (acc >= interval) {
      acc %= interval;
      draw(t);
    }
  }

  function startLoop(): void {
    if (raf || !loopWanted()) return;
    last = now();
    acc = 0;
    raf = requestAnimationFrame(tick);
  }

  function stopLoop(): void {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  // ---- reduced motion ----
  let mq: MediaQueryList | null = null;
  function updateReduced(): void {
    const next = (opts.reducedMotion ?? "respect") === "respect" && mq !== null && mq.matches;
    if (next === reduced) return;
    reduced = next;
    if (reduced) {
      stopLoop();
      t = 0;
      draw(0);
    } else {
      startLoop();
    }
  }
  const onMotionChange = (): void => updateReduced();
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduced = (opts.reducedMotion ?? "respect") === "respect" && mq.matches;
    if (typeof mq.addEventListener === "function") mq.addEventListener("change", onMotionChange);
    else if (typeof mq.addListener === "function") mq.addListener(onMotionChange);
  }

  // ---- pause when off screen or when the tab is hidden ----
  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
      if (inView) startLoop();
      else stopLoop();
    });
    io.observe(canvas);
  }
  const onVisibility = (): void => {
    pageVisible = typeof document === "undefined" ? true : !document.hidden;
    if (pageVisible) startLoop();
    else stopLoop();
  };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);

  // ---- the controller ----
  const controller: QrController = {
    get layout() {
      return L;
    },
    get playing() {
      return raf !== 0;
    },
    play() {
      userPaused = false;
      startLoop();
    },
    pause() {
      userPaused = true;
      stopLoop();
    },
    stop() {
      stopped = true;
      userPaused = true;
      stopLoop();
      io?.disconnect();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
      if (mq) {
        if (typeof mq.removeEventListener === "function") mq.removeEventListener("change", onMotionChange);
        else if (typeof mq.removeListener === "function") mq.removeListener(onMotionChange);
      }
    },
    setText(text: string) {
      // Build first: if the text does not fit, the old state stays intact.
      const next = build({ ...layoutOpts(), text });
      opts.text = text;
      L = next;
      resize();
      draw(t);
      startLoop();
      maybeWarn();
    },
    setPattern(p: PatternInput, o?: PatternOptions) {
      pattern = resolvePattern(p, o ?? opts.patternOptions);
      opts.pattern = p;
      if (o) opts.patternOptions = o;
      if (!pattern) {
        stopLoop();
        draw(t);
      } else {
        startLoop();
      }
    },
    setOptions(o: Partial<AnimateOptions>) {
      const rebuildNeeded =
        o.text !== undefined ||
        o.ecl !== undefined ||
        o.version !== undefined ||
        o.minVersion !== undefined ||
        o.mask !== undefined;
      const resizeNeeded = o.size !== undefined || o.quietZone !== undefined;
      // Build first: if it throws, the old options and layout stay intact.
      let nextL: Layout | null = null;
      if (rebuildNeeded) {
        nextL = build({
          text: o.text ?? opts.text,
          ecl: o.ecl ?? opts.ecl,
          version: o.version ?? opts.version,
          minVersion: o.minVersion ?? opts.minVersion,
          mask: o.mask ?? opts.mask,
        });
      }
      Object.assign(opts, o);
      if (o.pattern !== undefined || o.patternOptions !== undefined) {
        pattern = resolvePattern(opts.pattern === undefined ? "wave" : opts.pattern, opts.patternOptions);
      }
      if (nextL) L = nextL;
      if (nextL || resizeNeeded) resize();
      updateReduced();
      if (!pattern || reduced) {
        stopLoop();
        draw(reduced ? 0 : t);
      } else {
        draw(t);
        startLoop();
      }
      if (nextL) maybeWarn();
    },
    renderAt(atT: number) {
      t = atT;
      draw(atT);
    },
  };

  // First frame, then the loop (which may decline to start: reduced motion,
  // "off" pattern, no rAF, off screen, hidden tab).
  resize();
  draw(0);
  startLoop();
  maybeWarn();
  return controller;
}
