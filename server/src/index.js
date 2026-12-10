import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { readFileSync } from "node:fs";
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase, prisma } from "./config/prisma.js";
import { attachSocketServer } from "./socket/index.js";
import logger from "./config/logger.js";
import { retryPendingAttachmentCleanup } from "./services/attachment.service.js";

if (Boolean(env.HTTPS_KEY_PATH) !== Boolean(env.HTTPS_CERT_PATH)) {
  throw new Error("Set both HTTPS_KEY_PATH and HTTPS_CERT_PATH, or leave both empty.");
}

const server = env.HTTPS_KEY_PATH
  ? createHttpsServer({
      key: readFileSync(env.HTTPS_KEY_PATH),
      cert: readFileSync(env.HTTPS_CERT_PATH),
    }, app)
  : createServer(app);
const io = attachSocketServer(server);
app.set("io", io);

let closing = false;
let attachmentCleanupTimer;

async function shutdown(signal, exitCode = 0) {
  if (closing) return;
  closing = true;
  logger.info({ signal }, "Graceful shutdown");

  if (attachmentCleanupTimer) clearInterval(attachmentCleanupTimer);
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
  await retryPendingAttachmentCleanup(prisma).catch(error => logger.error({ err: error }, "Initial attachment cleanup failed"));
  attachmentCleanupTimer = setInterval(() => {
    retryPendingAttachmentCleanup(prisma).catch(error => logger.error({ err: error }, "Scheduled attachment cleanup failed"));
  }, 60_000);
  attachmentCleanupTimer.unref();
  server.listen(env.PORT, "0.0.0.0", () => {
    logger.info({ port: env.PORT, mode: env.NODE_ENV, protocol: env.HTTPS_KEY_PATH ? "https" : "http" }, "GlassChat API ready");
  });
} catch (error) {
  logger.fatal({ err: error }, "Startup failed");
  await disconnectDatabase().catch(() => {});
  process.exit(1);
}
