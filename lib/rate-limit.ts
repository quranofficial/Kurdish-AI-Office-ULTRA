type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/**
 * Best-effort per-instance limiter. On serverless deployments each instance has
 * its own memory; use a shared store (e.g. Upstash) for a hard global limit.
 */
export function checkRateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs = 60_000,
  identity?: string
): { allowed: boolean; retryAfter: number } {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = request.headers.get("x-real-ip") || forwarded?.split(",")[0]?.trim() || "unknown";
  const key = `${scope}:${(identity || ip).slice(0, 120)}`;
  const now = Date.now();

  // Expired entries are removed to keep memory bounded.
  for (const [entryKey, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(entryKey);
  }

  if (buckets.size > 10_000) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey) buckets.delete(oldestKey);
  }

  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  }

  if (current.count >= limit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }

  current.count += 1;
  return { allowed: true, retryAfter: 0 };
}
