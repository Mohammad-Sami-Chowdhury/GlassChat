import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { HttpError } from "../utils/http-error.js";
import { sendNewMessagePush } from "../services/push.service.js";

const r = Router();
r.use(requireAuth);

const messageInclude = { sender: { select: { id: true, name: true, image: true, username: true } } };
async function requireMembership(conversationId, userId) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true },
  });
  if (!member) throw new HttpError(404, "Conversation not found", "CONVERSATION_NOT_FOUND");
}

r.get("/conversations", asyncHandler(async (req, res) => {
  const conversations = await prisma.conversation.findMany({
    where: { members: { some: { userId: req.user.id } } },
    include: {
      members: { include: { user: { select: { id: true, name: true, image: true, username: true } } } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  res.json({ success: true, data: { conversations } });
}));

r.post("/conversations", asyncHandler(async (req, res) => {
  const { memberIds, title } = z.object({
    memberIds: z.array(z.string().min(1)).min(1).max(49),
    title: z.string().trim().min(1).max(80).optional(),
  }).parse(req.body);
  const ids = [...new Set([req.user.id, ...memberIds])];
  const found = await prisma.user.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw new HttpError(400, "Unknown member", "USER_NOT_FOUND");
  const conversation = await prisma.conversation.create({
    data: { title, isGroup: ids.length > 2, members: { create: ids.map(userId => ({ userId })) } },
    include: { members: { include: { user: { select: { id: true, name: true, image: true, username: true } } } } },
  });
  res.status(201).json({ success: true, data: { conversation } });
}));

r.get("/conversations/:id/messages", asyncHandler(async (req, res) => {
  const q = z.object({
    cursor: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(30),
  }).parse(req.query);
  await requireMembership(req.params.id, req.user.id);
  const rows = await prisma.message.findMany({
    where: { conversationId: req.params.id },
    orderBy: { createdAt: "desc" },
    take: q.limit,
    ...(q.cursor ? { skip: 1, cursor: { id: q.cursor } } : {}),
    include: messageInclude,
  });
  const nextCursor = rows.length === q.limit ? rows.at(-1)?.id ?? null : null;
  res.json({ success: true, data: { messages: rows.reverse(), nextCursor } });
}));

r.post("/conversations/:id/messages", asyncHandler(async (req, res) => {
  const { body, clientId } = z.object({
    body: z.string().trim().min(1).max(5000),
    clientId: z.string().trim().min(1).max(80).optional(),
  }).parse(req.body);
  await requireMembership(req.params.id, req.user.id);
  const message = await prisma.message.create({
    data: { conversationId: req.params.id, senderId: req.user.id, body, clientId },
    include: messageInclude,
  });
  await prisma.conversation.update({ where: { id: req.params.id }, data: { updatedAt: new Date() } });
  void sendNewMessagePush({ conversationId: req.params.id, senderId: req.user.id });
  res.status(201).json({ success: true, data: { message } });
}));

r.patch("/messages/:messageId", asyncHandler(async (req, res) => {
  const { body } = z.object({ body: z.string().trim().min(1).max(5000) }).parse(req.body);
  const existing = await prisma.message.findUnique({ where: { id: req.params.messageId } });
  if (!existing || existing.senderId !== req.user.id) throw new HttpError(404, "Message not found", "MESSAGE_NOT_FOUND");
  await requireMembership(existing.conversationId, req.user.id);
  const message = await prisma.message.update({
    where: { id: existing.id },
    data: { body },
    include: messageInclude,
  });
  res.json({ success: true, data: { message } });
}));

r.delete("/messages/:messageId", asyncHandler(async (req, res) => {
  const existing = await prisma.message.findUnique({ where: { id: req.params.messageId } });
  if (!existing || existing.senderId !== req.user.id) throw new HttpError(404, "Message not found", "MESSAGE_NOT_FOUND");
  await requireMembership(existing.conversationId, req.user.id);
  await prisma.message.delete({ where: { id: existing.id } });
  res.json({ success: true, data: { deleted: true, messageId: existing.id } });
}));

r.post("/conversations/:id/leave", asyncHandler(async (req, res) => {
  await requireMembership(req.params.id, req.user.id);
  const conversation = await prisma.conversation.findUnique({
    where: { id: req.params.id },
    include: { members: { select: { userId: true } } },
  });
  if (conversation.isGroup && conversation.members.length <= 2) {
    await prisma.conversation.delete({ where: { id: req.params.id } });
    return res.json({ success: true, data: { left: true, conversationDeleted: true } });
  }
  await prisma.conversationMember.delete({
    where: { conversationId_userId: { conversationId: req.params.id, userId: req.user.id } },
  });
  res.json({ success: true, data: { left: true } });
}));

export default r;
