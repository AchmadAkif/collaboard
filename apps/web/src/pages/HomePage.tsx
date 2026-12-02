import { useState } from "react";
import { useNavigate } from "react-router";
import { BOARD_ROUTE_PREFIX } from "@collaboard/shared";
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
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong");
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
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        <button
          type="button"
          onClick={handleNewBoard}
          disabled={isCreating}
          className="mt-6 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {isCreating ? "Creating..." : "New Board"}
        </button>
      </div>
    </main>
  );
}
