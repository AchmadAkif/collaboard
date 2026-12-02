# Use anonymous link-based Boards with server-generated IDs

In v1, **Boards** are accessed purely by shareable URL (`/b/<id>`) with no user accounts, login, or permissions. Clicking "New Board" on the home page (`/`) calls `POST /api/boards`, which generates a URL-safe ID on the server, creates the initial `boards` row in SQLite, and returns the ID for navigation.

## Considered Options

- **Authenticated accounts and workspaces**: Adds auth, sessions, and RBAC complexity out of scope for v1.
- **Client-generated IDs with lazy creation**: Eliminates `POST /api/boards`, but server-side ID generation keeps ID creation authoritative on the backend and prevents arbitrary URLs from silently creating database rows.
- **Recent boards list**: Dropped in v1 to keep the home page minimal and avoid extra metadata endpoints.

## Consequences

- Anyone with a **Board** link can join as a **Participant** with a generated (editable) guest display name.
- The backend exposes only `POST /api/boards` and `GET /health` via Hocuspocus's `onRequest` hook (plus static frontend serving in production).
