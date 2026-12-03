import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "./server.js";
import { createDb } from "./db.js";
import WebSocket from "ws";
import type { Database as SqliteDatabase } from "better-sqlite3";
import type { CreateBoardResponse } from "@collaboard/shared";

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

describe("Collaboard routes", () => {
  const servers: Array<ReturnType<typeof createServer>> = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const server = servers.pop();
      await server?.destroy();
    }
  });

  it("POST /api/boards returns HTTP 201 with { id, title: 'Untitled Board', createdAt, updatedAt } and inserts a row in SQLite.", async () => {
    const server = createServer({ port: 0, quiet: true, dbPath: ":memory:" });
    servers.push(server);
    await server.listen();

    const response = await fetch(
      `http://127.0.0.1:${server.address.port}/api/boards`,
      { method: "POST" }
    );

    // Assert: HTTP response status and payload
    expect(response.status).toBe(201);
    const body = (await response.json()) as CreateBoardResponse;
    expect(body).toEqual({
      id: expect.any(String),
      title: "Untitled Board",
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(body.id.length).toBeGreaterThan(0);

    // Assert: row exists in SQLite (requires exposing `db` on CollaboardServer)
    const row = server.db
      .prepare("SELECT * FROM boards WHERE id = ?")
      .get(body.id);

    expect(row).toEqual({
      id: body.id,
      title: "Untitled Board",
      state: null,
      created_at: body.createdAt,
      updated_at: body.updatedAt,
    });
  });

  it("Consecutive POST /api/boards calls should produces unique url-safe IDs", async () => {
    const server = createServer({ port: 0, quiet: true, dbPath: ":memory:" });
    servers.push(server);
    await server.listen();

    const url = `http://127.0.0.1:${server.address.port}/api/boards`;

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => fetch(url, { method: "POST" }))
    );

    for (const res of responses) {
      expect(res.status).toBe(201);
    }

    const bodies = (await Promise.all(
      responses.map(res => res.json())
    )) as CreateBoardResponse[];

    // Assert: all IDs are unique
    const uniqueIds = new Set(bodies.map(b => b.id));
    expect(uniqueIds.size).toBe(5);

    // Assert: all rows were saved on SQLite
    const row = server.db
      .prepare("SELECT COUNT(*) as count FROM boards")
      .get() as { count: number };
    expect(row.count).toBe(5);
  });
});

describe("Production SPA serving", () => {
  const servers: Array<ReturnType<typeof createServer>> = [];
  const webDistDir = resolve(import.meta.dirname, "../../web/dist");

  afterEach(async () => {
    while (servers.length > 0) {
      const server = servers.pop();
      await server?.destroy();
    }
  });

  it("serves index.html on GET / with text/html content-type", async () => {
    const server = createServer({
      port: 0,
      quiet: true,
      dbPath: ":memory:",
      staticDir: webDistDir,
    });
    servers.push(server);
    await server.listen();

    const expectedHtml = readFileSync(resolve(webDistDir, "index.html"), "utf8");
    const response = await fetch(`http://127.0.0.1:${server.address.port}/`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    await expect(response.text()).resolves.toBe(expectedHtml);
  });

  it("serves built Vite JS and CSS assets with appropriate content-types", async () => {
    const server = createServer({
      port: 0,
      quiet: true,
      dbPath: ":memory:",
      staticDir: webDistDir,
    });
    servers.push(server);
    await server.listen();

    const assetFiles = readdirSync(resolve(webDistDir, "assets"));
    const jsAsset = assetFiles.find(file => file.endsWith(".js"));
    const cssAsset = assetFiles.find(file => file.endsWith(".css"));

    expect(jsAsset).toBeDefined();
    expect(cssAsset).toBeDefined();

    const jsResponse = await fetch(
      `http://127.0.0.1:${server.address.port}/assets/${jsAsset}`
    );
    expect(jsResponse.status).toBe(200);
    expect(jsResponse.headers.get("content-type")).toContain("javascript");

    const cssResponse = await fetch(
      `http://127.0.0.1:${server.address.port}/assets/${cssAsset}`
    );
    expect(cssResponse.status).toBe(200);
    expect(cssResponse.headers.get("content-type")).toContain("text/css");
  });

  it("falls back to index.html on unmatched non-API GET routes like /b/<id>", async () => {
    const server = createServer({
      port: 0,
      quiet: true,
      dbPath: ":memory:",
      staticDir: webDistDir,
    });
    servers.push(server);
    await server.listen();

    const expectedHtml = readFileSync(resolve(webDistDir, "index.html"), "utf8");
    const response = await fetch(
      `http://127.0.0.1:${server.address.port}/b/test-board-123`
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    await expect(response.text()).resolves.toBe(expectedHtml);
  });

  it("keeps GET /health and POST /api/boards working alongside static serving", async () => {
    const server = createServer({
      port: 0,
      quiet: true,
      dbPath: ":memory:",
      staticDir: webDistDir,
    });
    servers.push(server);
    await server.listen();

    const healthResponse = await fetch(
      `http://127.0.0.1:${server.address.port}/health`
    );
    expect(healthResponse.status).toBe(200);
    await expect(healthResponse.json()).resolves.toEqual({ status: "ok" });

    const createResponse = await fetch(
      `http://127.0.0.1:${server.address.port}/api/boards`,
      { method: "POST" }
    );
    expect(createResponse.status).toBe(201);
    const body = (await createResponse.json()) as CreateBoardResponse;
    expect(body.id.length).toBeGreaterThan(0);
  });

  it("returns HTTP 404 for unmatched /api/* routes instead of index.html", async () => {
    const server = createServer({
      port: 0,
      quiet: true,
      dbPath: ":memory:",
      staticDir: webDistDir,
    });
    servers.push(server);
    await server.listen();

    const response = await fetch(
      `http://127.0.0.1:${server.address.port}/api/unknown`
    );

    expect(response.status).toBe(404);
  });
});
