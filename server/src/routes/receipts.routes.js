import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { HttpError } from "../utils/http-error.js";

const router = Router();
router.use(requireAuth);

// A recipient can acknowledge delivery/read state only for messages in a conversation they joined.
router.put("/messages/:messageId/:state", asyncHandler(async (req, res) => {
  const { state } = z.object({ state: z.enum(["delivered", "read"]) }).parse(req.params);
  const message = await prisma.message.findUnique({
    where: { id: req.params.messageId },
    select: { id: true, senderId: true, conversationId: true },
  });
  if (!message) throw new HttpError(404, "Message not found", "MESSAGE_NOT_FOUND");
  if (message.senderId === req.user.id) {
    throw new HttpError(400, "Sender cannot acknowledge their own message", "INVALID_RECEIPT");
  }
  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId: message.conversationId, userId: req.user.id } },
    select: { id: true },
  });
  if (!membership) throw new HttpError(404, "Message not found", "MESSAGE_NOT_FOUND");

  const now = new Date();
  const receipt = await prisma.messageReceipt.upsert({
    where: { messageId_userId: { messageId: message.id, userId: req.user.id } },
    create: {
      messageId: message.id,
      userId: req.user.id,
      deliveredAt: now,
      ...(state === "read" ? { readAt: now } : {}),
    },
    update: state === "read"
      ? { deliveredAt: now, readAt: now }
      : { deliveredAt: now },
  });
  res.json({ success: true, data: { receipt } });
}));

router.put("/conversations/:conversationId/read", asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId: req.user.id } },
    select: { id: true },
  });
  if (!membership) throw new HttpError(404, "Conversation not found", "CONVERSATION_NOT_FOUND");

  const now = new Date();
  const unread = await prisma.message.findMany({
    where: { conversationId, senderId: { not: req.user.id }, receipts: { none: { userId: req.user.id, readAt: { not: null } } } },
    select: { id: true },
    take: 500,
  });
  if (unread.length) {
    await prisma.$transaction(unread.map(({ id }) => prisma.messageReceipt.upsert({
      where: { messageId_userId: { messageId: id, userId: req.user.id } },
      create: { messageId: id, userId: req.user.id, deliveredAt: now, readAt: now },
      update: { deliveredAt: now, readAt: now },
    })));
  }
  res.json({ success: true, data: { updated: unread.length, readAt: now } });
}));

export default router;
