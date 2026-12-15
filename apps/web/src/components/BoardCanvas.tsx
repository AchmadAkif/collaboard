import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router";
import { Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import { House } from "lucide-react";
import CanvasCustomHeader from "./CanvasCustomHeader";
import { useBoardSync } from "@/sync/useBoardSync";
import { useBoardAwareness } from "@/sync/useBoardAwareness";
import { NotFoundPage } from "@/pages/NotFoundPage";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

interface BoardCanvasProps {
  boardId: string;
}

export function BoardCanvas({ boardId }: BoardCanvasProps) {
  const [isReady, setIsReady] = useState(false);

  const excalidrawApiRef = useRef<ExcalidrawImperativeAPI | null>(null);

  const navigate = useNavigate();
  const handleBackToHome = () => navigate("/");

  const {
    provider,
    connectionState,
    isNotFound,
    boardTitle,
    handleTitleChange,
    handleCommitTitle,
    pushLocalElements,
    getLocalElements,
  } = useBoardSync({ boardId, excalidrawApiRef });

  const {
    getRemoteCollaborators,
    handleParticipantNameChange,
    participantIdentity,
    participants,
    updateLocalPointer,
    updateLocalSelection,
  } = useBoardAwareness({ provider, excalidrawApiRef });

  useEffect(() => {
    document.title = isNotFound
      ? "Page not found — Collaboard"
      : `${boardTitle} — Collaboard`;
  }, [boardTitle, isNotFound]);

  if (isNotFound) {
    return <NotFoundPage />;
  }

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
            const elements = getLocalElements() ?? [];
            const collaborators = getRemoteCollaborators();
            if (
              elements?.length > 0 ||
              (collaborators && collaborators.size > 0)
            ) {
              api.updateScene({
                ...(elements.length > 0 ? { elements } : {}),
                ...(collaborators && collaborators.size > 0
                  ? { collaborators }
                  : {}),
              });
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
        onChange={(elements, appState) => {
          pushLocalElements([...elements]);
          updateLocalSelection(appState.selectedElementIds);
        }}
        onPointerUpdate={payload => {
          updateLocalPointer(payload.pointer);
        }}
      >
        <MainMenu>
          <MainMenu.Item onSelect={handleBackToHome}>
            <House />
            Back to Home Page
          </MainMenu.Item>
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.LoadScene />
          <MainMenu.DefaultItems.ToggleTheme />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
          <MainMenu.DefaultItems.ClearCanvas />
        </MainMenu>
      </Excalidraw>
    </div>
  );
}
