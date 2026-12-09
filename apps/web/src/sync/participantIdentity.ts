export interface ParticipantIdentity {
  name: string;
  color: string;
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const PARTICIPANT_IDENTITY_STORAGE_KEY =
  "collaboard:participant-identity";

const ADJECTIVES = [
  "Agile",
  "Amber",
  "Arctic",
  "Bold",
  "Breezy",
  "Bright",
  "Brisk",
  "Calm",
  "Clever",
  "Coral",
  "Crisp",
  "Gentle",
  "Golden",
  "Keen",
  "Lively",
  "Swift",
] as const;

const ANIMALS = [
  "Alpaca",
  "Badger",
  "Bear",
  "Beaver",
  "Bison",
  "Bobcat",
  "Cheetah",
  "Cobra",
  "Falcon",
  "Fox",
  "Heron",
  "Lynx",
  "Otter",
  "Panda",
  "Robin",
  "Wolf",
] as const;

export const PARTICIPANT_COLORS = [
  "#2563EB",
  "#6366F1",
  "#7E22CE",
  "#E11D48",
  "#BE123C",
  "#F97316",
  "#EF4444",
  "#475569",
] as const;

function pickRandom<T>(items: readonly T[], random: () => number): T {
  const index = Math.min(
    items.length - 1,
    Math.max(0, Math.floor(random() * items.length))
  );
  return items[index]!;
}

function createRandomParticipantIdentity(
  random: () => number
): ParticipantIdentity {
  const adjective = pickRandom(ADJECTIVES, random);
  const animal = pickRandom(ANIMALS, random);
  const color = pickRandom(PARTICIPANT_COLORS, random);
  return {
    name: `${adjective} ${animal}`,
    color,
  };
}

export function isParticipantIdentity(
  value: unknown
): value is ParticipantIdentity {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    "color" in value &&
    typeof value.name === "string" &&
    typeof value.color === "string" &&
    value.name.trim().length > 0 &&
    value.color.trim().length > 0
  );
}

function parseStoredIdentity(raw: string | null): ParticipantIdentity | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isParticipantIdentity(parsed)) {
      return { name: parsed.name.trim(), color: parsed.color };
    }
    return null;
  } catch {
    return null;
  }
}

function persistIdentity(
  storage: KeyValueStorage,
  identity: ParticipantIdentity
): void {
  try {
    storage.setItem(PARTICIPANT_IDENTITY_STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // Ignore storage write errors (e.g., quota or restricted storage)
  }
}

export function loadOrCreateParticipantIdentity(
  storage: KeyValueStorage,
  random: () => number = Math.random
): ParticipantIdentity {
  let raw: string | null = null;
  try {
    raw = storage.getItem(PARTICIPANT_IDENTITY_STORAGE_KEY);
  } catch {
    raw = null;
  }

  const existing = parseStoredIdentity(raw);
  if (existing) {
    return existing;
  }

  const identity = createRandomParticipantIdentity(random);
  persistIdentity(storage, identity);
  return identity;
}

export function saveParticipantDisplayName(
  storage: KeyValueStorage,
  current: ParticipantIdentity,
  nextName: string
): ParticipantIdentity {
  const trimmed = nextName.trim();
  if (trimmed.length === 0) {
    return current;
  }

  const updated: ParticipantIdentity = {
    name: trimmed,
    color: current.color,
  };
  persistIdentity(storage, updated);
  return updated;
}
