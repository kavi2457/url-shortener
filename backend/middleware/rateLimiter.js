// Simple fixed-window rate limiter using Redis INCR + EXPIRE.
// This is a "counter" style limiter (close cousin of token bucket) -
// simple to reason about and enough to defend a design conversation.

function createRateLimiter(redisClient, { windowSeconds = 600, maxRequests = 100 } = {}) {
  return async function rateLimiter(req, res, next) {
    const ip = req.ip;
    const key = `ratelimit:${ip}`;

    try {
      // INCR atomically increments the counter for this IP, creating it at 1 if it doesn't exist
      const currentCount = await redisClient.incr(key);

      if (currentCount === 1) {
        // This is the first request in a new window - set the window to expire
        await redisClient.expire(key, windowSeconds);
      }

      if (currentCount > maxRequests) {
        const ttl = await redisClient.ttl(key);
        res.set('Retry-After', ttl);
        return res.status(429).json({
          error: 'Too many requests. Please slow down.',
          retryAfterSeconds: ttl,
        });
      }

      res.set('X-RateLimit-Limit', maxRequests);
      res.set('X-RateLimit-Remaining', Math.max(0, maxRequests - currentCount));

      next();
    } catch (err) {
      console.error('Rate limiter error:', err);
      // Fail open: if Redis is down, don't block all traffic - just skip limiting
      next();
    }
  };
}

module.exports = { createRateLimiter };