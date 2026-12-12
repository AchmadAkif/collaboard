# Collaboard

A real-time collaborative whiteboard where **Participants** draw **Strokes**, arrange **Shapes**, and bind **Connectors** together via shareable **Board** links—no accounts or login required.

<img width="1908" height="870" alt="localhost_5173_b_lziSkerzqW_IsdqBpU59P" src="https://github.com/user-attachments/assets/6f927f8e-200a-4d34-9072-9b3028066e11" />

## Monorepo Layout

```text
apps/
  web/       React + Vite + Tailwind + Excalidraw frontend
  server/    Express + Hocuspocus + Yjs + better-sqlite3 backend
packages/
  shared/    Shared constants and API types (@collaboard/shared)
e2e/         Playwright end-to-end test suite
docs/        ADRs and project documentation
```

## Getting Started

### Prerequisites

- Node.js 20+
- pnpm 10+

### Install & Run Locally

```bash
pnpm install
pnpm --filter @collaboard/shared build
pnpm dev
```

- Frontend (Vite dev server): `http://localhost:5173` (proxies `/api`, `/health`, and `/ws` to the backend)
- Backend (Express + Hocuspocus): `http://localhost:1234`

### Production Build & Start

```bash
pnpm build
NODE_ENV=production pnpm --filter @collaboard/server start
```

In production mode (`NODE_ENV=production`), the Express server serves the built frontend from `apps/web/dist` alongside `/api/*`, `/health`, and `/ws`.

### Environment Variables

| Variable        | Default                                      | Description               |
| --------------- | -------------------------------------------- | ------------------------- |
| `PORT`          | `1234`                                       | HTTP/WebSocket port       |
| `HOST`          | `0.0.0.0`                                    | Network interface to bind |
| `DATABASE_PATH` | `./data/collaboard.sqlite`                   | SQLite database file path |
| `STATIC_DIR`    | `apps/web/dist` (when `NODE_ENV=production`) | Built frontend directory  |

## Testing & Quality Checks

```bash
pnpm typecheck   # TypeScript checks across shared, server, and web
pnpm test        # Vitest unit & integration suites (server + web)
pnpm test:e2e    # Playwright end-to-end suite (Chromium)
pnpm build       # Full production build across all workspaces
```
