import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env.js";
import logger from "../config/logger.js";

if (env.cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

// Preserve metadata when provider deletion fails so an operational cleanup job can retry it.
export async function deleteMessageAndAttachments(prisma, messageId) {
  const attachments = await prisma.$transaction(async tx => {
    const rows = await tx.attachment.findMany({
      where: { messageId },
      select: { id: true, provider: true, publicId: true },
    });
    await tx.attachment.updateMany({
      where: { messageId },
      data: { scanStatus: "cleanup_pending" },
    });
    await tx.message.delete({ where: { id: messageId } });
    return rows;
  });

  for (const attachment of attachments) {
    try {
      if (attachment.provider === "cloudinary" && env.cloudinaryEnabled) {
        await cloudinary.uploader.destroy(attachment.publicId, {
          resource_type: "raw",
          type: "authenticated",
        });
      } else {
        logger.warn({ attachmentId: attachment.id, provider: attachment.provider }, "Attachment requires provider cleanup");
        continue;
      }
      await prisma.attachment.delete({ where: { id: attachment.id } });
    } catch (error) {
      logger.error({ err: error, attachmentId: attachment.id }, "Attachment cleanup remains pending");
    }
  }
}
