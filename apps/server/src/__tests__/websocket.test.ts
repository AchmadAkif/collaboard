import { afterEach, describe, expect, it } from "vitest";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { BOARD_NOT_FOUND_REASON } from "@collaboard/shared";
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
    }, 15);
  });
}

describe("Collaboard WebSocket sync (/ws)", () => {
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
  });

  async function startTestServer() {
    const server = createServer({ port: 0, quiet: true, dbPath: ":memory:" });
    servers.push(server);
    await server.listen();
    return server;
  }

  async function createBoard(port: number): Promise<string> {
    const res = await fetch(`http://127.0.0.1:${port}/api/boards`, {
      method: "POST",
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { id: string };
    return body.id;
  }

  function connectClient(port: number, boardId: string) {
    const doc = new Y.Doc();
    docs.push(doc);

    return new Promise<{
      doc: Y.Doc;
      provider: HocuspocusProvider;
      elements: Y.Map<TestElement>;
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
          });
        },
      });
      providers.push(provider);
    });
  }

  it("syncs Strokes, Shapes, and bound Connectors live between Participants on the same Board", async () => {
    const server = await startTestServer();
    const boardId = await createBoard(server.address.port);
    const clientA = await connectClient(server.address.port, boardId);
    const clientB = await connectClient(server.address.port, boardId);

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

    clientA.doc.transact(() => {
      clientA.elements.set(stroke.id, stroke);
      clientA.elements.set(shape.id, shape);
      clientA.elements.set(connector.id, connector);
    });

    await waitForCondition(() => clientB.elements.size === 3);

    expect(clientB.elements.get(stroke.id)).toEqual(stroke);
    expect(clientB.elements.get(shape.id)).toEqual(shape);
    expect(clientB.elements.get(connector.id)).toEqual(connector);
  });

  it("syncs element deletions live across Participants on the same Board", async () => {
    const server = await startTestServer();
    const boardId = await createBoard(server.address.port);
    const clientA = await connectClient(server.address.port, boardId);
    const clientB = await connectClient(server.address.port, boardId);

    const shape: TestElement = {
      id: "shape-del",
      type: "rectangle",
      version: 1,
      versionNonce: 201,
      isDeleted: false,
    };

    clientA.elements.set(shape.id, shape);
    await waitForCondition(() => clientB.elements.get(shape.id)?.version === 1);

    const deletedShape: TestElement = {
      ...shape,
      version: 2,
      versionNonce: 202,
      isDeleted: true,
    };
    clientA.elements.set(shape.id, deletedShape);

    await waitForCondition(
      () => clientB.elements.get(shape.id)?.isDeleted === true
    );
    expect(clientB.elements.get(shape.id)).toEqual(deletedShape);
  });

  it("isolates edits between different Board IDs", async () => {
    const server = await startTestServer();
    const boardAlphaId = await createBoard(server.address.port);
    const boardBetaId = await createBoard(server.address.port);
    const boardA = await connectClient(server.address.port, boardAlphaId);
    const boardB = await connectClient(server.address.port, boardBetaId);

    const shapeA: TestElement = {
      id: "only-on-alpha",
      type: "rectangle",
      version: 1,
      versionNonce: 301,
      isDeleted: false,
    };
    const shapeB: TestElement = {
      id: "only-on-beta",
      type: "freedraw",
      version: 1,
      versionNonce: 302,
      isDeleted: false,
    };

    boardA.elements.set(shapeA.id, shapeA);
    boardB.elements.set(shapeB.id, shapeB);

    // Give any erroneous cross-board broadcast time to arrive
    await new Promise(resolve => setTimeout(resolve, 150));

    expect(boardA.elements.get(shapeA.id)).toEqual(shapeA);
    expect(boardA.elements.has(shapeB.id)).toBe(false);
    expect(boardB.elements.get(shapeB.id)).toEqual(shapeB);
    expect(boardB.elements.has(shapeA.id)).toBe(false);
  });

  it("delivers existing Board elements to a late-joining Participant", async () => {
    const server = await startTestServer();
    const boardId = await createBoard(server.address.port);
    const clientA = await connectClient(server.address.port, boardId);

    const shape: TestElement = {
      id: "existing-shape",
      type: "rectangle",
      version: 1,
      versionNonce: 401,
      isDeleted: false,
    };
    clientA.elements.set(shape.id, shape);

    // Wait briefly so the server processes the update before client B connects
    await new Promise(resolve => setTimeout(resolve, 100));

    const clientB = await connectClient(server.address.port, boardId);

    expect(clientB.elements.get(shape.id)).toEqual(shape);
  });

  it("rejects unknown Board IDs without creating orphan SQLite rows", async () => {
    const server = await startTestServer();
    const doc = new Y.Doc();
    docs.push(doc);

    let synced = false;
    const rejectionReason = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Timed out waiting for authentication failure"));
      }, 5_000);

      const provider = new HocuspocusProvider({
        url: `ws://127.0.0.1:${server.address.port}/ws`,
        name: "unknown-board-id",
        document: doc,
        onSynced: () => {
          synced = true;
        },
        onAuthenticationFailed: ({ reason }) => {
          clearTimeout(timeout);
          provider.disconnect();
          resolve(reason);
        },
      });
      providers.push(provider);
    });

    expect(rejectionReason).toBe(BOARD_NOT_FOUND_REASON);
    expect(synced).toBe(false);
    expect(server.hocuspocus.getDocumentsCount()).toBe(0);

    const rowCount = server.db
      .prepare<[], { count: number }>("SELECT COUNT(*) AS count FROM boards")
      .get();
    expect(rowCount?.count).toBe(0);
  });
});
