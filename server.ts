import 'dotenv/config';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchServerAirQuality,
  sanitizeCityLabel,
  validateCoordinates,
} from './api/_lib/airQualityHandler.ts';
import {
  sanitizeCitySearchQuery,
  searchIndianCities,
} from './api/_lib/citySearchHandler.ts';
import {
  handleAskRequest,
  handleRecommendationsRequest,
} from './api/_lib/geminiHandler.ts';
import type { ApiRequest, ApiResponse, HeaderValue } from './api/_lib/httpTypes.ts';
import {
  applyApiSecurityHeaders,
  checkRateLimit,
  validateJsonPayload,
  verifySameOrigin,
} from './api/_lib/security.ts';

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);

const PORT = Number(process.env.PORT) || 3000;
const AI_RATE_LIMIT = 12;
const AIR_QUALITY_RATE_LIMIT = 40;
const CITY_SEARCH_RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;
const MAX_PAYLOAD_BYTES = 16_384;

const PRODUCTION_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";

function toApiRequest(req: Request): ApiRequest {
  const headers: Record<string, HeaderValue> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    headers[k] = v;
  }
  return {
    method: req.method,
    headers,
    body: req.body,
    socket: {
      remoteAddress: req.socket?.remoteAddress,
    },
  };
}

function toApiResponse(res: Response): ApiResponse {
  return {
    status: (code: number) => {
      res.status(code);
      return toApiResponse(res);
    },
    json: (body: unknown) => {
      res.json(body);
    },
    setHeader: (name: string, value: string) => {
      res.setHeader(name, value);
    },
  };
}

interface ExpressBodyParserError extends Error {
  status?: number;
  type?: string;
}

export interface CreateServerAppOptions {
  attachFrontend?: boolean;
  nodeEnv?: string;
}

