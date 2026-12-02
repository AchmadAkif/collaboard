# Use Yjs with standalone Hocuspocus and raw SQLite on a single server

For real-time collaboration and persistence, we use Yjs CRDTs synced over WebSockets via standalone `@hocuspocus/server` on Node.js (LTS), persisting binary `Y.Doc` snapshots to a single `boards` table in SQLite via raw `better-sqlite3` prepared statements. This avoids distributed conflict-resolution bugs while keeping the backend to one process, one server library, and zero ORM or external database overhead.

## Considered Options

- **Plain WebSockets (last-write-wins)**: Less abstraction, but requires manual conflict handling and undo/redo coordination.
- **Hono or NestJS alongside Hocuspocus**: Adds an extra framework and boilerplate when the server only needs WebSocket sync, `POST /api/boards`, `GET /health`, and static SPA serving (handled directly in Hocuspocus's `onRequest` hook).
- **Drizzle ORM / PostgreSQL / Cloudflare Durable Objects**: Unnecessary operational or tooling complexity for a single-table side project; easy to migrate to Postgres later since **Board** state is stored as opaque Yjs binary blobs.

## Consequences

- Each **Board**'s persisted `Y.Doc` stores `meta` (`Y.Map` with `title`) and `elements` (`Y.Map<ExcalidrawElement>` keyed by element ID, ordered by Excalidraw's fractional `index`).
- Live **Participant** cursors, display names, and selections travel over ephemeral Yjs Awareness and are not written to SQLite.
- Deployment targets a single persistent server (local, VPS, Fly.io, Railway, or Render) rather than stateless serverless functions.
