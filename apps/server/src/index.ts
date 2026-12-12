import { resolve } from "node:path";
import { createServer } from "./server.js";

const port = Number(process.env.PORT ?? 1234);
const address = process.env.HOST ?? "0.0.0.0";

const defaultStaticDir =
  process.env.NODE_ENV === "production"
    ? resolve(import.meta.dirname, "../../web/dist")
    : undefined;

const staticDir = process.env.STATIC_DIR ?? defaultStaticDir;
const dbPath = process.env.DATABASE_PATH;
const server = createServer({ port, address, staticDir, dbPath });

await server.listen();
console.log(`Collaboard server listening on http://localhost:${port}`);

let shuttingDown = false;

const shutdown = async (signal: NodeJS.Signals) => {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  try {
    console.log(`Received ${signal}, flushing Boards and shutting down...`);
    await server.destroy();
    process.exit(0);
  } catch (error) {
    console.error("Failed to shut down cleanly:", error);
    process.exit(1);
  }
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
