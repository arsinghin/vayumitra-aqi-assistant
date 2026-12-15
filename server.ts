import 'dotenv/config';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import airQualityHandler from './api/air-quality.ts';
import askHandler from './api/ask.ts';
import citiesHandler from './api/cities.ts';
import healthHandler from './api/health.ts';
import recommendationsHandler from './api/recommendations.ts';
import type {
  ApiRequest,
  ApiResponse,
  HeaderValue,
  QueryValue,
} from './api/_lib/httpTypes.ts';
import { applyApiSecurityHeaders } from './api/_lib/security.ts';
import { PRODUCTION_CSP } from './shared/primitives.ts';

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);

const PORT = Number(process.env.PORT) || 3000;

function toApiQuery(rawQuery: Request['query']): Record<string, QueryValue> {
  const query: Record<string, QueryValue> = {};
  for (const [key, value] of Object.entries(rawQuery)) {
    if (typeof value === 'string') {
      query[key] = value;
    } else if (Array.isArray(value)) {
      const stringItems = value.filter(
        (item): item is string => typeof item === 'string',
      );
      if (stringItems.length > 0) {
        query[key] = stringItems;
      }
    }
  }
  return query;
}

function toApiRequest(req: Request, trustProxy: boolean): ApiRequest {
  const headers: Record<string, HeaderValue> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    headers[key] = value;
  }
  return {
    method: req.method,
    query: toApiQuery(req.query),
    headers,
    body: req.body,
    clientIp: trustProxy ? req.ip : undefined,
    socket: {
      remoteAddress: req.socket?.remoteAddress,
    },
  };
}

function toApiResponse(res: Response): ApiResponse {
  const apiRes: ApiResponse = {
    status: (code: number) => {
      res.status(code);
      return apiRes;
    },
    json: (body: unknown) => {
      res.json(body);
    },
    setHeader: (name: string, value: string) => {
      res.setHeader(name, value);
    },
  };
  return apiRes;
}

type SharedApiHandler = (req: ApiRequest, res: ApiResponse) => void | Promise<void>;

/**
 * Adapts framework-agnostic Vercel Serverless API handlers directly onto Express,
 * keeping local dev/prod routing 100% identical to production Vercel deployments.
 */
function adaptApiHandler(handler: SharedApiHandler, trustProxy: boolean) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(toApiRequest(req, trustProxy), toApiResponse(res))).catch(
      next,
    );
  };
}

interface ExpressBodyParserError extends Error {
  status?: number;
  type?: string;
}

export interface CreateServerAppOptions {
  attachFrontend?: boolean;
  nodeEnv?: string;
  trustProxy?: boolean;
}

export async function createServerApp(
  options: CreateServerAppOptions = {},
): Promise<Express> {
  const {
    attachFrontend = true,
    nodeEnv = process.env.NODE_ENV,
    trustProxy = process.env.TRUST_PROXY === 'true',
  } = options;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy ? 1 : false);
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

  // Delegate every API route directly to the shared Vercel Serverless handlers
  app.all('/api/health', adaptApiHandler(healthHandler, trustProxy));
  app.all('/api/cities', adaptApiHandler(citiesHandler, trustProxy));
  app.all('/api/air-quality', adaptApiHandler(airQualityHandler, trustProxy));
  app.all('/api/recommendations', adaptApiHandler(recommendationsHandler, trustProxy));
  app.all('/api/ask', adaptApiHandler(askHandler, trustProxy));

  // Strict JSON 404 boundary for all unknown /api/* paths (Express 4 & 5 compatible)
  app.use('/api', (_req: Request, res: Response) => {
    applyApiSecurityHeaders(toApiResponse(res), 'no-store');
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
      const assetsPath = path.join(distPath, 'assets');
      app.use(
        '/assets',
        express.static(assetsPath, {
          maxAge: '1y',
          immutable: true,
        }),
      );
      app.use(express.static(distPath));
      app.use((req: Request, res: Response, next: NextFunction) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return app;
}

async function startServer(): Promise<void> {
  const app = await createServerApp();
  const server = app.listen(PORT, '0.0.0.0', () => {
    process.stdout.write(`VayuMitra server listening on http://localhost:${PORT}\n`);
  });

  const shutdown = (): void => {
    server.close(() => {
      process.exit(0);
    });
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(currentFilePath);

if (isDirectExecution) {
  void startServer();
}
