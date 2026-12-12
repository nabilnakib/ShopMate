import type { RequestHandler } from "express";

type Bucket = { count: number; resetAt: number };

/**
 * Small process-local limiter for low-volume endpoints (login/registration).
 * It is deliberately not presented as a distributed production limiter: use
 * Redis-backed counters when running more than one API instance.
 */
export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message?: string;
  key?: (req: Parameters<RequestHandler>[0]) => string;
}): RequestHandler {
  const buckets = new Map<string, Bucket>();
  const { windowMs, max } = options;

  return (req, res, next) => {
    const now = Date.now();
    // Bound memory growth and lazily remove expired buckets.
    if (buckets.size > 10_000) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(key);
      }
      if (buckets.size > 10_000) buckets.clear();
    }

    const identity = options.key?.(req) ?? req.ip ?? "unknown";
    const bucket = buckets.get(identity);
    const current = !bucket || bucket.resetAt <= now
      ? { count: 0, resetAt: now + windowMs }
      : bucket;
    current.count += 1;
    buckets.set(identity, current);

    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, max - current.count)));
    res.setHeader("RateLimit-Reset", String(Math.ceil(current.resetAt / 1000)));

    if (current.count > max) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil((current.resetAt - now) / 1000))));
      res.status(429).json({
        success: false,
        message: options.message ?? "Too many requests. Please try again later.",
      });
      return;
    }
    next();
  };
}
