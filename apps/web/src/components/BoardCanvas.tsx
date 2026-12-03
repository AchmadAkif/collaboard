import { useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";

interface BoardCanvasProps {
  boardId: string;
}

export function BoardCanvas({ boardId }: BoardCanvasProps) {
  const [isReady, setIsReady] = useState(false);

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
          if (api) {
            setIsReady(true);
          }
        }}
      />
    </div>
  );
}
