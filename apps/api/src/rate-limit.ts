import { Redis } from 'ioredis';

export type LimitResult = { count: number; limit: number; retryAfter: number; distributed: boolean };

/** Redis-backed fixed-window limiter with an in-process fallback for local/offline mode. */
export function createRateLimiter(redisUrl = process.env.REDIS_URL) {
  const redis = redisUrl ? new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false }) : null;
  const local = new Map<string, { count: number; until: number }>();
  const consume = async (key: string, limit: number, windowMs = 60_000): Promise<LimitResult> => {
    const now = Date.now();
    if (redis) {
      try {
        if (redis.status === 'wait') await redis.connect();
        const bucket = Math.floor(now / windowMs);
        const redisKey = `careerpilot:ratelimit:${key}:${bucket}`;
        const count = await redis.incr(redisKey);
        if (count === 1) await redis.pexpire(redisKey, windowMs + 1000);
        return { count, limit, retryAfter: Math.max(1, Math.ceil((windowMs - (now % windowMs)) / 1000)), distributed: true };
      } catch { /* fall through to the bounded local limiter */ }
    }
    for (const [entry, value] of local) if (value.until <= now) local.delete(entry);
    const current = local.get(`${key}:${limit}`) ?? { count: 0, until: now + windowMs };
    current.count += 1;
    local.set(`${key}:${limit}`, current);
    return { count: current.count, limit, retryAfter: Math.max(1, Math.ceil((current.until - now) / 1000)), distributed: false };
  };
  return { consume, close: async () => { if (redis) await redis.quit().catch(() => {}); } };
}
