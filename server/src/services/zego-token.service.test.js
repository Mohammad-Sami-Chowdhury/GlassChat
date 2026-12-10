import { createDecipheriv } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateZegoToken04 } from "./zego-token.service.js";

const appId = 123456789;
const userId = "glasschat-user-1";
const secret = "0123456789abcdef0123456789abcdef";
const roomId = "glasschat-room-1";

describe("generateZegoToken04", () => {
  it("creates a validly structured strict room token", () => {
    const token = generateZegoToken04(appId, userId, secret, roomId, 3600);
    expect(token.startsWith("04")).toBe(true);

    const bytes = Buffer.from(token.slice(2), "base64");
    const expiresAt = Number(bytes.readBigInt64BE(0));
    const ivLength = bytes.readUInt16BE(8);
    const ivStart = 10;
    const iv = bytes.subarray(ivStart, ivStart + ivLength);
    const encryptedLengthOffset = ivStart + ivLength;
    const encryptedLength = bytes.readUInt16BE(encryptedLengthOffset);
    const encrypted = bytes.subarray(encryptedLengthOffset + 2, encryptedLengthOffset + 2 + encryptedLength);

    const decipher = createDecipheriv("aes-256-cbc", Buffer.from(secret), iv);
    const plain = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
    const info = JSON.parse(plain);
    const payload = JSON.parse(info.payload);

    expect(info.app_id).toBe(appId);
    expect(info.user_id).toBe(userId);
    expect(expiresAt).toBe(info.expire);
    expect(info.expire).toBeGreaterThan(Math.floor(Date.now() / 1000));
    expect(payload.room_id).toBe(roomId);
    expect(payload.privilege).toEqual({ 1: 1, 2: 1 });
  });

  it("rejects a ServerSecret that is not 32 bytes", () => {
    expect(() => generateZegoToken04(appId, userId, "short", roomId)).toThrow(
      "ZEGO ServerSecret must be exactly 32 bytes"
    );
  });
});
