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

export interface GuardedApiRouteConfig {
  method: 'GET' | 'POST';
  routeKey: string;
  maxRequests: number;
  windowMs?: number;
  rateLimitMessage?: (retryAfterSeconds: number) => string;
  maxPayloadBytes?: number;
}

const MAX_TRACKED_IPS = 2000;
const DEFAULT_RATE_WINDOW_MS = 60_000;
const DEFAULT_MAX_PAYLOAD_BYTES = 16_384;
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
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()');
  res.setHeader('Cache-Control', cacheControl);
}

function isLoopbackHost(host: string): boolean {
  const bare = host.replace(/:\d+$/, '').toLowerCase();
  return bare === 'localhost' || bare === '127.0.0.1' || bare === '[::1]';
}

function parseFirstIp(headerValue: string): string {
  return headerValue.split(',')[0]?.trim().slice(0, 64) ?? '';
}

/**
 * Extracts a normalized client IP address for sliding-window rate limiting.
 *
 * Spoofing protection:
 * 1. Trusts platform-injected `x-vercel-forwarded-for` first (cannot be spoofed on Vercel).
 * 2. Next uses `req.clientIp` (Express `req.ip` when `trust proxy` is explicitly enabled).
 * 3. Next uses direct TCP peer `req.socket.remoteAddress` (prevents `X-Forwarded-For` spoofing
 *    on standalone Express servers).
 * 4. Only falls back to `x-forwarded-for` / `x-real-ip` when no socket peer exists (e.g.
 *    generic serverless adapters or unit tests).
 */
export function extractClientIp(req: ApiRequest): string {
  const vercelForwarded = parseFirstIp(readHeader(req.headers, 'x-vercel-forwarded-for'));
  if (vercelForwarded) {
    return vercelForwarded;
  }

  const trustedClientIp = req.clientIp?.trim();
  if (trustedClientIp) {
    return trustedClientIp.slice(0, 64);
  }

  const remote = req.socket?.remoteAddress?.trim();
  if (remote) {
    return remote.slice(0, 64);
  }

  const forwarded = parseFirstIp(readHeader(req.headers, 'x-forwarded-for'));
  if (forwarded) {
    return forwarded;
  }

  const realIp = readHeader(req.headers, 'x-real-ip').trim();
  if (realIp) {
    return realIp.slice(0, 64);
  }

  return 'unknown';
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
 *
 * Only honors `X-Forwarded-Host` when running behind a trusted reverse proxy
 * (`VERCEL`, `TRUST_PROXY=true`, or loopback upstream `Host`).
 */
export function verifySameOrigin(req: ApiRequest): OriginCheckResult {
  const secFetchSite = readHeader(req.headers, 'sec-fetch-site').trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return { allowed: false, reason: 'Cross-site requests are not permitted.' };
  }

  const directHost = normalizeHost(readHeader(req.headers, 'host'));
  const trustForwardedHost =
    Boolean(process.env.VERCEL) ||
    process.env.TRUST_PROXY === 'true' ||
    (directHost.length > 0 && isLoopbackHost(directHost));

  const forwardedHost = trustForwardedHost
    ? normalizeHost(readHeader(req.headers, 'x-forwarded-host'))
    : '';

  const configuredAppHost =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? (extractHostFromUrl(process.env.APP_URL) ?? '')
      : '';

  const expectedHosts = new Set<string>(
    [forwardedHost, directHost, configuredAppHost].filter((h) => h.length > 0),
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
 * Requires `Content-Type: application/json` and enforces a strict JSON payload ceiling
 * on POST requests (protecting serverless platforms whose default limit is 4.5 MB).
 */
export function validateJsonPayload(
  req: ApiRequest,
  maxBytes = DEFAULT_MAX_PAYLOAD_BYTES,
): PayloadCheckResult {
  const contentType = readHeader(req.headers, 'content-type').trim().toLowerCase();
  if (!contentType || !contentType.includes('application/json')) {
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

/**
 * Shared guard wrapper for all API routes applying security headers, strict HTTP method
 * enforcement, same-origin checks, JSON payload validation (for POST), and rate limiting.
 */
export function createGuardedApiHandler(
  config: GuardedApiRouteConfig,
  handler: (req: ApiRequest, res: ApiResponse) => void | Promise<void>,
): (req: ApiRequest, res: ApiResponse) => Promise<void> {
  const {
    method,
    routeKey,
    maxRequests,
    windowMs = DEFAULT_RATE_WINDOW_MS,
    rateLimitMessage = (seconds: number) =>
      `Too many requests. Please wait ${seconds}s and try again.`,
    maxPayloadBytes = DEFAULT_MAX_PAYLOAD_BYTES,
  } = config;

  return async (req: ApiRequest, res: ApiResponse): Promise<void> => {
    applyApiSecurityHeaders(res, 'no-store');

    if (req.method !== method) {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const originCheck = verifySameOrigin(req);
    if (!originCheck.allowed) {
      res.status(403).json({ error: originCheck.reason ?? 'Forbidden origin.' });
      return;
    }

    if (method === 'POST') {
      const payloadCheck = validateJsonPayload(req, maxPayloadBytes);
      if (!payloadCheck.allowed) {
        res.status(payloadCheck.status).json({
          error: payloadCheck.error ?? 'Invalid request payload.',
        });
        return;
      }
    }

    const rate = checkRateLimit(req, routeKey, maxRequests, windowMs);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: rateLimitMessage(rate.retryAfterSeconds),
      });
      return;
    }

    await handler(req, res);
  };
}
