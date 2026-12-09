import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { HttpError } from "../utils/http-error.js";
import { serializableTransaction } from "../utils/prisma-transaction.js";

const router = Router();
router.use(requireAuth);

const publicKey = z.string().min(32).max(4096);

const bundleSchema = z.object({
  deviceId: z.string().trim().min(1).max(160),
  protocol: z.literal("signal-protocol"),
  identityKey: publicKey,
  signedPreKey: publicKey,
  signedPreKeyId: z.string().min(1).max(80),
  signedPreKeySignature: publicKey,
  oneTimePreKeys: z.array(z.object({
    keyId: z.string().min(1).max(80),
    publicKey,
  })).max(100),
  keyVersion: z.number().int().positive().max(1000).default(1),
});

// Public key material only. Private identity/session keys must never leave the device.
router.put("/me", asyncHandler(async (req, res) => {
  const input = bundleSchema.parse(req.body);

  const bundle = await prisma.deviceKeyBundle.upsert({
    where: {
      userId_deviceId: {
        userId: req.user.id,
        deviceId: input.deviceId,
      },
    },
    create: { ...input, userId: req.user.id },
    update: { ...input },
    select: {
      deviceId: true,
      protocol: true,
      keyVersion: true,
      updatedAt: true,
    },
  });

  res.json({ success: true, data: { bundle } });
}));

router.get("/me/devices", asyncHandler(async (req, res) => {
  const devices = await prisma.deviceKeyBundle.findMany({
    where: { userId: req.user.id },
    select: {
      deviceId: true,
      protocol: true,
      keyVersion: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  res.json({ success: true, data: { devices } });
}));

router.get("/:userId/:deviceId", asyncHandler(async (req, res) => {
  const membership = await prisma.conversationMember.findFirst({
    where: {
      userId: req.user.id,
      conversation: {
        members: { some: { userId: req.params.userId } },
      },
    },
    select: { id: true },
  });

  if (!membership) {
    throw new HttpError(404, "Key bundle not found", "KEY_BUNDLE_NOT_FOUND");
  }

  const where = {
    userId_deviceId: {
      userId: req.params.userId,
      deviceId: req.params.deviceId,
    },
  };

  const bundle = await prisma.deviceKeyBundle.findUnique({
    where,
    select: {
      userId: true,
      deviceId: true,
      protocol: true,
      identityKey: true,
      signedPreKey: true,
      signedPreKeyId: true,
      signedPreKeySignature: true,
      keyVersion: true,
    },
  });

  if (!bundle) {
    throw new HttpError(404, "Key bundle not found", "KEY_BUNDLE_NOT_FOUND");
  }

  const claimed = await serializableTransaction(prisma, async (tx) => {
    const current = await tx.deviceKeyBundle.findUnique({
      where,
      select: { oneTimePreKeys: true },
    });

    const available = Array.isArray(current?.oneTimePreKeys)
      ? current.oneTimePreKeys
      : [];

    const oneTimePreKey = available[0] ?? null;

    if (oneTimePreKey) {
      await tx.deviceKeyBundle.update({
        where,
        data: { oneTimePreKeys: available.slice(1) },
      });
    }

    return oneTimePreKey;
  });

  res.json({
    success: true,
    data: {
      bundle: {
        ...bundle,
        oneTimePreKey: claimed,
      },
    },
  });
}));

router.delete("/me/:deviceId", asyncHandler(async (req, res) => {
  await prisma.deviceKeyBundle.deleteMany({
    where: {
      userId: req.user.id,
      deviceId: req.params.deviceId,
    },
  });

  res.json({ success: true, data: { revoked: true } });
}));

export default router;
