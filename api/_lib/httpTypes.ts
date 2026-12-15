/**
 * Lightweight, framework-agnostic HTTP request/response types compatible with
 * both Vercel Serverless Node.js Functions and Express route handlers.
 */

export type QueryValue = string | string[] | undefined;
export type HeaderValue = string | string[] | undefined;

export interface ApiRequest {
  method?: string;
  query?: Record<string, QueryValue>;
  headers?: Record<string, HeaderValue>;
  body?: unknown;
  clientIp?: string;
  socket?: {
    remoteAddress?: string;
  };
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

export function readQueryString(
  query: Record<string, QueryValue> | undefined,
  key: string,
): string {
  const value = query?.[key];
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    return value[0];
  }
  return '';
}

export function readHeader(
  headers: Record<string, HeaderValue> | undefined,
  name: string,
): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      if (typeof value === 'string') return value;
      if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
    }
  }
  return '';
}
