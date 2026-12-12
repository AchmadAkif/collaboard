import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "../server.js";
import WebSocket from "ws";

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
