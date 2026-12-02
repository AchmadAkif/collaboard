import { useParams } from "react-router";

export function BoardPage() {
  const { boardId } = useParams<{ boardId: string }>();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-slate-900">
      <h1 className="text-2xl font-semibold">Board</h1>
      <p className="mt-2 font-mono text-sm text-slate-600">{boardId}</p>
    </main>
  );
}
