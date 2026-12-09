import * as Y from "yjs";
import { useEffect, useRef, useState, useCallback } from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { createExcalidrawYjsAdapter } from "@/sync/excalidrawYjsAdapter";
import { DEFAULT_BOARD_TITLE } from "@collaboard/shared";

import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawYjsAdapter } from "@/sync/excalidrawYjsAdapter";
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

  const [connectionState, setConnectionState] =
    useState<ConnectionState>("connecting");
  const [, setIsSynced] = useState(false);

  const yMetaRef = useRef<Y.Map<string> | null>(null);
  const excalidrawApiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const adapterRef =
    useRef<ExcalidrawYjsAdapter<OrderedExcalidrawElement> | null>(null);

  useEffect(() => {
    setConnectionState("connecting");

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
    });

    const handleOffline = () => {
      if (hasConnectedOnce) {
        setConnectionState("reconnecting");
      }
      provider.disconnect();
    };
    const handleOnline = () => {
      provider.connect();
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      yMeta.unobserve(syncTitleFromMeta);
      yMetaRef.current = null;
      adapterRef.current = null;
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

  return {
    connectionState,
    boardTitle,
    handleCommitTitle,
    handleTitleChange,
    bindExcalidrawApi,
    pushLocalElements,
    getLocalElements,
  };
}
