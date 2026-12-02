import type { CreateBoardResponse } from "@collaboard/shared";

export async function createBoard(): Promise<CreateBoardResponse> {
  const res = await fetch("/api/boards", { method: "POST" });

  if (!res.ok) {
    throw new Error(`Failed to create board (${res.status})`);
  }

  return (await res.json()) as CreateBoardResponse;
}
