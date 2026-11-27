import type { ApiRequest, ApiResponse } from './httpTypes.ts';
import { readHeader } from './httpTypes.ts';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface OriginCheckResult {
  allowed: boolean;
  reason?: string;
}

export interface PayloadCheckResult {
  allowed: boolean;
  status: number;
  error?: string;
}

const MAX_TRACKED_IPS = 2000;
const rateBuckets = new Map<string, number[]>();

export function clearRateLimitBuckets(): void {
  rateBuckets.clear();
}

/**
 * Applies hardened HTTP security headers on API responses.
 */
export function applyApiSecurityHeaders(
  res: ApiResponse,
  cacheControl = 'no-store',
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(self), camera=(), microphone=()',
  );
  res.setHeader('Cache-Control', cacheControl);
}

/**
 * Extracts a normalized client IP address for sliding-window rate limiting.
 */
export function extractClientIp(req: ApiRequest): string {
  const forwarded = readHeader(req.headers, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = readHeader(req.headers, 'x-real-ip').trim();
  if (realIp) return realIp.slice(0, 64);
  const remote = req.socket?.remoteAddress?.trim();
  return remote ? remote.slice(0, 64) : 'unknown';
}

function normalizeHost(rawHost: string): string {
  return rawHost.split(',')[0]?.trim().toLowerCase() ?? '';
}

function extractHostFromUrl(urlStr: string): string | null {
  try {
    return new URL(urlStr).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Enforces same-origin access on API routes so third-party websites cannot
 * invoke VayuMitra's paid Gemini or OpenAQ backend routes cross-origin.
 */
export function verifySameOrigin(req: ApiRequest): OriginCheckResult {
  const secFetchSite = readHeader(req.headers, 'sec-fetch-site').trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return { allowed: false, reason: 'Cross-site requests are not permitted.' };
  }

  const forwardedHost = normalizeHost(readHeader(req.headers, 'x-forwarded-host'));
  const directHost = normalizeHost(readHeader(req.headers, 'host'));
  const expectedHosts = new Set<string>(
    [forwardedHost, directHost].filter((h) => h.length > 0),
  );

  const originHeader = readHeader(req.headers, 'origin').trim();
  if (originHeader) {
    const originHost = extractHostFromUrl(originHeader);
    if (!originHost || (expectedHosts.size > 0 && !expectedHosts.has(originHost))) {
      return { allowed: false, reason: 'Cross-origin requests are not permitted.' };
    }
    return { allowed: true };
  }

  const refererHeader = readHeader(req.headers, 'referer').trim();
  if (refererHeader) {
    const refererHost = extractHostFromUrl(refererHeader);
    if (!refererHost || (expectedHosts.size > 0 && !expectedHosts.has(refererHost))) {
      return { allowed: false, reason: 'Cross-origin referer is not permitted.' };
    }
  }

  return { allowed: true };
}

/**
 * In-memory per-IP sliding-window rate limiter with bounded bucket map size.
 */
export function checkRateLimit(
  req: ApiRequest,
  routeKey: string,
  maxRequests: number,
  windowMs: number,
  nowMs = Date.now(),
): RateLimitResult {
  const ip = extractClientIp(req);
  const bucketKey = `${routeKey}:${ip}`;
  const cutoff = nowMs - windowMs;

  const existing = rateBuckets.get(bucketKey) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= maxRequests) {
    const oldest = active[0] ?? nowMs;
    const retryAfterMs = Math.max(1000, oldest + windowMs - nowMs);
    rateBuckets.set(bucketKey, active);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  active.push(nowMs);

  // Evict oldest bucket if map grows beyond ceiling to prevent memory exhaustion
  if (!rateBuckets.has(bucketKey) && rateBuckets.size >= MAX_TRACKED_IPS) {
    const firstKey = rateBuckets.keys().next().value;
    if (firstKey !== undefined) {
      rateBuckets.delete(firstKey);
    }
  }

  rateBuckets.set(bucketKey, active);
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Validates Content-Type and enforces a strict 16 KB JSON payload ceiling on
 * POST requests (protecting Vercel Functions whose default body limit is 4.5 MB).
 */
export function validateJsonPayload(
  req: ApiRequest,
  maxBytes = 16_384,
): PayloadCheckResult {
  const contentType = readHeader(req.headers, 'content-type').toLowerCase();
  if (contentType && !contentType.includes('application/json')) {
    return {
      allowed: false,
      status: 415,
      error: 'Content-Type must be application/json.',
    };
  }

  const contentLength = Number(readHeader(req.headers, 'content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      allowed: false,
      status: 413,
      error: 'Request payload is too large.',
    };
  }

  try {
    const serialized =
      typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    if (new TextEncoder().encode(serialized).byteLength > maxBytes) {
      return {
        allowed: false,
        status: 413,
        error: 'Request payload exceeds maximum allowed size.',
      };
    }
  } catch {
    return {
      allowed: false,
      status: 400,
      error: 'Invalid JSON request payload.',
    };
  }

  return { allowed: true, status: 200 };
}
