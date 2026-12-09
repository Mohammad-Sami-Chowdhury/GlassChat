import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { toNodeHandler } from "better-auth/node";
import { prisma } from "../config/prisma.js";
import { env } from "../config/env.js";
import { sendAuthEmail } from "../services/email.service.js";

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: env.origins,

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await sendAuthEmail({
        to: user.email,
        subject: "Reset your GlassChat password",
        heading: "Reset your password",
        intro: "We received a request to reset the password for your GlassChat account.",
        actionLabel: "Reset password",
        actionUrl: url,
        outro: "If you did not request a password reset, you can safely ignore this email. Your password will not change.",
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendAuthEmail({
        to: user.email,
        subject: "Verify your GlassChat email",
        heading: "Verify your email address",
        intro: "Thanks for creating a GlassChat account. Confirm your email address to finish setting up your account.",
        actionLabel: "Verify email",
        actionUrl: url,
        outro: "If you did not create a GlassChat account, you can ignore this email.",
      });
    },
  },

  ...(env.googleEnabled
    ? {
        socialProviders: {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            requireEmailVerification: true,
            prompt: "select_account",
          },
        },
      }
    : {}),

  advanced: {
    cookiePrefix: "glasschat",
    useSecureCookies: env.NODE_ENV === "production",
  },

  session: {
    expiresIn: 1209600,
    updateAge: 86400,
  },
});

export const authHandler = toNodeHandler(auth);
