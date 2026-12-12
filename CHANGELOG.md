# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-12

### Added
- **Link-based Boards**: Create a **Board** via `POST /api/boards` and collaborate immediately at `/b/<id>` without accounts or login, with one-click **Share** link copying.
- **Full-Viewport Whiteboard Canvas**: Excalidraw canvas supporting freeform **Strokes**, **Shapes**, bound **Connectors**, undo/redo, and independent per-**Participant** zoom/pan.
- **Real-Time Collaboration**: Live Yjs CRDT synchronization over WebSockets (`/ws`) powered by Hocuspocus, with deterministic `(version, versionNonce)` conflict resolution and fractional-index ordering.
- **Board Title & Connection Status**: Live-synced **Board** title reflected in the header and browser tab, plus a real-time connection status indicator (`connecting` / `connected` / `reconnecting`) with automatic offline edit merging on reconnect.
- **Participant Presence, Cursors & Selection Highlights**: Per-tab guest identities (`sessionStorage`) with inline display name editing, active **Participant** popover list, color-matched live cursors, and remote selection highlights via Yjs `Awareness`.
- **SQLite Persistence**: Debounced binary Yjs snapshots and **Board** titles persisted to SQLite (`better-sqlite3` in WAL mode) via `@hocuspocus/extension-database`, restoring full **Board** state across reloads and server restarts while keeping ephemeral `Awareness` unpersisted.
- **Graceful Shutdown Flushing**: `SIGINT`/`SIGTERM` handlers flush pending debounced **Board** writes, wait for active **Boards** to unload, terminate remaining WebSocket connections, and cleanly close SQLite so rapid edits right before shutdown are never lost.
- **Unknown Board Rejection**: Hocuspocus `onConnect` validates **Board** IDs against SQLite before loading any `Y.Doc`, rejecting unknown IDs without creating orphan rows and transitioning the browser cleanly to the not-found page.
- **Documentation & Tests**: Architecture Decision Records (`docs/adr/`), domain glossary (`GLOSSARY.md`), `README.md`, Vitest server & web suites, and Playwright E2E coverage.
