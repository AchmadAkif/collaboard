import { describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
} from "y-protocols/awareness";
import { createParticipantAwareness } from "../participantAwareness.js";

function linkAwareness(awarenessA: Awareness, awarenessB: Awareness): () => void {
  const REMOTE = "remote-awareness";

  const createForwarder =
    (from: Awareness, to: Awareness) =>
    (
      {
        added,
        updated,
        removed,
      }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown
    ) => {
      if (origin === REMOTE) return;
      const changed = [...added, ...updated, ...removed];
      if (changed.length > 0) {
        applyAwarenessUpdate(to, encodeAwarenessUpdate(from, changed), REMOTE);
      }
    };

  const forwardA = createForwarder(awarenessA, awarenessB);
  const forwardB = createForwarder(awarenessB, awarenessA);

  awarenessA.on("update", forwardA);
  awarenessB.on("update", forwardB);

  return () => {
    awarenessA.off("update", forwardA);
    awarenessB.off("update", forwardB);
  };
}

describe("participantAwareness", () => {
  it("broadcasts local Participant identity and lists connected Participants with self first", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const awarenessA = new Awareness(docA);
    const awarenessB = new Awareness(docB);
    linkAwareness(awarenessA, awarenessB);

    const onChangeA = vi.fn();
    const onChangeB = vi.fn();

    const adapterA = createParticipantAwareness({
      awareness: awarenessA,
      identity: { name: "Agile Alpaca", color: "#2563EB" },
      onParticipantsChange: onChangeA,
    });
    const adapterB = createParticipantAwareness({
      awareness: awarenessB,
      identity: { name: "Bold Bear", color: "#E11D48" },
      onParticipantsChange: onChangeB,
    });

    expect(adapterA.getParticipants()).toEqual([
      {
        id: docA.clientID,
        name: "Agile Alpaca",
        color: "#2563EB",
        isSelf: true,
      },
      {
        id: docB.clientID,
        name: "Bold Bear",
        color: "#E11D48",
        isSelf: false,
      },
    ]);

    expect(adapterB.getParticipants()).toEqual([
      {
        id: docB.clientID,
        name: "Bold Bear",
        color: "#E11D48",
        isSelf: true,
      },
      {
        id: docA.clientID,
        name: "Agile Alpaca",
        color: "#2563EB",
        isSelf: false,
      },
    ]);

    expect(onChangeA).toHaveBeenLastCalledWith(adapterA.getParticipants());
    expect(onChangeB).toHaveBeenLastCalledWith(adapterB.getParticipants());

    adapterA.destroy();
    adapterB.destroy();
  });

  it("propagates guest display name updates live to peers while preserving color", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const awarenessA = new Awareness(docA);
    const awarenessB = new Awareness(docB);
    linkAwareness(awarenessA, awarenessB);

    const onChangeB = vi.fn();

    const adapterA = createParticipantAwareness({
      awareness: awarenessA,
      identity: { name: "Agile Alpaca", color: "#2563EB" },
      onParticipantsChange: vi.fn(),
    });
    const adapterB = createParticipantAwareness({
      awareness: awarenessB,
      identity: { name: "Bold Bear", color: "#E11D48" },
      onParticipantsChange: onChangeB,
    });

    adapterA.setDisplayName("  Linus Torvalds  ");

    expect(adapterB.getParticipants()).toEqual([
      {
        id: docB.clientID,
        name: "Bold Bear",
        color: "#E11D48",
        isSelf: true,
      },
      {
        id: docA.clientID,
        name: "Linus Torvalds",
        color: "#2563EB",
        isSelf: false,
      },
    ]);
    expect(onChangeB).toHaveBeenLastCalledWith(adapterB.getParticipants());

    // Blank rename is ignored
    adapterA.setDisplayName("   ");
    expect(
      adapterB.getParticipants().find(p => p.id === docA.clientID)?.name
    ).toBe("Linus Torvalds");

    adapterA.destroy();
    adapterB.destroy();
  });

  it("removes a Participant promptly from peers when their adapter is destroyed", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const awarenessA = new Awareness(docA);
    const awarenessB = new Awareness(docB);
    linkAwareness(awarenessA, awarenessB);

    const onChangeB = vi.fn();

    const adapterA = createParticipantAwareness({
      awareness: awarenessA,
      identity: { name: "Agile Alpaca", color: "#2563EB" },
      onParticipantsChange: vi.fn(),
    });
    const adapterB = createParticipantAwareness({
      awareness: awarenessB,
      identity: { name: "Bold Bear", color: "#E11D48" },
      onParticipantsChange: onChangeB,
    });

    expect(adapterB.getParticipants()).toHaveLength(2);

    adapterA.destroy();

    expect(adapterB.getParticipants()).toEqual([
      {
        id: docB.clientID,
        name: "Bold Bear",
        color: "#E11D48",
        isSelf: true,
      },
    ]);
    expect(onChangeB).toHaveBeenLastCalledWith(adapterB.getParticipants());

    adapterB.destroy();
  });
});
