import type { ApiRequest, ApiResponse } from './_lib/httpTypes.ts';
import { readQueryString } from './_lib/httpTypes.ts';
import {
  fetchServerAirQuality,
  sanitizeCityLabel,
  validateCoordinates,
} from './_lib/airQualityHandler.ts';
import {
  applyApiSecurityHeaders,
  checkRateLimit,
  verifySameOrigin,
} from './_lib/security.ts';

const AIR_QUALITY_RATE_LIMIT = 40;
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

  const rate = checkRateLimit(req, 'air-quality', AIR_QUALITY_RATE_LIMIT, RATE_WINDOW_MS);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds));
    res.status(429).json({
      error: `Too many air quality requests. Please retry in ${rate.retryAfterSeconds}s.`,
    });
    return;
  }

  const rawLat = readQueryString(req.query, 'lat');
  const rawLon = readQueryString(req.query, 'lon');
  const cityName = sanitizeCityLabel(readQueryString(req.query, 'city'));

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
    applyApiSecurityHeaders(res, 's-maxage=300, stale-while-revalidate=600');
    res.status(200).json(payload);
  } catch {
    res.status(502).json({
      error: 'Unable to retrieve live air quality data right now. Please try again.',
    });
  }
}
