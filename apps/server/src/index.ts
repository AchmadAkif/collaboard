import { createServer } from "./server.js";

const port = Number(process.env.PORT ?? 1234);
const address = process.env.HOST ?? "0.0.0.0";
const server = createServer({ port, address });

await server.listen();
console.log(`Collaboard server listening on http://localhost:${port}`);

const shutdown = async () => {
  await server.destroy();
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
