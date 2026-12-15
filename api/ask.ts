import { handleAskRequest } from './_lib/geminiHandler.ts';
import { createGuardedApiHandler } from './_lib/security.ts';

const AI_RATE_LIMIT = 12;

export default createGuardedApiHandler(
  {
    method: 'POST',
    routeKey: 'ask',
    maxRequests: AI_RATE_LIMIT,
    rateLimitMessage: (seconds) =>
      `Too many questions sent. Please wait ${seconds}s and try again.`,
  },
  async (req, res) => {
    const result = await handleAskRequest(req.body);
    res.status(result.status).json(result.body);
  },
);
