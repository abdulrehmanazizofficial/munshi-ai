import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleMunshiApiRequest } from '../server/munshiApiPlugin';

export default async function handler(
  req: IncomingMessage & { query?: Record<string, any>; body?: any },
  res: ServerResponse
): Promise<void> {
  // Ensure req.url starts with /api for route dispatcher
  if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  await handleMunshiApiRequest(req, res);
}
