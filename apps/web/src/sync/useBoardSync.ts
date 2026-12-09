import { useEffect, useRef, useState, useCallback } from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { createExcalidrawYjsAdapter } from "@/sync/excalidrawYjsAdapter";
import * as Y from "yjs";

import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawYjsAdapter } from "@/sync/excalidrawYjsAdapter";
import type { WebSocketStatus } from "@hocuspocus/provider";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

export function useBoardSync({ boardId }: { boardId: string }) {
  const [_connectionStatus, setConnectionStatus] = useState<WebSocketStatus>(
    "disconnected" as WebSocketStatus
  );
  const [_isSynced, setIsSynced] = useState(false);

  const excalidrawApiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const adapterRef =
    useRef<ExcalidrawYjsAdapter<OrderedExcalidrawElement> | null>(null);

  useEffect(() => {
    const doc = new Y.Doc();
    const wsUrl = `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws`;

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
      onStatus: ({ status }) => setConnectionStatus(status),
      onSynced: () => {
        setIsSynced(true);
        const elements = adapter.getElements();
        excalidrawApiRef.current?.updateScene({ elements });
      },
    });

    return () => {
      adapterRef.current = null;
      adapter.destroy();
      provider.destroy();
      doc.destroy();
    };
  }, [boardId]);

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
    adapterRef,
    bindExcalidrawApi,
    pushLocalElements,
    getLocalElements,
  };
}