export async function createServerApp(
  options: CreateServerAppOptions = {},
): Promise<Express> {
  const { attachFrontend = true, nodeEnv = process.env.NODE_ENV } = options;
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Apply hardened HTTP response headers globally
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()');
    if (nodeEnv === 'production') {
      res.setHeader('Content-Security-Policy', PRODUCTION_CSP);
    }
    next();
  });

  // Catch oversized or malformed JSON bodies cleanly without leaking Express stack traces
  app.use(
    (err: ExpressBodyParserError, _req: Request, res: Response, next: NextFunction) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        applyApiSecurityHeaders(toApiResponse(res), 'no-store');
        res.status(413).json({ error: 'Request payload exceeds maximum allowed size.' });
        return;
      }
      if (err instanceof SyntaxError && err?.status === 400) {
        applyApiSecurityHeaders(toApiResponse(res), 'no-store');
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }
      next(err);
    },
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    applyApiSecurityHeaders(toApiResponse(res), 'no-store');
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/cities', async (req: Request, res: Response) => {
    const apiReq = toApiRequest(req);
    const apiRes = toApiResponse(res);
    applyApiSecurityHeaders(apiRes, 'no-store');

    const originCheck = verifySameOrigin(apiReq);
    if (!originCheck.allowed) {
      res.status(403).json({ error: originCheck.reason ?? 'Forbidden origin.' });
      return;
    }

    const rate = checkRateLimit(apiReq, 'cities', CITY_SEARCH_RATE_LIMIT, RATE_WINDOW_MS);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many city searches. Please retry in ${rate.retryAfterSeconds}s.`,
      });
      return;
    }

    const query = sanitizeCitySearchQuery(
      typeof req.query.q === 'string' ? req.query.q : undefined,
    );
    if (query.length < 2) {
      res.status(400).json({
        error: 'Enter at least 2 characters to search Indian cities.',
      });
      return;
    }

    try {
      const cities = await searchIndianCities(query);
      applyApiSecurityHeaders(apiRes, 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json({ cities });
    } catch {
      res.status(502).json({
        error: 'Unable to search Indian cities right now. Please try again.',
      });
    }
  });

  app.get('/api/air-quality', async (req: Request, res: Response) => {
    const apiReq = toApiRequest(req);
    const apiRes = toApiResponse(res);
    applyApiSecurityHeaders(apiRes, 'no-store');

    const originCheck = verifySameOrigin(apiReq);
    if (!originCheck.allowed) {
      res.status(403).json({ error: originCheck.reason ?? 'Forbidden origin.' });
      return;
    }

    const rate = checkRateLimit(
      apiReq,
      'air-quality',
      AIR_QUALITY_RATE_LIMIT,
      RATE_WINDOW_MS,
    );
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many air quality requests. Please retry in ${rate.retryAfterSeconds}s.`,
      });
      return;
    }

    const rawLat = typeof req.query.lat === 'string' ? req.query.lat : '';
    const rawLon = typeof req.query.lon === 'string' ? req.query.lon : '';
    const cityName = sanitizeCityLabel(
      typeof req.query.city === 'string' ? req.query.city : undefined,
    );

    const coords = validateCoordinates(rawLat, rawLon);
    if (!coords) {
      res.status(400).json({
        error: 'Invalid coordinates. Provide numeric lat (-90..90) and lon (-180..180).',
      });
      return;
    }

    try {
      const payload = await fetchServerAirQuality(coords.latitude, coords.longitude, {
        cityName: cityName || undefined,
      });
      applyApiSecurityHeaders(apiRes, 's-maxage=300, stale-while-revalidate=600');
      res.status(200).json(payload);
    } catch {
      res.status(502).json({
        error: 'Unable to retrieve live air quality data right now. Please try again.',
      });
    }
  });

  app.post('/api/recommendations', async (req: Request, res: Response) => {
    const apiReq = toApiRequest(req);
    const apiRes = toApiResponse(res);
    applyApiSecurityHeaders(apiRes, 'no-store');

    const originCheck = verifySameOrigin(apiReq);
    if (!originCheck.allowed) {
      res.status(403).json({ error: originCheck.reason ?? 'Forbidden origin.' });
      return;
    }

    const payloadCheck = validateJsonPayload(apiReq, MAX_PAYLOAD_BYTES);
    if (!payloadCheck.allowed) {
      res.status(payloadCheck.status).json({
        error: payloadCheck.error ?? 'Invalid request payload.',
      });
      return;
    }

    const rate = checkRateLimit(apiReq, 'recommendations', AI_RATE_LIMIT, RATE_WINDOW_MS);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many guidance requests. Please wait ${rate.retryAfterSeconds}s and try again.`,
      });
      return;
    }

    const result = await handleRecommendationsRequest(req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/ask', async (req: Request, res: Response) => {
    const apiReq = toApiRequest(req);
    const apiRes = toApiResponse(res);
    applyApiSecurityHeaders(apiRes, 'no-store');

    const originCheck = verifySameOrigin(apiReq);
    if (!originCheck.allowed) {
      res.status(403).json({ error: originCheck.reason ?? 'Forbidden origin.' });
      return;
    }

    const payloadCheck = validateJsonPayload(apiReq, MAX_PAYLOAD_BYTES);
    if (!payloadCheck.allowed) {
      res.status(payloadCheck.status).json({
        error: payloadCheck.error ?? 'Invalid request payload.',
      });
      return;
    }

    const rate = checkRateLimit(apiReq, 'ask', AI_RATE_LIMIT, RATE_WINDOW_MS);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many questions sent. Please wait ${rate.retryAfterSeconds}s and try again.`,
      });
      return;
    }

    const result = await handleAskRequest(req.body);
    res.status(result.status).json(result.body);
  });

  // Strict JSON boundary for all unmatched /api/* paths or wrong HTTP methods
  // Uses prefix middleware instead of unnamed '*' wildcards for Express 4 & 5 compatibility
  app.use('/api', (req: Request, res: Response) => {
    applyApiSecurityHeaders(toApiResponse(res), 'no-store');
    const fullPath = `${req.baseUrl}${req.path}`.replace(/\/+$/, '') || '/api';
    const knownPostOnly = fullPath === '/api/recommendations' || fullPath === '/api/ask';
    const knownGetOnly =
      fullPath === '/api/health' ||
      fullPath === '/api/cities' ||
      fullPath === '/api/air-quality';

    if (knownPostOnly || knownGetOnly) {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Catch any unexpected Express errors on /api/* as clean JSON
  app.use('/api', (_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    applyApiSecurityHeaders(toApiResponse(res), 'no-store');
    res.status(500).json({ error: 'Internal server error. Please try again.' });
  });

  if (attachFrontend) {
    if (nodeEnv !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.resolve(currentDirPath, 'dist');
      app.use(express.static(distPath));
      app.use((req: Request, res: Response, next: NextFunction) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return app;
}

async function startServer(): Promise<void> {
  const app = await createServerApp();
  app.listen(PORT, '0.0.0.0', () => {
    process.stdout.write(`VayuMitra server listening on http://localhost:${PORT}\n`);
  });
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(currentFilePath);

if (isDirectExecution) {
  void startServer();
}
