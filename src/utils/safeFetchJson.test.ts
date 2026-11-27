import { describe, expect, it, vi } from 'vitest';
import { fetchSafeJson, ServiceError } from './safeFetchJson';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fetchSafeJson & ServiceError', () => {
  it('parses and validates a JSON response using the supplied validator', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ ok: true, count: 5 }));

    const result = await fetchSafeJson(
      '/api/test',
      { method: 'GET' },
      {
        fetchImpl,
        serviceLabel: 'Test API',
        validate: (parsed) => {
          const record = parsed as { count: number };
          return record.count;
        },
      },
    );

    expect(result).toBe(5);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('retries once on HTML gateway responses and throws GATEWAY_HTML if still HTML', async () => {
    const html = () =>
      new Response('<!DOCTYPE html><html><body>502 Bad Gateway</body></html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(html())
      .mockResolvedValueOnce(html());

    await expect(
      fetchSafeJson(
        '/api/test',
        { method: 'GET' },
        {
          fetchImpl,
          retryDelayMs: 1,
          serviceLabel: 'Test API',
          validate: (x) => x,
        },
      ),
    ).rejects.toMatchObject({
      name: 'ServiceError',
      code: 'GATEWAY_HTML',
      retryable: true,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('maps HTTP 429 to RATE_LIMITED and surfaces server JSON error messages', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: 'Slow down' }, 429));

    let caught: unknown;
    try {
      await fetchSafeJson(
        '/api/test',
        { method: 'POST' },
        {
          fetchImpl,
          retryOnHtml: false,
          serviceLabel: 'Test API',
          validate: (x) => x,
        },
      );
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ServiceError);
    expect(caught).toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
      retryable: true,
      message: 'Slow down',
    });
  });

  it('throws INVALID_JSON on malformed 200 payload', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response('{not-valid-json', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(
      fetchSafeJson(
        '/api/test',
        { method: 'GET' },
        {
          fetchImpl,
          retryOnHtml: false,
          serviceLabel: 'Test API',
          validate: (x) => x,
        },
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_JSON',
      retryable: true,
    });
  });
});
