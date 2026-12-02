import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import type { Database as SqliteDatabase } from "better-sqlite3";

export const DEFAULT_DB_PATH = resolve(
  import.meta.dirname,
  "../data/collaboard.sqlite"
);

export function createDb(dbPath: string = DEFAULT_DB_PATH): SqliteDatabase {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");

  db.exec(`
        CREATE TABLE IF NOT EXISTS boards (
          id TEXT PRIMARY KEY,
          title TEXT,
          state BLOB,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

  return db;
}
