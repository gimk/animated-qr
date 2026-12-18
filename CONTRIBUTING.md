# Contributing

Contributions are welcome. Keep pull requests small and focused on one change.

## Setup

Install dependencies with Node.js 22:

```bash
npm install
```

## Scripts

- `npm run dev` — start the demo dev server.
- `npm run lint` — run the linter.
- `npm run typecheck` — typecheck the library, tests, and demo.
- `npm test` — run the test suite.
- `npm run build` — compile `src/` to `dist/`.
- `npm run build:demo` — build the demo to `demo-dist/`.

## Guidelines

- Keep zero runtime dependencies.
- Tests must decode every rendered frame with `jsqr` to confirm that frames stay valid and scannable.
- Keep relative imports inside `src/` using the `.js` extension so `dist/` works directly from a CDN.
- By contributing, you agree that your changes are licensed under the MIT License.
