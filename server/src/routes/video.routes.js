import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { HttpError } from "../utils/http-error.js";
import { getStreamClient, syncStreamUsers, endStreamCall } from "../services/stream-video.service.js";
import { sendCallPush } from "../services/push.service.js";

const ringingTimers = new Map();
function clearRingingTimer(sessionId) {
  const timer = ringingTimers.get(sessionId);
  if (timer) clearTimeout(timer);
  ringingTimers.delete(sessionId);
}
function scheduleRingingTimeout(session, io) {
  clearRingingTimer(session.id);
  const timer = setTimeout(async () => {
    ringingTimers.delete(session.id);
    try {
      const endedAt = new Date();
      const updated = await prisma.callSession.updateMany({
        where: { id: session.id, status: "ringing" },
        data: { status: "missed", endedAt, activeConversationKey: null },
      });
      if (!updated.count) return;
      await prisma.callParticipantLock.deleteMany({ where: { callSessionId: session.id } });
      await endStreamCall(session);
      const payload = { sessionId: session.id, conversationId: session.conversationId, status: "missed", endedAt };
      io?.to("user:" + session.createdById).emit("call:ended", payload);
      if (session.calleeId) io?.to("user:" + session.calleeId).emit("call:ended", payload);
    } catch (error) {
      console.error("Call ring timeout cleanup failed", error);
    }
  }, 60000);
  timer.unref?.();
  ringingTimers.set(session.id, timer);
}

const router = Router();
router.use(requireAuth);

async function cleanupStaleParticipantLocks(userIds, io) {
  const locks = await prisma.callParticipantLock.findMany({
    where: { userId: { in: userIds } },
    include: { callSession: true },
  });
  const now = Date.now();
  for (const lock of locks) {
    const call = lock.callSession;
    if (!call) continue;
    const age = now - call.createdAt.getTime();
    const terminal = ["ended", "rejected", "cancelled", "missed"].includes(call.status);
    const expiredRinging = call.status === "ringing" && age > 60000;
    const expiredConnecting = call.status === "connecting" && now - (call.acceptedAt?.getTime() || call.createdAt.getTime()) > 120000;
    const expiredActive = call.status === "active" && now - (call.startedAt?.getTime() || call.createdAt.getTime()) > 6 * 60 * 60 * 1000;
    if (!terminal && !expiredRinging && !expiredConnecting && !expiredActive) continue;
    const status = terminal ? call.status : expiredRinging
      ? (call.calleeId === lock.userId ? "missed" : "cancelled")
      : "ended";
    const endedAt = call.endedAt || new Date();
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
    clearRingingTimer(call.id);
    const payload = { sessionId: call.id, conversationId: call.conversationId, status, endedAt };
    io?.to("user:" + call.createdById).emit("call:ended", payload);
    if (call.calleeId) io?.to("user:" + call.calleeId).emit("call:ended", payload);
  }
}

async function getParticipantCall(sessionId, userId) {
  const session = await prisma.callSession.findUnique({ where: { id: sessionId } });
  if (!session) throw new HttpError(404, "Call not found", "CALL_NOT_FOUND");
  if (session.createdById !== userId && session.calleeId !== userId) {
    throw new HttpError(403, "You are not a participant in this call", "CALL_FORBIDDEN");
  }
  return session;
}

async function releaseCallLocks(tx, sessionId) {
  await tx.callParticipantLock.deleteMany({ where: { callSessionId: sessionId } });
}

async function finishCall(session, status, userId, io) {
  clearRingingTimer(session.id);
  const endedAt = new Date();
  const updated = await prisma.$transaction(async tx => {
    const transition = await tx.callSession.updateMany({
      where: { id: session.id, status: session.status },
      data: { status, endedAt, activeConversationKey: null },
    });
    if (transition.count !== 1) {
      throw new HttpError(409, "This call has already changed state", "CALL_STATE_CONFLICT");
    }
    const call = await tx.callSession.findUnique({ where: { id: session.id } });
    await releaseCallLocks(tx, session.id);
    return call;
  });
  await endStreamCall(session);
  io?.to("user:" + session.createdById).emit("call:ended", {
    sessionId: session.id, conversationId: session.conversationId, status, endedBy: userId, endedAt,
  });
  if (session.calleeId) io?.to("user:" + session.calleeId).emit("call:ended", {
    sessionId: session.id, conversationId: session.conversationId, status, endedBy: userId, endedAt,
  });
  return updated;
}

