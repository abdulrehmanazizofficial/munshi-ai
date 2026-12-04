import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';
import {
  authenticateToken,
  loginStore,
  createStore,
  getPublicState,
  executeSaleOnServer,
  recordPaymentOnServer,
  restockProductOnServer,
  addCustomerOnServer,
  addProductOnServer,
  updateStoreNameOnServer,
  saveSupplierOrderDraft,
  resetDbOnServer,
  subscribeExecutionEvents
} from './storeDb';
import { BUSINESS_TOOLS, runBusinessTool } from './tools';
import {
  LIVE_MODEL,
  createLiveEphemeralToken,
  executeLiveToolCall,
  clearPendingLiveAction
} from './liveAgent';
import { mintFirebaseCustomToken } from './firebaseAdmin';
import type { Customer, Product, SupplierOrderDraft, ToolCallTrace } from '../src/types';

interface InterpretRequestBody {
  rawText: string;
}

function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const preParsed = (req as any).body;
  if (preParsed !== undefined && preParsed !== null) {
    if (typeof preParsed === 'string') {
      try {
        return Promise.resolve(JSON.parse(preParsed || '{}') as T);
      } catch {
        return Promise.resolve({} as T);
      }
    }
    if (typeof preParsed === 'object') {
      return Promise.resolve(preParsed as T);
    }
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}') as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function extractToken(req: IncomingMessage): string | undefined {
  const headerToken = req.headers['x-store-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const url = req.url || '';
  const qIdx = url.indexOf('token=');
  if (qIdx !== -1) {
    return decodeURIComponent(url.slice(qIdx + 6).split('&')[0]);
  }
  return undefined;
}

async function requireAuth(
  req: IncomingMessage,
  res: ServerResponse
): Promise<{ storeId: string; storeName: string } | null> {
  const token = extractToken(req);
  const auth = await authenticateToken(token);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'Unauthorized: Valid store session token required.' });
    return null;
  }
  return auth;
}

type MiddlewareHandler = (req: IncomingMessage, res: ServerResponse, next: () => void) => unknown;

interface MiddlewareLike {
  use: (path: string, handler: MiddlewareHandler) => unknown;
}

