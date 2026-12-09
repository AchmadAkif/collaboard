import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { House } from "lucide-react";
import CanvasCustomHeader from "./CanvasCustomHeader";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { createExcalidrawYjsAdapter } from "@/sync/excalidrawYjsAdapter";
import * as Y from "yjs";

import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ExcalidrawYjsAdapter } from "@/sync/excalidrawYjsAdapter";
import type { WebSocketStatus } from "@hocuspocus/provider";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

interface BoardCanvasProps {
  boardId: string;
}

export function BoardCanvas({ boardId }: BoardCanvasProps) {
  const [isReady, setIsReady] = useState(false);
  const [_connectionStatus, setConnectionStatus] = useState<WebSocketStatus>(
    "disconnected" as WebSocketStatus
  );
  const [_isSynced, setIsSynced] = useState(false);

  const excalidrawApiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const adapterRef =
    useRef<ExcalidrawYjsAdapter<OrderedExcalidrawElement> | null>(null);

  const navigate = useNavigate();
  const handleBackToHome = () => navigate("/");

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

  return (
    <div
      className="relative h-dvh w-screen overflow-hidden"
      data-board-id={boardId}
    >
      {!isReady && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-10 flex items-center justify-center bg-background text-sm text-muted-foreground"
        >
          Loading board...
        </div>
      )}

      <Excalidraw
        excalidrawAPI={api => {
          excalidrawApiRef.current = api;
          if (api) {
            setIsReady(true);
            const elements = adapterRef.current?.getElements() ?? [];
            if (elements?.length > 0) {
              api.updateScene({ elements });
            }
          }
        }}
        renderTopRightUI={() => {
          return <CanvasCustomHeader />;
        }}
        onChange={elements => {
          adapterRef.current?.pushLocalElements(elements);
        }}
      >
        <MainMenu>
          <MainMenu.Item onSelect={handleBackToHome}>
            <House />
            Back to Home Page
          </MainMenu.Item>
        </MainMenu>
      </Excalidraw>
    </div>
  );
}
