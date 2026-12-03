import type { Plugin, ViteDevServer, PreviewServer } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { GoogleGenAI } from '@google/genai';
import {
  authenticateToken,
  loginStore,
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
import type { SupplierOrderDraft, ToolCallTrace } from '../src/types';

interface InterpretRequestBody {
  rawText: string;
}

function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const preParsed = (req as any).body;
  if (preParsed !== undefined && preParsed !== null) {
    if (typeof preParsed === 'string') {
      return Promise.resolve(JSON.parse(preParsed || '{}') as T);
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

async function requireAuth(req: IncomingMessage, res: ServerResponse): Promise<{ storeId: string; storeName: string } | null> {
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

function attachMunshiMiddleware(
  middlewares: MiddlewareLike,
  apiKey: string | undefined
) {
  // Health check
  middlewares.use('/api/health', async (req, res, next) => {
    if (req.method !== 'GET') return next();
    sendJson(res, 200, {
      ok: true,
      service: 'munshi-ai-api',
      geminiConfigured: Boolean(apiKey),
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
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid login request' });
    }
  });

  // Auth: Exchange verified backend session token for a Firebase Custom Token (never trusts client storeId)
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

  // 0. Server-Sent Events (SSE) stream scoped by authenticated storeId
  middlewares.use('/api/events', async (req, res, next) => {
    if (req.method !== 'GET') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write('retry: 3000\n\n');

    const unsubscribe = subscribeExecutionEvents((evtStoreId, event) => {
      if (evtStoreId === auth.storeId) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }
    });

    req.on('close', () => {
      unsubscribe();
    });
  });

  // 1. Agent & Business Tool Metadata
  const handleToolsMeta: MiddlewareHandler = async (req, res, next) => {
    if (req.method !== 'GET') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    sendJson(res, 200, {
      ok: true,
      model: 'gemini-4-hydrogen',
      liveModel: LIVE_MODEL,
      geminiConfigured: Boolean(apiKey),
      tools: BUSINESS_TOOLS
    });
  };
  middlewares.use('/api/tools/meta', handleToolsMeta);
  middlewares.use('/api/tools', handleToolsMeta);

  // 1B. Gemini Live API Ephemeral Token (authenticated, rate-limited, server-constrained)
  const handleLiveToken: MiddlewareHandler = async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    if (!apiKey) {
      sendJson(res, 500, { ok: false, error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    try {
      const result = await createLiveEphemeralToken(apiKey, auth.storeId, auth.storeName);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 502, {
        ok: false,
        error: err?.message || 'Failed to provision Gemini Live session token.'
      });
    }
  };
  middlewares.use('/api/live/token', handleLiveToken);
  middlewares.use('/api/live-token', handleLiveToken);

  // 1C. Gemini Live API Tool Gateway (store-isolated, confirmation-enforced, idempotent)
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
        storeId?: string;
      }>(req);
      if (body.storeId && body.storeId !== auth.storeId) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Cross-store access denied.' });
        return;
      }
      const result = await executeLiveToolCall(auth.storeId, {
        toolName: body.toolName,
        args: body.args,
        callId: body.callId,
        sessionId: body.sessionId
      });
      sendJson(res, result.status, result);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid live tool call request.' });
    }
  });

  // 1D. Cancel a staged Live pending action from UI button
  middlewares.use('/api/live/cancel', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{ actionId: string }>(req);
      const removed = body.actionId ? clearPendingLiveAction(auth.storeId, body.actionId) : false;
      sendJson(res, 200, { ok: true, removed });
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid cancel request.' });
    }
  });

  // Smart Reorder Draft Generator
  middlewares.use('/api/tools/reorder-draft', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{ supplierName?: string; supplierPhone?: string }>(req);
      const result = await runBusinessTool(auth.storeId, 'generate_supplier_order_draft', body);
      sendJson(res, result.ok ? 200 : 400, result);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Failed to generate draft' });
    }
  });

  // Save Approved Supplier Order Draft
  middlewares.use('/api/tools/approve-order', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<SupplierOrderDraft>(req);
      if (body.storeId && body.storeId !== auth.storeId) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Cross-store access denied.' });
        return;
      }
      const result = await saveSupplierOrderDraft(auth.storeId, body);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Failed to save order' });
    }
  });

  // 2. Persisted Store State (store-isolated)
  middlewares.use('/api/state', async (req, res, next) => {
    if (req.method !== 'GET') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const state = await getPublicState(auth.storeId);
      sendJson(res, 200, { ok: true, state });
    } catch (err: any) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Failed to read store state' });
    }
  });

  // 3. Atomic Sale Execution + verify_transaction
  middlewares.use('/api/sales', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{
        storeId?: string;
        actionId: string;
        customerId?: string;
        paymentType: 'CASH' | 'UDHAAR';
        items: Array<{ productId: string; quantity: number }>;
      }>(req);
      if (body.storeId && body.storeId !== auth.storeId) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Cross-store access denied.' });
        return;
      }
      const result = await executeSaleOnServer(auth.storeId, body);
      if (result.status === 200 && body.actionId) {
        clearPendingLiveAction(auth.storeId, body.actionId);
      }
      const toolCalls: ToolCallTrace[] = [
        {
          toolName: 'create_sale',
          args: { actionId: body.actionId, paymentType: body.paymentType, items: body.items },
          status: result.status === 200 ? 'success' : 'failed',
          resultSummary: result.status === 200 ? (result.body as any).sale?.invoiceNumber : (result.body as any).error,
          timestamp: new Date().toISOString()
        }
      ];
      if (result.status === 200 && (result.body as any).sale?.id) {
        const ver = await runBusinessTool(auth.storeId, 'verify_transaction', {
          referenceId: (result.body as any).sale.id,
          kind: 'SALE'
        });
        toolCalls.push(ver.trace);
        (result.body as any).verification = ver.data;
      }
      (result.body as any).toolCalls = toolCalls;
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid sale request' });
    }
  });

  // 4. Payment (Wasooli) Execution + verify_transaction
  middlewares.use('/api/payments', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{ storeId?: string; actionId?: string; customerId: string; amount: number }>(req);
      if (body.storeId && body.storeId !== auth.storeId) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Cross-store access denied.' });
        return;
      }
      const result = await recordPaymentOnServer(auth.storeId, body);
      if (result.status === 200 && body.actionId) {
        clearPendingLiveAction(auth.storeId, body.actionId);
      }
      const toolCalls: ToolCallTrace[] = [
        {
          toolName: 'record_customer_payment',
          args: { customerId: body.customerId, amount: body.amount },
          status: result.status === 200 ? 'success' : 'failed',
          resultSummary: result.status === 200 ? `Rs. ${body.amount} recorded` : (result.body as any).error,
          timestamp: new Date().toISOString()
        }
      ];
      if (result.status === 200 && (result.body as any).payment?.id) {
        const ver = await runBusinessTool(auth.storeId, 'verify_transaction', {
          referenceId: (result.body as any).payment.id,
          kind: 'PAYMENT'
        });
        toolCalls.push(ver.trace);
        (result.body as any).verification = ver.data;
      }
      (result.body as any).toolCalls = toolCalls;
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid payment request' });
    }
  });

  // 5. Restock Product + verify_transaction
  middlewares.use('/api/restock', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{
        storeId?: string;
        actionId?: string;
        productId: string;
        quantity: number;
        unit?: string;
      }>(req);
      if (body.storeId && body.storeId !== auth.storeId) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Cross-store access denied.' });
        return;
      }
      const result = await restockProductOnServer(auth.storeId, body);
      if (result.status === 200 && body.actionId) {
        clearPendingLiveAction(auth.storeId, body.actionId);
      }
      const toolCalls: ToolCallTrace[] = [
        {
          toolName: 'update_inventory',
          args: { productId: body.productId, quantity: body.quantity, unit: body.unit },
          status: result.status === 200 ? 'success' : 'failed',
          resultSummary: result.status === 200 ? `Restocked +${body.quantity}` : (result.body as any).error,
          timestamp: new Date().toISOString()
        }
      ];
      if (result.status === 200 && (result.body as any).movement?.id) {
        const ver = await runBusinessTool(auth.storeId, 'verify_transaction', {
          referenceId: (result.body as any).movement.id,
          kind: 'RESTOCK'
        });
        toolCalls.push(ver.trace);
        (result.body as any).verification = ver.data;
      }
      (result.body as any).toolCalls = toolCalls;
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid restock request' });
    }
  });

  // 6. Add Customer
  middlewares.use('/api/customers', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<Record<string, any>>(req);
      const result = await addCustomerOnServer(auth.storeId, body);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid customer request' });
    }
  });

  // 7. Add Product
  middlewares.use('/api/products', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<Record<string, any>>(req);
      const result = await addProductOnServer(auth.storeId, body);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid product request' });
    }
  });

  // 8. Update Store Name
  middlewares.use('/api/store', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody<{ storeName: string }>(req);
      const result = await updateStoreNameOnServer(auth.storeId, body.storeName);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Invalid store request' });
    }
  });

  // 9. Protected Reset Endpoint (requires authenticated store session)
  middlewares.use('/api/reset', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const result = await resetDbOnServer(auth.storeId);
      sendJson(res, result.status, result.body);
    } catch (err: any) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Reset failed' });
    }
  });

  // 10. Gemini AI Intent & Entity Interpreter (grounded in authenticated store's DB)
  middlewares.use('/api/munshi-interpret', async (req, res, next) => {
    if (req.method !== 'POST') {
      return next();
    }
    const auth = await requireAuth(req, res);
    if (!auth) return;

    if (!apiKey) {
      sendJson(res, 500, { ok: false, error: 'GEMINI_API_KEY is not configured in .env' });
      return;
    }

    try {
      const body = await readJsonBody<InterpretRequestBody>(req);
      if (!body.rawText || typeof body.rawText !== 'string') {
        sendJson(res, 400, { ok: false, error: 'Missing rawText' });
        return;
      }

      // Ground Gemini strictly with the authenticated store's actual database records
      const storeState = await getPublicState(auth.storeId);
      const invTool = await runBusinessTool(auth.storeId, 'get_inventory', {});
      const toolCalls: ToolCallTrace[] = [invTool.trace];

      const ai = new GoogleGenAI({ apiKey });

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

      // Run read-only grounding tools for query/customer intents so tool trace reflects real execution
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
}

export async function handleMunshiApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  apiKey: string | undefined = process.env.GEMINI_API_KEY
): Promise<void> {
  const routes: Array<{ prefix: string; handler: MiddlewareHandler }> = [];
  attachMunshiMiddleware(
    {
      use: (routePath: string, handler: MiddlewareHandler) => {
        routes.push({ prefix: routePath, handler });
      }
    },
    apiKey
  );

  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0];

  // Match exact path first, then prefix
  const sortedRoutes = [...routes].sort((a, b) => b.prefix.length - a.prefix.length);

  for (const route of sortedRoutes) {
    if (pathname === route.prefix || pathname.startsWith(route.prefix + '/')) {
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
}

export function munshiApiPlugin(): Plugin {
  return {
    name: 'munshi-api-middleware',
    async configureServer(server) {
      let env: Record<string, string> = process.env as Record<string, string>;
      try {
        const vite = await import('vite');
        if (vite.loadEnv) {
          env = { ...env, ...vite.loadEnv(server.config.mode, server.config.root, '') };
        }
      } catch {
        // use process.env
      }
      if (env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = env.GOOGLE_APPLICATION_CREDENTIALS;
      }
      if (env.FIREBASE_SERVICE_ACCOUNT && !process.env.FIREBASE_SERVICE_ACCOUNT) {
        process.env.FIREBASE_SERVICE_ACCOUNT = env.FIREBASE_SERVICE_ACCOUNT;
      }
      attachMunshiMiddleware(server.middlewares, env.GEMINI_API_KEY);
    },
    async configurePreviewServer(server) {
      let env: Record<string, string> = process.env as Record<string, string>;
      try {
        const vite = await import('vite');
        if (vite.loadEnv) {
          env = { ...env, ...vite.loadEnv(server.config.mode, server.config.root, '') };
        }
      } catch {
        // use process.env
      }
      if (env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = env.GOOGLE_APPLICATION_CREDENTIALS;
      }
      if (env.FIREBASE_SERVICE_ACCOUNT && !process.env.FIREBASE_SERVICE_ACCOUNT) {
        process.env.FIREBASE_SERVICE_ACCOUNT = env.FIREBASE_SERVICE_ACCOUNT;
      }
      attachMunshiMiddleware(server.middlewares, env.GEMINI_API_KEY);
    }
  };
}
