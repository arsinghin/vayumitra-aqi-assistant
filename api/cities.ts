import { readQueryString } from './_lib/httpTypes.ts';
import { sanitizeCitySearchQuery, searchIndianCities } from './_lib/citySearchHandler.ts';
import { applyApiSecurityHeaders, createGuardedApiHandler } from './_lib/security.ts';

const CITY_SEARCH_RATE_LIMIT = 60;

export default createGuardedApiHandler(
  {
    method: 'GET',
    routeKey: 'cities',
    maxRequests: CITY_SEARCH_RATE_LIMIT,
    rateLimitMessage: (seconds) => `Too many city searches. Please retry in ${seconds}s.`,
  },
  async (req, res) => {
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
  },
);
