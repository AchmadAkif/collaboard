import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { House } from "lucide-react";
import CanvasCustomHeader from "./CanvasCustomHeader";
import { useBoardSync } from "@/sync/useBoardSync";

interface BoardCanvasProps {
  boardId: string;
}

export function BoardCanvas({ boardId }: BoardCanvasProps) {
  const [isReady, setIsReady] = useState(false);

  const navigate = useNavigate();
  const handleBackToHome = () => navigate("/");

  const {
    connectionState,
    boardTitle,
    participantIdentity,
    participants,
    handleTitleChange,
    handleCommitTitle,
    handleParticipantNameChange,
    bindExcalidrawApi,
    pushLocalElements,
    getLocalElements,
  } = useBoardSync({ boardId });

  useEffect(() => {
    document.title = `${boardTitle} — Collaboard`;
  }, [boardTitle]);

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
          bindExcalidrawApi(api);
          if (api) {
            setIsReady(true);
            const elements = getLocalElements() ?? [];
            if (elements?.length > 0) {
              api.updateScene({ elements });
            }
          }
        }}
        renderTopRightUI={() => {
          return (
            <CanvasCustomHeader
              connectionState={connectionState}
              title={boardTitle}
              participants={participants}
              participantIdentity={participantIdentity}
              handleTitleChange={handleTitleChange}
              handleCommitTitle={handleCommitTitle}
              handleParticipantNameChange={handleParticipantNameChange}
            />
          );
        }}
        onChange={elements => {
          pushLocalElements([...elements]);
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
