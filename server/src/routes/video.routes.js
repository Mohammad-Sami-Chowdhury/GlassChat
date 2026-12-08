import { Router } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/require-auth.js";
import { HttpError } from "../utils/http-error.js";

const router = Router();

router.post("/token", requireAuth, async (req, res, next) => {
  try {
    if (!env.streamEnabled) throw new HttpError(503, "Stream Video is not configured", "VIDEO_NOT_CONFIGURED");
    const { conversationId } = z.object({
      conversationId: z.string().min(1).max(100),
    }).parse(req.body);

    const membership = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: req.user.id } },
      select: { id: true },
    });
    if (!membership) throw new HttpError(404, "Conversation not found", "CONVERSATION_NOT_FOUND");

    const callId = "glasschat-" + conversationId;
    await prisma.callSession.upsert({
      where: { streamCallId: callId },
      create: { conversationId, createdById: req.user.id, streamCallId: callId },
      update: {},
    });

    // Restrict the token to the call associated with the authenticated conversation.
    const token = jwt.sign({
      user_id: req.user.id,
      call_cids: ["default:" + callId],
    }, env.STREAM_API_SECRET, {
      algorithm: "HS256",
      expiresIn: "15m",
    });

    res.json({ success: true, data: { token, apiKey: env.STREAM_API_KEY, userId: req.user.id, callId } });
  } catch (error) {
    next(error);
  }
});

export default router;