// Start a one-to-one call. A database lock makes busy-user and duplicate-call checks atomic.
router.post("/calls/invite", asyncHandler(async (req, res) => {
  if (!env.streamEnabled) throw new HttpError(503, "GetStream Video is not configured", "STREAM_NOT_CONFIGURED");
  const input = z.object({
    conversationId: z.string().min(1).max(100),
    calleeId: z.string().min(1).max(100),
    callType: z.enum(["audio", "video"]),
  }).parse(req.body);
  if (input.calleeId === req.user.id) throw new HttpError(400, "You cannot call yourself", "INVALID_CALLEE");

  const conversation = await prisma.conversation.findUnique({
    where: { id: input.conversationId },
    include: { members: { select: { userId: true } } },
  });
  if (!conversation || conversation.isGroup || conversation.members.length !== 2) {
    throw new HttpError(400, "Calling is available only in one-to-one conversations", "DIRECT_CALL_ONLY");
  }
  const memberIds = conversation.members.map(member => member.userId);
  if (!memberIds.includes(req.user.id) || !memberIds.includes(input.calleeId)) {
    throw new HttpError(403, "Both users must belong to this conversation", "CALL_FORBIDDEN");
  }

  const io = req.app.get("io");
  await cleanupStaleParticipantLocks([req.user.id, input.calleeId], io);
  const caller = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, name: true, image: true },
  });
  const streamCallId = "gc" + randomUUID().replaceAll("-", "");
  const streamCallType = input.callType === "audio" ? "audio_call" : "default";
  let session;
  try {
    session = await prisma.$transaction(async tx => {
      const created = await tx.callSession.create({
        data: {
          conversationId: conversation.id,
          createdById: req.user.id,
          calleeId: input.calleeId,
          callType: input.callType,
          streamCallId,
          streamCallType,
          activeConversationKey: conversation.id,
          status: "ringing",
        },
      });
      await tx.callParticipantLock.createMany({
        data: [req.user.id, input.calleeId].map(userId => ({ userId, callSessionId: created.id })),
      });
      return created;
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error?.code === "P2002" || error?.code === "P2034") {
      throw new HttpError(409, "You or this user is already in another call", "USER_BUSY");
    }
    throw error;
  }

  try {
    const callee = await prisma.user.findUnique({
      where: { id: input.calleeId },
      select: { id: true, name: true, image: true },
    });
    await syncStreamUsers([caller, callee]);
    await getStreamClient().video.call(streamCallType, streamCallId).getOrCreate({
      ring: true,
      video: input.callType === "video",
      data: {
        created_by_id: req.user.id,
        members: [
          { user_id: req.user.id, role: "call_member" },
          { user_id: input.calleeId, role: "call_member" },
        ],
      },
    });
  } catch (error) {
    console.error("GetStream call creation failed", error);
    await finishCall(session, "cancelled", req.user.id, io);
    throw new HttpError(502, "Could not start the GetStream call. Check the Stream credentials and call type configuration.", "STREAM_CALL_CREATE_FAILED");
  }

  io?.to("user:" + input.calleeId).emit("call:incoming", {
    sessionId: session.id,
    conversationId: conversation.id,
    caller,
    callType: input.callType,
    streamCallId: session.streamCallId,
    streamCallType: session.streamCallType,
    createdAt: session.createdAt,
  });
  scheduleRingingTimeout(session, io);
  void sendCallPush({ userId: input.calleeId, callerName: caller?.name, sessionId: session.id, callType: input.callType });
  res.status(201).json({ success: true, data: { session } });
}));


