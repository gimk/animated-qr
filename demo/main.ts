import {
  animateQr,
  PATTERN_NAMES,
  type Ecl,
  type PatternInput,
  type PatternOptions,
  type QrController,
} from "../src/index.ts";
import "../src/element.ts";

const DEFAULT_DARK = "#111214";
const DEFAULT_LIGHT = "#ffffff";
const CDN_URL = "https://cdn.jsdelivr.net/npm/animated-qr-code@0.1/dist/element.js";

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

const form = getEl<HTMLFormElement>("controls");
const canvas = getEl<HTMLCanvasElement>("qr-canvas");
const canvasFrame = getEl<HTMLDivElement>("canvas-frame");
const togglePlayBtn = getEl<HTMLButtonElement>("toggle-play");
const infoLine = getEl<HTMLParagraphElement>("info-line");
const textError = getEl<HTMLParagraphElement>("text-error");

const inputText = getEl<HTMLInputElement>("opt-text");
const selectPattern = getEl<HTMLSelectElement>("opt-pattern");
const selectEcl = getEl<HTMLSelectElement>("opt-ecl");
const inputMinVersion = getEl<HTMLInputElement>("opt-min-version");
const inputSpeed = getEl<HTMLInputElement>("opt-speed");
const inputFps = getEl<HTMLInputElement>("opt-fps");
const inputScale = getEl<HTMLInputElement>("opt-scale");
const inputSize = getEl<HTMLInputElement>("opt-size");
const inputDark = getEl<HTMLInputElement>("opt-dark");
const inputLight = getEl<HTMLInputElement>("opt-light");
const inputTransparent = getEl<HTMLInputElement>("opt-transparent");
const inputInvert = getEl<HTMLInputElement>("opt-invert");

const valSpeed = getEl<HTMLSpanElement>("val-speed");
const valFps = getEl<HTMLSpanElement>("val-fps");
const valScale = getEl<HTMLSpanElement>("val-scale");
const valSize = getEl<HTMLSpanElement>("val-size");

const snippetCdn = getEl<HTMLElement>("snippet-cdn");
const snippetNpm = getEl<HTMLElement>("snippet-npm");

for (const name of PATTERN_NAMES) {
  const opt = document.createElement("option");
  opt.value = name;
  opt.textContent = name;
  if (name === "wave") opt.selected = true;
  selectPattern.appendChild(opt);
}

