import { useState } from "react";
import { useNavigate } from "react-router";
import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { House } from "lucide-react";
import CanvasCustomHeader from "./CanvasCustomHeader";

interface BoardCanvasProps {
  boardId: string;
}

export function BoardCanvas({ boardId }: BoardCanvasProps) {
  const [isReady, setIsReady] = useState(false);

  const navigate = useNavigate();
  const handleBackToHome = () => navigate("/");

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
        renderTopRightUI={() => {
          return <CanvasCustomHeader />;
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
