import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_BASE_PATH: z.string().default("/api/v1"),
  APP_ORIGINS: z.string().default("http://localhost:3000,http://localhost:8081,http://localhost:19006"),
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  HTTPS_KEY_PATH: z.string().default(""),
  HTTPS_CERT_PATH: z.string().default(""),
  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.enum(["true", "false"]).default("false").transform(value => value === "true"),
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  SMTP_FROM: z.string().default(""),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),
  STREAM_API_KEY: z.string().default(""),
  STREAM_API_SECRET: z.string().default(""),
  UPSTASH_REDIS_REST_URL: z.union([z.literal(""), z.string().url()]).default(""),
  UPSTASH_REDIS_REST_TOKEN: z.string().default(""),
  API_RATE_LIMIT: z.coerce.number().int().min(10).max(1000).default(120),
  FILE_SCAN_URL: z.union([z.literal(""), z.string().url()]).default(""),
  FILE_SCAN_TOKEN: z.string().default(""),
  APNS_AUTH_KEY: z.string().default(""),
  APNS_KEY_ID: z.string().default(""),
  APNS_TEAM_ID: z.string().default(""),
  APNS_TOPIC: z.string().default(""),
  FCM_SERVICE_ACCOUNT_JSON: z.string().default(""),
  LOG_LEVEL: z.string().default("info"),
});
const result = schema.safeParse(process.env);
if (!result.success) {
  console.error("Invalid environment:", z.flattenError(result.error).fieldErrors);
  process.exit(1);
}
const values = result.data;
export const env = {
  ...values,
  origins: [...new Set(values.APP_ORIGINS.split(",").map(value => value.trim()).filter(Boolean))],
  smtpEnabled: Boolean(values.SMTP_HOST && values.SMTP_USER && values.SMTP_PASS),
  smtpFrom: values.SMTP_FROM || values.SMTP_USER,
  googleEnabled: Boolean(values.GOOGLE_CLIENT_ID && values.GOOGLE_CLIENT_SECRET),
  cloudinaryEnabled: Boolean(values.CLOUDINARY_CLOUD_NAME && values.CLOUDINARY_API_KEY && values.CLOUDINARY_API_SECRET),
  streamEnabled: Boolean(values.STREAM_API_KEY && values.STREAM_API_SECRET),
};
