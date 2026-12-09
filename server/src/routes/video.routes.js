import { Router } from "express";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { HttpError } from "../utils/http-error.js";

const router = Router();
router.use(requireAuth);

async function requireConversationMember(conversationId, userId) {
  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true },
  });
  if (!membership) throw new HttpError(404, "Conversation not found", "CONVERSATION_NOT_FOUND");
}

function createCallToken(userId, callId) {
  return jwt.sign({
    user_id: userId,
    call_cids: ["default:" + callId],
  }, env.STREAM_API_SECRET, {
    algorithm: "HS256",
    expiresIn: "15m",
  });
}

// Creates or joins the current active call for a conversation.
// The mobile client still owns the actual Stream SDK media lifecycle.
router.post("/token", async (req, res, next) => {
  try {
    if (!env.streamEnabled) throw new HttpError(503, "Stream Video is not configured", "VIDEO_NOT_CONFIGURED");
    const { conversationId } = z.object({
      conversationId: z.string().min(1).max(100),
    }).parse(req.body);

    await requireConversationMember(conversationId, req.user.id);
    await prisma.callSession.updateMany({
      where: {
        conversationId,
        status: "created",
        createdAt: { lt: new Date(Date.now() - 2 * 60 * 1000) },
      },
      data: { status: "missed", endedAt: new Date(), activeConversationKey: null },
    });
    let session = await prisma.callSession.findFirst({
      where: { conversationId, status: { in: ["created", "active"] } },
      orderBy: { createdAt: "desc" },
    });
    let created = false;

    if (!session) {
      const members = await prisma.conversationMember.findMany({
        where: { conversationId },
        select: { userId: true },
      });
      try {
        session = await prisma.callSession.create({
          data: {
            conversationId,
            createdById: req.user.id,
            streamCallId: "gc-" + randomUUID(),
            activeConversationKey: conversationId,
            status: "created",
          },
        });
        created = true;
      } catch (error) {
        if (error?.code !== "P2002") throw error;
        session = await prisma.callSession.findFirst({
          where: { activeConversationKey: conversationId },
          orderBy: { createdAt: "desc" },
        });
        if (!session) throw error;
      }
      if (created) {
        const io = req.app.get("io");
        for (const member of members) {
          if (member.userId !== req.user.id) {
            io?.to("user:" + member.userId).emit("call:incoming", {
              callId: session.streamCallId,
              sessionId: session.id,
              conversationId,
              streamCallId: session.streamCallId,
              callerId: req.user.id,
            });
          }
        }
      }
    }

    const token = createCallToken(req.user.id, session.streamCallId);
    res.json({
      success: true,
      data: {
        callId: session.streamCallId,
        sessionId: session.id,
        token,
        apiKey: env.STREAM_API_KEY,
        userId: req.user.id,
        streamCallId: session.streamCallId,
        status: session.status,
        created,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post("/calls/:callId/started", async (req, res, next) => {
  try {
    const session = await prisma.callSession.findUnique({ where: { id: req.params.callId } });
    if (!session) throw new HttpError(404, "Call not found", "CALL_NOT_FOUND");
    await requireConversationMember(session.conversationId, req.user.id);
    if (session.status === "ended") throw new HttpError(409, "Call has already ended", "CALL_ALREADY_ENDED");

    const updated = await prisma.callSession.update({
      where: { id: session.id },
      data: { status: "active", startedAt: session.startedAt || new Date() },
    });
    req.app.get("io")?.to("conversation:" + session.conversationId).emit("call:started", {
      callId: session.streamCallId, sessionId: session.id, conversationId: session.conversationId, startedAt: updated.startedAt,
    });
    res.json({ success: true, data: { call: updated } });
  } catch (error) {
    next(error);
  }
});

router.post("/calls/:callId/end", async (req, res, next) => {
  try {
    const session = await prisma.callSession.findUnique({ where: { id: req.params.callId } });
    if (!session) throw new HttpError(404, "Call not found", "CALL_NOT_FOUND");
    await requireConversationMember(session.conversationId, req.user.id);
    if (session.status === "ended") {
      return res.json({ success: true, data: { ended: true, alreadyEnded: true } });
    }

    await prisma.callSession.update({
      where: { id: session.id },
      data: { status: "ended", endedAt: new Date(), activeConversationKey: null },
    });
    req.app.get("io")?.to("conversation:" + session.conversationId).emit("call:ended", {
      callId: session.streamCallId, sessionId: session.id, conversationId: session.conversationId, endedBy: req.user.id,
    });
    res.json({ success: true, data: { ended: true, alreadyEnded: false } });
  } catch (error) {
    next(error);
  }
});

export default router;
