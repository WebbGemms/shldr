import IORedis from 'ioredis';

let redisClient: IORedis | null = null;

function getRedis(): IORedis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!redisClient) {
    redisClient = new IORedis(url, { maxRetriesPerRequest: 1, lazyConnect: true });
  }
  return redisClient;
}

export async function checkAiRateLimit(
  accountId: string,
  limitPerMinute = 20
): Promise<{ allowed: boolean; remaining: number }> {
  try {
    const redis = getRedis();
    if (!redis) return { allowed: true, remaining: limitPerMinute };

    const bucket = Math.floor(Date.now() / 60_000);
    const key = `ai:rl:${accountId}:${bucket}`;
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 65);
    }
    return {
      allowed: count <= limitPerMinute,
      remaining: Math.max(0, limitPerMinute - count),
    };
  } catch {
    // Fail open if Redis is unavailable in local dev
    return { allowed: true, remaining: limitPerMinute };
  }
}
