import { useEffect, useState, useRef, useCallback, RefObject } from "react";
import {
  createParticipantAwareness,
  type ActiveParticipant,
  type ParticipantAwarenessAdapter,
  type ParticipantPointer,
  type SelectedElementIds,
} from "@/sync/participantAwareness";
import {
  loadOrCreateParticipantIdentity,
  saveParticipantDisplayName,
  type ParticipantIdentity,
} from "@/sync/participantIdentity";
import { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { HocuspocusProvider } from "@hocuspocus/provider";

interface BoardAwarenessParams {
  provider: HocuspocusProvider | null;
  excalidrawApiRef: RefObject<ExcalidrawImperativeAPI | null>;
}

export function useBoardAwareness({
  provider,
  excalidrawApiRef,
}: BoardAwarenessParams) {
  const [participants, setParticipants] = useState<ActiveParticipant[]>([]);
  const [participantIdentity, setParticipantIdentity] =
    useState<ParticipantIdentity>(() =>
      loadOrCreateParticipantIdentity(window.sessionStorage)
    );

  const participantIdentityRef =
    useRef<ParticipantIdentity>(participantIdentity);
  const participantAwarenessRef = useRef<ParticipantAwarenessAdapter | null>(
    null
  );

  useEffect(() => {
    participantIdentityRef.current = participantIdentity;
  }, [participantIdentity]);

  useEffect(() => {
    if (!provider?.awareness) return;

    const participantAwareness = provider.awareness
      ? createParticipantAwareness({
          awareness: provider.awareness,
          identity: participantIdentityRef.current,
          onParticipantsChange: setParticipants,
          onCollaboratorsChange: collaborators =>
            excalidrawApiRef.current?.updateScene({ collaborators }),
        })
      : null;
    participantAwarenessRef.current = participantAwareness;

    const handlePageHide = (event: PageTransitionEvent) => {
      if (!event.persisted) {
        participantAwareness?.destroy();
      }
      provider.disconnect();
    };

    const handleBeforeUnload = () => {
      participantAwareness?.destroy();
      provider.disconnect();
    };

    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      participantAwarenessRef.current = null;
      participantAwareness?.destroy();
    };
  }, [provider]);

  const handleParticipantNameChange = useCallback((nextName: string) => {
    const updated = saveParticipantDisplayName(
      window.sessionStorage,
      participantIdentityRef.current,
      nextName
    );
    participantIdentityRef.current = updated;
    setParticipantIdentity(updated);
    participantAwarenessRef.current?.setDisplayName(updated.name);
  }, []);

  const updateLocalPointer = useCallback(
    (pointer: ParticipantPointer | null) =>
      participantAwarenessRef.current?.setPointer(pointer),
    []
  );

  const updateLocalSelection = useCallback(
    (selectedElementIds: SelectedElementIds) =>
      participantAwarenessRef.current?.setSelectedElementIds(
        selectedElementIds
      ),
    []
  );

  const getRemoteCollaborators = useCallback(
    () => participantAwarenessRef.current?.getCollaborators(),
    []
  );

  return {
    participants,
    participantIdentity,
    updateLocalPointer,
    handleParticipantNameChange,
    updateLocalSelection,
    getRemoteCollaborators,
  };
}