interface DemoState {
  text: string;
  pattern: PatternInput & string;
  ecl: Ecl;
  minVersion: number;
  speed: number;
  fps: number;
  scale: number;
  dark: string;
  light: string;
  transparent: boolean;
  invert: boolean;
  size: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function readState(): DemoState {
  const rawMinV = Number.parseInt(inputMinVersion.value, 10);
  const minVersion = Number.isFinite(rawMinV) ? clamp(rawMinV, 1, 40) : 5;
  return {
    text: inputText.value,
    pattern: selectPattern.value as (typeof PATTERN_NAMES)[number],
    ecl: selectEcl.value as Ecl,
    minVersion,
    speed: Number.parseFloat(inputSpeed.value),
    fps: Number.parseInt(inputFps.value, 10),
    scale: Number.parseFloat(inputScale.value),
    dark: inputDark.value,
    light: inputLight.value,
    transparent: inputTransparent.checked,
    invert: inputInvert.checked,
    size: Number.parseInt(inputSize.value, 10),
  };
}

function patternOptsFrom(state: DemoState): PatternOptions {
  return { scale: state.scale };
}

function effectiveLight(state: DemoState): string {
  return state.transparent ? "transparent" : state.light;
}

function escapeAttr(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function updateReadouts(state: DemoState): void {
  valSpeed.textContent = `${state.speed.toFixed(1)}×`;
  valFps.textContent = String(state.fps);
  valScale.textContent = state.scale.toFixed(1);
  valSize.textContent = `${state.size} px`;
  inputLight.disabled = state.transparent;
  canvasFrame.classList.toggle("checkerboard", state.transparent);
}

function updateInfo(ctrl: QrController): void {
  const { version, size, ecl, cls } = ctrl.layout;
  let filler = 0;
  for (let i = 0; i < cls.length; i++) {
    if (cls[i] === 2) filler++;
  }
  const total = cls.length;
  const share = total > 0 ? ((filler / total) * 100).toFixed(1) : "0.0";
  infoLine.textContent =
    `Version ${version} · ${size}×${size} modules · ECL ${ecl} · ${filler} filler modules (${share}%)`;
}

function updateSnippets(state: DemoState): void {
  const attrs: string[] = [`text="${escapeAttr(state.text)}"`];
  if (state.pattern !== "wave") attrs.push(`pattern="${state.pattern}"`);
  if (state.ecl !== "M") attrs.push(`ecl="${state.ecl}"`);
  if (state.minVersion !== 5) attrs.push(`min-version="${state.minVersion}"`);
  if (state.speed !== 1) attrs.push(`speed="${state.speed}"`);
  if (state.fps !== 12) attrs.push(`fps="${state.fps}"`);
  if (state.scale !== 1) attrs.push(`scale="${state.scale}"`);
  if (state.size !== 256) attrs.push(`size="${state.size}"`);
  if (state.dark.toLowerCase() !== DEFAULT_DARK) attrs.push(`dark="${state.dark}"`);
  const light = effectiveLight(state);
  if (light.toLowerCase() !== DEFAULT_LIGHT) attrs.push(`light="${light}"`);
  if (state.invert) attrs.push("invert");

  const attrStr = attrs.join("\n  ");
  snippetCdn.textContent =
    `<script type="module" src="${CDN_URL}"></script>\n` +
    `<animated-qr\n  ${attrStr}\n></animated-qr>`;

  const optsLines: string[] = [`  text: ${JSON.stringify(state.text)},`];
  if (state.pattern !== "wave") optsLines.push(`  pattern: ${JSON.stringify(state.pattern)},`);
  if (state.scale !== 1) {
    optsLines.push(`  patternOptions: { scale: ${state.scale} },`);
  }
  if (state.ecl !== "M") optsLines.push(`  ecl: ${JSON.stringify(state.ecl)},`);
  if (state.minVersion !== 5) optsLines.push(`  minVersion: ${state.minVersion},`);
  if (state.speed !== 1) optsLines.push(`  speed: ${state.speed},`);
  if (state.fps !== 12) optsLines.push(`  fps: ${state.fps},`);
  if (state.size !== 256) optsLines.push(`  size: ${state.size},`);
  if (state.dark.toLowerCase() !== DEFAULT_DARK) {
    optsLines.push(`  dark: ${JSON.stringify(state.dark)},`);
  }
  if (light.toLowerCase() !== DEFAULT_LIGHT) {
    optsLines.push(`  light: ${JSON.stringify(light)},`);
  }
  if (state.invert) optsLines.push("  invert: true,");

  snippetNpm.textContent =
    `import { animateQr } from "animated-qr-code";\n\n` +
    `const canvas = document.querySelector("canvas");\n` +
    `const ctrl = animateQr(canvas, {\n${optsLines.join("\n")}\n});`;
}

function updatePlayButton(ctrl: QrController): void {
  togglePlayBtn.textContent = ctrl.playing ? "Pause" : "Play";
  togglePlayBtn.setAttribute("aria-pressed", String(!ctrl.playing));
}

const initialState = readState();
updateReadouts(initialState);

const controller = animateQr(canvas, {
  text: initialState.text,
  pattern: initialState.pattern,
  patternOptions: patternOptsFrom(initialState),
  ecl: initialState.ecl,
  minVersion: initialState.minVersion,
  speed: initialState.speed,
  fps: initialState.fps,
  size: initialState.size,
  dark: initialState.dark,
  light: effectiveLight(initialState),
  invert: initialState.invert,
});

let lastGoodText = initialState.text;
updateInfo(controller);
updateSnippets(initialState);
updatePlayButton(controller);

function applyText(): void {
  const next = inputText.value;
  try {
    controller.setText(next);
    lastGoodText = next;
    textError.textContent = "";
    canvas.setAttribute("aria-label", `QR code: ${next}`);
    updateInfo(controller);
    updateSnippets(readState());
  } catch (err) {
    textError.textContent = err instanceof Error ? err.message : String(err);
    const state = readState();
    state.text = lastGoodText;
    updateSnippets(state);
  }
}

function applyPattern(): void {
  const state = readState();
  updateReadouts(state);
  controller.setPattern(state.pattern, patternOptsFrom(state));
  updateSnippets({ ...state, text: lastGoodText });
}

function applyOptions(): void {
  const state = readState();
  updateReadouts(state);
  try {
    controller.setOptions({
      ecl: state.ecl,
      minVersion: state.minVersion,
      speed: state.speed,
      fps: state.fps,
      size: state.size,
      dark: state.dark,
      light: effectiveLight(state),
      invert: state.invert,
    });
    textError.textContent = "";
    updateInfo(controller);
    updateSnippets({ ...state, text: lastGoodText });
  } catch (err) {
    textError.textContent = err instanceof Error ? err.message : String(err);
  }
}

form.addEventListener("submit", (e) => e.preventDefault());
inputText.addEventListener("input", applyText);
selectPattern.addEventListener("change", applyPattern);
inputScale.addEventListener("input", applyPattern);
selectEcl.addEventListener("change", applyOptions);
inputMinVersion.addEventListener("change", applyOptions);
inputSpeed.addEventListener("input", applyOptions);
inputFps.addEventListener("input", applyOptions);
inputSize.addEventListener("input", applyOptions);
inputDark.addEventListener("input", applyOptions);
inputLight.addEventListener("input", applyOptions);
inputTransparent.addEventListener("change", applyOptions);
inputInvert.addEventListener("change", applyOptions);

togglePlayBtn.addEventListener("click", () => {
  if (controller.playing) {
    controller.pause();
  } else {
    controller.play();
  }
  updatePlayButton(controller);
});

for (const btn of document.querySelectorAll<HTMLButtonElement>("button[data-copy]")) {
  btn.addEventListener("click", async () => {
    const targetId = btn.dataset.copy;
    if (!targetId) return;
    const code = document.getElementById(targetId);
    if (!code) return;
    const prev = btn.textContent;
    try {
      await navigator.clipboard.writeText(code.textContent ?? "");
      btn.textContent = "Copied";
    } catch {
      btn.textContent = "Copy failed";
    }
    window.setTimeout(() => {
      btn.textContent = prev;
    }, 1500);
  });
}
