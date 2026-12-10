import { Server } from "socket.io";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../auth/index.js";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import logger from "../config/logger.js";
import { sendNewMessagePush } from "../services/push.service.js";
import { serializableTransaction } from "../utils/prisma-transaction.js";
import { deleteMessageAndAttachments } from "../services/attachment.service.js";
import { endStreamCall } from "../services/stream-video.service.js";

const messageInclude = { sender: { select: { id: true, name: true, image: true, username: true } }, receipts: { select: { userId: true, deliveredAt: true, readAt: true } }, attachments: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true, scanStatus: true, createdAt: true } } };
const messageWindows = new Map();
const userSockets = new Map();
const typingTimers = new Map();
const callDisconnectTimers = new Map();

function stopTyping(io, socketId, conversationId, userId) {
  const key = socketId + ":" + conversationId;
  const entry = typingTimers.get(key);
  if (entry) clearTimeout(entry.timer);
  typingTimers.delete(key);
  io.to("conversation:" + conversationId).emit("typing:update", { conversationId, userId, isTyping: false });
}

async function broadcastPresence(io, userId, online) {
  try {
    const memberships = await prisma.conversationMember.findMany({
      where: { userId },
      select: { conversationId: true },
    });
    for (const { conversationId } of memberships) {
      io.to("conversation:" + conversationId).emit("presence:update", { userId, online, lastSeenAt: online ? null : new Date().toISOString() });
    }
  } catch (error) {
    logger.warn({ err: error, userId }, "Presence broadcast failed");
  }
}

function allowMessageSend(userId) {
  const now = Date.now();
  const recent = (messageWindows.get(userId) || []).filter(timestamp => now - timestamp < 60_000);
  if (recent.length >= 60) {
    messageWindows.set(userId, recent);
    return false;
  }
  recent.push(now);
  messageWindows.set(userId, recent);
  if (messageWindows.size > 5000) {
    for (const [id, timestamps] of messageWindows) {
      if (!timestamps.some(timestamp => now - timestamp < 60_000)) messageWindows.delete(id);
    }
  }
  return true;
}