export function attachMunshiMiddleware(
  middlewares: MiddlewareLike,
  apiKey: string | undefined
) {
  // Health check
  middlewares.use('/api/health', async (req, res, next) => {
    if (req.method !== 'GET') return next();
    sendJson(res, 200, {
      ok: true,
      service: 'munshi-ai-api',
      geminiConfigured: Boolean(apiKey || process.env.GEMINI_API_KEY),
      firebaseConfigured: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS),
      liveModel: LIVE_MODEL,
      timestamp: new Date().toISOString()
    });
  });

  // Auth: Login with storeId + PIN (mints Firebase Custom Token when Admin SDK is configured)
  middlewares.use('/api/auth/login', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    try {
      const body = await readJsonBody<{ storeId: string; pin: string }>(req);
      const result = await loginStore(body.storeId, body.pin);
      if (result.status === 200 && result.body.ok && 'storeId' in result.body && result.body.storeId) {
        const fbToken = await mintFirebaseCustomToken(result.body.storeId);
        sendJson(res, 200, {
          ...result.body,
          firebaseAuthConfigured: fbToken.configured,
          firebaseCustomToken: fbToken.token || null,
          firebaseAuthError: fbToken.error || null
        });
        return;
      }
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Login failed' });
    }
  });

  // Public fast onboarding: creates a tenant-scoped store and a session in one step.
  middlewares.use('/api/auth/register', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    try {
      const body = await readJsonBody<{ storeName: string; pin: string }>(req);
      const result = await createStore(body.storeName || '', body.pin || '');
      if (result.status === 201 && result.body.ok && 'storeId' in result.body) {
        const fbToken = await mintFirebaseCustomToken(result.body.storeId);
        sendJson(res, result.status, {
          ...result.body,
          firebaseAuthConfigured: fbToken.configured,
          firebaseCustomToken: fbToken.token || null
        });
        return;
      }
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Store create nahi ho saka.' });
    }
  });

  // Auth: Exchange verified backend session token for a Firebase Custom Token
  middlewares.use('/api/auth/firebase-token', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const fbToken = await mintFirebaseCustomToken(auth.storeId);
    if (!fbToken.configured) {
      sendJson(res, 503, {
        ok: false,
        firebaseAuthConfigured: false,
        error: fbToken.error || 'Firebase Admin SDK is not configured on the server.'
      });
      return;
    }
    if (!fbToken.token) {
      sendJson(res, 500, {
        ok: false,
        firebaseAuthConfigured: true,
        error: fbToken.error || 'Failed to mint Firebase custom token.'
      });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      storeId: auth.storeId,
      firebaseAuthConfigured: true,
      firebaseCustomToken: fbToken.token
    });
  });

  middlewares.use('/api/auth/me', async (req, res, next) => {
    if (req.method !== 'GET') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    sendJson(res, 200, { ok: true, ...auth });
  });

  // Tools Metadata
  middlewares.use('/api/tools', async (req, res, next) => {
    if (req.method !== 'GET') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    sendJson(res, 200, {
      ok: true,
      storeId: auth.storeId,
      tools: BUSINESS_TOOLS.map(t => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters
      }))
    });
  });

  // Business Tool execution
  middlewares.use('/api/tools/execute', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{ toolName: string; args: Record<string, any> }>(req);
      const result = await runBusinessTool(auth.storeId, body.toolName, body.args || {});
      sendJson(res, 200, { ok: true, storeId: auth.storeId, result });
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Tool execution failed' });
    }
  });

  // Munshi Urdu AI interpretation endpoint
  middlewares.use('/api/munshi-interpret', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;

    const effectiveKey = apiKey || process.env.GEMINI_API_KEY;
    if (!effectiveKey) {
      sendJson(res, 500, { ok: false, error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    try {
      const body = await readJsonBody<InterpretRequestBody>(req);
      if (!body.rawText || typeof body.rawText !== 'string') {
        sendJson(res, 400, { ok: false, error: 'Missing rawText' });
        return;
      }

      const storeState = await getPublicState(auth.storeId);
      const invTool = await runBusinessTool(auth.storeId, 'get_inventory', {});
      const toolCalls: ToolCallTrace[] = [invTool.trace];

      const ai = new GoogleGenAI({ apiKey: effectiveKey });

      const systemInstruction = `You are Munshi.ai, an Urdu-native AI assistant for a Pakistani kiryana store.
Classify the shopkeeper's Urdu, Roman Urdu, or English command into one of these exact intents:
- "RESTOCK": Adding or ordering stock/inventory (e.g. "5 kg atta add karo", "5 kilo atta stock mein daal do", "پانچ کلو آٹا اسٹاک میں شامل کر دو", "وہ جو سفید آٹے کا پیکٹ ہے اس کے پانچ پیکٹس اور منگوا دو", "2 packet milk add karo"). NEVER classify restock as a sale.
- "SALE": Cash sale to a customer (e.g. "Ahmed ko 1 litre oil cash mein de do").
- "CREDIT_SALE": Udhaar/credit sale to a customer (e.g. "Ahmed ko 2 kilo cheeni udhaar de do").
- "CUSTOMER_PAYMENT": Customer paying back udhaar (e.g. "Ahmed ne 500 rupay diye", "wasool huay"). NEVER classify payment as CREDIT_SALE.
- "INVENTORY_QUERY": Checking stock level (e.g. "Kitna atta stock mein baqi hai?").
- "CUSTOMER_LEDGER_QUERY": Checking customer udhaar balance (e.g. "Ahmed ka khata dikhao").
- "SALES_QUERY": Checking today's total sales (e.g. "Aaj ki total sale batao", "Aaj kitni sale hui?").
- "UNKNOWN": Anything else.

Rules:
- Match productId ONLY from availableProducts when confident; also put the raw product name in productQuery. If the requested product is NOT in availableProducts, leave productId empty and put the requested name in productQuery. NEVER substitute Cheeni or another product!
- Match customerId ONLY from availableCustomers when confident; also put raw customer name in customerQuery.
- NEVER invent prices or quantities. Extract the exact numeric quantity and unit spoken by the user (e.g. quantity: 5, unit: "kg" or "packet").`;

      const prompt = JSON.stringify({
        command: body.rawText,
        availableProducts: storeState.products.map(p => ({
          id: p.id,
          nameRoman: p.nameRoman,
          nameUr: p.nameUr,
          aliases: p.aliases || [],
          unit: p.unit,
          packageSize: p.packageSize,
          packageUnit: p.packageUnit
        })),
        availableCustomers: storeState.customers.map(c => ({
          id: c.id,
          nameRoman: c.nameRoman,
          nameUr: c.nameUr
        }))
      });

      const candidateModels = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-4-hydrogen'];
      let interaction: any = null;
      let modelUsed = candidateModels[0];
      let lastErr: any = null;

      for (const candidate of candidateModels) {
        try {
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(Object.assign(new Error(`Timeout after 8000ms on ${candidate}`), { status: 504 })), 8000)
          );
          interaction = await Promise.race([
            ai.interactions.create({
              model: candidate,
              system_instruction: systemInstruction,
              input: prompt,
              store: false,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    intent: {
                      type: 'string',
                      enum: [
                        'SALE',
                        'CREDIT_SALE',
                        'RESTOCK',
                        'CUSTOMER_PAYMENT',
                        'INVENTORY_QUERY',
                        'CUSTOMER_LEDGER_QUERY',
                        'SALES_QUERY',
                        'UNKNOWN'
                      ]
                    },
                    customerId: { type: 'string' },
                    customerQuery: { type: 'string' },
                    paymentType: { type: 'string', enum: ['CASH', 'UDHAAR'] },
                    paymentAmount: { type: 'number' },
                    items: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          productId: { type: 'string' },
                          productQuery: { type: 'string' },
                          quantity: { type: 'number' },
                          unit: { type: 'string' }
                        }
                      }
                    }
                  },
                  required: ['intent', 'items']
                }
              }
            }),
            timeoutPromise
          ]);
          modelUsed = candidate;
          break;
        } catch (err: any) {
          lastErr = err;
          const status = Number(err?.status || err?.code || 0);
          const msg = String(err?.message || '');
          const isRetryableQuotaOrSpike =
            status === 429 ||
            status === 503 ||
            status === 504 ||
            status === 404 ||
            /\b(429|503|504|404|rate limit|high demand|not found|timeout)\b/i.test(msg);
          if (!isRetryableQuotaOrSpike) {
            throw err;
          }
        }
      }

      if (!interaction) {
        const errStatus = Number(lastErr?.status || 0);
        const msg = String(lastErr?.message || 'Failed to interpret command via Gemini API');
        const httpStatus =
          errStatus === 429 || /\b429\b|rate limit/i.test(msg)
            ? 429
            : errStatus === 503 || /\b503\b|high demand/i.test(msg)
            ? 503
            : 502;
        sendJson(res, httpStatus, {
          ok: false,
          error: msg
        });
        return;
      }

      const text = interaction.output_text || '{}';
      const parsed = JSON.parse(text);

      if (parsed.intent === 'SALES_QUERY') {
        const salesTool = await runBusinessTool(auth.storeId, 'get_daily_sales', {});
        toolCalls.push(salesTool.trace);
      } else if (parsed.intent === 'CUSTOMER_LEDGER_QUERY' && parsed.customerId) {
        const ledgerTool = await runBusinessTool(auth.storeId, 'get_customer_ledger', {
          customerId: parsed.customerId
        });
        toolCalls.push(ledgerTool.trace);
      }

      sendJson(res, 200, {
        ok: true,
        modelUsed,
        toolCalls,
        data: parsed
      });
    } catch (err: any) {
      const errStatus = Number(err?.status || 0);
      const msg = String(err?.message || 'Failed to interpret command via Gemini API');
      const httpStatus = errStatus === 429 ? 429 : errStatus === 503 ? 503 : 502;
      sendJson(res, httpStatus, {
        ok: false,
        error: msg
      });
    }
  });

  // Live Token
  const handleLiveToken: MiddlewareHandler = async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const effectiveKey = apiKey || process.env.GEMINI_API_KEY;
    if (!effectiveKey) {
      sendJson(res, 500, { ok: false, error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    try {
      const tokenData = await createLiveEphemeralToken(effectiveKey, auth.storeId, auth.storeName);
      sendJson(res, tokenData.status, tokenData.body);
    } catch (err: any) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Failed to create ephemeral token.' });
    }
  };
  middlewares.use('/api/live/token', handleLiveToken);
  middlewares.use('/api/live-token', handleLiveToken);

  // Full state query
  middlewares.use('/api/state', async (req, res, next) => {
    if (req.method !== 'GET') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const state = await getPublicState(auth.storeId);
    sendJson(res, 200, { ok: true, storeId: auth.storeId, state });
  });

  middlewares.use('/api/live/tool', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{
        toolName: string;
        args?: Record<string, any>;
        callId?: string;
        sessionId?: string;
      }>(req);
      const result = await executeLiveToolCall(auth.storeId, body);
      sendJson(res, result.status, result);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Live tool execution failed.' });
    }
  });

  middlewares.use('/api/live/cancel', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{ actionId?: string }>(req);
      const removed = body.actionId ? clearPendingLiveAction(auth.storeId, body.actionId) : false;
      sendJson(res, 200, { ok: true, removed });
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Could not cancel live action.' });
    }
  });

  middlewares.use('/api/sales', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{
        actionId: string;
        customerId?: string;
        paymentType: 'CASH' | 'UDHAAR';
        items: Array<{ productId: string; quantity: number }>;
      }>(req);
      const result = await executeSaleOnServer(auth.storeId, body);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Sale execution failed.' });
    }
  });

  middlewares.use('/api/payments', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{ actionId?: string; customerId: string; amount: number }>(req);
      const result = await recordPaymentOnServer(auth.storeId, body);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Payment execution failed.' });
    }
  });

  middlewares.use('/api/restock', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{
        actionId?: string;
        productId: string;
        quantity: number;
        unit?: string;
      }>(req);
      const result = await restockProductOnServer(auth.storeId, body);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Restock failed.' });
    }
  });

  middlewares.use('/api/reset', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const result = await resetDbOnServer(auth.storeId);
    sendJson(res, result.status, result.body);
  });

  middlewares.use('/api/customers', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<Partial<Customer>>(req);
      const result = await addCustomerOnServer(auth.storeId, body);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Could not add customer.' });
    }
  });

  middlewares.use('/api/products', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<Partial<Product>>(req);
      const result = await addProductOnServer(auth.storeId, body);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Could not add product.' });
    }
  });

  middlewares.use('/api/store', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{ storeName?: string }>(req);
      const result = await updateStoreNameOnServer(auth.storeId, body.storeName || '');
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Could not update store name.' });
    }
  });

  middlewares.use('/api/tools/reorder-draft', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<Record<string, unknown>>(req);
      const result = await runBusinessTool(auth.storeId, 'generate_supplier_order_draft', body);
      sendJson(res, result.ok ? 200 : 400, result);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Could not generate reorder draft.' });
    }
  });

  middlewares.use('/api/tools/approve-order', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<Partial<SupplierOrderDraft> & { draft?: SupplierOrderDraft }>(req);
      const suppliedDraft = body.draft || (body as SupplierOrderDraft);
      const result = await saveSupplierOrderDraft(auth.storeId, {
        ...suppliedDraft,
        supplierName: body.supplierName || suppliedDraft.supplierName || '',
        supplierPhone: body.supplierPhone || suppliedDraft.supplierPhone || ''
      });
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Could not approve supplier order.' });
    }
  });

  middlewares.use('/api/events', async (req, res, next) => {
    if (req.method !== 'GET') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(': connected\n\n');
    const unsubscribe = subscribeExecutionEvents((storeId, event) => {
      if (storeId === auth.storeId && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    });
    res.on('close', unsubscribe);
  });
}

