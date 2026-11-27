import type { ApiRequest, ApiResponse } from './_lib/httpTypes.ts';
import { handleRecommendationsRequest } from './_lib/geminiHandler.ts';
import {
  applyApiSecurityHeaders,
  checkRateLimit,
  validateJsonPayload,
  verifySameOrigin,
} from './_lib/security.ts';

const AI_RATE_LIMIT = 12;
const RATE_WINDOW_MS = 60_000;
const MAX_PAYLOAD_BYTES = 16_384;

export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  applyApiSecurityHeaders(res, 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const originCheck = verifySameOrigin(req);
  if (!originCheck.allowed) {
    res.status(403).json({ error: originCheck.reason ?? 'Forbidden origin.' });
    return;
  }

  const payloadCheck = validateJsonPayload(req, MAX_PAYLOAD_BYTES);
  if (!payloadCheck.allowed) {
    res.status(payloadCheck.status).json({
      error: payloadCheck.error ?? 'Invalid request payload.',
    });
    return;
  }

  const rate = checkRateLimit(req, 'recommendations', AI_RATE_LIMIT, RATE_WINDOW_MS);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({
      error: `Too many guidance requests. Please wait ${rate.retryAfterSeconds}s and try again.`,
    });
    return;
  }

  const result = await handleRecommendationsRequest(req.body);
  res.status(result.status).json(result.body);
}
