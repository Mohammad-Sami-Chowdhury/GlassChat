import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import logger from "../config/logger.js";

const transporter = env.smtpEnabled
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    })
  : null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

export async function sendAuthEmail({
  to,
  subject,
  heading,
  intro,
  actionLabel,
  actionUrl,
  outro,
}) {
  if (!transporter) {
    throw new Error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in server/.env."
    );
  }

  const safeUrl = new URL(actionUrl);
  if (!["http:", "https:"].includes(safeUrl.protocol)) {
    throw new Error("Refusing to send an authentication email with an unsafe URL.");
  }

  const safeHeading = escapeHtml(heading);
  const safeIntro = escapeHtml(intro);
  const safeActionLabel = escapeHtml(actionLabel);
  const safeActionUrl = escapeHtml(safeUrl.toString());
  const safeOutro = escapeHtml(outro);

  const text = [
    heading,
    "",
    intro,
    "",
    `${actionLabel}: ${safeUrl.toString()}`,
    "",
    outro,
    "",
    "If the button does not work, copy and paste the link into your browser or app.",
  ].join("\n");

  try {
    const result = await transporter.sendMail({
      from: env.smtpFrom,
      to,
      subject,
      text,
      html: `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background:#080D0B;font-family:Arial,sans-serif;color:#f4f7f5">
    <main style="max-width:520px;margin:0 auto;padding:32px;border:1px solid #26332d;border-radius:18px;background:#111915">
      <p style="margin:0 0 24px;color:#00E187;font-size:13px;font-weight:700;letter-spacing:2px">GLASSCHAT</p>
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3">${safeHeading}</h1>
      <p style="margin:0 0 28px;color:#c3cec8;font-size:15px;line-height:1.7">${safeIntro}</p>
      <a href="${safeActionUrl}" style="display:inline-block;padding:13px 22px;border-radius:10px;background:#00E187;color:#06110b;text-decoration:none;font-weight:700">${safeActionLabel}</a>
      <p style="margin:28px 0 0;color:#9aa8a0;font-size:13px;line-height:1.7">${safeOutro}</p>
      <p style="margin:24px 0 0;color:#718078;font-size:11px;line-height:1.6">If the button does not work, copy and paste the link into your browser or app.</p>
    </main>
  </body>
</html>`,
    });

    logger.info(
      { messageId: result.messageId, acceptedCount: result.accepted?.length ?? 0 },
      "Authentication email sent"
    );
  } catch (error) {
    logger.error({ err: error }, "Authentication email delivery failed");
    throw new Error("Could not deliver authentication email.");
  }
}
