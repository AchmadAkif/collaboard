import { removeAwarenessStates, type Awareness } from "y-protocols/awareness";
import type { ParticipantIdentity } from "./participantIdentity.js";

export interface ActiveParticipant {
  clientId: number;
  name: string;
  color: string;
  isSelf: boolean;
}

export interface ParticipantAwarenessOptions {
  awareness: Awareness;
  identity: ParticipantIdentity;
  onParticipantsChange: (participants: ActiveParticipant[]) => void;
}

export interface ParticipantAwarenessAdapter {
  setDisplayName: (name: string) => void;
  getParticipants: () => ActiveParticipant[];
  destroy: () => void;
}

function isParticipantState(value: unknown): value is ParticipantIdentity {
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

function collectParticipants(awareness: Awareness): ActiveParticipant[] {
  const selfId = awareness.clientID;
  const participants: ActiveParticipant[] = [];

  awareness.getStates().forEach((state, clientId) => {
    const raw =
      typeof state === "object" && state !== null
        ? (state as Record<string, unknown>).participant
        : null;
    if (!isParticipantState(raw)) return;

    participants.push({
      clientId,
      name: raw.name,
      color: raw.color,
      isSelf: clientId === selfId,
    });
  });

  participants.sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    return a.clientId - b.clientId;
  });

  return participants;
}

export function createParticipantAwareness({
  awareness,
  identity,
  onParticipantsChange,
}: ParticipantAwarenessOptions): ParticipantAwarenessAdapter {
  let currentIdentity: ParticipantIdentity = { ...identity };

  const emit = () => {
    onParticipantsChange(collectParticipants(awareness));
  };

  awareness.on("change", emit);
  awareness.setLocalStateField("participant", currentIdentity);

  return {
    setDisplayName: (name: string) => {
      const trimmed = name.trim();
      if (trimmed.length === 0) return;
      currentIdentity = { ...currentIdentity, name: trimmed };
      awareness.setLocalStateField("participant", currentIdentity);
    },
    getParticipants: () => collectParticipants(awareness),
    destroy: () => {
      awareness.off("change", emit);
      removeAwarenessStates(awareness, [awareness.clientID], "local");
    },
  };
}
