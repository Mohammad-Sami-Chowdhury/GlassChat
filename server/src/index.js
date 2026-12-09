import { createServer } from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./config/prisma.js";
import { attachSocketServer } from "./socket/index.js";
import logger from "./config/logger.js";

const server = createServer(app);
const io = attachSocketServer(server);
app.set("io", io);

let closing = false;

async function shutdown(signal, exitCode = 0) {
  if (closing) return;
  closing = true;
  logger.info({ signal }, "Graceful shutdown");

  const timer = setTimeout(() => process.exit(1), 10000);
  timer.unref();

  server.close(async error => {
    try {
      await disconnectDatabase();
      clearTimeout(timer);
      if (error) throw error;
      process.exit(exitCode);
    } catch (shutdownError) {
      logger.error({ err: shutdownError }, "Shutdown failed");
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", error => {
  logger.fatal({ err: error }, "Unhandled rejection");
  shutdown("unhandledRejection", 1);
});
process.on("uncaughtException", error => {
  logger.fatal({ err: error }, "Uncaught exception");
  process.exit(1);
});

try {
  await connectDatabase();
  server.listen(env.PORT, "0.0.0.0", () => {
    logger.info({ port: env.PORT, mode: env.NODE_ENV }, "GlassChat API ready");
  });
} catch (error) {
  logger.fatal({ err: error }, "Startup failed");
  await disconnectDatabase().catch(() => {});
  process.exit(1);
}
