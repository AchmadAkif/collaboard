import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { DEFAULT_BOARD_TITLE } from "@collaboard/shared";
import { createServer } from "../server.js";

interface TestElement {
  id: string;
  type: "freedraw" | "rectangle" | "arrow";
  version: number;
  versionNonce: number;
  isDeleted: boolean;
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
}

function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 3_000
): Promise<void> {
  if (predicate()) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const interval = setInterval(() => {
      if (predicate()) {
        clearInterval(interval);
        resolve();
        return;
      }
      if (Date.now() - startedAt >= timeoutMs) {
        clearInterval(interval);
        reject(new Error(`Timed out after ${timeoutMs}ms waiting for condition`));
      }
    }, 20);
  });
}

describe("Board SQLite persistence", () => {
  const tempDirs: string[] = [];
  const servers: Array<ReturnType<typeof createServer>> = [];
  const providers: HocuspocusProvider[] = [];
  const docs: Y.Doc[] = [];

  afterEach(async () => {
    while (providers.length > 0) {
      providers.pop()?.destroy();
    }
    while (docs.length > 0) {
      docs.pop()?.destroy();
    }
    while (servers.length > 0) {
      await servers.pop()?.destroy();
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function createTempDbPath(): string {
    const dir = mkdtempSync(join(tmpdir(), "collaboard-persist-"));
    tempDirs.push(dir);
    return join(dir, "collaboard.sqlite");
  }

  async function startServerWithDb(
    dbPath: string,
    debounce = 50,
    maxDebounce = 200
  ) {
    const server = createServer({
      port: 0,
      quiet: true,
      dbPath,
      debounce,
      maxDebounce,
    });
    servers.push(server);
    await server.listen();
    return server;
  }

  function connectClient(port: number, boardId: string) {
    const doc = new Y.Doc();
    docs.push(doc);

    return new Promise<{
      doc: Y.Doc;
      provider: HocuspocusProvider;
      elements: Y.Map<TestElement>;
      meta: Y.Map<string>;
    }>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`Timed out waiting for sync on board ${boardId}`));
      }, 5_000);

      const provider = new HocuspocusProvider({
        url: `ws://127.0.0.1:${port}/ws`,
        name: boardId,
        document: doc,
        onSynced: () => {
          clearTimeout(timeout);
          resolve({
            doc,
            provider,
            elements: doc.getMap<TestElement>("elements"),
            meta: doc.getMap<string>("meta"),
          });
        },
      });
      providers.push(provider);
    });
  }

  it("restores Strokes, Shapes, Connectors, and Board title across a server restart without persisting Awareness", async () => {
    const dbPath = createTempDbPath();
    const server1 = await startServerWithDb(dbPath);

    // Create a Board via the HTTP API
    const createRes = await fetch(
      `http://127.0.0.1:${server1.address.port}/api/boards`,
      { method: "POST" }
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      id: string;
      updatedAt: string;
    };

    const clientA = await connectClient(server1.address.port, created.id);

    const stroke: TestElement = {
      id: "stroke-1",
      type: "freedraw",
      version: 1,
      versionNonce: 101,
      isDeleted: false,
    };
    const shape: TestElement = {
      id: "shape-1",
      type: "rectangle",
      version: 1,
      versionNonce: 102,
      isDeleted: false,
    };
    const connector: TestElement = {
      id: "connector-1",
      type: "arrow",
      version: 1,
      versionNonce: 103,
      isDeleted: false,
      startBinding: { elementId: shape.id },
      endBinding: null,
    };

    // Set ephemeral Awareness presence that must NOT be persisted
    clientA.provider.setAwarenessField("participant", {
      id: String(clientA.doc.clientID),
      name: "Ghost Otter",
      color: "#2563EB",
    });
    clientA.provider.setAwarenessField("pointer", {
      x: 150,
      y: 250,
      tool: "pointer",
    });
    clientA.provider.setAwarenessField("selectedElementIds", {
      [shape.id]: true,
    });

    // Write Strokes, Shapes, Connectors, and Board title into Y.Doc
    clientA.doc.transact(() => {
      clientA.elements.set(stroke.id, stroke);
      clientA.elements.set(shape.id, shape);
      clientA.elements.set(connector.id, connector);
      clientA.meta.set("title", "Architecture Review");
    });

    // Wait for debounced store to flush to SQLite
    const selectRow = server1.db.prepare<
      [string],
      { title: string | null; state: Buffer | null; updated_at: string }
    >("SELECT title, state, updated_at FROM boards WHERE id = ?");

    await waitForCondition(() => {
      const row = selectRow.get(created.id);
      return Boolean(
        row &&
          row.state &&
          row.state.byteLength > 0 &&
          row.title === "Architecture Review"
      );
    });

    const persistedRow = selectRow.get(created.id);
    expect(persistedRow?.title).toBe("Architecture Review");
    expect(persistedRow?.state).toBeInstanceOf(Buffer);
    expect(persistedRow?.updated_at).not.toBe(created.updatedAt);

    // Tear down client A and server 1 completely
    clientA.provider.destroy();
    clientA.doc.destroy();
    await server1.destroy();
    servers.pop();

    // Start a brand-new server instance against the exact same SQLite file
    const server2 = await startServerWithDb(dbPath);
    const clientB = await connectClient(server2.address.port, created.id);

    expect(clientB.elements.get(stroke.id)).toEqual(stroke);
    expect(clientB.elements.get(shape.id)).toEqual(shape);
    expect(clientB.elements.get(connector.id)).toEqual(connector);
    expect(clientB.meta.get("title")).toBe("Architecture Review");

    // Ephemeral Awareness from client A must not be restored
    const awarenessStates = Array.from(
      clientB.provider.awareness?.getStates().entries() ?? []
    );
    const hasGhostParticipant = awarenessStates.some(
      ([clientId, state]) =>
        clientId !== clientB.doc.clientID &&
        typeof state === "object" &&
        state !== null &&
        "participant" in state
    );
    expect(hasGhostParticipant).toBe(false);
  });

  it("preserves the existing Board title in SQLite when only elements are edited", async () => {
    const dbPath = createTempDbPath();
    const server = await startServerWithDb(dbPath);

    const createRes = await fetch(
      `http://127.0.0.1:${server.address.port}/api/boards`,
      { method: "POST" }
    );
    const created = (await createRes.json()) as { id: string };

    const client = await connectClient(server.address.port, created.id);
    client.elements.set("shape-only", {
      id: "shape-only",
      type: "rectangle",
      version: 1,
      versionNonce: 501,
      isDeleted: false,
    });

    const selectRow = server.db.prepare<
      [string],
      { title: string | null; state: Buffer | null }
    >("SELECT title, state FROM boards WHERE id = ?");

    await waitForCondition(() => {
      const row = selectRow.get(created.id);
      return Boolean(row?.state && row.state.byteLength > 0);
    });

    expect(selectRow.get(created.id)?.title).toBe(DEFAULT_BOARD_TITLE);
  });

  it("flushes dirty Boards within the debounce window on graceful shutdown and closes SQLite", async () => {
    const dbPath = createTempDbPath();
    // Use a 60s debounce so normal debounced writes cannot fire during this test
    const server1 = await startServerWithDb(dbPath, 60_000, 60_000);

    const createRes = await fetch(
      `http://127.0.0.1:${server1.address.port}/api/boards`,
      { method: "POST" }
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string };

    const clientA = await connectClient(server1.address.port, created.id);

    const shape: TestElement = {
      id: "rapid-shape-1",
      type: "rectangle",
      version: 1,
      versionNonce: 901,
      isDeleted: false,
    };
    const stroke: TestElement = {
      id: "rapid-stroke-1",
      type: "freedraw",
      version: 1,
      versionNonce: 902,
      isDeleted: false,
    };

    // Rapid edits made right before shutdown
    clientA.doc.transact(() => {
      clientA.elements.set(shape.id, shape);
      clientA.elements.set(stroke.id, stroke);
      clientA.meta.set("title", "Saved On Shutdown");
    });

    // Wait until the server's in-memory Y.Doc receives the updates
    await waitForCondition(() => {
      const serverDoc = server1.hocuspocus.documents.get(created.id);
      return (
        serverDoc?.getMap("meta").get("title") === "Saved On Shutdown" &&
        serverDoc?.getMap("elements").has(stroke.id) === true
      );
    });

    // Confirm SQLite has NOT been written yet (still inside the 60s debounce window)
    const rowBeforeShutdown = server1.db
      .prepare<[string], { state: Buffer | null }>(
        "SELECT state FROM boards WHERE id = ?"
      )
      .get(created.id);
    expect(rowBeforeShutdown?.state).toBeNull();

    // Trigger graceful shutdown immediately while clientA is still connected
    await server1.destroy();
    servers.pop();

    // SQLite handle must be closed, and calling destroy() again must be safe
    expect(server1.db.open).toBe(false);
    await expect(server1.destroy()).resolves.toBeUndefined();

    clientA.provider.destroy();
    clientA.doc.destroy();

    // Restart against the exact same SQLite file and verify rapid edits survived
    const server2 = await startServerWithDb(dbPath);
    const clientB = await connectClient(server2.address.port, created.id);

    expect(clientB.elements.get(shape.id)).toEqual(shape);
    expect(clientB.elements.get(stroke.id)).toEqual(stroke);
    expect(clientB.meta.get("title")).toBe("Saved On Shutdown");
  });
});
