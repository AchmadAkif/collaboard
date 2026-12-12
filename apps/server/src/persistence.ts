import { Database } from "@hocuspocus/extension-database";
import { DEFAULT_BOARD_TITLE } from "@collaboard/shared";
import type { Database as SqliteDatabase } from "better-sqlite3";
import type * as Y from "yjs";

function extractBoardTitle(document: Y.Doc): string | null {
  const raw = document.getMap("meta").get("title");

  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function createBoardDatabaseExtension(db: SqliteDatabase): Database {
  const selectBoardState = db.prepare<[string], { state: Buffer | null }>(
    "SELECT state FROM boards WHERE id = ?"
  );

  const upsertBoard = db.prepare<
    [string, string, Buffer, string, string, string | null]
  >(`INSERT INTO boards (id, title, state, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = COALESCE(?, boards.title),
      state = excluded.state,
      updated_at = excluded.updated_at`);

  return new Database({
    async fetch({ documentName }) {
      const row = selectBoardState.get(documentName);

      if (!row?.state || row.state.byteLength === 0) {
        return null;
      }

      return new Uint8Array(row.state);
    },

    async store({ documentName, state, document }) {
      const titleFromDoc = extractBoardTitle(document);
      const now = new Date().toISOString();

      upsertBoard.run(
        documentName,
        titleFromDoc ?? DEFAULT_BOARD_TITLE,
        state,
        now,
        now,
        titleFromDoc
      );
    },
  });
}
