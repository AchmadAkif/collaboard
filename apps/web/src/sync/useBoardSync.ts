import * as Y from "yjs";
import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type RefObject,
} from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import {
  createExcalidrawYjsAdapter,
  type ExcalidrawYjsAdapter,
} from "@/sync/excalidrawYjsAdapter";
import {
  DEFAULT_BOARD_TITLE,
  BOARD_NOT_FOUND_REASON,
} from "@collaboard/shared";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import {
  deriveConnectionState,
  type ConnectionState,
} from "@/sync/deriveConnectionState";

interface BoardSyncParams {
  boardId: string;
  excalidrawApiRef: RefObject<ExcalidrawImperativeAPI | null>;
}

export function useBoardSync({ boardId, excalidrawApiRef }: BoardSyncParams) {
  const [boardTitle, setBoardTitle] = useState<string>(DEFAULT_BOARD_TITLE);
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null);

  const [connectionState, setConnectionState] =
    useState<ConnectionState>("connecting");
  const [isNotFound, setIsNotFound] = useState(false);
  const [, setIsSynced] = useState(false);

  const yMetaRef = useRef<Y.Map<string> | null>(null);
  const adapterRef =
    useRef<ExcalidrawYjsAdapter<OrderedExcalidrawElement> | null>(null);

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
    setProvider(provider);

    const handleOffline = () => {
      if (hasConnectedOnce) {
        setConnectionState("reconnecting");
      }
      provider.disconnect();
    };
    const handleOnline = () => {
      provider.connect();
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        provider.connect();
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("pageshow", handlePageShow);
      yMeta.unobserve(syncTitleFromMeta);
      yMetaRef.current = null;
      adapterRef.current = null;
      adapter.destroy();
      setProvider(null);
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
    provider,
    connectionState,
    isNotFound,
    boardTitle,
    handleCommitTitle,
    handleTitleChange,
    pushLocalElements,
    getLocalElements,
  };
}
