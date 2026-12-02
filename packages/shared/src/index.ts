export const DEFAULT_BOARD_TITLE = "Untitled Board";
export const BOARD_ROUTE_PREFIX = "/b";

export interface HealthResponse {
  status: "ok";
}

export interface CreateBoardResponse {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}
