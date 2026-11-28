import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServerApp } from './server';

describe('Express server Express 5 compatibility & unified API routing', () => {
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    const app = await createServerApp({ attachFrontend: false, nodeEnv: 'production' });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
  });

  it('serves GET /api/health with hardened headers and no x-powered-by', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = (await res.json()) as { status: string };

    expect(res.status).toBe(200);
    expect(body).toEqual({ status: 'ok' });
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });

  it('returns 405 JSON for disallowed HTTP methods via the shared API handlers', async () => {
    const postHealth = await fetch(`${baseUrl}/api/health`, { method: 'POST' });
    expect(postHealth.status).toBe(405);
    expect(await postHealth.json()).toEqual({ error: 'Method not allowed' });

    const getRecommendations = await fetch(`${baseUrl}/api/recommendations`);
    expect(getRecommendations.status).toBe(405);
    expect(await getRecommendations.json()).toEqual({ error: 'Method not allowed' });
  });

  it('adapts query parameters cleanly to shared /api/cities and /api/air-quality handlers', async () => {
    const shortCityQuery = await fetch(`${baseUrl}/api/cities?q=a`);
    expect(shortCityQuery.status).toBe(400);
    expect(await shortCityQuery.json()).toEqual({
      error: 'Enter at least 2 characters to search Indian cities.',
    });

    const invalidCoords = await fetch(`${baseUrl}/api/air-quality?lat=999&lon=77.2`);
    expect(invalidCoords.status).toBe(400);
    expect(await invalidCoords.json()).toEqual({
      error: 'Invalid coordinates. Provide numeric lat (-90..90) and lon (-180..180).',
    });
  });

  it('returns 404 JSON for unknown /api paths including bare /api', async () => {
    const unknownPath = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(unknownPath.status).toBe(404);
    expect(await unknownPath.json()).toEqual({ error: 'API endpoint not found.' });

    const bareApi = await fetch(`${baseUrl}/api`);
    expect(bareApi.status).toBe(404);
    expect(await bareApi.json()).toEqual({ error: 'API endpoint not found.' });
  });

  it('returns clean 400 JSON for malformed JSON payloads without leaking stack traces', async () => {
    const res = await fetch(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"broken":',
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid JSON request payload.' });
  });

  it('initializes production SPA fallback middleware without wildcard route errors', async () => {
    const prodApp = await createServerApp({
      attachFrontend: true,
      nodeEnv: 'production',
    });
    expect(prodApp).toBeDefined();
  });
});
