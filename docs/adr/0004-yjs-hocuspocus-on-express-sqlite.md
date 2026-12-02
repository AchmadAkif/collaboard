# Use Yjs with Hocuspocus mounted on Express and raw SQLite

For real-time collaboration and persistence, we use Yjs CRDTs synced over WebSockets via `@hocuspocus/server` mounted onto an Express HTTP server on Node.js (LTS) on a single port (WebSockets under `/ws`, HTTP routes via Express), persisting binary `Y.Doc` snapshots to a single `boards` table in SQLite via raw `better-sqlite3` prepared statements. Mounting Hocuspocus onto Express follows Hocuspocus's recommended integration pattern and gives clean HTTP routing, middleware, and `express.static` SPA serving without fighting raw `node:http` hooks.

## Considered Options

- **Standalone Hocuspocus (`onRequest` hook)**: We initially chose this to avoid an extra framework, and dropped it because Hocuspocus's docs recommend mounting onto a web framework for HTTP routes and static serving.
- **Hono / Fastify / NestJS**: Viable alternatives, but Express is familiar, ubiquitous, and ships with built-in static serving (`express.static`).
- **Plain WebSockets (last-write-wins)**: Less abstraction, but requires manual conflict handling and undo/redo coordination.
- **Drizzle ORM / PostgreSQL / Cloudflare Durable Objects**: Unnecessary operational or tooling complexity for a single-table side project; easy to migrate to Postgres later since **Board** state is stored as opaque Yjs binary blobs.

## Consequences

- Express handles HTTP routes (`GET /health`, `POST /api/boards`, and production `express.static` + SPA fallback), while Hocuspocus handles WebSocket upgrades under `/ws` via `handleConnection` (without calling Hocuspocus `.listen()`).
- Each **Board**'s persisted `Y.Doc` stores `meta` (`Y.Map` with `title`) and `elements` (`Y.Map<ExcalidrawElement>` keyed by element ID, ordered by Excalidraw's fractional `index`).
- Live **Participant** cursors, display names, and selections travel over ephemeral Yjs Awareness and are not written to SQLite.
- Deployment targets a single persistent server (local, VPS, Fly.io, Railway, or Render) rather than stateless serverless functions.
