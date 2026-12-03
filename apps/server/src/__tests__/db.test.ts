import { afterEach, describe, expect, it } from "vitest";
import { createDb } from "../db.js";
import type { Database as SqliteDatabase } from "better-sqlite3";

describe("DB initialization on startup", () => {
  let db: SqliteDatabase | undefined;

  afterEach(() => {
    db?.close();
    db = undefined;
  });

  it("should creates the boards table on initialization", () => {
    db = createDb(":memory:");

    const row = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'boards'"
      )
      .get();

    expect(row).toEqual({ name: "boards" });
  });

  it("should allows inserting and reading a board row", () => {
    db = createDb(":memory:");
    const now = new Date().toISOString();

    db.prepare(
      "INSERT INTO boards (id, title, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
    ).run("board-1", "my board", null, now, now);

    const board = db.prepare("SELECT * FROM boards WHERE id =?").get("board-1");

    expect(board).toEqual({
      id: "board-1",
      title: "my board",
      state: null,
      created_at: now,
      updated_at: now,
    });
  });

  it("should rejects duplicate boards IDs", () => {
    db = createDb(":memory:");
    const now = new Date().toISOString();

    const insert = db.prepare(
      "INSERT INTO boards (id, title, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
    );
    insert.run("board-1", "tes", null, now, now);

    expect(() => insert.run("board-1", "tes", null, now, now)).toThrow(
      /UNIQUE constraint failed/
    );
  });

  it("should rejects missing created_at and/or updated_at column", () => {
    db = createDb(":memory:");
    const now = new Date().toISOString();

    const insert = db.prepare(
      "INSERT INTO boards (id, title, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
    );

    expect(() => insert.run("board-1", "my board", null, null, now)).toThrow(
      /NOT NULL constraint failed: boards\.created_at/
    );

    expect(() => insert.run("board-2", "my board", null, now, null)).toThrow(
      /NOT NULL constraint failed: boards\.updated_at/
    );
  });
});
