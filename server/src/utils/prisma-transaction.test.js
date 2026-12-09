import { describe, expect, it, vi } from "vitest";
import { serializableTransaction } from "./prisma-transaction.js";

describe("serializableTransaction", () => {
  it("retries serialization conflicts and returns the successful result", async () => {
    const conflict = Object.assign(new Error("serialization conflict"), { code: "P2034" });
    const prisma = {
      $transaction: vi.fn()
        .mockRejectedValueOnce(conflict)
        .mockResolvedValueOnce("committed"),
    };

    await expect(serializableTransaction(prisma, async () => "unused")).resolves.toBe("committed");
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.$transaction).toHaveBeenLastCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
  });

  it("does not retry non-serialization errors", async () => {
    const failure = Object.assign(new Error("database unavailable"), { code: "P1001" });
    const prisma = { $transaction: vi.fn().mockRejectedValue(failure) };

    await expect(serializableTransaction(prisma, async () => "unused")).rejects.toBe(failure);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
