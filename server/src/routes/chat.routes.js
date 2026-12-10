import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { HttpError } from "../utils/http-error.js";
import { sendNewMessagePush } from "../services/push.service.js";
import { serializableTransaction } from "../utils/prisma-transaction.js";
import { deleteMessageAndAttachments } from "../services/attachment.service.js";

const r = Router();
r.use(requireAuth);

const messageInclude = { sender: { select: { id: true, name: true, image: true, username: true } }, receipts: { select: { userId: true, deliveredAt: true, readAt: true } }, attachments: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true, scanStatus: true, createdAt: true } } };
async function requireMembership(conversationId, userId) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true },
  });
  if (!member) throw new HttpError(404, "Conversation not found", "CONVERSATION_NOT_FOUND");
}

r.put("/conversations/:id/encryption", asyncHandler(async (req, res) => {
  await requireMembership(req.params.id, req.user.id);
  await serializableTransaction(prisma, async tx => {
    const conversation = await tx.conversation.findUnique({
      where: { id: req.params.id },
      include: { members: { select: { userId: true } } },
    });
    if (!conversation) throw new HttpError(404, "Conversation not found", "CONVERSATION_NOT_FOUND");
    if (conversation.encryptionMode === "e2ee") return;
    const existingMessages = await tx.message.count({ where: { conversationId: req.params.id } });
    if (existingMessages > 0) {
      throw new HttpError(409, "Enable E2EE before sending the first message; create a new conversation to avoid mixing plaintext history", "E2EE_REQUIRES_NEW_CONVERSATION");
    }
    const memberIds = conversation.members.map(member => member.userId);
    const devices = await tx.deviceKeyBundle.findMany({
      where: { userId: { in: memberIds } }, select: { userId: true },
    });
    const usersWithKeys = new Set(devices.map(device => device.userId));
    if (memberIds.some(id => !usersWithKeys.has(id))) {
      throw new HttpError(409, "Every conversation member must register an encryption device first", "E2EE_KEYS_MISSING");
    }
    await tx.conversation.update({ where: { id: req.params.id }, data: { encryptionMode: "e2ee" } });
  });
  res.json({ success: true, data: { encryptionMode: "e2ee" } });
}));

