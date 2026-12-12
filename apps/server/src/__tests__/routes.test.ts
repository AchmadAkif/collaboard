import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "../server.js";
import type { CreateBoardResponse } from "@collaboard/shared";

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
