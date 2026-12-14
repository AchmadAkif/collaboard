import type { WebSocketStatus } from "@hocuspocus/provider";

export type ConnectionState = "connecting" | "connected" | "reconnecting";

export function deriveConnectionState(
  status: WebSocketStatus,
  hasConnectedOnce: boolean
): ConnectionState {
  if (status === "connected") {
    return "connected";
  }
  return hasConnectedOnce ? "reconnecting" : "connecting";
}
