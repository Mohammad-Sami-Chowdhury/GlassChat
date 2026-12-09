import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { errorHandler } from "../middleware/error-handler.js";

const mocks = vi.hoisted(() => ({
  memberFindUnique: vi.fn(),
  conversationFindUnique: vi.fn(),
  conversationUpdate: vi.fn(),
  messageCount: vi.fn(),
  deviceFindMany: vi.fn(),
  deviceFindUnique: vi.fn(),
  messageCreate: vi.fn(),
  messageUpdate: vi.fn(),
}));

vi.mock("../config/env.js", () => ({
  env: {
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
  },
}));
vi.mock("../config/prisma.js", () => ({
  prisma: {
    $transaction: vi.fn(async (operation) => operation({
      conversation: { findUnique: mocks.conversationFindUnique, update: mocks.conversationUpdate },
      message: { count: mocks.messageCount, create: mocks.messageCreate, update: mocks.messageUpdate },
      deviceKeyBundle: { findMany: mocks.deviceFindMany, findUnique: mocks.deviceFindUnique },
    })),
    conversationMember: { findUnique: mocks.memberFindUnique },
    conversation: { findUnique: mocks.conversationFindUnique, update: mocks.conversationUpdate },
    message: { count: mocks.messageCount, create: mocks.messageCreate, update: mocks.messageUpdate },
    deviceKeyBundle: { findMany: mocks.deviceFindMany, findUnique: mocks.deviceFindUnique },
    user: { count: vi.fn() },
  },
}));
vi.mock("../middleware/require-auth.js", () => ({
  requireAuth(req, res, next) {
    req.user = { id: "user-a" };
    next();
  },
}));
vi.mock("../services/push.service.js", () => ({
  sendNewMessagePush: vi.fn(),
}));

import router from "./chat.routes.js";

function app() {
  const instance = express();

  instance.use(express.json());
  instance.use(router);
  instance.use(errorHandler);

  return instance;
}

describe("E2EE message relay boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.memberFindUnique.mockResolvedValue({ id: "membership-a" });
    mocks.conversationFindUnique.mockResolvedValue({ encryptionMode: "e2ee" });
    mocks.deviceFindUnique.mockResolvedValue({ deviceId: "device-a" });
    mocks.messageCreate.mockImplementation(async ({ data }) => ({ id: "message-1", ...data }));
    mocks.conversationUpdate.mockResolvedValue({});
  });

  it("rejects plaintext message bodies in an E2EE conversation", async () => {
    const response = await request(app())
      .post("/conversations/conversation-1/messages")
      .send({ body: "plaintext must not reach the server" });

    expect(response.status).toBe(400);
    expect(mocks.messageCreate).not.toHaveBeenCalled();
  });

  it("stores ciphertext without a plaintext body", async () => {
    const response = await request(app())
      .post("/conversations/conversation-1/messages")
      .send({
        encryptedPayload: "A".repeat(64),
        encryptionVersion: 1,
        senderDeviceId: "device-a",
      });

    expect(response.status).toBe(201);
    expect(mocks.messageCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        body: null,
        isEncrypted: true,
        encryptedPayload: "A".repeat(64),
        senderDeviceId: "device-a",
      }),
    }));
  });

  it("rejects ciphertext from an unregistered sender device", async () => {
    mocks.deviceFindUnique.mockResolvedValue(null);
    const response = await request(app())
      .post("/conversations/conversation-1/messages")
      .send({
        encryptedPayload: "A".repeat(64),
        encryptionVersion: 1,
        senderDeviceId: "unknown-device",
      });

    expect(response.status).toBe(409);
    expect(mocks.messageCreate).not.toHaveBeenCalled();
  });

  it("does not enable E2EE over an existing plaintext conversation history", async () => {
    mocks.conversationFindUnique.mockResolvedValue({
      encryptionMode: "legacy",
      members: [{ userId: "user-a" }, { userId: "user-b" }],
    });
    mocks.messageCount.mockResolvedValue(2);
    const response = await request(app()).put("/conversations/conversation-1/encryption");

    expect(response.status).toBe(409);
    expect(mocks.conversationUpdate).not.toHaveBeenCalled();
  });
});
