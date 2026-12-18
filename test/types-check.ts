import type { AnimatedQrElement, QrController } from "../src/index.ts";
import "../src/element.ts";

const el = document.querySelector("animated-qr");
if (el) {
  const c: QrController | null = el.controller;
  el.pattern = (x: number, y: number, t: number) => (x + y + Math.floor(t)) % 2 === 0;
  void c;
}
const made: AnimatedQrElement = document.createElement("animated-qr");
void made;
