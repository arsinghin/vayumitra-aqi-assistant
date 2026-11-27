export type ServiceErrorCode =
  | 'HTTP_ERROR'
  | 'GATEWAY_HTML'
  | 'INVALID_JSON'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR';

export class ServiceError extends Error {
  readonly code: ServiceErrorCode;
  readonly status?: number;
  readonly retryable: boolean;

  constructor(
    message: string,
    code: ServiceErrorCode,
    options?: { status?: number; retryable?: boolean },
  ) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
    this.status = options?.status;
    this.retryable = options?.retryable ?? false;
  }
}

export interface SafeFetchJsonOptions<T> {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  retryOnHtml?: boolean;
  retryDelayMs?: number;
  serviceLabel: string;
  validate: (parsed: unknown) => T;
}

const DEFAULT_RETRY_DELAY_MS = 600;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR_MIN = 500;

function isLikelyHtml(text: string, contentType: string): boolean {
  const lowerType = contentType.toLowerCase();
  if (lowerType.includes('text/html')) {
    return true;
  }
  const trimmed = text.trimStart().toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html');
}

function extractServerErrorMessage(
  parsed: unknown,
  status: number,
  serviceLabel: string,
): string {
  if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
    const maybeError = Reflect.get(parsed, 'error');
    if (typeof maybeError === 'string' && maybeError.trim().length > 0) {
      return maybeError.trim();
    }
  }
  if (status === HTTP_TOO_MANY_REQUESTS) {
    return 'Too many requests in a short window. Please pause for a moment and try again.';
  }
  return `${serviceLabel} returned HTTP ${status}.`;
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort(): void {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseJsonOrThrow(
  rawText: string,
  responseOk: boolean,
  status: number,
  serviceLabel: string,
): unknown {
  if (rawText.trim().length === 0) {
    return null;
  }
  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    if (!responseOk) {
      throw new ServiceError(
        `${serviceLabel} returned HTTP ${status}.`,
        'HTTP_ERROR',
        { status, retryable: status >= HTTP_SERVER_ERROR_MIN },
      );
    }
    throw new ServiceError(
      `${serviceLabel} returned an unexpected response format. Please try again.`,
      'INVALID_JSON',
      { status, retryable: true },
    );
  }
}

/**
 * Performs a JSON API request, validates the parsed payload at runtime via `validate`,
 * guards against reverse-proxy HTML pages, and throws typed ServiceError instances.
 */
export async function fetchSafeJson<T>(
  url: string,
  init: RequestInit,
  options: SafeFetchJsonOptions<T>,
): Promise<T> {
  const {
    fetchImpl = fetch,
    signal,
    retryOnHtml = true,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    serviceLabel,
    validate,
  } = options;

  const maxAttempts = retryOnHtml ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await fetchImpl(url, { ...init, signal });
    const contentType = response.headers.get('content-type') ?? '';
    const rawText = await response.text();

    if (isLikelyHtml(rawText, contentType)) {
      if (attempt < maxAttempts) {
        await waitWithAbort(retryDelayMs, signal);
        continue;
      }
      throw new ServiceError(
        'The server is waking up or temporarily unavailable. Please click Try Again in a moment.',
        'GATEWAY_HTML',
        { status: response.status, retryable: true },
      );
    }

    const parsed = parseJsonOrThrow(rawText, response.ok, response.status, serviceLabel);

    if (!response.ok) {
      const serverMsg = extractServerErrorMessage(parsed, response.status, serviceLabel);
      const code: ServiceErrorCode =
        response.status === HTTP_TOO_MANY_REQUESTS ? 'RATE_LIMITED' : 'HTTP_ERROR';
      throw new ServiceError(serverMsg, code, {
        status: response.status,
        retryable:
          response.status === HTTP_TOO_MANY_REQUESTS ||
          response.status >= HTTP_SERVER_ERROR_MIN,
      });
    }

    return validate(parsed);
  }

  throw new ServiceError(
    `${serviceLabel} could not be reached. Please try again.`,
    'NETWORK_ERROR',
    { retryable: true },
  );
}
