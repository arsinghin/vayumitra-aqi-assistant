import type { ApiRequest, ApiResponse } from './_lib/httpTypes.ts';
import { applyApiSecurityHeaders } from './_lib/security.ts';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  applyApiSecurityHeaders(res, 'no-store');

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.status(200).json({ status: 'ok' });
}
