import type { ApiRequest, ApiResponse } from './_lib/httpTypes.ts';
import { readQueryString } from './_lib/httpTypes.ts';
import {
  sanitizeCitySearchQuery,
  searchIndianCities,
} from './_lib/citySearchHandler.ts';
import {
  applyApiSecurityHeaders,
  checkRateLimit,
  verifySameOrigin,
} from './_lib/security.ts';

const CITY_SEARCH_RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;

export default async function handler(
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> {
  applyApiSecurityHeaders(res, 'no-store');

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const originCheck = verifySameOrigin(req);
  if (!originCheck.allowed) {
    res.status(403).json({ error: originCheck.reason ?? 'Forbidden origin.' });
    return;
  }

  const rate = checkRateLimit(req, 'cities', CITY_SEARCH_RATE_LIMIT, RATE_WINDOW_MS);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({
      error: `Too many city searches. Please retry in ${rate.retryAfterSeconds}s.`,
    });
    return;
  }

  const query = sanitizeCitySearchQuery(readQueryString(req.query, 'q'));
  if (query.length < 2) {
    res.status(400).json({
      error: 'Enter at least 2 characters to search Indian cities.',
    });
    return;
  }

  try {
    const cities = await searchIndianCities(query);
    applyApiSecurityHeaders(res, 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json({ cities });
  } catch {
    res.status(502).json({
      error: 'Unable to search Indian cities right now. Please try again.',
    });
  }
}
