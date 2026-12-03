import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleMunshiApiRequest } from '../server/munshiApiHandler';

function resolveOriginalUrl(req: IncomingMessage & { query?: Record<string, any> }): string {
  const matchedPath = (req.headers['x-matched-path'] ||
    req.headers['x-vercel-matched-path'] ||
    req.headers['x-original-url'] ||
    req.headers['x-forwarded-uri']) as string | undefined;

  if (matchedPath && matchedPath.startsWith('/api')) {
    return matchedPath;
  }

  if (req.query?.path) {
    const segments = Array.isArray(req.query.path) ? req.query.path.join('/') : req.query.path;
    return `/api/${segments}`;
  }

  const rawUrl = req.url || '/api';
  if (!rawUrl.startsWith('/api')) {
    return `/api${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  }
  return rawUrl;
}

export default async function handler(
  req: IncomingMessage & { query?: Record<string, any>; body?: any },
  res: ServerResponse
): Promise<void> {
  try {
    req.url = resolveOriginalUrl(req);
    await handleMunshiApiRequest(req, res);
  } catch (err: any) {
    console.error('[Vercel Serverless Handler Error]:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          ok: false,
          error: err?.message || String(err),
          stack: err?.stack || null
        })
      );
    }
  }
}
