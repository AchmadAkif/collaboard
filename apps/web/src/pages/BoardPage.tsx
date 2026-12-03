import { Suspense, lazy } from "react";
import { useParams } from "react-router";
import CanvasHeader from "@/components/CanvasHeader";

const BoardCanvas = lazy(() =>
  import("@/components/BoardCanvas").then(module => ({
    default: module.BoardCanvas,
  }))
);

function BoardLoadingFallback() {
  return (
    <main
      role="status"
      aria-live="polite"
      className="flex h-dvh w-screen items-center justify-center bg-background text-sm text-muted-foreground"
    >
      Loading board...
    </main>
  );
}

export function BoardPage() {
  const { boardId = "" } = useParams<{ boardId: string }>();

  return (
    <Suspense fallback={<BoardLoadingFallback />}>
      <BoardCanvas boardId={boardId} />
    </Suspense>
  );
}
