import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { HttpError } from "../utils/http-error.js";

const router = Router();
router.use(requireAuth);

const deviceSchema = z.object({
  token: z.string().trim().min(20).max(4096),
  platform: z.enum(["ios", "android", "web"]),
  provider: z.enum(["apns", "fcm"]),
  deviceId: z.string().trim().min(1).max(160).optional(),
}).superRefine((value, context) => {
  if (value.provider === "apns" && value.platform !== "ios") {
    context.addIssue({ code: "custom", path: ["provider"], message: "APNs tokens must belong to iOS devices" });
  }
  if (value.provider === "fcm" && value.platform === "ios") {
    context.addIssue({ code: "custom", path: ["provider"], message: "iOS devices must register APNs tokens" });
  }
});

router.post("/", asyncHandler(async (req, res) => {
  const input = deviceSchema.parse(req.body);
  const select = {
    id: true, userId: true, platform: true, provider: true,
    deviceId: true, enabled: true, lastSeenAt: true,
  };
  let device;
  try {
    device = await prisma.pushDevice.create({
      data: { ...input, userId: req.user.id, enabled: true, lastSeenAt: new Date() },
      select,
    });
  } catch (error) {
    if (error?.code !== "P2002") throw error;
    const existing = await prisma.pushDevice.findUnique({
      where: { token: input.token },
      select: { id: true, userId: true },
    });
    if (!existing || existing.userId !== req.user.id) {
      throw new HttpError(409, "This push token is already registered to another account", "PUSH_TOKEN_IN_USE");
    }
    device = await prisma.pushDevice.update({
      where: { id: existing.id },
      data: {
        platform: input.platform,
        provider: input.provider,
        deviceId: input.deviceId,
        enabled: true,
        lastSeenAt: new Date(),
      },
      select,
    });
  }
  const { userId: _ownerId, ...publicDevice } = device;
  res.status(201).json({ success: true, data: { device: publicDevice } });
}));

router.get("/", asyncHandler(async (req, res) => {
  const devices = await prisma.pushDevice.findMany({
    where: { userId: req.user.id, enabled: true },
    select: { id: true, platform: true, provider: true, deviceId: true, lastSeenAt: true },
    orderBy: { lastSeenAt: "desc" },
  });
  res.json({ success: true, data: { devices } });
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  const result = await prisma.pushDevice.updateMany({
    where: { id: req.params.id, userId: req.user.id },
    data: { enabled: false },
  });
  res.json({ success: true, data: { disabled: result.count === 1 } });
}));

export default router;
