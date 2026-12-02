import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "./server.js";
import { createDb } from "./db.js";
import WebSocket from "ws";
import type { Database as SqliteDatabase } from "better-sqlite3";

describe("Collaboard server health", () => {
  const servers: Array<ReturnType<typeof createServer>> = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const server = servers.pop();
      await server?.destroy();
    }
  });

  it("should responds to GET /health with HTTP 200 and ok status", async () => {
    const server = createServer({ port: 0, quiet: true, dbPath: ":memory:" });
    servers.push(server);
    await server.listen();

    const response = await fetch(
      `http://127.0.0.1:${server.address.port}/health`
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });

  it("should returns HTTP 404 on unknown routes", async () => {
    const server = createServer({ port: 0, quiet: true, dbPath: ":memory:" });
    servers.push(server);
    await server.listen();

    const response = await fetch(
      `http://127.0.0.1:${server.address.port}/unknown`
    );

    expect(response.status).toBe(404);
  });

  it("should throws when reading address before listen()", () => {
    const server = createServer({
      port: 0,
      quiet: true,
      dbPath: ":memory:",
    });
    servers.push(server);

    expect(() => server.address).toThrow(
      "Server is not listening on a TCP port"
    );
  });

  it("rejects WebSocket connections on non-/ws paths", async () => {
    const server = createServer({ port: 0, quiet: true, dbPath: ":memory:" });
    servers.push(server);
    await server.listen();

    const connect = new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.address.port}/not-ws`);
      ws.once("open", () => {
        ws.close();
        resolve();
      });
      ws.once("error", reject);
    });

    await expect(connect).rejects.toThrow();
  });
});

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
