# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.3] - 2026-12-19

### Added

- `zoneColors` option (and the 4 element attributes `function-color`, `content-color`, `filler-color`, `error-correction-color`) to give each zone its own dark colour; demo checkbox "Colour each zone".

## [0.1.2] - 2026-12-19

### Added

- `blobs` pattern: soft round shapes that move over the code, join and separate.

### Removed

- The `life` pattern and the `random` pattern option. Cameras missed the `life` frames too often.

### Fixed

- The demo play button showed "Play" while the code animated; it is now disabled for the "off" pattern.

## [0.1.1] - 2026-12-18

### Added

- JSDoc with defaults for all public options and fields, so editors and AI agents see them in the type files.
- `@example` blocks on the main functions.
- `<animated-qr>` in `HTMLElementTagNameMap`, so `querySelector("animated-qr")` is typed.

## [0.1.0] - 2026-12-18

### Added

- Core QR encoder (`build`, `frame`, `padFiller`, `setMask`, `renderStatic`, `minVersion`, `dataCodewords`, `ModuleClass`) with per-frame filler byte derivation and Reed–Solomon recomputation.
- Built-in patterns: `wave`, `ripple`, `spiral`, `life`, and `off` (static spec padding), plus support for custom `PatternFn` functions and stateful `Pattern` objects.
- Renderers: `renderPixels`, `toRgba` (Node-compatible, no DOM), and `canvasSide`.
- Animation controller `animateQr` with `requestAnimationFrame` loop, FPS throttling, `IntersectionObserver` and `visibilitychange` pausing, and `prefers-reduced-motion` handling.
- `getStats(layout)` and `QrStats`: how much of a code can animate (filler and remainder modules, used and free codewords).
- Low-filler warning in `animateQr`: one console warning when less than 10% of the code can animate (`warnings: false` hides it).
- Web component `<animated-qr>` (side-effect import `animated-qr/element`) and unregistered `AnimatedQrElement` class export.
- Interactive demo page, GitHub Actions CI and Pages workflows, and documentation.
