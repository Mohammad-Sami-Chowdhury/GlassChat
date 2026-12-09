export async function serializableTransaction(prisma, callback, maxAttempts = 3) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await prisma.$transaction(callback, { isolationLevel: "Serializable" });
    } catch (error) {
      if (error?.code !== "P2034" || attempt >= maxAttempts) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 25));
    }
  }
}
