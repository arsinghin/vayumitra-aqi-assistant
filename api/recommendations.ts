import { handleRecommendationsRequest } from './_lib/geminiHandler.ts';
import { createGuardedApiHandler } from './_lib/security.ts';

const AI_RATE_LIMIT = 12;

export default createGuardedApiHandler(
  {
    method: 'POST',
    routeKey: 'recommendations',
    maxRequests: AI_RATE_LIMIT,
    rateLimitMessage: (seconds) =>
      `Too many guidance requests. Please wait ${seconds}s and try again.`,
  },
  async (req, res) => {
    const result = await handleRecommendationsRequest(req.body);
    res.status(result.status).json(result.body);
  },
);
