import { afterEach, describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import type { CreateBoardResponse } from "@collaboard/shared";
import { createServer } from "../server.js";

describe("Production SPA serving", () => {
  const servers: Array<ReturnType<typeof createServer>> = [];
  const webDistDir = resolve(import.meta.dirname, "../../../web/dist");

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

    const expectedHtml = readFileSync(
      resolve(webDistDir, "index.html"),
      "utf8"
    );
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

    const expectedHtml = readFileSync(
      resolve(webDistDir, "index.html"),
      "utf8"
    );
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
