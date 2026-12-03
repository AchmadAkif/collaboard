import { useState } from "react";
import { useNavigate } from "react-router";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { BOARD_ROUTE_PREFIX } from "@collaboard/shared";
import { Button } from "@/components/ui/button";
import { createBoard } from "../api/boards";

export function HomePage() {
  const navigate = useNavigate();
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleNewBoard() {
    setIsCreating(true);
    setError(null);
    try {
      const board = await createBoard();
      navigate(`${BOARD_ROUTE_PREFIX}/${board.id}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setError(message);
      toast.error(message);
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-slate-900">
      <div className="max-w-md text-center">
        <h1 className="text-4xl font-semibold tracking-tight">Collaboard</h1>
        <p className="mt-3 text-base text-slate-600">
          Real-time collaborative whiteboard via shareable links.
        </p>
        <Button
          type="button"
          size="lg"
          onClick={handleNewBoard}
          disabled={isCreating}
          className="mt-6"
        >
          {isCreating ? <Loader2 className="animate-spin" /> : <Plus />}
          {isCreating ? "Creating..." : "New Board"}
        </Button>
      </div>
    </main>
  );
}