export function attachSocketServer(server) {
  const io = new Server(server, {
    cors: { origin: env.origins, credentials: true },
    connectTimeout: 10000,
    pingTimeout: 20000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e6,
  });

  io.use(async (socket, next) => {
    try {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(socket.request.headers) });
      if (!session?.user) return next(new Error("UNAUTHENTICATED"));
      socket.data.user = session.user;
      next();
    } catch (error) {
      logger.warn({ err: error }, "Socket session check failed");
      next(new Error("SESSION_CHECK_FAILED"));
    }
  });

  io.on("connection", socket => {
    const userId = socket.data.user.id;
    socket.join("user:" + userId);
    void prisma.conversationMember.findMany({
      where: { userId },
      select: { conversationId: true },
    }).then(memberships => Promise.all(
      memberships.map(({ conversationId }) => socket.join("conversation:" + conversationId)),
    )).catch(error => logger.warn({ err: error, userId }, "Conversation room subscription failed"));
    const socketSet = userSockets.get(userId) || new Set();
    const wasOffline = socketSet.size === 0;
    socketSet.add(socket.id);
    userSockets.set(userId, socketSet);
    const pendingCallCleanup = callDisconnectTimers.get(userId);
    if (pendingCallCleanup) clearTimeout(pendingCallCleanup);
    callDisconnectTimers.delete(userId);
    if (wasOffline) void broadcastPresence(io, userId, true);

    socket.on("typing:start", async (payload = {}, ack = () => {}) => {
      try {
        const conversationId = payload.conversationId;
        if (typeof conversationId !== "string" || !conversationId) return ack({ ok: false, code: "INVALID_CONVERSATION" });
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId, userId } },
          select: { id: true },
        });
        if (!member) return ack({ ok: false, code: "FORBIDDEN" });
        const key = socket.id + ":" + conversationId;
        const previous = typingTimers.get(key);
        if (previous) clearTimeout(previous.timer);
        else socket.to("conversation:" + conversationId).emit("typing:update", { conversationId, userId, isTyping: true });
        const timer = setTimeout(() => stopTyping(io, socket.id, conversationId, userId), 5000);
        typingTimers.set(key, { timer, conversationId, userId });
        ack({ ok: true });
      } catch {
        ack({ ok: false, code: "TYPING_FAILED" });
      }
    });

    socket.on("typing:stop", async (payload = {}, ack = () => {}) => {
      try {
        const conversationId = payload.conversationId;
        if (typeof conversationId !== "string" || !conversationId) return ack({ ok: false, code: "INVALID_CONVERSATION" });
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId, userId } },
          select: { id: true },
        });
        if (!member) return ack({ ok: false, code: "FORBIDDEN" });
        stopTyping(io, socket.id, conversationId, userId);
        ack({ ok: true });
      } catch {
        ack({ ok: false, code: "TYPING_FAILED" });
      }
    });

    socket.on("conversation:join", async (payload = {}, ack = () => {}) => {
      try {
        const id = payload.conversationId;
        if (typeof id !== "string" || !id) return ack({ ok: false, code: "INVALID_CONVERSATION" });
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId: id, userId } },
          select: { id: true },
        });
        if (!member) return ack({ ok: false, code: "FORBIDDEN" });
        await socket.join("conversation:" + id);
        const members = await prisma.conversationMember.findMany({
          where: { conversationId: id },
          select: { userId: true },
        });
        const onlineUsers = members
          .map(member => member.userId)
          .filter(memberId => memberId !== userId && (userSockets.get(memberId)?.size || 0) > 0);
        ack({ ok: true, onlineUsers });
      } catch {
        ack({ ok: false, code: "JOIN_FAILED" });
      }
    });

    socket.on("message:send", async (payload = {}, ack = () => {}) => {
      try {
        if (!allowMessageSend(userId)) return ack({ ok: false, code: "RATE_LIMITED" });
        if (typeof payload.conversationId !== "string") {
          return ack({ ok: false, code: "INVALID_MESSAGE" });
        }
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId: payload.conversationId, userId } },
          select: { id: true },
        });
        if (!member) return ack({ ok: false, code: "FORBIDDEN" });
        const conversation = await prisma.conversation.findUnique({
          where: { id: payload.conversationId }, select: { encryptionMode: true },
        });
        if (payload.clientId !== undefined &&
            (typeof payload.clientId !== "string" || !payload.clientId.trim() || payload.clientId.trim().length > 80)) {
          return ack({ ok: false, code: "INVALID_MESSAGE" });
        }
        const clientId = typeof payload.clientId === "string" ? payload.clientId.trim() : undefined;
        let data;
        if (conversation?.encryptionMode === "e2ee") {
          if (typeof payload.encryptedPayload !== "string" || payload.encryptedPayload.length < 32 ||
              payload.encryptedPayload.length > 100000 || payload.encryptionVersion !== 1 ||
              typeof payload.senderDeviceId !== "string" || !payload.senderDeviceId.trim() || payload.senderDeviceId.length > 160) {
            return ack({ ok: false, code: "INVALID_ENCRYPTED_MESSAGE" });
          }
          const senderDevice = await prisma.deviceKeyBundle.findUnique({
            where: { userId_deviceId: { userId, deviceId: payload.senderDeviceId } },
            select: { deviceId: true },
          });
          if (!senderDevice) return ack({ ok: false, code: "SENDER_DEVICE_NOT_REGISTERED" });
          data = {
            conversationId: payload.conversationId, senderId: userId, body: null,
            encryptedPayload: payload.encryptedPayload, encryptionVersion: 1,
            senderDeviceId: payload.senderDeviceId, isEncrypted: true, clientId,
          };
        } else {
          if (typeof payload.body !== "string" || !payload.body.trim() || payload.body.length > 5000) {
            return ack({ ok: false, code: "INVALID_MESSAGE" });
          }
          data = { conversationId: payload.conversationId, senderId: userId, body: payload.body.trim(), clientId };
        }
        let result;
        try {
          result = await serializableTransaction(prisma, async tx => {
            const current = await tx.conversation.findUnique({
              where: { id: payload.conversationId }, select: { encryptionMode: true },
            });
            if (!current) throw new Error("CONVERSATION_NOT_FOUND");
            if ((current.encryptionMode === "e2ee") !== Boolean(data.isEncrypted)) throw new Error("ENCRYPTION_MODE_CHANGED");
            if (clientId) {
              const previous = await tx.message.findUnique({
                where: { senderId_clientId: { senderId: userId, clientId } },
                include: messageInclude,
              });
              if (previous) {
                if (previous.conversationId !== payload.conversationId) throw new Error("CLIENT_ID_CONFLICT");
                return { message: previous, created: false };
              }
            }
            const created = await tx.message.create({ data, include: messageInclude });
            await tx.conversation.update({ where: { id: payload.conversationId }, data: { updatedAt: new Date() } });
            return { message: created, created: true };
          });
        } catch (error) {
          if (error?.code !== "P2002" || !clientId) throw error;
          const previous = await prisma.message.findUnique({
            where: { senderId_clientId: { senderId: userId, clientId } }, include: messageInclude,
          });
          if (!previous || previous.conversationId !== payload.conversationId) throw new Error("CLIENT_ID_CONFLICT");
          result = { message: previous, created: false };
        }
        if (result.created) {
          io.to("conversation:" + payload.conversationId).emit("message:new", result.message);
          void sendNewMessagePush({ conversationId: payload.conversationId, senderId: userId });
        }
        ack({ ok: true, message: result.message, duplicate: !result.created });
      } catch (error) {
        logger.error({ err: error, userId }, "Socket message failed");
        const code = error?.message === "ENCRYPTION_MODE_CHANGED" || error?.message === "CLIENT_ID_CONFLICT"
          ? error.message : "MESSAGE_SEND_FAILED";
        ack({ ok: false, code });
      }
    });

    socket.on("message:edit", async (payload = {}, ack = () => {}) => {
      try {
        if (typeof payload.messageId !== "string") return ack({ ok: false, code: "INVALID_MESSAGE" });
        const existing = await prisma.message.findUnique({ where: { id: payload.messageId } });
        if (!existing || existing.senderId !== userId) return ack({ ok: false, code: "MESSAGE_NOT_FOUND" });
        const membership = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId: existing.conversationId, userId } },
          select: { id: true },
        });
        if (!membership) return ack({ ok: false, code: "FORBIDDEN" });

        let data;
        if (existing.isEncrypted) {
          if (typeof payload.encryptedPayload !== "string" || payload.encryptedPayload.length < 32 ||
              payload.encryptedPayload.length > 100000 || payload.encryptionVersion !== 1 ||
              typeof payload.senderDeviceId !== "string" || !payload.senderDeviceId) {
            return ack({ ok: false, code: "INVALID_ENCRYPTED_MESSAGE" });
          }
          const device = await prisma.deviceKeyBundle.findUnique({
            where: { userId_deviceId: { userId, deviceId: payload.senderDeviceId } },
            select: { deviceId: true },
          });
          if (!device) return ack({ ok: false, code: "SENDER_DEVICE_NOT_REGISTERED" });
          data = {
            body: null,
            encryptedPayload: payload.encryptedPayload,
            encryptionVersion: 1,
            senderDeviceId: payload.senderDeviceId,
          };
        } else {
          if (typeof payload.body !== "string" || !payload.body.trim() || payload.body.length > 5000) {
            return ack({ ok: false, code: "INVALID_MESSAGE" });
          }
          data = { body: payload.body.trim() };
        }
        const message = await prisma.message.update({
          where: { id: existing.id },
          data,
          include: messageInclude,
        });
        io.to("conversation:" + existing.conversationId).emit("message:updated", message);
        ack({ ok: true, message });
      } catch (error) {
        logger.error({ err: error, userId }, "Socket message edit failed");
        ack({ ok: false, code: "MESSAGE_EDIT_FAILED" });
      }
    });

    socket.on("message:delete", async (payload = {}, ack = () => {}) => {
      try {
        if (typeof payload.messageId !== "string") return ack({ ok: false, code: "INVALID_MESSAGE" });
        const existing = await prisma.message.findUnique({ where: { id: payload.messageId } });
        if (!existing || existing.senderId !== userId) return ack({ ok: false, code: "MESSAGE_NOT_FOUND" });
        const membership = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId: existing.conversationId, userId } },
          select: { id: true },
        });
        if (!membership) return ack({ ok: false, code: "FORBIDDEN" });
        await deleteMessageAndAttachments(prisma, existing.id);
        io.to("conversation:" + existing.conversationId).emit("message:deleted", {
          messageId: existing.id,
          conversationId: existing.conversationId,
        });
        ack({ ok: true, messageId: existing.id });
      } catch (error) {
        logger.error({ err: error, userId }, "Socket message delete failed");
        ack({ ok: false, code: "MESSAGE_DELETE_FAILED" });
      }
    });

    socket.on("disconnect", reason => {
      for (const [key, entry] of typingTimers) {
        if (key.startsWith(socket.id + ":")) stopTyping(io, socket.id, entry.conversationId, entry.userId);
      }
      const activeSockets = userSockets.get(userId);
      activeSockets?.delete(socket.id);
      if (activeSockets?.size === 0) {
        userSockets.delete(userId);
        void broadcastPresence(io, userId, false);
        // Give mobile browsers time to resume after a background socket suspension.
        const cleanupTimer = setTimeout(async () => {
          callDisconnectTimers.delete(userId);
          try {
            const locks = await prisma.callParticipantLock.findMany({
              where: { userId },
              include: { callSession: true },
            });
            for (const lock of locks) {
              const call = lock.callSession;
              if (!call || ["ended", "rejected", "cancelled", "missed"].includes(call.status)) {
                await prisma.callParticipantLock.deleteMany({ where: { userId, callSessionId: lock.callSessionId } });
                continue;
              }
              const status = call.status === "ringing"
                ? (call.createdById === userId ? "cancelled" : "missed")
                : "ended";
              const endedAt = new Date();
              const transitioned = await prisma.$transaction(async tx => {
                const result = await tx.callSession.updateMany({
                  where: { id: call.id, status: call.status },
                  data: { status, endedAt, activeConversationKey: null },
                });
                if (result.count !== 1) return false;
                await tx.callParticipantLock.deleteMany({ where: { callSessionId: call.id } });
                return true;
              });
              if (!transitioned) continue;
              await endStreamCall(call);
              const payload = { sessionId: call.id, conversationId: call.conversationId, status, endedBy: userId, endedAt };
              io.to("user:" + call.createdById).emit("call:ended", payload);
              if (call.calleeId) io.to("user:" + call.calleeId).emit("call:ended", payload);
            }
          } catch (error) {
            logger.warn({ err: error, userId }, "Disconnected call cleanup failed");
          }
        }, 90000);
        cleanupTimer.unref?.();
        callDisconnectTimers.set(userId, cleanupTimer);
      }
      logger.info({ userId, reason }, "Socket disconnected");
    });
  });

  return io;
}
