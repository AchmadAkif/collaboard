import { describe, expect, it } from "vitest";
import {
  PARTICIPANT_COLORS,
  PARTICIPANT_IDENTITY_STORAGE_KEY,
  loadOrCreateParticipantIdentity,
  saveParticipantDisplayName,
  type KeyValueStorage,
} from "../participantIdentity.js";

function createMemoryStorage(
  initial: Record<string, string> = {}
): KeyValueStorage {
  const store = new Map(Object.entries(initial));
  return {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe("participantIdentity", () => {
  it("assigns a random friendly guest display name and palette color and persists it when storage is empty", () => {
    const storage = createMemoryStorage();

    const identity = loadOrCreateParticipantIdentity(storage, () => 0);

    expect(identity.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(PARTICIPANT_COLORS).toContain(identity.color);

    const saved = storage.getItem(PARTICIPANT_IDENTITY_STORAGE_KEY);
    expect(saved).not.toBeNull();
    expect(JSON.parse(saved!)).toEqual(identity);
  });

  it("reuses a valid saved identity from storage instead of regenerating", () => {
    const existing = { name: "Ada Lovelace", color: "#2563EB" };
    const storage = createMemoryStorage({
      [PARTICIPANT_IDENTITY_STORAGE_KEY]: JSON.stringify(existing),
    });

    const loaded = loadOrCreateParticipantIdentity(storage, () => 0.99);

    expect(loaded).toEqual(existing);
  });

  it("falls back to a fresh identity when stored data is malformed or incomplete", () => {
    const storage = createMemoryStorage({
      [PARTICIPANT_IDENTITY_STORAGE_KEY]: "{not-valid-json",
    });

    const recovered = loadOrCreateParticipantIdentity(storage, () => 0);

    expect(recovered.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(PARTICIPANT_COLORS).toContain(recovered.color);
    expect(
      JSON.parse(storage.getItem(PARTICIPANT_IDENTITY_STORAGE_KEY)!)
    ).toEqual(recovered);
  });

  it("saves a trimmed guest display name while preserving color, and ignores blank names", () => {
    const current = { name: "Agile Alpaca", color: "#2563EB" };
    const storage = createMemoryStorage({
      [PARTICIPANT_IDENTITY_STORAGE_KEY]: JSON.stringify(current),
    });

    const renamed = saveParticipantDisplayName(
      storage,
      current,
      "  Grace Hopper  "
    );
    expect(renamed).toEqual({ name: "Grace Hopper", color: "#2563EB" });
    expect(
      JSON.parse(storage.getItem(PARTICIPANT_IDENTITY_STORAGE_KEY)!)
    ).toEqual(renamed);

    const blankAttempt = saveParticipantDisplayName(storage, renamed, "   ");
    expect(blankAttempt).toEqual(renamed);
    expect(
      JSON.parse(storage.getItem(PARTICIPANT_IDENTITY_STORAGE_KEY)!)
    ).toEqual(renamed);
  });
});