// Recover incoming invitations after a temporary app background/disconnect.
router.get("/pending", asyncHandler(async (req, res) => {
  const cutoff = new Date(Date.now() - 60000);
  const stale = await prisma.callSession.findMany({
    where: { calleeId: req.user.id, status: "ringing", createdAt: { lt: cutoff } },
    select: { id: true, createdById: true, conversationId: true, streamCallId: true, streamCallType: true },
  });
  for (const call of stale) {
    const endedAt = new Date();
    const transitioned = await prisma.$transaction(async tx => {
      const result = await tx.callSession.updateMany({
        where: { id: call.id, status: "ringing" },
        data: { status: "missed", endedAt, activeConversationKey: null },
      });
      if (result.count !== 1) return false;
      await tx.callParticipantLock.deleteMany({ where: { callSessionId: call.id } });
      return true;
    });
    if (!transitioned) continue;
    await endStreamCall(call);
    req.app.get("io")?.to("user:" + call.createdById).emit("call:ended", {
      sessionId: call.id, conversationId: call.conversationId, status: "missed", endedAt,
    });
  }
  const pending = await prisma.callSession.findMany({
    where: { calleeId: req.user.id, status: "ringing", createdAt: { gte: cutoff } },
    include: { createdBy: { select: { id: true, name: true, image: true } } },
    orderBy: { createdAt: "desc" },
    take: 1,
  });
  res.json({ success: true, data: { call: pending[0] || null } });
}));

router.get("/calls/:sessionId", asyncHandler(async (req, res) => {
  const session = await getParticipantCall(req.params.sessionId, req.user.id);
  res.json({ success: true, data: { session: {
    id: session.id, status: session.status, callType: session.callType,
    streamCallId: session.streamCallId, streamCallType: session.streamCallType,
    conversationId: session.conversationId, startedAt: session.startedAt,
    endedAt: session.endedAt, createdById: session.createdById, calleeId: session.calleeId,
  } } });
}));

router.post("/calls/:sessionId/accept", asyncHandler(async (req, res) => {
  const session = await getParticipantCall(req.params.sessionId, req.user.id);
  if (session.calleeId !== req.user.id) throw new HttpError(403, "Only the invited user can accept", "CALL_FORBIDDEN");
  if (session.status !== "ringing") throw new HttpError(409, "This call is no longer ringing", "CALL_NOT_RINGING");
  const transition = await prisma.callSession.updateMany({
    where: { id: session.id, status: "ringing", calleeId: req.user.id },
    data: { status: "connecting", acceptedAt: new Date() },
  });
  if (transition.count !== 1) {
    throw new HttpError(409, "This call is no longer ringing", "CALL_NOT_RINGING");
  }
  clearRingingTimer(session.id);
  const updated = await prisma.callSession.findUnique({ where: { id: session.id } });
  req.app.get("io")?.to("user:" + session.createdById).emit("call:accepted", {
    sessionId: session.id, conversationId: session.conversationId, callType: session.callType,
    streamCallId: session.streamCallId, streamCallType: session.streamCallType,
  });
  res.json({ success: true, data: { session: updated } });
}));

router.post("/calls/:sessionId/reject", asyncHandler(async (req, res) => {
  const session = await getParticipantCall(req.params.sessionId, req.user.id);
  if (session.calleeId !== req.user.id) throw new HttpError(403, "Only the invited user can reject", "CALL_FORBIDDEN");
  if (session.status !== "ringing") throw new HttpError(409, "This call is no longer ringing", "CALL_NOT_RINGING");
  const updated = await finishCall(session, "rejected", req.user.id, req.app.get("io"));
  res.json({ success: true, data: { session: updated } });
}));

router.post("/calls/:sessionId/cancel", asyncHandler(async (req, res) => {
  const session = await getParticipantCall(req.params.sessionId, req.user.id);
  if (session.createdById !== req.user.id) throw new HttpError(403, "Only the caller can cancel", "CALL_FORBIDDEN");
  if (session.status !== "ringing") throw new HttpError(409, "This call can no longer be cancelled", "CALL_NOT_RINGING");
  const updated = await finishCall(session, "cancelled", req.user.id, req.app.get("io"));
  res.json({ success: true, data: { session: updated } });
}));

