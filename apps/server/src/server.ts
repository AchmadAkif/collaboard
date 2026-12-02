import { Server } from "@hocuspocus/server";
import type { HealthResponse } from "@collaboard/shared";

export interface ServerOptions {
  port?: number;
  address?: string;
  quiet?: boolean;
  stopOnSignals?: boolean;
}

export function createServer(options: ServerOptions = {}) {
  const {
    port = 1234,
    address = "127.0.0.1",
    quiet = false,
    stopOnSignals = false,
  } = options;

  return new Server({
    port,
    address,
    quiet,
    stopOnSignals,
    async onRequest({ request, response }) {
      const url = new URL(request.url ?? "/", "http://localhost");

      if (request.method === "GET" && url.pathname === "/health") {
        const body: HealthResponse = { status: "ok" };
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify(body));
        throw null;
      }
    },
  });
}
