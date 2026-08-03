/**
 * Minimal in-memory rate limiter for serverless/Node.
 * Good enough for per-instance abuse protection; for global limits
 * swap in Upstash Redis (see https://github.com/upstash/ratelimit).
 *
 * Usage:
 *   const limiter = new RateLimiter({ max: 120, windowMs: 60000 });
 *   const { ok, retryAfter } = limiter.check('user-or-ip-key');
 */

class RateLimiter {
  constructor({ max = 120, windowMs = 60000 } = {}) {
    this.max = max;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }

  _prune(now) {
    if (this.buckets.size > 10000) {
      for (const [key, bucket] of this.buckets) {
        if (now - bucket.resetAt > this.windowMs * 2) this.buckets.delete(key);
      }
    }
  }

  check(key) {
    const now = Date.now();
    this._prune(now);

    const bucket = this.buckets.get(key) || { count: 0, resetAt: now + this.windowMs };
    if (now > bucket.resetAt) {
      bucket.count = 0;
      bucket.resetAt = now + this.windowMs;
    }

    bucket.count += 1;
    this.buckets.set(key, bucket);

    if (bucket.count > this.max) {
      return { ok: false, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
    }
    return { ok: true, remaining: this.max - bucket.count };
  }
}

const defaultLimiter = new RateLimiter({
  max: parseInt(process.env.RATE_LIMIT_MAX || '120', 10),
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
});

const mt5Limiter = new RateLimiter({ max: 300, windowMs: 60000 });

module.exports = { RateLimiter, defaultLimiter, mt5Limiter };

