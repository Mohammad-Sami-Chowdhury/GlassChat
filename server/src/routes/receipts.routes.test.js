import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => ({
  findMessage: vi.fn(),
  findMember: vi.fn(),
  upsertReceipt: vi.fn(),
}));

vi.mock("../config/prisma.js", () => ({
  prisma: {
    $transaction: vi.fn(async (operations) => Promise.all(operations)),
    message: { findUnique: mocks.findMessage, findFirst: vi.fn() },
    conversationMember: { findUnique: mocks.findMember },
    messageReceipt: { upsert: mocks.upsertReceipt },
  },
}));
vi.mock("../middleware/require-auth.js", () => ({
  requireAuth(req, res, next) {
    req.user = { id: "recipient-1" };
    next();
  },
}));

import router from "./receipts.routes.js";

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(router);
  app.use((error, req, res, next) => {
    res.status(error.statusCode || error.status || 500).json({
      success: false,
      error: { code: error.code || "INTERNAL_ERROR" },
    });
  });
  return app;
}

describe("message receipt API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMessage.mockResolvedValue({
      id: "message-1",
      senderId: "sender-1",
      conversationId: "conversation-1",
    });
    mocks.findMember.mockResolvedValue({ id: "membership-1" });
    mocks.upsertReceipt.mockResolvedValue({
      messageId: "message-1",
      userId: "recipient-1",
      deliveredAt: new Date(),
      readAt: new Date(),
    });
  });

  it("persists a read receipt only for a conversation member", async () => {
    const response = await request(makeApp()).put("/messages/message-1/read");
    expect(response.status).toBe(200);
    expect(mocks.upsertReceipt).toHaveBeenCalledWith(expect.objectContaining({
      where: { messageId_userId: { messageId: "message-1", userId: "recipient-1" } },
      update: expect.objectContaining({ readAt: expect.any(Date) }),
    }));
  });

  it("does not create a receipt for a non-member", async () => {
    mocks.findMember.mockResolvedValue(null);
    const response = await request(makeApp()).put("/messages/message-1/read");
    expect(response.status).toBe(404);
    expect(mocks.upsertReceipt).not.toHaveBeenCalled();
  });

  it("does not allow a sender to acknowledge their own message", async () => {
    mocks.findMessage.mockResolvedValue({
      id: "message-1",
      senderId: "recipient-1",
      conversationId: "conversation-1",
    });
    const response = await request(makeApp()).put("/messages/message-1/read");
    expect(response.status).toBe(400);
    expect(mocks.upsertReceipt).not.toHaveBeenCalled();
  });
});
