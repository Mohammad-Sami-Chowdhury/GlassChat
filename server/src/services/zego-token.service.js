import { createCipheriv, randomBytes, randomInt } from "node:crypto";

export function generateZegoToken04(appId, userId, serverSecret, roomId, effectiveTimeInSeconds = 3600) {
  if (!Number.isSafeInteger(appId) || appId <= 0 || appId > 0xffffffff) throw new Error("Invalid ZEGO App ID");
  if (typeof userId !== "string" || !userId || userId.length > 64) throw new Error("Invalid ZEGO user ID");
  if (typeof serverSecret !== "string" || Buffer.byteLength(serverSecret) !== 32) throw new Error("ZEGO ServerSecret must be exactly 32 bytes");
  if (typeof roomId !== "string" || !roomId || roomId.length > 128) throw new Error("Invalid ZEGO room ID");
  if (!Number.isInteger(effectiveTimeInSeconds) || effectiveTimeInSeconds < 60) throw new Error("Invalid ZEGO token lifetime");

  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + effectiveTimeInSeconds;
  const payload = JSON.stringify({
    room_id: roomId,
    privilege: { 1: 1, 2: 1 },
    stream_id_list: null,
  });
  const tokenInfo = JSON.stringify({
    app_id: appId,
    user_id: userId,
    nonce: randomInt(-2147483648, 2147483647),
    ctime: now,
    expire: expiresAt,
    payload,
  });

  const iv = randomBytes(16).toString("hex").slice(0, 16);
  const cipher = createCipheriv("aes-256-cbc", Buffer.from(serverSecret, "utf8"), Buffer.from(iv, "utf8"));
  const encrypted = Buffer.concat([cipher.update(tokenInfo, "utf8"), cipher.final()]);
  const expiry = Buffer.alloc(8);
  expiry.writeBigInt64BE(BigInt(expiresAt));
  const ivLength = Buffer.alloc(2);
  ivLength.writeUInt16BE(Buffer.byteLength(iv));
  const encryptedLength = Buffer.alloc(2);
  encryptedLength.writeUInt16BE(encrypted.length);

  return "04" + Buffer.concat([expiry, ivLength, Buffer.from(iv), encryptedLength, encrypted]).toString("base64");
}
