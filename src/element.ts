/**
 * element.ts — importing this module registers <animated-qr> (once).
 * This is the only module with a side effect; index.ts does not import it.
 */
import { AnimatedQrElement } from "./element-class.js";

if (typeof customElements !== "undefined" && !customElements.get("animated-qr")) {
  customElements.define("animated-qr", AnimatedQrElement);
}

export { AnimatedQrElement };
