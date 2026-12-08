# Creator's Board — Hybrid Drawing Studio

A full-stack, local-first drawing studio monorepo.

## Stack

React 19 + Vite + TypeScript, shared graphics core, Fastify + SQLite API, pnpm workspaces, GitHub Actions, and a Tauri v2 desktop shell planned as a later phase.

## Run in GitHub Codespaces

\`\`\`bash
corepack enable
pnpm install
pnpm dev
\`\`\`

Open forwarded port 5173 for the studio. The API listens on port 8787. Use \`pnpm dev:web\` and \`pnpm dev:api\` in separate terminals when preferred.

## Commands

- \`pnpm test\` — core brush-library tests
- \`pnpm typecheck\` — TypeScript checks for all workspaces
- \`pnpm build\` — production web and API builds
- \`pnpm dev\` — run the web studio and API together

## Phase 1 foundation

- Unified raster, vector, 3D scene, reference, and group layer contracts
- Deterministic 105-brush library across 10 categories
- Worker-based brush generation with a fallback for browsers that cannot start the worker
- WebGL2 pressure-aware raster brush engine with separate shape/grain sampler bindings
- Canvas resize preservation and PNG export/import for project snapshots
- React brush workbench with brush, size, opacity, and color controls
- Fastify + SQLite project API with save, update, list, load, and delete endpoints
- GitHub Actions tests, typecheck, and production build workflow

Use **Save project** to save the current PNG canvas and brush settings to the local SQLite-backed API. **Load latest** restores the most recently updated saved project. The API database is stored under \`apps/api/data/\` by default and is excluded from Git.

Vector Boolean operations, auto-trace, 3D UV painting, third-party brush importers, authentication/cloud sync, and production Tauri packaging remain later phases. A 120 FPS target is not a guarantee across devices.
