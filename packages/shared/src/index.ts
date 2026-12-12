export const DEFAULT_BOARD_TITLE = "Untitled Board";
export const BOARD_ROUTE_PREFIX = "/b";
export const BOARD_NOT_FOUND_REASON = "board-not-found";

export interface HealthResponse {
  status: "ok";
}

export interface CreateBoardResponse {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}
