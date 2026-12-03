import { useState } from "react";
import { useNavigate } from "react-router";
import { Input } from "./ui";
import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { House } from "lucide-react";

interface BoardCanvasProps {
  boardId: string;
}

function CanvasTitleInput() {
  const [title, setTitle] = useState<string>("Untitled Board");

  const handleCommitTitle = () => {
    if (title.length === 0) setTitle("Untitled Board");
  };

  return (
    <Input
      variant="ghost"
      inputSize="sm"
      aria-label="Board title"
      value={title}
      onChange={e => setTitle(e.target.value)}
      onBlur={handleCommitTitle}
      onKeyDown={e => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="w-56 font-medium"
    />
  );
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
          return <CanvasTitleInput />;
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
