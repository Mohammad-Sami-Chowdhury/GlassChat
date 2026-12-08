import { Router } from "express";
import { prisma } from "../config/prisma.js";

const router = Router();

router.get("/", (req, res) => {
  res.json({ success: true, data: { status: "ok", timestamp: new Date().toISOString() } });
});

router.get("/ready", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ success: true, data: { status: "ready", checks: { database: "ok" } } });
  } catch {
    res.status(503).json({
      success: false,
      error: { code: "NOT_READY", message: "Database unavailable" },
    });
  }
});

export default router;
