import { Router } from "express";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { HttpError } from "../utils/http-error.js";

const router = Router();
const allowedTypes = new Set([
  "image/jpeg", "image/png", "image/webp",
  "application/pdf", "text/plain",
  "audio/mpeg", "audio/mp4", "video/mp4",
]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const accepted = allowedTypes.has(file.mimetype);
    callback(accepted ? null : new HttpError(415, "File type is not allowed", "UNSUPPORTED_FILE"), accepted);
  },
});
if (env.cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

router.post("/messages/:messageId/attachments", requireAuth, upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) throw new HttpError(400, "File is required", "FILE_REQUIRED");
    if (!env.cloudinaryEnabled) throw new HttpError(503, "File storage is not configured", "STORAGE_NOT_CONFIGURED");
    if (!env.FILE_SCAN_URL || !env.FILE_SCAN_TOKEN) {
      throw new HttpError(503, "File scanning is not configured; uploads are disabled", "SCANNER_NOT_CONFIGURED");
    }

    const message = await prisma.message.findUnique({
      where: { id: req.params.messageId },
      select: { id: true, conversationId: true },
    });
    if (!message) throw new HttpError(404, "Message not found", "MESSAGE_NOT_FOUND");
    const conversation = await prisma.conversation.findUnique({
      where: { id: message.conversationId },
      select: { encryptionMode: true },
    });
    if (conversation?.encryptionMode === "e2ee") {
      throw new HttpError(
        409,
        "Encrypted attachments are not enabled until the mobile client encrypts files before upload",
        "E2EE_ATTACHMENTS_NOT_READY",
      );
    }
    const member = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: message.conversationId, userId: req.user.id } },
      select: { id: true },
    });
    if (!member) throw new HttpError(404, "Message not found", "MESSAGE_NOT_FOUND");

    const scanResponse = await fetch(env.FILE_SCAN_URL, {
      method: "POST",
      headers: {
        authorization: "Bearer " + env.FILE_SCAN_TOKEN,
        "content-type": req.file.mimetype,
        "x-file-name": encodeURIComponent(req.file.originalname.slice(0, 180)),
      },
      body: req.file.buffer,
      signal: AbortSignal.timeout(20000),
    });
    if (!scanResponse.ok) throw new HttpError(503, "File scanner is unavailable", "SCANNER_UNAVAILABLE");
    const scanResult = await scanResponse.json().catch(() => null);
    if (scanResult?.clean !== true) throw new HttpError(415, "File did not pass security scanning", "FILE_REJECTED");

    const stored = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        folder: "glasschat/attachments",
        resource_type: "raw",
        type: "authenticated",
        use_filename: false,
        unique_filename: true,
      }, (error, result) => error ? reject(error) : resolve(result));
      stream.end(req.file.buffer);
    });

    let attachment;
    try {
      attachment = await prisma.attachment.create({
        data: {
          messageId: message.id,
          uploadedById: req.user.id,
          provider: "cloudinary",
          publicId: stored.public_id,
          url: null,
          originalName: req.file.originalname.slice(0, 180),
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
          scanStatus: "clean",
        },
        select: {
          id: true, messageId: true, originalName: true, mimeType: true,
          sizeBytes: true, scanStatus: true, createdAt: true,
        },
      });
    } catch (databaseError) {
      await cloudinary.uploader.destroy(stored.public_id, { resource_type: "raw", type: "authenticated" })
        .catch(cleanupError => {
          req.log?.error?.({ err: cleanupError, publicId: stored.public_id }, "Orphaned attachment cleanup failed");
        });
      throw databaseError;
    }
    const updatedMessage = await prisma.message.findUnique({
      where: { id: message.id },
      include: {
        sender: { select: { id: true, name: true, image: true, username: true } },
        receipts: { select: { userId: true, deliveredAt: true, readAt: true } },
        attachments: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true, scanStatus: true, createdAt: true } },
      },
    });
    req.app.get("io")?.to("conversation:" + message.conversationId).emit("message:updated", updatedMessage);
    res.status(201).json({ success: true, data: { attachment } });
  } catch (error) {
    next(error);
  }
});

router.get("/:attachmentId/download", requireAuth, async (req, res, next) => {
  try {
    const attachment = await prisma.attachment.findUnique({
      where: { id: req.params.attachmentId },
      select: {
        id: true, publicId: true, originalName: true, scanStatus: true,
        message: { select: { conversationId: true } },
      },
    });
    if (!attachment || attachment.scanStatus !== "clean" || !attachment.message) {
      throw new HttpError(404, "Attachment not found", "ATTACHMENT_NOT_FOUND");
    }
    const membership = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId: attachment.message.conversationId,
          userId: req.user.id,
        },
      },
      select: { id: true },
    });
    if (!membership) throw new HttpError(404, "Attachment not found", "ATTACHMENT_NOT_FOUND");

    const extension = attachment.originalName.includes(".")
      ? attachment.originalName.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "")
      : "";
    const signedUrl = cloudinary.utils.private_download_url(
      attachment.publicId,
      extension,
      {
        resource_type: "raw",
        type: "authenticated",
        expires_at: Math.floor(Date.now() / 1000) + 300,
      },
    );
    res.json({ success: true, data: { url: signedUrl, expiresInSeconds: 300 } });
  } catch (error) {
    next(error);
  }
});

export default router;
