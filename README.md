# Creator's Board — Hybrid Drawing Studio

A full-stack local-first drawing studio monorepo.

## Stack
React 19 + Vite + TypeScript, shared graphics core, Fastify + SQLite API, pnpm workspaces, GitHub Actions, and a Tauri v2 desktop shell planned as a subsequent phase.

## Run in Codespaces
```bash
corepack enable
pnpm install
pnpm dev
```
Open forwarded port 5173. API listens on 8787. Use `pnpm dev:web` and `pnpm dev:api` in separate terminals if preferred.

## Commands
- `pnpm typecheck` — TypeScript checks
- `pnpm build` — production builds
- `pnpm dev` — web and API servers

## Phase 1
Unified layer/command/brush contracts; deterministic 105-brush generator across 10 categories; Worker generation; WebGL2 pressure-aware raster engine with Catmull–Rom interpolation and streamline smoothing; React brush workbench; Fastify + SQLite project metadata API.

Vector/auto-trace, 3D UV painting, third-party brush importers, auth/cloud sync, and production Tauri packaging remain later phases. 120 FPS is a target, not a guarantee across devices.