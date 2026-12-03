/**
 * Lightweight in-memory sliding-window rate limiter for Vercel serverless instances.
 * Paired with durable PostgreSQL cooldowns for full cold-start resilience.
 */

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();
let lastPrune = 0;

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now()
): { allowed: boolean; retryAfterSec: number; remaining: number } {
  // Periodic memory cleanup to prevent unbounded map growth on long-lived warm instances
  if (nowMs - lastPrune > 60_000 || buckets.size > 5_000) {
    lastPrune = nowMs;
    for (const [k, entry] of buckets.entries()) {
      const fresh = entry.timestamps.filter((t) => nowMs - t < 3_600_000);
      if (fresh.length === 0) buckets.delete(k);
      else entry.timestamps = fresh;
    }
  }

  const entry = buckets.get(key) ?? { timestamps: [] };
  const cutoff = nowMs - windowMs;
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    buckets.set(key, entry);
    return { allowed: false, retryAfterSec, remaining: 0 };
  }

  entry.timestamps.push(nowMs);
  buckets.set(key, entry);
  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, limit - entry.timestamps.length),
  };
}

export function _resetRateLimitsForTest() {
  buckets.clear();
  lastPrune = 0;
}
