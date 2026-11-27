export interface SafeFetchJsonOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  retryOnHtml?: boolean;
  retryDelayMs?: number;
  serviceLabel: string;
}

function isLikelyHtml(text: string, contentType: string): boolean {
  const lowerType = contentType.toLowerCase();
  if (lowerType.includes('text/html')) {
    return true;
  }
  const trimmed = text.trimStart().toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html');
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

/**
 * Performs a JSON API request and guards against reverse-proxy HTML pages
 * (such as waking preview containers or gateway errors). Automatically retries
 * once when a transient HTML response is received and always throws clean,
 * plain-language errors rather than raw JSON SyntaxErrors.
 */
export async function fetchSafeJson<T>(
  url: string,
  init: RequestInit,
  options: SafeFetchJsonOptions,
): Promise<T> {
  const {
    fetchImpl = fetch,
    signal,
    retryOnHtml = true,
    retryDelayMs = 600,
    serviceLabel,
  } = options;

  const maxAttempts = retryOnHtml ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await fetchImpl(url, { ...init, signal });
    const contentType = response.headers.get('content-type') ?? '';
    const rawText = await response.text();
    const htmlResponse = isLikelyHtml(rawText, contentType);

    if (htmlResponse) {
      if (attempt < maxAttempts) {
        await waitWithAbort(retryDelayMs, signal);
        continue;
      }
      throw new Error(
        'The server is waking up or temporarily unavailable. Please click Try Again in a moment.',
      );
    }

    let parsed: unknown = null;
    if (rawText.trim().length > 0) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        if (!response.ok) {
          throw new Error(`${serviceLabel} returned HTTP ${response.status}.`);
        }
        throw new Error(
          `${serviceLabel} returned an unexpected response format. Please try again.`,
        );
      }
    }

    if (!response.ok) {
      const serverMsg =
        parsed &&
        typeof parsed === 'object' &&
        'error' in parsed &&
        typeof (parsed as { error?: unknown }).error === 'string' &&
        (parsed as { error: string }).error.trim().length > 0
          ? (parsed as { error: string }).error.trim()
          : response.status === 429
            ? 'Too many requests in a short window. Please pause for a moment and try again.'
            : `${serviceLabel} returned HTTP ${response.status}.`;
      throw new Error(serverMsg);
    }

    return parsed as T;
  }

  throw new Error(`${serviceLabel} could not be reached. Please try again.`);
}
