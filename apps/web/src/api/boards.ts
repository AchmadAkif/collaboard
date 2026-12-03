import type { CreateBoardResponse } from "@collaboard/shared";

export async function createBoard(
  timeoutMs = 10_000
): Promise<CreateBoardResponse> {
  try {
    const res = await fetch("/api/boards", {
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`Failed to create new board (${res.status}).`);
    }

    return (await res.json()) as CreateBoardResponse;
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("Request timed out. Please try again.");
    }
    throw error;
  }
}
