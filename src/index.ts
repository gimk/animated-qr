/**
 * index.ts — the library entry point. No side effects: the <animated-qr>
 * element is NOT registered here (import "animated-qr/element" for
 * that). AnimatedQrElement is exported as a class only.
 */
export * from "./core.js";
export * from "./stats.js";
export * from "./patterns.js";
export * from "./render.js";
export * from "./animate.js";
export { AnimatedQrElement } from "./element-class.js";
