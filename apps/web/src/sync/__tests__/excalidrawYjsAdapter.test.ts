import { describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import {
  createExcalidrawYjsAdapter,
  shouldWriteElement,
  sortElements,
  type SyncableElement,
} from "../excalidrawYjsAdapter.js";

function makeElement(
  overrides: Partial<SyncableElement> & Pick<SyncableElement, "id">
): SyncableElement {
  return {
    version: 1,
    versionNonce: 100,
    index: "a0",
    isDeleted: false,
    ...overrides,
  };
}

function linkDocs(docA: Y.Doc, docB: Y.Doc): void {
  const REMOTE = Symbol("remote-sync");
  docA.on("update", (update, origin) => {
    if (origin !== REMOTE) {
      Y.applyUpdate(docB, update, REMOTE);
    }
  });
  docB.on("update", (update, origin) => {
    if (origin !== REMOTE) {
      Y.applyUpdate(docA, update, REMOTE);
    }
  });
}

describe("shouldWriteElement", () => {
  it("resolves new, newer, stale, unchanged, and tied versionNonce cases", () => {
    const existing = makeElement({
      id: "rect-1",
      version: 2,
      versionNonce: 500,
    });

    // Brand-new element
    expect(shouldWriteElement(undefined, existing)).toBe(true);
    // Newer version wins
    expect(
      shouldWriteElement(
        existing,
        makeElement({ id: "rect-1", version: 3, versionNonce: 999 })
      )
    ).toBe(true);
    // Older (stale) version is ignored
    expect(
      shouldWriteElement(
        existing,
        makeElement({ id: "rect-1", version: 1, versionNonce: 1 })
      )
    ).toBe(false);
    // Exact same version and versionNonce -> untouched, skip
    expect(
      shouldWriteElement(
        existing,
        makeElement({ id: "rect-1", version: 2, versionNonce: 500 })
      )
    ).toBe(false);
    // Same version, different versionNonce -> lower versionNonce wins
    expect(
      shouldWriteElement(
        existing,
        makeElement({ id: "rect-1", version: 2, versionNonce: 499 })
      )
    ).toBe(true);
    expect(
      shouldWriteElement(
        existing,
        makeElement({ id: "rect-1", version: 2, versionNonce: 501 })
      )
    ).toBe(false);
  });
});

describe("sortElements", () => {
  it("sorts deterministically by fractional index with ID fallback and nulls last", () => {
    const items = [
      makeElement({ id: "no-index-b", index: null }),
      makeElement({ id: "z-top", index: "a2" }),
      makeElement({ id: "tie-b", index: "a1" }),
      makeElement({ id: "first", index: "a0" }),
      makeElement({ id: "no-index-a", index: undefined }),
      makeElement({ id: "tie-a", index: "a1" }),
    ];

    const sortedIds = sortElements(items).map(el => el.id);

    expect(sortedIds).toEqual([
      "first",
      "tie-a",
      "tie-b",
      "z-top",
      "no-index-a",
      "no-index-b",
    ]);
  });
});

describe("createExcalidrawYjsAdapter", () => {
  it("syncs create, update, and soft-delete (isDeleted: true) between two linked Y.Docs", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    linkDocs(docA, docB);

    const onRemoteB = vi.fn();
    const adapterA = createExcalidrawYjsAdapter({
      doc: docA,
      onRemoteChange: vi.fn(),
    });
    const adapterB = createExcalidrawYjsAdapter({
      doc: docB,
      onRemoteChange: onRemoteB,
    });

    // 1. Create on A -> converges on B
    const created = makeElement({
      id: "shape-1",
      version: 1,
      versionNonce: 10,
      x: 0,
    });
    adapterA.pushLocalElements([created]);
    expect(onRemoteB).toHaveBeenLastCalledWith([created]);
    expect(adapterB.getElements()).toEqual([created]);

    // 2. Update on A -> converges on B
    const updated = makeElement({
      id: "shape-1",
      version: 2,
      versionNonce: 20,
      x: 150,
    });
    adapterA.pushLocalElements([updated]);
    expect(onRemoteB).toHaveBeenLastCalledWith([updated]);
    expect(adapterB.getElements()).toEqual([updated]);

    // 3. Soft-delete on A -> propagates isDeleted: true to B
    const deleted = makeElement({
      id: "shape-1",
      version: 3,
      versionNonce: 30,
      x: 150,
      isDeleted: true,
    });
    adapterA.pushLocalElements([deleted]);
    expect(onRemoteB).toHaveBeenLastCalledWith([deleted]);
    expect(adapterB.getElements()).toEqual([deleted]);

    adapterA.destroy();
    adapterB.destroy();
  });

  it("skips unchanged elements and batches multiple changes into a single Y.Doc update", () => {
    const doc = new Y.Doc();
    const onUpdate = vi.fn();
    doc.on("update", onUpdate);

    const adapter = createExcalidrawYjsAdapter({
      doc,
      onRemoteChange: vi.fn(),
    });

    const el1 = makeElement({ id: "a", index: "a0" });
    const el2 = makeElement({ id: "b", index: "a1" });
    const el3 = makeElement({ id: "c", index: "a2" });

    // Pushing 3 new elements in one call emits exactly 1 batched Y.Doc update
    adapter.pushLocalElements([el1, el2, el3]);
    expect(onUpdate).toHaveBeenCalledTimes(1);

    // Pushing the exact same elements again emits 0 additional updates
    adapter.pushLocalElements([el1, el2, el3]);
    expect(onUpdate).toHaveBeenCalledTimes(1);

    adapter.destroy();
  });

  it("converges identically on both peers with sorted fractional indices", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    linkDocs(docA, docB);

    const adapterA = createExcalidrawYjsAdapter({
      doc: docA,
      onRemoteChange: vi.fn(),
    });
    const adapterB = createExcalidrawYjsAdapter({
      doc: docB,
      onRemoteChange: vi.fn(),
    });

    // Peer A and Peer B create different elements with out-of-order indices
    adapterA.pushLocalElements([
      makeElement({ id: "el-3", index: "a2" }),
      makeElement({ id: "el-1", index: "a0" }),
    ]);
    adapterB.pushLocalElements([makeElement({ id: "el-2", index: "a1" })]);

    expect(adapterA.getElements().map(el => el.id)).toEqual([
      "el-1",
      "el-2",
      "el-3",
    ]);
    expect(adapterB.getElements()).toEqual(adapterA.getElements());

    adapterA.destroy();
    adapterB.destroy();
  });

  it("ignores local-origin transactions to prevent feedback loops and stops after destroy()", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    linkDocs(docA, docB);

    const onRemoteA = vi.fn();
    const onRemoteB = vi.fn();
    const adapterA = createExcalidrawYjsAdapter({
      doc: docA,
      onRemoteChange: onRemoteA,
    });
    const adapterB = createExcalidrawYjsAdapter({
      doc: docB,
      onRemoteChange: onRemoteB,
    });

    // Local write on A must NOT call A's own onRemoteChange
    adapterA.pushLocalElements([makeElement({ id: "shape-1", version: 1 })]);
    expect(onRemoteA).not.toHaveBeenCalled();
    expect(onRemoteB).toHaveBeenCalledTimes(1);

    // After B destroys its adapter, further pushes from A do not notify B
    adapterB.destroy();
    adapterA.pushLocalElements([
      makeElement({ id: "shape-2", version: 1, index: "a1" }),
    ]);
    expect(onRemoteB).toHaveBeenCalledTimes(1);

    adapterA.destroy();
  });

  it("propagates follow-up frames when Excalidraw mutates an element object in-place", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    linkDocs(docA, docB);

    const adapterA = createExcalidrawYjsAdapter({
      doc: docA,
      onRemoteChange: vi.fn(),
    });
    const adapterB = createExcalidrawYjsAdapter({
      doc: docB,
      onRemoteChange: vi.fn(),
    });

    // Initial pointerdown creates a 0x0 Shape
    const shape = makeElement({
      id: "rect-1",
      version: 1,
      versionNonce: 10,
      width: 0,
      height: 0,
    });
    adapterA.pushLocalElements([shape]);
    expect(adapterB.getElements()[0]).toMatchObject({ width: 0, height: 0 });

    // Excalidraw mutates the exact same object reference in-place during drag
    shape.width = 200;
    shape.height = 120;
    shape.version = 2;
    shape.versionNonce = 20;
    adapterA.pushLocalElements([shape]);

    expect(adapterB.getElements()[0]).toMatchObject({
      width: 200,
      height: 120,
      version: 2,
    });

    adapterA.destroy();
    adapterB.destroy();
  });
});
