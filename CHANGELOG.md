# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - Unreleased

### Added

- Core QR encoder (`build`, `frame`, `padFiller`, `setMask`, `renderStatic`, `minVersion`, `dataCodewords`, `ModuleClass`) with per-frame filler byte derivation and Reed–Solomon recomputation.
- Built-in patterns: `wave`, `ripple`, `spiral`, `life`, and `off` (static spec padding), plus support for custom `PatternFn` functions and stateful `Pattern` objects.
- Renderers: `renderPixels`, `toRgba` (Node-compatible, no DOM), and `canvasSide`.
- Animation controller `animateQr` with `requestAnimationFrame` loop, FPS throttling, `IntersectionObserver` and `visibilitychange` pausing, and `prefers-reduced-motion` handling.
- Web component `<animated-qr>` (side-effect import `animated-qr-code/element`) and unregistered `AnimatedQrElement` class export.
- Interactive demo page, GitHub Actions CI and Pages workflows, and documentation.
