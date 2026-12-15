import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiRequest, ApiResponse } from './httpTypes';
import {
  applyApiSecurityHeaders,
  checkRateLimit,
  clearRateLimitBuckets,
  createGuardedApiHandler,
  extractClientIp,
  validateJsonPayload,
  verifySameOrigin,
} from './security';

function createMockResponse(): {
  res: ApiResponse;
  statusCode: () => number;
  body: () => unknown;
  headers: Record<string, string>;
} {
  let code = 200;
  let payload: unknown;
  const headers: Record<string, string> = {};
  const res: ApiResponse = {
    status(nextCode: number) {
      code = nextCode;
      return res;
    },
    json(data: unknown) {
      payload = data;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
  };
  return {
    res,
    statusCode: () => code,
    body: () => payload,
    headers,
  };
}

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

    // Untrusted x-forwarded-host on non-loopback host without VERCEL/TRUST_PROXY must be rejected
    const spoofedForwardedHostReq: ApiRequest = {
      headers: {
        host: 'vayumitra.example.com',
        'x-forwarded-host': 'attacker.example',
        origin: 'https://attacker.example',
      },
    };
    expect(verifySameOrigin(spoofedForwardedHostReq).allowed).toBe(false);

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

  it('ignores spoofed X-Forwarded-For when socket peer exists and prioritizes x-vercel-forwarded-for', () => {
    const directPeerReq: ApiRequest = {
      headers: { 'x-forwarded-for': '1.2.3.4' },
      socket: { remoteAddress: '198.51.100.7' },
    };
    expect(extractClientIp(directPeerReq)).toBe('198.51.100.7');

    const vercelReq: ApiRequest = {
      headers: {
        'x-vercel-forwarded-for': '203.0.113.9, 10.0.0.1',
        'x-forwarded-for': '1.2.3.4',
      },
      socket: { remoteAddress: '198.51.100.7' },
    };
    expect(extractClientIp(vercelReq)).toBe('203.0.113.9');

    const trustedExpressReq: ApiRequest = {
      headers: { 'x-forwarded-for': '1.2.3.4' },
      clientIp: '198.51.100.25',
      socket: { remoteAddress: '127.0.0.1' },
    };
    expect(extractClientIp(trustedExpressReq)).toBe('198.51.100.25');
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

  it('rejects missing or non-JSON content types (415) and oversized JSON payloads (413)', () => {
    const validReq: ApiRequest = {
      headers: { 'content-type': 'application/json' },
      body: { ok: true },
    };
    expect(validateJsonPayload(validReq, 16_384).allowed).toBe(true);

    const missingTypeReq: ApiRequest = {
      headers: {},
      body: { ok: true },
    };
    const missingType = validateJsonPayload(missingTypeReq, 16_384);
    expect(missingType.allowed).toBe(false);
    expect(missingType.status).toBe(415);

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
    const { res, headers } = createMockResponse();
    applyApiSecurityHeaders(res, 'no-store');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Permissions-Policy']).toContain('geolocation=(self)');
    expect(headers['Cache-Control']).toBe('no-store');
  });

  it('enforces method, origin, payload, and rate limit guards via createGuardedApiHandler', async () => {
    const inner = vi.fn((_req: ApiRequest, res: ApiResponse) => {
      res.status(200).json({ ok: true });
    });
    const guarded = createGuardedApiHandler(
      { method: 'POST', routeKey: 'test-route', maxRequests: 1 },
      inner,
    );

    const wrongMethod = createMockResponse();
    await guarded({ method: 'GET', headers: {} }, wrongMethod.res);
    expect(wrongMethod.statusCode()).toBe(405);

    const crossOrigin = createMockResponse();
    await guarded(
      {
        method: 'POST',
        headers: {
          host: 'vayumitra.vercel.app',
          origin: 'https://evil.example',
          'content-type': 'application/json',
        },
        body: {},
      },
      crossOrigin.res,
    );
    expect(crossOrigin.statusCode()).toBe(403);

    const noContentType = createMockResponse();
    await guarded(
      {
        method: 'POST',
        headers: { host: 'vayumitra.vercel.app' },
        body: {},
      },
      noContentType.res,
    );
    expect(noContentType.statusCode()).toBe(415);

    const validReq: ApiRequest = {
      method: 'POST',
      headers: {
        host: 'vayumitra.vercel.app',
        origin: 'https://vayumitra.vercel.app',
        'content-type': 'application/json',
      },
      socket: { remoteAddress: '203.0.113.50' },
      body: { hello: 'world' },
    };

    const first = createMockResponse();
    await guarded(validReq, first.res);
    expect(first.statusCode()).toBe(200);
    expect(inner).toHaveBeenCalledTimes(1);

    const second = createMockResponse();
    await guarded(validReq, second.res);
    expect(second.statusCode()).toBe(429);
    expect(second.headers['Retry-After']).toBeDefined();
  });
});
