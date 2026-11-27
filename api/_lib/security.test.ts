import { beforeEach, describe, expect, it } from 'vitest';
import type { ApiRequest, ApiResponse } from './httpTypes';
import {
  applyApiSecurityHeaders,
  checkRateLimit,
  clearRateLimitBuckets,
  validateJsonPayload,
  verifySameOrigin,
} from './security';

describe('API security helpers', () => {
  beforeEach(() => {
    clearRateLimitBuckets();
  });

  it('allows same-origin requests and blocks cross-origin or cross-site callers', () => {
    const sameOriginReq: ApiRequest = {
      headers: {
        host: 'vayumitra.vercel.app',
        origin: 'https://vayumitra.vercel.app',
        'sec-fetch-site': 'same-origin',
      },
    };
    expect(verifySameOrigin(sameOriginReq).allowed).toBe(true);

    const forwardedSameOrigin: ApiRequest = {
      headers: {
        host: '127.0.0.1:3000',
        'x-forwarded-host': 'vayumitra.vercel.app',
        origin: 'https://vayumitra.vercel.app',
      },
    };
    expect(verifySameOrigin(forwardedSameOrigin).allowed).toBe(true);

    const evilOriginReq: ApiRequest = {
      headers: {
        host: 'vayumitra.vercel.app',
        origin: 'https://evil.example',
      },
    };
    expect(verifySameOrigin(evilOriginReq).allowed).toBe(false);

    const crossSiteFetchReq: ApiRequest = {
      headers: {
        host: 'vayumitra.vercel.app',
        'sec-fetch-site': 'cross-site',
      },
    };
    expect(verifySameOrigin(crossSiteFetchReq).allowed).toBe(false);

    const evilRefererReq: ApiRequest = {
      headers: {
        host: 'vayumitra.vercel.app',
        referer: 'https://attacker.example/exploit.html',
      },
    };
    expect(verifySameOrigin(evilRefererReq).allowed).toBe(false);
  });

  it('enforces per-IP sliding-window rate limits with Retry-After calculation', () => {
    const req: ApiRequest = {
      headers: { 'x-forwarded-for': '203.0.113.42' },
    };

    const t0 = 1_700_000_000_000;
    expect(checkRateLimit(req, 'ask', 2, 60_000, t0).allowed).toBe(true);
    expect(checkRateLimit(req, 'ask', 2, 60_000, t0 + 1000).allowed).toBe(true);

    const blocked = checkRateLimit(req, 'ask', 2, 60_000, t0 + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(58);

    // Separate route bucket remains available
    expect(checkRateLimit(req, 'air-quality', 2, 60_000, t0 + 2000).allowed).toBe(true);

    // After sliding window passes, requests are allowed again
    expect(checkRateLimit(req, 'ask', 2, 60_000, t0 + 61_000).allowed).toBe(true);
  });

  it('rejects oversized JSON payloads (413) and non-JSON content types (415)', () => {
    const validReq: ApiRequest = {
      headers: { 'content-type': 'application/json' },
      body: { ok: true },
    };
    expect(validateJsonPayload(validReq, 16_384).allowed).toBe(true);

    const wrongTypeReq: ApiRequest = {
      headers: { 'content-type': 'text/plain' },
      body: 'hello',
    };
    const wrongType = validateJsonPayload(wrongTypeReq, 16_384);
    expect(wrongType.allowed).toBe(false);
    expect(wrongType.status).toBe(415);

    const hugeReq: ApiRequest = {
      headers: { 'content-type': 'application/json' },
      body: { padding: 'a'.repeat(20_000) },
    };
    const huge = validateJsonPayload(hugeReq, 16_384);
    expect(huge.allowed).toBe(false);
    expect(huge.status).toBe(413);
  });

  it('applies standard API security headers', () => {
    const headers: Record<string, string> = {};
    const mockRes: ApiResponse = {
      status: () => mockRes,
      json: () => undefined,
      setHeader: (name: string, value: string) => {
        headers[name] = value;
      },
    };

    applyApiSecurityHeaders(mockRes, 'no-store');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Permissions-Policy']).toContain('geolocation=(self)');
    expect(headers['Cache-Control']).toBe('no-store');
  });
});
