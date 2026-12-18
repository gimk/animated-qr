import {
  animateQr,
  getStats,
  PATTERN_NAMES,
  type Ecl,
  type PatternInput,
  type PatternOptions,
  type QrController,
  type ZoneColors,
} from "../src/index.ts";
import "../src/element.ts";

const DEFAULT_DARK = "#111214";
const DEFAULT_LIGHT = "#ffffff";
const CDN_URL = "https://cdn.jsdelivr.net/npm/animated-qr@0.1/dist/element.js";
const ZONE_COLORS = {
  function: "#334155",
  content: "#1d4ed8",
  filler: "#c2410c",
  errorCorrection: "#6d28d9",
};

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
const infoHint = getEl<HTMLParagraphElement>("info-hint");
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
const inputZones = getEl<HTMLInputElement>("opt-zones");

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
  zones: boolean;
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
    zones: inputZones.checked,
    size: Number.parseInt(inputSize.value, 10),
  };
}

function patternOptsFrom(state: DemoState): PatternOptions {
  return { scale: state.scale };
}

function effectiveLight(state: DemoState): string {
  return state.transparent ? "transparent" : state.light;
}

function zoneColorsFrom(state: DemoState): ZoneColors | undefined {
  return state.zones ? ZONE_COLORS : undefined;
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
  const s = getStats(ctrl.layout);
  infoLine.textContent =
    `Version ${s.version} · ${s.size}×${s.size} modules · level ${s.ecl} · ${Math.round(s.animatedShare * 100)}% can animate`;
  infoHint.hidden = s.animatedShare >= 0.1;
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
  if (state.zones) {
    attrs.push(`function-color="${ZONE_COLORS.function}"`);
    attrs.push(`content-color="${ZONE_COLORS.content}"`);
    attrs.push(`filler-color="${ZONE_COLORS.filler}"`);
    attrs.push(`error-correction-color="${ZONE_COLORS.errorCorrection}"`);
  }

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
  if (state.zones) {
    optsLines.push(
      `  zoneColors: { function: "${ZONE_COLORS.function}", content: "${ZONE_COLORS.content}", filler: "${ZONE_COLORS.filler}", errorCorrection: "${ZONE_COLORS.errorCorrection}" },`,
    );
  }

  snippetNpm.textContent =
    `import { animateQr } from "animated-qr";\n\n` +
    `const canvas = document.querySelector("canvas");\n` +
    `const ctrl = animateQr(canvas, {\n${optsLines.join("\n")}\n});`;
}

// The button shows what the user chose, not `controller.playing`: that is
// also false while the canvas is off screen or the tab is hidden.
let userPaused = false;
function updatePlayButton(_ctrl: QrController): void {
  const off = selectPattern.value === "off";
  togglePlayBtn.disabled = off;
  togglePlayBtn.textContent = userPaused || off ? "Play" : "Pause";
  togglePlayBtn.setAttribute("aria-pressed", String(userPaused));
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
  zoneColors: zoneColorsFrom(initialState),
  warnings: false, // the demo shows the low-room hint itself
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
  if (userPaused) controller.pause();
  updatePlayButton(controller);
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
      zoneColors: zoneColorsFrom(state),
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
inputZones.addEventListener("change", applyOptions);

togglePlayBtn.addEventListener("click", () => {
  userPaused = !userPaused;
  if (userPaused) controller.pause();
  else controller.play();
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
