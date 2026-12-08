import apn from "@parse/node-apn";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import logger from "../config/logger.js";

let apnsProvider;
let firebaseApp;

function getApnsProvider() {
  if (!env.APNS_AUTH_KEY || !env.APNS_KEY_ID || !env.APNS_TEAM_ID || !env.APNS_TOPIC) return null;
  if (!apnsProvider) {
    apnsProvider = new apn.Provider({
      token: {
        key: env.APNS_AUTH_KEY.replace(/\\n/g, "\n"),
        keyId: env.APNS_KEY_ID,
        teamId: env.APNS_TEAM_ID,
      },
      production: env.NODE_ENV === "production",
    });
  }
  return apnsProvider;
}

function getFcmMessaging() {
  if (!env.FCM_SERVICE_ACCOUNT_JSON) return null;
  if (!firebaseApp) {
    const serviceAccount = JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON);
    firebaseApp = getApps()[0] || initializeApp({ credential: cert(serviceAccount) });
  }
  return getMessaging(firebaseApp);
}

async function sendToDevice(device, title, conversationId) {
  if (device.provider === "fcm") {
    const messaging = getFcmMessaging();
    if (!messaging) return;
    try {
      await messaging.send({
        token: device.token,
        notification: { title, body: "You have a new message" },
        data: { conversationId, type: "new_message" },
        android: { priority: "high", notification: { channelId: "messages" } },
      });
    } catch (error) {
      if (["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(error.code)) {
        await prisma.pushDevice.updateMany({ where: { id: device.id }, data: { enabled: false } });
      } else {
        logger.warn({ code: error.code }, "FCM notification delivery failed");
      }
    }
    return;
  }

  if (device.provider === "apns") {
    const provider = getApnsProvider();
    if (!provider) return;
    const notification = new apn.Notification();
    notification.topic = env.APNS_TOPIC;
    notification.alert = { title, body: "You have a new message" };
    notification.payload = { conversationId, type: "new_message" };
    notification.sound = "default";
    const result = await provider.send(notification, device.token);
    for (const failure of result.failed || []) {
      const reason = failure.response?.reason;
      if (["BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic"].includes(reason)) {
        await prisma.pushDevice.updateMany({ where: { id: device.id }, data: { enabled: false } });
      } else {
        logger.warn({ reason }, "APNs notification delivery failed");
      }
    }
  }
}

export async function sendNewMessagePush({ conversationId, senderId }) {
  try {
    const sender = await prisma.user.findUnique({ where: { id: senderId }, select: { name: true } });
    const senderName = sender?.name || "Someone";
    const recipients = await prisma.conversationMember.findMany({
      where: { conversationId, userId: { not: senderId } },
      include: {
        user: {
          select: {
            name: true,
            pushDevices: { where: { enabled: true }, select: { id: true, token: true, provider: true } },
          },
        },
      },
    });
    const tasks = recipients.flatMap(({ user }) =>
      user.pushDevices.map(device => sendToDevice(device, "New message from " + senderName, conversationId).catch(error => {
        logger.warn({ err: error, deviceId: device.id }, "Push device delivery failed");
      }))
    );
    await Promise.allSettled(tasks);
  } catch (error) {
    logger.warn({ err: error }, "Push notification fan-out failed");
  }
}
