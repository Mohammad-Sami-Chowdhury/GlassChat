import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma.js";
import { requireAuth } from "../middleware/require-auth.js";
import { asyncHandler } from "../middleware/async-handler.js";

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
  const device = await prisma.pushDevice.upsert({
    where: { token: input.token },
    create: { ...input, userId: req.user.id, enabled: true, lastSeenAt: new Date() },
    update: { ...input, userId: req.user.id, enabled: true, lastSeenAt: new Date() },
    select: { id: true, platform: true, provider: true, deviceId: true, enabled: true, lastSeenAt: true },
  });
  res.status(201).json({ success: true, data: { device } });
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
