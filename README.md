# animated-qr

Standards-valid, scannable animated QR codes drawn in the unused padding codewords, with zero runtime dependencies.

Live demo: https://www.pantoine.com/animated-qr/

## The idea

A QR code holds more data than a short text needs. The standard fills the rest with padding bytes, and scanners ignore them. This library draws an animation in that padding (orange below), and calculates the error correction (purple) again for each frame. So every frame is a complete, valid QR code, and any frame that a camera captures decodes to the same text.

![A version 5 QR code with each zone in a colour: fixed patterns in grey, your data in blue, the animated filler in orange, error correction in purple](docs/qr-anatomy.svg)

| Zone | What it is | In the animation |
| --- | --- | --- |
| Fixed patterns | Finder squares, timing lines, alignment pattern, format information | Never change |
| Your data | The mode, the length and the bytes of your text | Never change |
| Filler | The unused padding bytes (and a few remainder bits) | Your pattern draws here |
| Error correction | Reed–Solomon bytes, calculated from all the data bytes | Calculated again each frame, so they look like noise |

Short text leaves more filler: at version 5 with a short URL, about 38.5% of the code is filler. See [More room to animate](#more-room-to-animate).

It is a TypeScript library with zero runtime dependencies: a pixel renderer for canvas, a DOM-free RGBA output for Node, and an `<animated-qr>` web component that works from a CDN with no build step.

## How it works

Each module in the matrix belongs to one of five classes (`ModuleClass`):

- `0` (`Function`): finder, timing, alignment, format, and version patterns.
- `1` (`Content`): message mode, length, payload bytes, and terminator.
- `2` (`Filler`): unused padding codewords.
- `3` (`ErrorCorrection`): Reed–Solomon error correction codewords.
- `4` (`Remainder`): trailing remainder bits defined by the QR version.

On each frame, the library asks the active pattern what colour each filler module should be, undoes the QR mask to recover the matching padding bytes, and recomputes the Reed–Solomon error correction codewords. Only the filler, error-correction and remainder modules change between frames. The function patterns, the format information and the message modules never change.

## Install

```bash
npm install animated-qr
```

## Quick start

### npm + `animateQr`

```ts
import { animateQr } from "animated-qr";

const canvas = document.querySelector("canvas")!;
const controller = animateQr(canvas, {
  text: "https://example.com",
  pattern: "wave",
});
```

### CDN web component (no build step)

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/animated-qr@0.1/dist/element.js"></script>
<animated-qr text="https://example.com" pattern="wave"></animated-qr>
```

You can also load it from unpkg with the same path: `https://unpkg.com/animated-qr@0.1/dist/element.js`.

To import the library functions directly from a CDN:

```html
<script type="module">
  import { animateQr } from "https://cdn.jsdelivr.net/npm/animated-qr@0.1/dist/index.js";
  animateQr(document.querySelector("canvas"), { text: "https://example.com" });
</script>
```

### Low-level API

Use `build`, `frameAt`, and `renderPixels` (or `toRgba` in Node or WebGL) when you manage the loop or drawing surface yourself.

```ts
import { build, createPattern, frameAt, renderPixels, toRgba } from "animated-qr";

const layout = build({ text: "https://example.com", minVersion: 5 });
const pattern = createPattern("wave");
const modules = frameAt(layout, pattern, 0.5);

// In a browser:
renderPixels(ctx, layout, modules, { moduleSize: 8 });

// In Node (no DOM required):
const { width, height, data } = toRgba(layout, modules, { moduleSize: 4 });
```

## More room to animate

The pattern can draw only in the filler. `getStats(layout)` tells you how much of the code that is:

```ts
import { build, getStats } from "animated-qr";

const stats = getStats(build({ text: "https://example.com", minVersion: 5 }));
stats.animatedShare; // 0.385: 38.5% of the modules can animate
```

`animateQr` writes a warning in the console when less than 10% of the code can animate. Set `warnings: false` to hide it.

To get more room, change these, in order of effect:

1. **Use a shorter text.** This has the largest effect. Use a short URL, or remove the parts that are not necessary.
2. **Use a lower error-correction level.** `ecl: "L"` gives more room than `"M"`, but the code can repair less damage. This is fine on a screen and less good for print.
3. **Use a higher version.** A higher `minVersion` gives more room, but the code has more modules. At the same size, each module is smaller, so the code is harder to scan from far away.

Share of the code that can animate, at level M:

| Text | Version 3 | Version 5 | Version 7 | Version 10 |
| --- | --- | --- | --- | --- |
| `https://example.com` (19 characters) | 23% | 38% | 41% | 48% |
| A 35-character URL | 7% | 29% | 34% | 44% |
| A 62-character URL with a query | — | 13% | 24% | 37% |

To compare versions for your text:

```ts
for (const v of [5, 6, 7, 8, 10]) {
  const s = getStats(build({ text, minVersion: v }));
  console.log(`version ${s.version}: ${s.size}×${s.size} modules, ${Math.round(s.animatedShare * 100)}% can animate`);
}
```

## API reference

### `animateQr(canvas, options)`

Draws into `canvas` using `requestAnimationFrame` and returns a `QrController`. The loop pauses automatically when the canvas is off screen (`IntersectionObserver`) or the tab is hidden (`visibilitychange`), and resumes when visible unless you called `pause()`.

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `text` | `string` | required | Content encoded in the QR code. |
| `pattern` | `PatternInput` | `"wave"` | Built-in name, `"off"`, `null`, `PatternFn`, or `Pattern`. |
| `patternOptions` | `PatternOptions` | `{}` | Options passed to `createPattern` / `resolvePattern`. |
| `ecl` | `"L" \| "M" \| "Q" \| "H"` | `"M"` | Error correction level. |
| `version` | `number \| "auto"` | `"auto"` | Fixed QR version (1–40) or automatic. |
| `minVersion` | `number` | `5` | Minimum QR version when `version` is `"auto"`. |
| `mask` | `number \| "auto"` | `"auto"` | Fixed mask (0–7) or automatic. |
| `size` | `number` | `256` | Target CSS side length in pixels. |
| `fps` | `number` | `12` | Maximum frames drawn per second. |
| `speed` | `number` | `1` | Time multiplier applied to `t`. |
| `reducedMotion` | `"respect" \| "ignore"` | `"respect"` | When `"respect"` and `prefers-reduced-motion` matches, draws one static frame (`t = 0`) and does not loop. |
| `dark` | `string` | `"#111214"` | Dark module colour (any CSS colour). |
| `light` | `string` | `"#ffffff"` | Light module and quiet-zone colour, or `"transparent"`. |
| `invert` | `boolean` | `false` | Swap dark and light colours. |
| `quietZone` | `number` | `4` | Quiet zone width in modules. |
| `zoneColors` | `ZoneColors` | `undefined` | Dark colour per zone; zones you leave out use `dark`. |
| `onFrame` | `(modules: Uint8Array, layout: Layout, t: number) => void` | `undefined` | Called after each drawn frame. |
| `warnings` | `boolean` | `true` | Write a console warning when less than 10% of the code can animate. |

### `QrController`

| Member | Description |
| --- | --- |
| `readonly layout: Layout` | Current QR layout. |
| `readonly playing: boolean` | `true` while the animation loop is running. |
| `play(): void` | Start or resume the animation loop. |
| `pause(): void` | Pause the animation loop. |
| `stop(): void` | Pause and disconnect all observers and listeners. The controller cannot be reused after `stop()`. |
| `setText(text: string): void` | Rebuild the layout for `text` and redraw. |
| `setPattern(p: PatternInput, opts?: PatternOptions): void` | Change the active pattern and optional pattern options. |
| `setOptions(o: Partial<AnimateOptions>): void` | Update any subset of options. Rebuilds when `text`, `ecl`, `version`, `minVersion`, or `mask` change; resizes when `size` or `quietZone` change. |
| `renderAt(t: number): void` | Draw one frame at time `t` (seconds) without changing play state. |

### `<animated-qr>` web component

Import `animated-qr/element` (or load `dist/element.js` from a CDN) to register `<animated-qr>`. Importing `animated-qr` also exports `AnimatedQrElement` without registering it.

All attributes except `text` are optional and react to live changes.

| Attribute | Values / Type | Default | Description |
| --- | --- | --- | --- |
| `text` | `string` | required | Content encoded in the QR code. |
| `pattern` | `PatternName \| "off"` | `"wave"` | Active pattern name, or `"off"` for static padding. |
| `ecl` | `"L" \| "M" \| "Q" \| "H"` | `"M"` | Error correction level. |
| `version` | `number \| "auto"` | `"auto"` | Fixed QR version (1–40) or automatic. |
| `min-version` | `number` | `5` | Minimum QR version. |
| `mask` | `number \| "auto"` | `"auto"` | Fixed mask (0–7) or automatic. |
| `size` | `number` | `256` | Target CSS side length in pixels. |
| `fps` | `number` | `12` | Maximum frames per second. |
| `speed` | `number` | `1` | Time multiplier. |
| `scale` | `number` | `1` | Pattern scale multiplier. |
| `dark` | CSS colour | `"#111214"` | Dark module colour. |
| `light` | CSS colour or `"transparent"` | `"#ffffff"` | Light module and quiet-zone colour. |
| `invert` | boolean attribute | `false` | Swap dark and light colours. |
| `quiet-zone` | `number` | `4` | Quiet zone width in modules. |
| `function-color` | CSS colour | `dark` | Dark colour of the function patterns (finder, timing, alignment, format, version). |
| `content-color` | CSS colour | `dark` | Dark colour of the content modules (mode, length, text bytes, terminator). |
| `filler-color` | CSS colour | `dark` | Dark colour of the filler and remainder modules. |
| `error-correction-color` | CSS colour | `dark` | Dark colour of the Reed–Solomon error-correction modules. |
| `paused` | boolean attribute | `false` | Pause the animation when present. |
| `label` | `string` | `"QR code: " + text` | `aria-label` on the internal `<canvas role="img">`. |

Properties and methods: `el.controller` (`QrController | null`), `el.layout` (`Layout | null`), `el.play()`, `el.pause()`, and `el.pattern` (setter accepting any `PatternInput`, including custom functions).

Events: when the text does not fit in a QR code, the element draws nothing and sends an `error` event. `event.detail` holds the `Error`. When you change to a valid text, the element draws again.

```js
document.querySelector("animated-qr").addEventListener("error", (e) => console.warn(e.detail.message));
```

### Patterns

`PATTERN_NAMES` contains `["wave", "ripple", "spiral", "blobs", "off"]`.

- `wave`: moving sine wave stripes.
- `ripple`: expanding concentric rings.
- `spiral`: rotating spiral arms.
- `blobs`: soft round shapes that move over the code, join and separate.
- `off` (or `null`): static QR spec padding (`0xEC` / `0x11`).

`PatternOptions`:

- `scale?: number` — feature size multiplier (default `1`).

Factory helpers on `patterns` (`wave`, `ripple`, `spiral`, `blobs`) create a fresh `Pattern` instance. All built-in patterns are stateless. Use `createPattern(name, opts)` or `resolvePattern(input, opts)` to build patterns from configuration, and `frameAt(layout, pattern, t)` to compute one frame.

### Custom patterns

A pattern is a function that the library calls for each filler module in each frame. It returns `true` for a dark module and `false` for a light module.

```ts
type PatternFn = (x: number, y: number, t: number, size: number) => boolean;
```

- `x`, `y`: the module position in the whole code, from `0` to `size - 1`. The centre is `size / 2`.
- `t`: the time in seconds, multiplied by `speed`.
- `size`: the number of modules on one side of the code.

The library calls the function only for the filler and remainder modules. The other modules ignore your pattern, so your picture shows only in the filler area. Each frame stays a valid QR code, whatever the function returns.

A function is enough for a pattern that depends only on `x`, `y` and `t`:

```ts
import { animateQr } from "animated-qr";

// A diamond that grows from the centre.
animateQr(canvas, {
  text: "https://example.com",
  pattern: (x, y, t, size) => {
    const c = size / 2;
    return Math.abs(x - c) + Math.abs(y - c) < (t * 8) % size;
  },
});
```

For a pattern with state, give an object with `at` and an optional `update(t, size)`. The library calls `update` once per frame, before it calls `at`. Use a factory function, so that each animation gets its own state:

```ts
import { animateQr, type Pattern } from "animated-qr";

// Drops that fall down each column.
function rain(): Pattern {
  let heads: number[] = [];
  let last = 0;
  return {
    name: "rain",
    update(t, size) {
      if (heads.length !== size) heads = Array.from({ length: size }, (_, x) => (x * 7) % size);
      const dt = Math.max(0, t - last);
      last = t;
      for (let x = 0; x < size; x++) heads[x] = (heads[x] + dt * 10) % size;
    },
    at: (x, y) => {
      const d = heads[x] - y;
      return d >= 0 && d < 4;
    },
  };
}

animateQr(canvas, { text: "https://example.com", pattern: rain() });
```

On the web component, set the `pattern` property (an attribute can hold only a built-in name):

```js
document.querySelector("animated-qr").pattern = (x, y, t) => (x + y + Math.floor(t * 4)) % 3 === 0;
```

With the low-level API, use `resolvePattern` to turn a function into a `Pattern`:

```ts
const modules = frameAt(layout, resolvePattern((x, y, t) => x % 4 === 0), 1.5);
```

Tips:

- Keep the function fast. It runs for each filler module, `fps` times a second.
- Use features of 2 modules or more. Very small details look like the error-correction modules, which change in each frame.
- The `scale` option does not apply to custom patterns. Put your own scale in the function.

### Colour each zone

`zoneColors` gives a dark colour to each zone. A zone you leave out uses `dark`.

```ts
animateQr(canvas, {
  text: "https://example.com",
  pattern: "blobs",
  zoneColors: { function: "#334155", content: "#1d4ed8", filler: "#c2410c", errorCorrection: "#6d28d9" },
});
```

```html
<animated-qr text="https://example.com" pattern="blobs" filler-color="#c2410c" error-correction-color="#6d28d9"></animated-qr>
```

A scanner sees only dark and light. Keep every zone colour much darker than `light`: deep blues, purples, greys and burnt orange work; yellow, light orange or light green do not.

With `invert`, the zone colours go to the light modules, and they must stay much lighter than `dark`. Dark zone colours on an inverted code are hard to scan, so do not combine them.

### Renderers

The pixel renderer accepts `ColorOptions`: `dark` (default `"#111214"`), `light` (default `"#ffffff"` or `"transparent"`), `invert` (default `false`), `quietZone` (default `4`), and `zoneColors` (default `undefined`) — a dark colour per zone, with the keys `function`, `content`, `filler` and `errorCorrection` (see [Colour each zone](#colour-each-zone)).

- `canvasSide(L, moduleSize, quietZone?)` — returns `(L.size + 2 * quietZone) * moduleSize` in device pixels.
- `renderPixels(ctx, L, modules, { moduleSize, ...colorOptions })` — draws square modules at `(0, 0)`.
- `toRgba(L, modules, opts?)` — pure DOM-free pixel rendering returning `{ width, height, data: Uint8ClampedArray }`. Here `dark` and `light` are `[r, g, b, a]` tuples in `0..255` (defaults `[17, 18, 20, 255]` and `[255, 255, 255, 255]`), and `zoneColors` takes the same four keys as `[r, g, b, a]` tuples.

### Core

- `build(opts)` — builds a `Layout` for `{ text, ecl?, version?, minVersion?, mask? }`.
- `frame(L, want)` — evaluates `want(x, y)` on filler modules, derives matching bytes, recomputes Reed–Solomon codewords, and returns `L.modules` (`1` = dark).
- `padFiller(L)` — writes standard `0xEC` / `0x11` padding into the filler, renders static modules, and returns `L.modules`.
- `setMask(L, m)` — switches mask pattern `m` (0–7) on `L`.
- `renderStatic(L)` — renders the current layout without updating filler bytes.
- `minVersion(bytes, ecl, minV?)` — computes the smallest QR version that fits `bytes` at `ecl`.
- `dataCodewords(ver, ecl)` — returns data codeword capacity for `ver` and `ecl`.
- `getStats(layout)` — returns `{ version, size, ecl, modules, animatedModules, animatedShare, usedBytes, freeBytes }`. `animatedShare` is the share (0 to 1) of modules that the pattern can draw.
- `ModuleClass` — `{ Function: 0, Content: 1, Filler: 2, ErrorCorrection: 3, Remainder: 4 }`.
- Key `Layout` fields: `text`, `version`, `ecl`, `size` (modules per side), `cls` (`Uint8Array` of `ModuleClass` values), `modules` (`Uint8Array` of `0` / `1`).

## Browser support

- Modern evergreen browsers with ES2020, Canvas 2D, Custom Elements v1, and `IntersectionObserver`.
- ESM only (`"type": "module"`).
- Node.js works for core, patterns, and `toRgba` without a DOM.

## Limitations

- Low contrast or light-on-dark (`invert`) colours can make scanning harder on older scanners.
- High frame rates on large QR versions increase CPU usage because Reed–Solomon error correction is recomputed each frame.
- Short text leaves more filler to animate (`minVersion` defaults to `5`). Long text fills the codewords and leaves little room for animation.
- Versions 1–4 have very little filler area.
- You choose only the filler (and remainder) modules. The error-correction modules follow from them, so they change every frame and look like noise. The pattern is visible only in the filler area.
- No GIF or video export yet.
- A scanner reads one frame at a time. Every frame is a valid QR code, so any frame it captures decodes to the same text.

## Development

```bash
npm install
npm test
npm run dev
npm run build
npm run build:demo
```

## License

MIT © 2026 gimk