export async function handleMunshiApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string | undefined = process.env.GEMINI_API_KEY
): Promise<void> {
  try {
    const rawUrl =
      (req.headers['x-matched-path'] as string) ||
      (req.headers['x-vercel-matched-path'] as string) ||
      req.url ||
      '/';
    const pathname = rawUrl.split('?')[0];

    // Root /api health and readiness
    if (pathname === '/api' || pathname === '/api/') {
      sendJson(res, 200, {
        ok: true,
        service: 'munshi-ai-api',
        geminiConfigured: Boolean(apiKey || process.env.GEMINI_API_KEY),
        firebaseConfigured: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS),
        timestamp: new Date().toISOString()
      });
      return;
    }

    const routes: Array<{ prefix: string; handler: MiddlewareHandler }> = [];
    attachMunshiMiddleware(
      {
        use: (routePath: string, handler: MiddlewareHandler) => {
          routes.push({ prefix: routePath, handler });
        }
      },
      apiKey
    );

    const sortedRoutes = [...routes].sort((a, b) => b.prefix.length - a.prefix.length);

    for (const route of sortedRoutes) {
      if (
        pathname === route.prefix ||
        pathname.startsWith(route.prefix + '/') ||
        pathname.startsWith(route.prefix + '?')
      ) {
        let calledNext = false;
        await route.handler(req, res, () => {
          calledNext = true;
        });
        if (!calledNext) return;
      }
    }

    if (!res.writableEnded) {
      sendJson(res, 404, { ok: false, error: `API route not found: ${pathname}` });
    }
  } catch (err: any) {
    console.error('Munshi API Server Error:', err);
    if (!res.writableEnded) {
      sendJson(res, 500, {
        ok: false,
        error: err?.message || 'Internal Server Error',
        stack: err?.stack
      });
    }
  }
}

export default handleMunshiApiRequest;


