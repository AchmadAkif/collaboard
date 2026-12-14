import { describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { WebSocketStatus } from "@hocuspocus/provider";
import { DEFAULT_BOARD_TITLE } from "@collaboard/shared";
import { createExcalidrawYjsAdapter } from "../excalidrawYjsAdapter.js";
import { deriveConnectionState } from "../deriveConnectionState.js";

function linkDocs(docA: Y.Doc, docB: Y.Doc): () => void {
  const REMOTE = Symbol("remote-sync");
  const forwardA = (update: Uint8Array, origin: unknown) => {
    if (origin !== REMOTE) {
      Y.applyUpdate(docB, update, REMOTE);
    }
  };
  const forwardB = (update: Uint8Array, origin: unknown) => {
    if (origin !== REMOTE) {
      Y.applyUpdate(docA, update, REMOTE);
    }
  };

  docA.on("update", forwardA);
  docB.on("update", forwardB);

  return () => {
    docA.off("update", forwardA);
    docB.off("update", forwardB);
  };
}

describe("deriveConnectionState", () => {
  it("distinguishes initial connecting from connected and post-connect reconnecting", () => {
    // Before first successful connection
    expect(deriveConnectionState(WebSocketStatus.Connecting, false)).toBe(
      "connecting"
    );
    expect(deriveConnectionState(WebSocketStatus.Disconnected, false)).toBe(
      "connecting"
    );

    // Connected
    expect(deriveConnectionState(WebSocketStatus.Connected, false)).toBe(
      "connected"
    );
    expect(deriveConnectionState(WebSocketStatus.Connected, true)).toBe(
      "connected"
    );

    // After having connected once, drops/retries show as reconnecting
    expect(deriveConnectionState(WebSocketStatus.Disconnected, true)).toBe(
      "reconnecting"
    );
    expect(deriveConnectionState(WebSocketStatus.Connecting, true)).toBe(
      "reconnecting"
    );
  });
});

describe("Board meta.title sync", () => {
  it("propagates title renames and default fallback live between two Participants", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    linkDocs(docA, docB);

    const metaA = docA.getMap<string>("meta");
    const metaB = docB.getMap<string>("meta");
    const onTitleChangeB = vi.fn();

    metaB.observe(() => {
      onTitleChangeB(metaB.get("title"));
    });

    metaA.set("title", "Architecture Review");
    expect(metaB.get("title")).toBe("Architecture Review");
    expect(onTitleChangeB).toHaveBeenLastCalledWith("Architecture Review");

    metaA.set("title", DEFAULT_BOARD_TITLE);
    expect(metaB.get("title")).toBe(DEFAULT_BOARD_TITLE);
    expect(onTitleChangeB).toHaveBeenLastCalledWith(DEFAULT_BOARD_TITLE);
  });

  it("re-syncs offline title and element edits after a brief disconnect", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const disconnect = linkDocs(docA, docB);

    const adapterA = createExcalidrawYjsAdapter({
      doc: docA,
      onRemoteChange: vi.fn(),
    });
    const adapterB = createExcalidrawYjsAdapter({
      doc: docB,
      onRemoteChange: vi.fn(),
    });

    // Initial synced state
    docA.getMap<string>("meta").set("title", "Initial Title");
    expect(docB.getMap<string>("meta").get("title")).toBe("Initial Title");

    // Simulate network drop
    disconnect();

    // Local edits made while disconnected
    docA.getMap<string>("meta").set("title", "Offline Rename");
    adapterA.pushLocalElements([
      { id: "shape-a", version: 1, versionNonce: 10, index: "a0" },
    ]);
    adapterB.pushLocalElements([
      { id: "shape-b", version: 1, versionNonce: 20, index: "a1" },
    ]);

    // Still isolated while offline
    expect(docB.getMap<string>("meta").get("title")).toBe("Initial Title");
    expect(adapterB.getElements().map(el => el.id)).toEqual(["shape-b"]);

    // Simulate reconnect state-vector exchange
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));
    Y.applyUpdate(docA, Y.encodeStateAsUpdate(docB));

    expect(docB.getMap<string>("meta").get("title")).toBe("Offline Rename");
    expect(docA.getMap<string>("meta").get("title")).toBe("Offline Rename");
    expect(adapterA.getElements().map(el => el.id)).toEqual([
      "shape-a",
      "shape-b",
    ]);
    expect(adapterB.getElements().map(el => el.id)).toEqual([
      "shape-a",
      "shape-b",
    ]);

    adapterA.destroy();
    adapterB.destroy();
  });
});
