import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./config/env.js";
import logger from "./config/logger.js";
import { authHandler } from "./auth/index.js";
import health from "./routes/health.routes.js";
import users from "./routes/user.routes.js";
import chats from "./routes/chat.routes.js";
import contacts from "./routes/contact.routes.js";
import uploads from "./routes/upload.routes.js";
import attachments from "./routes/attachments.routes.js";
import video from "./routes/video.routes.js";
import receipts from "./routes/receipts.routes.js";
import pushDevices from "./routes/push-devices.routes.js";
import keyBundles from "./routes/key-bundles.routes.js";
import { authRateLimit, distributedRateLimit } from "./middleware/distributed-rate-limit.js";
import { notFoundHandler, errorHandler } from "./middleware/error-handler.js";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || env.origins.includes(origin)) return callback(null, true);
    callback(new Error("Origin is not allowed by CORS"));
  },
  credentials: true,
}));
app.use(pinoHttp({ logger, redact: ["req.headers.cookie", "req.headers.authorization"] }));
app.use("/api/auth", authRateLimit);\napp.all("/api/auth/*splat", authHandler);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.get("/", (req, res) => res.json({ success: true, data: { name: "GlassChat API", version: "1.0.0" } }));
app.use("/health", health);
app.use(env.API_BASE_PATH, distributedRateLimit);
app.use(env.API_BASE_PATH, users);
app.use(env.API_BASE_PATH, chats);
app.use(env.API_BASE_PATH, receipts);
app.use(env.API_BASE_PATH + "/push-devices", pushDevices);
app.use(env.API_BASE_PATH + "/key-bundles", keyBundles);
app.use(env.API_BASE_PATH + "/attachments", attachments);
app.use(env.API_BASE_PATH + "/contacts", contacts);
app.use(env.API_BASE_PATH + "/uploads", uploads);
app.use(env.API_BASE_PATH + "/video", video);
app.use(notFoundHandler);
app.use(errorHandler);
export default app;
