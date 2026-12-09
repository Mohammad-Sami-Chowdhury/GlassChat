import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import { env } from "../config/env.js";

let apiLimiter;
let authLimiter;

if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
  const redis = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  });

  apiLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(env.API_RATE_LIMIT, "1 m"),
    prefix: "glasschat:api",
    analytics: true,
  });

  authLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, "1 m"),
    prefix: "glasschat:auth",
    analytics: true,
  });
}

function createRateLimitMiddleware(getLimiter, code) {
  return async function rateLimitMiddleware(req, res, next) {
    const limiter = getLimiter();
    if (!limiter) {
      if (env.NODE_ENV === "production") {
        return res.status(503).json({
          success: false,
          error: { code: "RATE_LIMITER_UNAVAILABLE", message: "API temporarily unavailable" },
        });
      }
      return next();
    }

    try {
      const identity = req.user?.id || req.ip || "unknown";
      const result = await limiter.limit(identity);
      res.setHeader("RateLimit-Limit", String(result.limit));
      res.setHeader("RateLimit-Remaining", String(result.remaining));
      res.setHeader("RateLimit-Reset", String(result.reset));

      if (!result.success) {
        return res.status(429).json({
          success: false,
          error: { code, message: "Too many requests. Try again shortly." },
        });
      }
      return next();
    } catch (error) {
      if (env.NODE_ENV === "production") {
        return res.status(503).json({
          success: false,
          error: { code: "RATE_LIMITER_UNAVAILABLE", message: "API temporarily unavailable" },
        });
      }
      return next();
    }
  };
}

export const distributedRateLimit = createRateLimitMiddleware(() => apiLimiter, "RATE_LIMITED");
export const authRateLimit = createRateLimitMiddleware(() => authLimiter, "AUTH_RATE_LIMITED");
