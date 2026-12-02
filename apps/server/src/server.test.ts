import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "./server.js";

describe("Collaboard server", () => {
  const servers: Array<ReturnType<typeof createServer>> = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const server = servers.pop();
      await server?.destroy();
    }
  });

  it("responds to GET /health with HTTP 200 and ok status", async () => {
    const server = createServer({ port: 0, quiet: true });
    servers.push(server);
    await server.listen();

    const response = await fetch(
      `http://127.0.0.1:${server.address.port}/health`
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });
});
