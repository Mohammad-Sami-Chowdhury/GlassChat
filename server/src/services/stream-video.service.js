import { StreamClient } from "@stream-io/node-sdk";
import { env } from "../config/env.js";

let client;

export function getStreamClient() {
  if (!env.streamEnabled) throw new Error("GetStream Video is not configured.");
  if (!client) client = new StreamClient(env.STREAM_API_KEY, env.STREAM_API_SECRET);
  return client;
}

export async function syncStreamUsers(users) {
  const validUsers = users.filter(Boolean).map(user => ({
    id: user.id,
    name: user.name || "GlassChat user",
    ...(user.image ? { image: user.image } : {}),
  }));
  if (validUsers.length) await getStreamClient().upsertUsers(validUsers);
}

export async function endStreamCall(session) {
  if (!session?.streamCallId || !session?.streamCallType) return;
  try {
    await getStreamClient().video.call(session.streamCallType, session.streamCallId).end();
  } catch (error) {
    // A call may already have been ended by Stream or the other participant.
    console.warn("GetStream call cleanup:", error?.message || error);
  }
}