router.get("/user-token", asyncHandler(async (req, res) => {
  if (!env.streamEnabled) throw new HttpError(503, "GetStream Video is not configured", "STREAM_NOT_CONFIGURED");
  const token = getStreamClient().generateUserToken({
    user_id: req.user.id,
    validity_in_seconds: 3600,
  });
  res.json({ success: true, data: { apiKey: env.STREAM_API_KEY, token, userId: req.user.id } });
}));

router.post("/calls/:sessionId/token", asyncHandler(async (req, res) => {
  if (!env.streamEnabled) throw new HttpError(503, "GetStream Video is not configured", "STREAM_NOT_CONFIGURED");
  const session = await getParticipantCall(req.params.sessionId, req.user.id);
  if (!["connecting", "active"].includes(session.status)) {
    throw new HttpError(409, "The call must be accepted before joining its room", "CALL_NOT_READY");
  }
  const token = getStreamClient().generateUserToken({
    user_id: req.user.id,
    validity_in_seconds: 3600,
  });
  res.json({
    success: true,
    data: {
      apiKey: env.STREAM_API_KEY,
      token,
      callId: session.streamCallId,
      callType: session.streamCallType,
      userId: req.user.id,
      userName: req.user.name || "GlassChat user",
      sessionId: session.id,
    },
  });
}));

router.post("/calls/:sessionId/started", asyncHandler(async (req, res) => {
  const session = await getParticipantCall(req.params.sessionId, req.user.id);
  if (!["connecting", "active"].includes(session.status)) {
    throw new HttpError(409, "Call is not ready to connect", "CALL_NOT_READY");
  }
  const transition = await prisma.callSession.updateMany({
    where: { id: session.id, status: "connecting" },
    data: { status: "active", startedAt: session.startedAt || new Date() },
  });
  const updated = await prisma.callSession.findUnique({ where: { id: session.id } });
  if (!updated || !["connecting", "active"].includes(updated.status)) {
    throw new HttpError(409, "This call has already ended", "CALL_NOT_ACTIVE");
  }
  if (transition.count === 0 && updated.status !== "active") {
    throw new HttpError(409, "This call is not ready to connect", "CALL_NOT_READY");
  }
  req.app.get("io")?.to("user:" + session.createdById).emit("call:connected", {
    sessionId: session.id, startedAt: updated.startedAt,
  });
  req.app.get("io")?.to("user:" + session.calleeId).emit("call:connected", {
    sessionId: session.id, startedAt: updated.startedAt,
  });
  res.json({ success: true, data: { session: updated } });
}));

router.post("/calls/:sessionId/end", asyncHandler(async (req, res) => {
  const session = await getParticipantCall(req.params.sessionId, req.user.id);
  if (["ended", "rejected", "cancelled", "missed"].includes(session.status)) {
    return res.json({ success: true, data: { ended: true, alreadyEnded: true } });
  }
  const updated = await finishCall(session, "ended", req.user.id, req.app.get("io"));
  res.json({ success: true, data: { ended: true, session: updated } });
}));

router.get("/history", asyncHandler(async (req, res) => {
  const limit = z.coerce.number().int().min(1).max(100).default(30).parse(req.query.limit);
  const calls = await prisma.callSession.findMany({
    where: { OR: [{ createdById: req.user.id }, { calleeId: req.user.id }] },
    include: {
      createdBy: { select: { id: true, name: true, image: true } },
      conversation: { select: { id: true, title: true, isGroup: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  const otherIds = [...new Set(calls.map(call => call.createdById === req.user.id ? call.calleeId : call.createdById).filter(Boolean))];
  const others = await prisma.user.findMany({
    where: { id: { in: otherIds } },
    select: { id: true, name: true, image: true },
  });
  const users = new Map(others.map(user => [user.id, user]));
  res.json({
    success: true,
    data: {
      calls: calls.map(call => ({
        ...call,
        otherUser: users.get(call.createdById === req.user.id ? call.calleeId : call.createdById) || null,
        direction: call.createdById === req.user.id ? "outgoing" : "incoming",
        durationSeconds: call.startedAt && call.endedAt
          ? Math.max(0, Math.floor((call.endedAt.getTime() - call.startedAt.getTime()) / 1000))
          : 0,
      })),
    },
  });
}));

export default router;
