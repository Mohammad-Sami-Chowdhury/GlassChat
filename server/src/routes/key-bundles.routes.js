import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { HttpError } from "../utils/http-error.js";

const router = Router();
router.use(requireAuth);

const bundleSchema = z.object({
  deviceId: z.string().trim().min(1).max(160),
  protocol: z.literal("signal-protocol"),
  identityKey: z.string().min(32).max(4096),
  signedPreKey: z.string().min(32).max(4096),
  signedPreKeyId: z.string().min(1).max(80),
  signedPreKeySignature: z.string().min(32).max(4096),
  oneTimePreKeys: z.array(z.object({
    keyId: z.string().min(1).max(80),
    publicKey: z.string().min(32).max(4096),
  })).max(100),
  keyVersion: z.number().int().positive().max(1000).default(1),
});

// This endpoint stores public key material only. Private keys must remain on the user's device.
router.put("/me", asyncHandler(async (req, res) => {
  const input = bundleSchema.parse(req.body);
  const bundle = await prisma.deviceKeyBundle.upsert({
    where: { userId_deviceId: { userId: req.user.id, deviceId: input.deviceId } },
    create: { ...input, userId: req.user.id },
    update: { ...input },
    select: { deviceId: true, protocol: true, keyVersion: true, updatedAt: true },
  });
  res.json({ success: true, data: { bundle } });
}));

router.get("/:userId/:deviceId", asyncHandler(async (req, res) => {
  const membership = await prisma.conversationMember.findFirst({
    where: { userId: req.user.id, conversation: { members: { some: { userId: req.params.userId } } } },
    select: { id: true },
  });
  if (!membership) throw new HttpError(404, "Key bundle not found", "KEY_BUNDLE_NOT_FOUND");
  const bundle = await prisma.deviceKeyBundle.findUnique({
    where: { userId_deviceId: { userId: req.params.userId, deviceId: req.params.deviceId } },
    select: {
      deviceId: true, protocol: true, identityKey: true, signedPreKey: true,
      signedPreKeyId: true, signedPreKeySignature: true, oneTimePreKeys: true, keyVersion: true,
    },
  });
  if (!bundle) throw new HttpError(404, "Key bundle not found", "KEY_BUNDLE_NOT_FOUND");
  res.json({ success: true, data: { bundle } });
}));

export default router;
