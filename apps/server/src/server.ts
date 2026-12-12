import { createServer as createHttpServer } from "node:http";
import express from "express";
import { nanoid } from "nanoid";
import { Hocuspocus } from "@hocuspocus/server";
import { WebSocketServer } from "ws";
import {
  DEFAULT_BOARD_TITLE,
  BOARD_NOT_FOUND_REASON,
} from "@collaboard/shared";
import { createDb } from "./db.js";
import { resolve } from "node:path";
import { createBoardDatabaseExtension } from "./persistence.js";

import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Express } from "express";
import type { RawData } from "ws";
import type { HealthResponse, CreateBoardResponse } from "@collaboard/shared";
import type { Database as SqliteDatabase } from "better-sqlite3";

export interface ServerOptions {
  port?: number;
  address?: string;
  quiet?: boolean;
  dbPath?: string;
  staticDir?: string;
  debounce?: number;
  maxDebounce?: number;
}

export interface CollaboardServer {
  app: Express;
  httpServer: HttpServer;
  hocuspocus: Hocuspocus;
  wss: WebSocketServer;
  readonly address: AddressInfo;
  listen: () => Promise<AddressInfo>;
  destroy: () => Promise<void>;
  db: SqliteDatabase;
}

function toFetchRequest(req: IncomingMessage): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") {
      headers.set(key, value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    }
  }

  return new Request(
    `http://${req.headers.host ?? "localhost"}${req.url ?? "/ws"}`,
    {
      method: req.method ?? "GET",
      headers,
    }
  );
}

function toUint8Array(data: RawData): Uint8Array {
  if (data instanceof Uint8Array) {
    return data;
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data);
  }
  return new Uint8Array(data);
}

export function createServer(options: ServerOptions = {}): CollaboardServer {
  const {
    port = 1234,
    address = "127.0.0.1",
    quiet = false,
    dbPath,
    staticDir,
    debounce,
    maxDebounce,
  } = options;

  const app = express();
  app.use(express.json());
  const db = createDb(dbPath);

  app.get("/health", (_req, res) => {
    const body: HealthResponse = { status: "ok" };
    res.status(200).json(body);
  });

  const insertBoard = db.prepare(
    "INSERT INTO boards (id, title, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
  );

  const boardExists = db.prepare<[string], { found: 1 }>(
    "SELECT 1 AS found FROM boards WHERE id = ?"
  );

  app.post("/api/boards", (_req, res) => {
    const id = nanoid();
    const title = DEFAULT_BOARD_TITLE;
    const now = new Date().toISOString();

    insertBoard.run(id, title, null, now, now);

    const body: CreateBoardResponse = {
      id,
      title,
      createdAt: now,
      updatedAt: now,
    };
    res.status(201).json(body);
  });

  if (staticDir) {
    const resolvedStaticDir = resolve(staticDir);
    const indexHtmlPath = resolve(resolvedStaticDir, "index.html");

    app.use(express.static(resolvedStaticDir));

    app.use((req, res, next) => {
      if (
        req.method !== "GET" ||
        req.path === "/api" ||
        req.path.startsWith("/api/") ||
        req.path === "/ws" ||
        req.path.startsWith("/ws/")
      ) {
        next();
        return;
      }

      res.sendFile(indexHtmlPath);
    });
  }

  const hocuspocus = new Hocuspocus({
    quiet,
    debounce,
    maxDebounce,
    extensions: [createBoardDatabaseExtension(db)],
    async onConnect({ documentName }) {
      if (!boardExists.get(documentName)) {
        throw { reason: BOARD_NOT_FOUND_REASON };
      }
    },
  });
  const httpServer = createHttpServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/ws" && !url.pathname.startsWith("/ws/")) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, ws => {
      const connection = hocuspocus.handleConnection(ws, toFetchRequest(req));

      ws.on("message", (data: RawData) => {
        connection.handleMessage(toUint8Array(data));
      });
      ws.on("pong", () => {
        connection.touch();
      });
      ws.on("close", (code, reason) => {
        connection.handleClose({ code, reason: reason.toString() });
      });
    });
  });

  let destroyPromise: Promise<void> | null = null;

  return {
    app,
    httpServer,
    hocuspocus,
    wss,
    db,
    get address() {
      const addr = httpServer.address();
      if (!addr || typeof addr === "string") {
        throw new Error("Server is not listening on a TCP port");
      }
      return addr;
    },
    listen() {
      return new Promise<AddressInfo>((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(port, address, () => {
          httpServer.off("error", reject);
          const addr = httpServer.address();
          if (!addr || typeof addr === "string") {
            reject(new Error("Server failed to bind to a TCP port"));
            return;
          }
          resolve(addr);
        });
      });
    },
    destroy() {
      destroyPromise ??= (async () => {
        // 1. Stop accepting new HTTP/WebSocket connections immediately
        const httpClosePromise = httpServer.listening
          ? new Promise<void>((resolve, reject) => {
              httpServer.close(err => (err ? reject(err) : resolve()));
            })
          : Promise.resolve();

        // 2. Disconnect Participants, flush all pending debounced Board writes,
        //    and wait until every Board has finished storing and unloaded
        await new Promise<void>(resolve => {
          if (hocuspocus.getDocumentsCount() === 0) {
            resolve();
            return;
          }

          hocuspocus.configuration.extensions.push({
            async afterUnloadDocument({ instance }) {
              if (instance.getDocumentsCount() === 0) {
                resolve();
              }
            },
          });

          hocuspocus.closeConnections();
          hocuspocus.flushPendingStores();
        });

        // 3. Run Hocuspocus onDestroy hooks, close WS + HTTP servers, then close SQLite last
        await hocuspocus.hooks("onDestroy", { instance: hocuspocus });
        for (const client of wss.clients) {
          client.terminate();
        }
        await new Promise<void>(resolve => {
          wss.close(() => resolve());
        });
        await httpClosePromise;
        if (db.open) {
          db.close();
        }
      })();

      return destroyPromise;
    },
  };
}
