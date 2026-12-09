import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import multer from "multer";
import { HttpError } from "../utils/http-error.js";
import { env } from "../config/env.js";
import logger from "../config/logger.js";

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid request data", details: err.issues },
    });
  }

  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === "LIMIT_FILE_SIZE";
    const tooMany = ["LIMIT_FILE_COUNT", "LIMIT_UNEXPECTED_FILE"].includes(err.code);
    return res.status(tooLarge ? 413 : 400).json({
      success: false,
      error: {
        code: tooLarge ? "FILE_TOO_LARGE" : tooMany ? "TOO_MANY_FILES" : "UPLOAD_INVALID",
        message: tooLarge ? "Uploaded file exceeds the allowed size" : "Invalid upload",
      },
    });
  }

  if (err?.code === "P2002") {
    return res.status(409).json({
      success: false,
      error: { code: "RESOURCE_CONFLICT", message: "A record with these details already exists" },
    });
  }

  if (err?.code === "P2025") {
    return res.status(404).json({
      success: false,
      error: { code: "RESOURCE_NOT_FOUND", message: "Requested resource was not found" },
    });
  }

  const status = err instanceof HttpError ? err.statusCode : 500;
  const code = err instanceof HttpError ? err.code : "INTERNAL_SERVER_ERROR";

  if (status >= 500) logger.error({ err, path: req.originalUrl }, "Request failed");

  return res.status(status).json({
    success: false,
    error: {
      code,
      message: status >= 500 && env.NODE_ENV === "production"
        ? "Something went wrong"
        : (err.message || "Request failed"),
    },
  });
}
