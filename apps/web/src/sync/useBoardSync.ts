import * as Y from "yjs";
import { useEffect, useRef, useState, useCallback } from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import {
  createExcalidrawYjsAdapter,
  type ExcalidrawYjsAdapter,
} from "@/sync/excalidrawYjsAdapter";
import {
  loadOrCreateParticipantIdentity,
  saveParticipantDisplayName,
  type ParticipantIdentity,
} from "@/sync/participantIdentity";
import {
  createParticipantAwareness,
  type ActiveParticipant,
  type ParticipantAwarenessAdapter,
  type ParticipantPointer,
  type SelectedElementIds,
} from "@/sync/participantAwareness";
import {
  DEFAULT_BOARD_TITLE,
  BOARD_NOT_FOUND_REASON,
} from "@collaboard/shared";

import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { WebSocketStatus } from "@hocuspocus/provider";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

export type ConnectionState = "connecting" | "connected" | "reconnecting";

export function deriveConnectionState(
  status: WebSocketStatus,
  hasConnectedOnce: boolean
): ConnectionState {
  if (status === "connected") {
    return "connected";
  }
  return hasConnectedOnce ? "reconnecting" : "connecting";
}

export function useBoardSync({ boardId }: { boardId: string }) {
  const [boardTitle, setBoardTitle] = useState<string>(DEFAULT_BOARD_TITLE);
  const [participantIdentity, setParticipantIdentity] =
    useState<ParticipantIdentity>(() =>
      loadOrCreateParticipantIdentity(window.sessionStorage)
    );
  const [participants, setParticipants] = useState<ActiveParticipant[]>([]);

  const [connectionState, setConnectionState] =
    useState<ConnectionState>("connecting");
  const [isNotFound, setIsNotFound] = useState(false);
  const [, setIsSynced] = useState(false);

  const yMetaRef = useRef<Y.Map<string> | null>(null);
  const excalidrawApiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const adapterRef =
    useRef<ExcalidrawYjsAdapter<OrderedExcalidrawElement> | null>(null);
  const participantIdentityRef =
    useRef<ParticipantIdentity>(participantIdentity);
  const participantAwarenessRef = useRef<ParticipantAwarenessAdapter | null>(
    null
  );

  useEffect(() => {
    participantIdentityRef.current = participantIdentity;
  }, [participantIdentity]);

  useEffect(() => {
    setConnectionState("connecting");
    setIsNotFound(false);

    let hasConnectedOnce = false;

    const doc = new Y.Doc();
    const wsUrl = `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws`;

    const yMeta = doc.getMap<string>("meta");
    yMetaRef.current = yMeta;

    const syncTitleFromMeta = () => {
      const next = yMeta.get("title");
      if (typeof next === "string") setBoardTitle(next);
    };

    yMeta.observe(syncTitleFromMeta);

    const adapter = createExcalidrawYjsAdapter<OrderedExcalidrawElement>({
      doc,
      onRemoteChange: elements =>
        excalidrawApiRef.current?.updateScene({ elements }),
    });
    adapterRef.current = adapter;

    const provider = new HocuspocusProvider({
      url: wsUrl,
      name: boardId,
      document: doc,
      onStatus: ({ status }) => {
        if (status === "connected") {
          hasConnectedOnce = true;
        }
        setConnectionState(deriveConnectionState(status, hasConnectedOnce));
      },
      onSynced: () => {
        setIsSynced(true);
        syncTitleFromMeta();
        const elements = adapter.getElements();
        excalidrawApiRef.current?.updateScene({ elements });
      },
      onAuthenticationFailed: ({ reason }) => {
        if (reason === BOARD_NOT_FOUND_REASON) {
          setIsNotFound(true);
          provider.disconnect();
        }
      },
    });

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

    const handleOffline = () => {
      if (hasConnectedOnce) {
        setConnectionState("reconnecting");
      }
      provider.disconnect();
    };
    const handleOnline = () => {
      provider.connect();
    };
    const handlePageHide = (event: PageTransitionEvent) => {
      if (!event.persisted) {
        participantAwareness?.destroy();
      }
      provider.disconnect();
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        provider.connect();
      }
    };
    const handleBeforeUnload = () => {
      participantAwareness?.destroy();
      provider.disconnect();
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      yMeta.unobserve(syncTitleFromMeta);
      yMetaRef.current = null;
      adapterRef.current = null;
      participantAwarenessRef.current = null;
      participantAwareness?.destroy();
      adapter.destroy();
      provider.destroy();
      doc.destroy();
    };
  }, [boardId]);

  const handleCommitTitle = () => {
    if (boardTitle.trim().length === 0) {
      handleTitleChange(DEFAULT_BOARD_TITLE);
    }
  };

  const handleTitleChange = (value: string) => {
    setBoardTitle(value);
    yMetaRef.current?.set("title", value);
  };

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

  const bindExcalidrawApi = useCallback(
    (api: ExcalidrawImperativeAPI) => (excalidrawApiRef.current = api),
    []
  );

  const pushLocalElements = useCallback(
    (elements: OrderedExcalidrawElement[]) =>
      adapterRef.current?.pushLocalElements(elements),
    []
  );

  const getLocalElements = useCallback(
    () => adapterRef.current?.getElements(),
    []
  );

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
    connectionState,
    isNotFound,
    boardTitle,
    participantIdentity,
    participants,
    handleCommitTitle,
    handleTitleChange,
    handleParticipantNameChange,
    bindExcalidrawApi,
    pushLocalElements,
    getLocalElements,
    updateLocalPointer,
    updateLocalSelection,
    getRemoteCollaborators,
  };
}
