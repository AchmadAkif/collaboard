import { removeAwarenessStates, type Awareness } from "y-protocols/awareness";
import {
  isParticipantIdentity,
  type ParticipantIdentity,
} from "./participantIdentity.js";

import type { Collaborator, SocketId } from "@excalidraw/excalidraw/types";

export interface ParticipantPointer {
  x: number;
  y: number;
  tool: "pointer" | "laser";
}

export type SelectedElementIds = Readonly<Record<string, true>>;

export interface ActiveParticipant {
  id: number;
  name: string;
  color: string;
  isSelf: boolean;
}

export interface ParticipantAwarenessOptions {
  awareness: Awareness;
  identity: ParticipantIdentity;
  onParticipantsChange: (participants: ActiveParticipant[]) => void;
  onCollaboratorsChange?: (collaborators: Map<SocketId, Collaborator>) => void;
}

export interface ParticipantAwarenessAdapter {
  setDisplayName: (name: string) => void;
  setPointer: (pointer: ParticipantPointer | null) => void;
  setSelectedElementIds: (selectedElementIds: SelectedElementIds) => void;
  getParticipants: () => ActiveParticipant[];
  getCollaborators: () => Map<SocketId, Collaborator>;
  destroy: () => void;
}

function collectParticipants(awareness: Awareness): ActiveParticipant[] {
  const selfId = awareness.clientID;
  const participants: ActiveParticipant[] = [];

  awareness.getStates().forEach((state, clientId) => {
    const raw =
      typeof state === "object" && state !== null
        ? (state as Record<string, unknown>).participant
        : null;
    if (!isParticipantIdentity(raw)) return;

    participants.push({
      id: clientId,
      name: raw.name,
      color: raw.color,
      isSelf: clientId === selfId,
    });
  });

  participants.sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    return a.id - b.id;
  });

  return participants;
}

function collectCollaborators(
  awareness: Awareness
): Map<SocketId, Collaborator> {
  const selfId = awareness.clientID;
  const collaborators = new Map<SocketId, Collaborator>();

  awareness.getStates().forEach((state, clientId) => {
    if (clientId === selfId) return;

    if (typeof state !== "object" || state === null) return;

    const record = state as Record<string, unknown>;

    if (!isParticipantIdentity(record.participant)) return;

    const socketId = String(clientId) as SocketId;
    collaborators.set(socketId, {
      id: String(clientId),
      socketId,
      username: record.participant.name,
      color: {
        background: record.participant.color,
        stroke: record.participant.color,
      },
      pointer: isParticipantPointer(record.pointer)
        ? record.pointer
        : undefined,
      selectedElementIds: parseSelectedElementIds(record.selectedElementIds),
    });
  });

  return collaborators;
}

export function createParticipantAwareness({
  awareness,
  identity,
  onParticipantsChange,
  onCollaboratorsChange,
}: ParticipantAwarenessOptions): ParticipantAwarenessAdapter {
  let currentParticipant = {
    id: String(awareness.clientID),
    name: identity.name,
    color: identity.color,
  };
  let lastSelectionKey = "";

  const emit = () => {
    onParticipantsChange(collectParticipants(awareness));
    onCollaboratorsChange?.(collectCollaborators(awareness));
  };

  awareness.on("change", emit);
  awareness.setLocalState({
    participant: currentParticipant,
    pointer: null,
    selectedElementIds: {},
  });

  return {
    setDisplayName: (name: string) => {
      const trimmed = name.trim();
      if (trimmed.length === 0) return;
      currentParticipant = { ...currentParticipant, name: trimmed };
      awareness.setLocalStateField("participant", currentParticipant);
    },
    setPointer: (pointer: ParticipantPointer | null) =>
      awareness.setLocalStateField("pointer", pointer),
    setSelectedElementIds: (selectedElementIds: SelectedElementIds) => {
      const normalized = parseSelectedElementIds(selectedElementIds);
      const nextKey = Object.keys(normalized).sort().join(",");
      if (nextKey === lastSelectionKey) return;
      lastSelectionKey = nextKey;
      awareness.setLocalStateField("selectedElementIds", normalized);
    },
    getParticipants: () => collectParticipants(awareness),
    getCollaborators: () => collectCollaborators(awareness),
    destroy: () => {
      awareness.off("change", emit);
      removeAwarenessStates(awareness, [awareness.clientID], "local");
    },
  };
}

function isParticipantPointer(value: unknown): value is ParticipantPointer {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.x === "number" &&
    Number.isFinite(candidate.x) &&
    typeof candidate.y === "number" &&
    Number.isFinite(candidate.y) &&
    (candidate.tool === "pointer" || candidate.tool === "laser")
  );
}

function parseSelectedElementIds(value: unknown): Record<string, true> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }

  const selected: Record<string, true> = {};

  for (const [id, isSelected] of Object.entries(value)) {
    if (isSelected === true) {
      selected[id] = true;
    }
  }

  return selected;
}