r.get("/conversations", asyncHandler(async (req, res) => {
  const rows = await prisma.conversation.findMany({
    where: { members: { some: { userId: req.user.id } } },
    include: {
      members: { include: { user: { select: { id: true, name: true, image: true, username: true } } } },
      messages: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, include: messageInclude },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  const conversations = await Promise.all(rows.map(async conversation => ({
    ...conversation,
    unreadCount: await prisma.message.count({
      where: {
        conversationId: conversation.id,
        senderId: { not: req.user.id },
        receipts: { none: { userId: req.user.id, readAt: { not: null } } },
      },
    }),
  })));
  res.json({ success: true, data: { conversations } });
}));

r.post("/conversations", asyncHandler(async (req, res) => {
  const { memberIds, title } = z.object({
    memberIds: z.array(z.string().min(1)).min(1).max(49),
    title: z.string().trim().min(1).max(80).optional(),
  }).parse(req.body);
  const ids = [...new Set([req.user.id, ...memberIds])];
  if (ids.length < 2) throw new HttpError(400, "A conversation needs at least one other member", "CONVERSATION_MEMBER_REQUIRED");
  const found = await prisma.user.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw new HttpError(400, "Unknown member", "USER_NOT_FOUND");
  const directKey = ids.length === 2 ? JSON.stringify([...ids].sort()) : null;
  if (directKey) {
    const includeMembers = { members: { include: { user: { select: { id: true, name: true, image: true, username: true } } } } };
    let existing = await prisma.conversation.findUnique({ where: { directKey }, include: includeMembers });
    if (!existing) {
      existing = await prisma.conversation.findFirst({
        where: {
          isGroup: false,
          AND: ids.map(userId => ({ members: { some: { userId } } })),
          members: { every: { userId: { in: ids } } },
        },
        include: includeMembers,
      });
      if (existing && !existing.directKey) {
        try {
          existing = await prisma.conversation.update({
            where: { id: existing.id }, data: { directKey }, include: includeMembers,
          });
        } catch (error) {
          if (error?.code !== "P2002") throw error;
          existing = await prisma.conversation.findUnique({ where: { directKey }, include: includeMembers });
        }
      }
    }
    if (existing) return res.json({ success: true, data: { conversation: existing, existing: true } });
  }
  let conversation;
  try {
    conversation = await prisma.conversation.create({
    data: { title, isGroup: ids.length > 2, directKey, members: { create: ids.map(userId => ({ userId })) } },
    include: { members: { include: { user: { select: { id: true, name: true, image: true, username: true } } } } },
    });
  } catch (error) {
    if (directKey && error?.code === "P2002") {
      conversation = await prisma.conversation.findUnique({ where: { directKey }, include: { members: { include: { user: { select: { id: true, name: true, image: true, username: true } } } } } });
      if (conversation) return res.json({ success: true, data: { conversation, existing: true } });
    }
    throw error;
  }
  // A newly-created conversation must be joined by every connected member immediately.
  // Otherwise the recipient is not in the conversation room until they reload or open it.
  const io = req.app.get("io");
  if (io) {
    for (const memberId of ids) {
      io.in("user:" + memberId).socketsJoin("conversation:" + conversation.id);
    }
  }
  res.status(201).json({ success: true, data: { conversation, existing: false } });
}));

r.get("/conversations/:id/messages", asyncHandler(async (req, res) => {
  const q = z.object({
    cursor: z.string().min(1).max(100).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(30),
  }).parse(req.query);
  await requireMembership(req.params.id, req.user.id);
  if (q.cursor) {
    const cursorMessage = await prisma.message.findFirst({ where: { id: q.cursor, conversationId: req.params.id }, select: { id: true } });
    if (!cursorMessage) throw new HttpError(400, "Invalid message cursor", "INVALID_CURSOR");
  }
  const rows = await prisma.message.findMany({
    where: { conversationId: req.params.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: q.limit,
    ...(q.cursor ? { skip: 1, cursor: { id: q.cursor } } : {}),
    include: messageInclude,
  });
  const nextCursor = rows.length === q.limit ? rows.at(-1)?.id ?? null : null;
  res.json({ success: true, data: { messages: rows.reverse(), nextCursor } });
}));

r.post("/conversations/:id/messages", asyncHandler(async (req, res) => {
  await requireMembership(req.params.id, req.user.id);
  const conversation = await prisma.conversation.findUnique({
    where: { id: req.params.id }, select: { encryptionMode: true },
  });
  const common = z.object({ clientId: z.string().trim().min(1).max(80).optional() });
  let messageData;
  if (conversation?.encryptionMode === "e2ee") {
    const input = common.extend({
      encryptedPayload: z.string().min(32).max(100000),
      encryptionVersion: z.literal(1),
      senderDeviceId: z.string().trim().min(1).max(160),
    }).parse(req.body);
    const senderDevice = await prisma.deviceKeyBundle.findUnique({
      where: { userId_deviceId: { userId: req.user.id, deviceId: input.senderDeviceId } },
      select: { deviceId: true },
    });
    if (!senderDevice) throw new HttpError(409, "Sender encryption device is not registered", "SENDER_DEVICE_NOT_REGISTERED");
    messageData = {
      conversationId: req.params.id, senderId: req.user.id, body: null,
      encryptedPayload: input.encryptedPayload, encryptionVersion: input.encryptionVersion,
      senderDeviceId: input.senderDeviceId, isEncrypted: true, clientId: input.clientId,
    };
  } else {
    const input = common.extend({ body: z.string().trim().min(1).max(5000) }).parse(req.body);
    messageData = { conversationId: req.params.id, senderId: req.user.id, body: input.body, clientId: input.clientId };
  }
  let result;
  try {
    result = await serializableTransaction(prisma, async tx => {
      const current = await tx.conversation.findUnique({
        where: { id: req.params.id }, select: { encryptionMode: true },
      });
      if (!current) throw new HttpError(404, "Conversation not found", "CONVERSATION_NOT_FOUND");
      if ((current.encryptionMode === "e2ee") !== Boolean(messageData.isEncrypted)) {
        throw new HttpError(409, "Conversation encryption mode changed; retry with the correct message format", "ENCRYPTION_MODE_CHANGED");
      }
      if (messageData.clientId) {
        const previous = await tx.message.findUnique({
          where: { senderId_clientId: { senderId: req.user.id, clientId: messageData.clientId } },
          include: messageInclude,
        });
        if (previous) {
          if (previous.conversationId !== req.params.id) {
            throw new HttpError(409, "clientId was already used for another conversation", "CLIENT_ID_CONFLICT");
          }
          return { message: previous, created: false };
        }
      }
      const created = await tx.message.create({ data: messageData, include: messageInclude });
      await tx.conversation.update({ where: { id: req.params.id }, data: { updatedAt: new Date() } });
      return { message: created, created: true };
    });
  } catch (error) {
    if (error?.code !== "P2002" || !messageData.clientId) throw error;
    const previous = await prisma.message.findUnique({
      where: { senderId_clientId: { senderId: req.user.id, clientId: messageData.clientId } },
      include: messageInclude,
    });
    if (!previous || previous.conversationId !== req.params.id) {
      throw new HttpError(409, "clientId was already used for another conversation", "CLIENT_ID_CONFLICT");
    }
    result = { message: previous, created: false };
  }
  if (result.created) {
    req.app.get("io")?.to("conversation:" + req.params.id).emit("message:new", result.message);
    void sendNewMessagePush({ conversationId: req.params.id, senderId: req.user.id });
  }
  res.status(result.created ? 201 : 200).json({ success: true, data: { message: result.message, duplicate: !result.created } });
}));

r.patch("/messages/:messageId", asyncHandler(async (req, res) => {
  const existing = await prisma.message.findUnique({ where: { id: req.params.messageId } });
  if (!existing || existing.senderId !== req.user.id) throw new HttpError(404, "Message not found", "MESSAGE_NOT_FOUND");
  await requireMembership(existing.conversationId, req.user.id);

  let data;
  if (existing.isEncrypted) {
    const input = z.object({
      encryptedPayload: z.string().min(32).max(100000),
      encryptionVersion: z.literal(1),
      senderDeviceId: z.string().trim().min(1).max(160),
    }).parse(req.body);
    const senderDevice = await prisma.deviceKeyBundle.findUnique({
      where: { userId_deviceId: { userId: req.user.id, deviceId: input.senderDeviceId } },
      select: { deviceId: true },
    });
    if (!senderDevice) throw new HttpError(409, "Sender encryption device is not registered", "SENDER_DEVICE_NOT_REGISTERED");
    data = {
      body: null,
      encryptedPayload: input.encryptedPayload,
      encryptionVersion: input.encryptionVersion,
      senderDeviceId: input.senderDeviceId,
    };
  } else {
    const input = z.object({ body: z.string().trim().min(1).max(5000) }).parse(req.body);
    data = { body: input.body };
  }

  const message = await prisma.message.update({
    where: { id: existing.id },
    data,
    include: messageInclude,
  });
  req.app.get("io")?.to("conversation:" + existing.conversationId).emit("message:updated", message);
  res.json({ success: true, data: { message } });
}));

r.delete("/messages/:messageId", asyncHandler(async (req, res) => {
  const existing = await prisma.message.findUnique({ where: { id: req.params.messageId } });
  if (!existing || existing.senderId !== req.user.id) throw new HttpError(404, "Message not found", "MESSAGE_NOT_FOUND");
  await requireMembership(existing.conversationId, req.user.id);
  await deleteMessageAndAttachments(prisma, existing.id);
  req.app.get("io")?.to("conversation:" + existing.conversationId).emit("message:deleted", {
    messageId: existing.id, conversationId: existing.conversationId,
  });
  res.json({ success: true, data: { deleted: true, messageId: existing.id } });
}));

r.post("/conversations/:id/leave", asyncHandler(async (req, res) => {
  await requireMembership(req.params.id, req.user.id);
  const conversation = await prisma.conversation.findUnique({
    where: { id: req.params.id },
    include: { members: { select: { userId: true } } },
  });
  const io = req.app.get("io");
  if (conversation.isGroup && conversation.members.length <= 2) {
    await prisma.conversation.delete({ where: { id: req.params.id } });
    for (const member of conversation.members) {
      io?.in("user:" + member.userId).socketsLeave("conversation:" + req.params.id);
    }
    return res.json({ success: true, data: { left: true, conversationDeleted: true } });
  }
  await prisma.conversationMember.delete({
    where: { conversationId_userId: { conversationId: req.params.id, userId: req.user.id } },
  });
  io?.in("user:" + req.user.id).socketsLeave("conversation:" + req.params.id);
  io?.to("conversation:" + req.params.id).emit("typing:update", {
    conversationId: req.params.id, userId: req.user.id, isTyping: false,
  });
  res.json({ success: true, data: { left: true } });
}));

export default r;
