import { readQueryString } from './_lib/httpTypes.ts';
import {
  fetchServerAirQuality,
  sanitizeCityLabel,
  validateCoordinates,
} from './_lib/airQualityHandler.ts';
import { applyApiSecurityHeaders, createGuardedApiHandler } from './_lib/security.ts';

const AIR_QUALITY_RATE_LIMIT = 40;

export default createGuardedApiHandler(
  {
    method: 'GET',
    routeKey: 'air-quality',
    maxRequests: AIR_QUALITY_RATE_LIMIT,
    rateLimitMessage: (seconds) =>
      `Too many air quality requests. Please retry in ${seconds}s.`,
  },
  async (req, res) => {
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
  },
);
