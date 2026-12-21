import crypto from 'node:crypto';
import { getServerEnv } from '@/lib/env';
import { getAdminSupabase } from '@/lib/supabase/admin';

const memoryBuckets = new Map<string, number[]>();

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return headers.get('x-real-ip')?.trim() || '127.0.0.1';
}

export function hashClientIp(ip: string): string {
  const salt = getServerEnv().IP_HASH_SALT;
  const day = new Date().toISOString().slice(0, 10);
  return crypto.createHash('sha256').update(`${ip}:${salt}:${day}`).digest('hex');
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
}

/**
 * Serverless-safe sliding window rate limiter backed by Postgres (`rate_limit_events`)
 * with an automatic in-memory fallback when running locally without Supabase credentials.
 */
export async function checkAndRecordRateLimit(
  ipHash: string,
  action: 'submission' | 'report' | 'maps_resolve',
  maxCount: number,
  windowMinutes: number
): Promise<RateLimitResult> {
  const admin = getAdminSupabase();
  const cutoffIso = new Date(Date.now() - windowMinutes * 60 * 1000).toISOString();

  if (admin) {
    const { count, error } = await admin
      .from('rate_limit_events')
      .select('id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash)
      .eq('action', action)
      .gte('created_at', cutoffIso);

    if (!error && typeof count === 'number') {
      if (count >= maxCount) {
        return { allowed: false, remaining: 0 };
      }

      await admin.from('rate_limit_events').insert({ ip_hash: ipHash, action });
      return { allowed: true, remaining: Math.max(0, maxCount - count - 1) };
    }
  }

  // Local fallback sliding window
  const key = `${action}:${ipHash}`;
  const cutoffMs = Date.now() - windowMinutes * 60 * 1000;
  const existing = (memoryBuckets.get(key) ?? []).filter((ts) => ts >= cutoffMs);

  if (existing.length >= maxCount) {
    memoryBuckets.set(key, existing);
    return { allowed: false, remaining: 0 };
  }

  existing.push(Date.now());
  memoryBuckets.set(key, existing);
  return { allowed: true, remaining: Math.max(0, maxCount - existing.length) };
}

export function resetMemoryRateLimits() {
  memoryBuckets.clear();
}
