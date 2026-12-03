import crypto from 'node:crypto';
import { GoogleGenAI, Modality, ActivityHandling, Type, type FunctionDeclaration } from '@google/genai';
import type { InterpretedAction, Product, Customer, ToolCallTrace } from '../src/types';
import { AiMunshiService } from '../src/services/aiMunshiService';
import { readDb, publicStoreState } from './storeDb';
import { runBusinessTool } from './tools';

export const LIVE_MODEL = 'gemini-3.8-live';
export const LIVE_VOICE_NAME = 'Orus';

const TOKEN_RATE_WINDOW_MS = 5 * 60 * 1000;
const TOKEN_MAX_PER_WINDOW = 15;
const PENDING_ACTION_TTL_MS = 5 * 60 * 1000;
const CALL_DEDUP_TTL_MS = 10 * 60 * 1000;

interface PendingLiveAction {
  actionId: string;
  storeId: string;
  toolName: 'create_sale' | 'update_inventory' | 'record_customer_payment';
  normalizedArgs: Record<string, any>;
  preview: InterpretedAction;
  createdAt: number;
}

const tokenRateMap = new Map<string, number[]>();
const pendingLiveActions = new Map<string, PendingLiveAction>();
const processedCallCache = new Map<string, { result: LiveToolGatewayResult; createdAt: number }>();

export interface LiveToolGatewayResult {
  status: number;
  ok: boolean;
  lifecycle?: 'READ_ONLY' | 'CONFIRMATION_REQUIRED' | 'EXECUTED_AND_VERIFIED' | 'CANCELLED' | 'ERROR';
  pendingActionId?: string;
  preview?: InterpretedAction;
  state?: ReturnType<typeof publicStoreState>;
  toolResponse: Record<string, any>;
  trace?: ToolCallTrace;
  error?: string;
}

function cleanupExpiredMaps() {
  const now = Date.now();
  for (const [id, item] of pendingLiveActions.entries()) {
    if (now - item.createdAt > PENDING_ACTION_TTL_MS) {
      pendingLiveActions.delete(id);
    }
  }
  for (const [key, item] of processedCallCache.entries()) {
    if (now - item.createdAt > CALL_DEDUP_TTL_MS) {
      processedCallCache.delete(key);
    }
  }
}

export function checkLiveTokenRateLimit(storeId: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const timestamps = (tokenRateMap.get(storeId) || []).filter(ts => now - ts < TOKEN_RATE_WINDOW_MS);
  if (timestamps.length >= TOKEN_MAX_PER_WINDOW) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((TOKEN_RATE_WINDOW_MS - (now - oldest)) / 1000));
    tokenRateMap.set(storeId, timestamps);
    return { allowed: false, retryAfterSec };
  }
  timestamps.push(now);
  tokenRateMap.set(storeId, timestamps);
  return { allowed: true };
}

export function clearPendingLiveAction(storeId: string, actionId: string): boolean {
  const pending = pendingLiveActions.get(actionId);
  if (pending && pending.storeId === storeId) {
    pendingLiveActions.delete(actionId);
    return true;
  }
  return false;
}

export function buildMunshiLiveSystemInstruction(storeName: string): string {
  return [
    `You are Munshi.ai ("Munshi Sahib"), a real-time, respectful, Pakistani Urdu-speaking digital assistant for "${storeName}" (a Pakistani kiryana / general store).`,
    '',
    'LANGUAGE & PERSONALITY:',
    '- Always speak naturally in polite Pakistani Urdu (using "Aap", e.g., "Ji bilkul", "Aap ki aaj ki sale...", "Kya main confirm kar doon?").',
    '- Understand Pakistani Urdu, Roman Urdu, English, and mixed Urdu-English shopkeeping terms (e.g., udhaar, khata, wasooli, restock, kilo, packet, litre, cheeni, atta, tel, doodh).',
    '- Keep spoken answers concise, clear, warm, and natural — like a trustworthy Pakistani shop munshi. Avoid long speeches or robotic phrasing.',
    '- Speak rupee amounts clearly in Urdu (e.g., "chaubees hazaar aath so pachaas rupay" or "300 rupay").',
    '- NEVER invent, guess, or fabricate sales figures, stock counts, prices, customer balances, or yesterday\'s totals. Always call the backend tools first and report ONLY the real values returned by the backend.',
    '- If the database does not track a requested metric (for example, yesterday\'s separate sales total), honestly say so in polite Urdu instead of guessing.',
    '',
    'STRICT TOOL & CONFIRMATION RULES:',
    '- For read-only questions (sales, stock, low-stock items, customer udhaar/khata, supplier reorder draft), call the appropriate read-only tool immediately (get_daily_sales, get_inventory, get_customer_ledger, update_khata, generate_supplier_order_draft) and answer directly from the tool output.',
    '- For ANY financial or inventory mutation (create_sale, update_inventory, record_customer_payment):',
    '  1. FIRST call the tool with confirmationMode: "PREVIEW". The backend validates customer, product, unit conversion (e.g. Atta 5kg packet vs kg), available stock, credit limit, and calculates the exact rupee total.',
    '  2. Read the exact backend preview details aloud to the shopkeeper and ask for explicit confirmation (e.g., "Ahmed ko 2 kilo cheeni udhaar deni hai, kul 300 rupay ban rahe hain. Kya main confirm kar doon?"). NEVER claim a transaction succeeded during PREVIEW.',
    '  3. ONLY after the shopkeeper explicitly confirms ("haan", "ji", "confirm kar do", "theek hai"), call the SAME tool with confirmationMode: "CONFIRM" and the exact pendingActionId returned from PREVIEW.',
    '  4. If the shopkeeper rejects or cancels ("nahi", "cancel", "rehne do"), call the SAME tool with confirmationMode: "CANCEL" and the pendingActionId, then confirm nothing was changed.',
    '  5. After CONFIRM returns EXECUTED_AND_VERIFIED, speak the actual verified outcome (invoice/new stock/new balance).',
    '- If a tool returns ambiguous matches or an unknown customer/product or unit mismatch, ask the shopkeeper to clarify clearly and NEVER guess.'
  ].join('\n');
}

export function getLiveToolDeclarations(): FunctionDeclaration[] {
  return [
    {
      name: 'get_inventory',
      description: 'Read real store inventory from the database. Can check all items, filter by productId or product name query (Urdu/Roman Urdu/English), or list only low-stock items.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          productId: { type: Type.STRING, description: 'Optional exact product ID.' },
          query: { type: Type.STRING, description: 'Optional product name in Urdu, Roman Urdu, or English (e.g. "atta", "cheeni", "oil").' },
          lowStockOnly: { type: Type.BOOLEAN, description: 'Set true to return only items at or below their reorder threshold.' }
        }
      }
    },
    {
      name: 'get_daily_sales',
      description: 'Read today total sales amount, total udhaar, and recent sales invoices from the database.',
      parameters: {
        type: Type.OBJECT,
        properties: {}
      }
    },
    {
      name: 'get_customer_ledger',
      description: 'Read a customer udhaar balance, credit limit, and recent khata ledger entries by customerId or customerName. Omit both to list all customers and total udhaar.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          customerId: { type: Type.STRING, description: 'Optional exact customer ID.' },
          customerName: { type: Type.STRING, description: 'Customer name in Urdu, Roman Urdu, or English (e.g. "Ahmed", "Bilal").' }
        }
      }
    },
    {
      name: 'update_khata',
      description: 'Read and reconcile customer khata ledger entries against stored customer balance.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          customerId: { type: Type.STRING, description: 'Optional exact customer ID.' },
          customerName: { type: Type.STRING, description: 'Optional customer name.' }
        }
      }
    },
    {
      name: 'create_sale',
      description: 'Create a CASH or UDHAAR sale. MUST be called with confirmationMode="PREVIEW" first to validate stock/customer/prices and generate a pendingActionId; only call with confirmationMode="CONFIRM" and pendingActionId after explicit shopkeeper approval, or "CANCEL" if rejected.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          confirmationMode: {
            type: Type.STRING,
            enum: ['PREVIEW', 'CONFIRM', 'CANCEL'],
            description: 'Always PREVIEW first. Use CONFIRM only after user explicitly says yes; CANCEL if user says no.'
          },
          pendingActionId: {
            type: Type.STRING,
            description: 'Required when confirmationMode is CONFIRM or CANCEL. Exact ID returned by PREVIEW.'
          },
          customerName: {
            type: Type.STRING,
            description: 'Customer name (required for UDHAAR sales).'
          },
          customerId: {
            type: Type.STRING,
            description: 'Optional exact customer ID.'
          },
          paymentType: {
            type: Type.STRING,
            enum: ['CASH', 'UDHAAR'],
            description: 'Payment method: CASH or UDHAAR.'
          },
          items: {
            type: Type.ARRAY,
            description: 'Items to sell (required for PREVIEW).',
            items: {
              type: Type.OBJECT,
              properties: {
                productId: { type: Type.STRING },
                productName: { type: Type.STRING, description: 'Product name e.g. cheeni, oil, atta, milk, bread.' },
                quantity: { type: Type.NUMBER, description: 'Numeric quantity requested by shopkeeper.' },
                unit: { type: Type.STRING, description: 'Spoken unit e.g. kg, litre, packet, piece.' }
              },
              required: ['quantity']
            }
          }
        },
        required: ['confirmationMode']
      }
    },
    {
      name: 'update_inventory',
      description: 'Restock/add inventory for a product with server-side unit conversion (e.g. 5 kg atta = 1 packet). MUST use confirmationMode="PREVIEW" first, then "CONFIRM" with pendingActionId after explicit user approval, or "CANCEL".',
      parameters: {
        type: Type.OBJECT,
        properties: {
          confirmationMode: {
            type: Type.STRING,
            enum: ['PREVIEW', 'CONFIRM', 'CANCEL'],
            description: 'Always PREVIEW first. Use CONFIRM only after explicit approval.'
          },
          pendingActionId: {
            type: Type.STRING,
            description: 'Exact pendingActionId returned by PREVIEW (required for CONFIRM/CANCEL).'
          },
          productId: { type: Type.STRING },
          productName: { type: Type.STRING, description: 'Product name e.g. atta, cheeni, milk.' },
          quantity: { type: Type.NUMBER, description: 'Quantity to add.' },
          unit: { type: Type.STRING, description: 'Unit spoken by user e.g. kg, packet, litre.' }
        },
        required: ['confirmationMode']
      }
    },
    {
      name: 'record_customer_payment',
      description: 'Record customer cash payment (wasooli) reducing their udhaar balance. MUST use confirmationMode="PREVIEW" first, then "CONFIRM" with pendingActionId after explicit user approval, or "CANCEL".',
      parameters: {
        type: Type.OBJECT,
        properties: {
          confirmationMode: {
            type: Type.STRING,
            enum: ['PREVIEW', 'CONFIRM', 'CANCEL'],
            description: 'Always PREVIEW first. Use CONFIRM only after explicit approval.'
          },
          pendingActionId: {
            type: Type.STRING,
            description: 'Exact pendingActionId returned by PREVIEW (required for CONFIRM/CANCEL).'
          },
          customerId: { type: Type.STRING },
          customerName: { type: Type.STRING, description: 'Customer name e.g. Ahmed, Bilal.' },
          amount: { type: Type.NUMBER, description: 'Rupee amount paid by the customer.' }
        },
        required: ['confirmationMode']
      }
    },
    {
      name: 'verify_transaction',
      description: 'Verify that a committed sale, restock, or payment is persisted in the store database.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          referenceId: { type: Type.STRING, description: 'Sale ID, movement ID, or payment ID.' },
          kind: { type: Type.STRING, enum: ['SALE', 'RESTOCK', 'PAYMENT'] }
        },
        required: ['referenceId', 'kind']
      }
    },
    {
      name: 'generate_supplier_order_draft',
      description: 'Analyze low-stock products and recent sales to prepare an editable supplier reorder draft (does not send automatically).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          supplierName: { type: Type.STRING },
          supplierPhone: { type: Type.STRING }
        }
      }
    }
  ];
}

export async function createLiveEphemeralToken(
  apiKey: string,
  storeId: string,
  storeName: string
): Promise<{
  status: number;
  body: Record<string, any>;
}> {
  const rate = checkLiveTokenRateLimit(storeId);
  if (!rate.allowed) {
    return {
      status: 429,
      body: {
        ok: false,
        error: `Too many live session requests. Please retry after ${rate.retryAfterSec}s.`
      }
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1alpha' }
  });

  const now = Date.now();
  const expireTime = new Date(now + 20 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

  const token = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime,
      newSessionExpireTime,
      liveConnectConstraints: {
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: LIVE_VOICE_NAME
              }
            }
          },
          realtimeInputConfig: {
            activityHandling: ActivityHandling.START_OF_ACTIVITY_INTERRUPTS
          },
          sessionResumption: {},
          inputAudioTranscription: {
            languageCodes: ['ur-PK', 'en-PK']
          },
          outputAudioTranscription: {
            languageCodes: ['ur-PK', 'en-PK']
          },
          systemInstruction: {
            parts: [{ text: buildMunshiLiveSystemInstruction(storeName) }]
          },
          tools: [{ functionDeclarations: getLiveToolDeclarations() }]
        }
      }
    }
  });

  if (!token?.name) {
    return {
      status: 502,
      body: { ok: false, error: 'Failed to create Gemini Live ephemeral token.' }
    };
  }

  const sessionId = `live-${crypto.randomBytes(8).toString('hex')}`;
  return {
    status: 200,
    body: {
      ok: true,
      token: token.name,
      model: LIVE_MODEL,
      apiVersion: 'v1alpha',
      sessionId,
      storeName,
      expiresAt: expireTime,
      newSessionExpiresAt: newSessionExpireTime
    }
  };
}

function resolveStoreCustomer(
  customers: Customer[],
  customerId?: string,
  customerName?: string
): { match?: Customer; ambiguous?: Customer[]; notFound?: boolean } {
  if (customerId) {
    const exact = customers.find(c => c.id === customerId);
    if (exact) return { match: exact };
  }
  if (!customerName || !customerName.trim()) {
    return { notFound: true };
  }
  const res = AiMunshiService.resolveCustomer(customerName, customers);
  if (res.ambiguous) return { ambiguous: res.ambiguous };
  if (res.match) return { match: res.match };

  // Secondary check for partial Urdu/Roman name tokens
  const q = customerName.trim().toLowerCase();
  const partial = customers.filter(
    c =>
      c.nameRoman.toLowerCase().includes(q) ||
      c.nameEn.toLowerCase().includes(q) ||
      (c.nameUr && c.nameUr.includes(customerName.trim()))
  );
  if (partial.length === 1) return { match: partial[0] };
  if (partial.length > 1) return { ambiguous: partial };
  return { notFound: true };
}

function resolveStoreProduct(
  products: Product[],
  productId?: string,
  productName?: string
): { match?: Product; ambiguous?: Product[]; notFound?: boolean } {
  if (productId) {
    const exact = products.find(p => p.id === productId);
    if (exact) return { match: exact };
  }
  if (!productName || !productName.trim()) {
    return { notFound: true };
  }
  return AiMunshiService.resolveProduct(productName, products);
}

const ALLOWED_LIVE_TOOLS = new Set([
  'get_inventory',
  'get_low_stock_products',
  'get_daily_sales',
  'get_customer_ledger',
  'update_khata',
  'create_sale',
  'update_inventory',
  'record_customer_payment',
  'verify_transaction',
  'generate_supplier_order_draft'
]);

const MUTATING_TOOLS = new Set([
  'create_sale',
  'update_inventory',
  'record_customer_payment'
]);

export async function executeLiveToolCall(
  storeId: string,
  payload: {
    toolName: string;
    args?: Record<string, any>;
    callId?: string;
    sessionId?: string;
  }
): Promise<LiveToolGatewayResult> {
  cleanupExpiredMaps();

  const { toolName, callId, sessionId } = payload;
  const args = payload.args && typeof payload.args === 'object' ? payload.args : {};

  if (!toolName || !ALLOWED_LIVE_TOOLS.has(toolName)) {
    return {
      status: 400,
      ok: false,
      lifecycle: 'ERROR',
      error: `Tool "${toolName}" is not supported.`,
      toolResponse: { ok: false, error: `Unsupported tool: ${toolName}` }
    };
  }

  // Idempotency / duplicate protection for retried tool calls across reconnections
  const dedupKey = callId ? `${storeId}:${sessionId || 'default'}:${callId}` : null;
  if (dedupKey && processedCallCache.has(dedupKey)) {
    return processedCallCache.get(dedupKey)!.result;
  }

  const cacheAndReturn = (res: LiveToolGatewayResult): LiveToolGatewayResult => {
    if (dedupKey) {
      processedCallCache.set(dedupKey, { result: res, createdAt: Date.now() });
    }
    return res;
  };

  // 1. Read-only tools execute directly via existing server/tools.ts
  if (!MUTATING_TOOLS.has(toolName)) {
    const toolRes = await runBusinessTool(storeId, toolName, args);
    return cacheAndReturn({
      status: toolRes.ok ? 200 : 400,
      ok: toolRes.ok,
      lifecycle: 'READ_ONLY',
      toolResponse: toolRes.ok
        ? { ok: true, ...(toolRes.data || {}) }
        : { ok: false, error: toolRes.error, ...(toolRes.data || {}) },
      trace: toolRes.trace,
      error: toolRes.error
    });
  }

  // 2. Mutation tools enforce strict two-phase server confirmation
  const mode = String(args.confirmationMode || 'PREVIEW').toUpperCase();
  const pendingActionId = typeof args.pendingActionId === 'string' ? args.pendingActionId.trim() : '';

  // 2A. CANCEL pending action (zero DB mutation)
  if (mode === 'CANCEL') {
    if (pendingActionId) {
      const removed = clearPendingLiveAction(storeId, pendingActionId);
      return cacheAndReturn({
        status: 200,
        ok: true,
        lifecycle: 'CANCELLED',
        pendingActionId,
        toolResponse: {
          ok: true,
          status: 'CANCELLED',
          removed,
          message: 'Pending transaction cancelled. No database changes were made.'
        }
      });
    }
    return cacheAndReturn({
      status: 200,
      ok: true,
      lifecycle: 'CANCELLED',
      toolResponse: {
        ok: true,
        status: 'CANCELLED',
        message: 'Transaction cancelled. No database changes were made.'
      }
    });
  }

  // 2B. CONFIRM staged pending action -> execute via server/tools.ts + verify_transaction
  if (mode === 'CONFIRM') {
    if (!pendingActionId) {
      return cacheAndReturn({
        status: 400,
        ok: false,
        lifecycle: 'ERROR',
        error: 'Confirmation requires a valid pendingActionId from a prior PREVIEW.',
        toolResponse: {
          ok: false,
          error: 'Cannot execute without prior PREVIEW and explicit shopkeeper confirmation. Call this tool with confirmationMode="PREVIEW" first.'
        }
      });
    }

    const staged = pendingLiveActions.get(pendingActionId);
    if (!staged || staged.storeId !== storeId) {
      // Check if it was already confirmed (e.g., via UI button or duplicate voice call)
      const db = readDb();
      const store = db.stores[storeId];
      if (store && store.processedActionIds.includes(pendingActionId)) {
        return cacheAndReturn({
          status: 409,
          ok: false,
          lifecycle: 'ERROR',
          error: 'This transaction was already confirmed and executed.',
          toolResponse: {
            ok: false,
            alreadyExecuted: true,
            error: 'Yeh transaction pehle hi confirm aur darj ho chuka hai (duplicate prevented).'
          }
        });
      }
      return cacheAndReturn({
        status: 404,
        ok: false,
        lifecycle: 'ERROR',
        error: 'Pending transaction not found or expired. Please preview again.',
        toolResponse: {
          ok: false,
          error: 'Pending action expired or not found for this store. Run PREVIEW again before confirming.'
        }
      });
    }

    if (staged.toolName !== toolName) {
      return cacheAndReturn({
        status: 400,
        ok: false,
        lifecycle: 'ERROR',
        error: `Pending action belongs to ${staged.toolName}, not ${toolName}.`,
        toolResponse: {
          ok: false,
          error: `Mismatch: pendingActionId belongs to ${staged.toolName}.`
        }
      });
    }

    // Consume pending action before executing to prevent concurrent double execution
    pendingLiveActions.delete(pendingActionId);

    const execRes = await runBusinessTool(storeId, staged.toolName, {
      ...staged.normalizedArgs,
      actionId: staged.actionId
    });

    if (!execRes.ok) {
      return cacheAndReturn({
        status: 400,
        ok: false,
        lifecycle: 'ERROR',
        error: execRes.error || 'Transaction execution failed.',
        trace: execRes.trace,
        toolResponse: {
          ok: false,
          status: 'FAILED',
          error: execRes.error || 'Transaction failed on server.'
        }
      });
    }

    // Run mandatory verify_transaction
    let verifyRes: Awaited<ReturnType<typeof runBusinessTool>> | undefined;
    if (staged.toolName === 'create_sale' && execRes.data?.sale?.id) {
      verifyRes = await runBusinessTool(storeId, 'verify_transaction', {
        referenceId: execRes.data.sale.id,
        kind: 'SALE'
      });
    } else if (staged.toolName === 'update_inventory' && execRes.data?.movement?.id) {
      verifyRes = await runBusinessTool(storeId, 'verify_transaction', {
        referenceId: execRes.data.movement.id,
        kind: 'RESTOCK'
      });
    } else if (staged.toolName === 'record_customer_payment' && execRes.data?.payment?.id) {
      verifyRes = await runBusinessTool(storeId, 'verify_transaction', {
        referenceId: execRes.data.payment.id,
        kind: 'PAYMENT'
      });
    }

    const updatedDb = readDb();
    const updatedStore = updatedDb.stores[storeId];
    const publicState = updatedStore ? publicStoreState(updatedStore) : undefined;

    const modelSummary: Record<string, any> = {
      ok: true,
      status: 'EXECUTED_AND_VERIFIED',
      verified: verifyRes ? verifyRes.ok : true,
      verificationDetail: verifyRes?.data?.detail
    };

    if (staged.toolName === 'create_sale' && execRes.data?.sale) {
      modelSummary.invoiceNumber = execRes.data.sale.invoiceNumber;
      modelSummary.summary = execRes.data.sale.summary;
      modelSummary.totalAmount = execRes.data.sale.totalAmount;
      modelSummary.paymentType = execRes.data.sale.paymentType;
      modelSummary.todaySalesAmount = publicState?.todaySalesAmount;
      if (execRes.data.sale.customerId && publicState) {
        const c = publicState.customers.find(x => x.id === execRes.data.sale.customerId);
        if (c) modelSummary.customerNewUdhaar = c.totalUdhaar;
      }
    } else if (staged.toolName === 'update_inventory' && execRes.data?.product) {
      modelSummary.productName = execRes.data.product.nameRoman;
      modelSummary.newStockQuantity = execRes.data.product.stockQuantity;
      modelSummary.unit = execRes.data.product.inventoryUnit || execRes.data.product.unit;
    } else if (staged.toolName === 'record_customer_payment' && execRes.data?.customer) {
      modelSummary.customerName = execRes.data.customer.nameRoman;
      modelSummary.amountRecorded = execRes.data.payment?.amount;
      modelSummary.remainingUdhaar = execRes.data.customer.totalUdhaar;
    }

    return cacheAndReturn({
      status: 200,
      ok: true,
      lifecycle: 'EXECUTED_AND_VERIFIED',
      pendingActionId: staged.actionId,
      state: publicState,
      trace: execRes.trace,
      toolResponse: modelSummary
    });
  }

  // 2C. PREVIEW mode: validate everything server-side, stage pending action, NEVER mutate DB
  const db = readDb();
  const store = db.stores[storeId];
  if (!store) {
    return cacheAndReturn({
      status: 404,
      ok: false,
      lifecycle: 'ERROR',
      error: 'Store not found',
      toolResponse: { ok: false, error: 'Store not found' }
    });
  }

  const actionId = `live-act-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

  if (toolName === 'create_sale') {
    const paymentType = String(args.paymentType || 'CASH').toUpperCase() === 'UDHAAR' ? 'UDHAAR' : 'CASH';
    const rawItems = Array.isArray(args.items) ? args.items : [];
    if (rawItems.length === 0) {
      return cacheAndReturn({
        status: 400,
        ok: false,
        lifecycle: 'ERROR',
        error: 'No items provided for sale.',
        toolResponse: { ok: false, error: 'Sale ke liye koi product nahi bataya gaya. Barah-e-karam product aur miqdar batayein.' }
      });
    }

    let resolvedCustomer: Customer | undefined;
    const custInput = args.customerId || args.customerName || args.customerQuery || args.customer;
    if (paymentType === 'UDHAAR' || custInput) {
      const custRes = resolveStoreCustomer(store.customers, args.customerId, custInput);
      if (custRes.ambiguous) {
        return cacheAndReturn({
          status: 400,
          ok: false,
          lifecycle: 'ERROR',
          error: 'Multiple matching customers found.',
          toolResponse: {
            ok: false,
            ambiguous: true,
            matches: custRes.ambiguous.map(c => ({ id: c.id, nameRoman: c.nameRoman, nameUr: c.nameUr })),
            error: 'Ek se zyada gahak milte julte hain. Barah-e-karam wazeh naam puchein.'
          }
        });
      }
      if (paymentType === 'UDHAAR' && !custRes.match) {
        return cacheAndReturn({
          status: 404,
          ok: false,
          lifecycle: 'ERROR',
          error: 'Customer not found for udhaar sale.',
          toolResponse: {
            ok: false,
            error: `Gahak "${custInput || ''}" store ke khata database mein nahi mila.`,
            availableCustomers: store.customers.map(c => c.nameRoman)
          }
        });
      }
      resolvedCustomer = custRes.match;
    }

    const previewItems: InterpretedAction['items'] = [];
    const normalizedItemsForDb: Array<{ productId: string; quantity: number }> = [];

    for (const rawItem of rawItems) {
      const prodInput = rawItem.productId || rawItem.productName || rawItem.productQuery || rawItem.product;
      const prodRes = resolveStoreProduct(store.products, rawItem.productId, prodInput);
      if (prodRes.ambiguous) {
        return cacheAndReturn({
          status: 400,
          ok: false,
          lifecycle: 'ERROR',
          error: 'Multiple matching products found.',
          toolResponse: {
            ok: false,
            ambiguous: true,
            matches: prodRes.ambiguous.map(p => ({ id: p.id, nameRoman: p.nameRoman, nameUr: p.nameUr })),
            error: 'Ek se zyada products milte julte hain. Barah-e-karam wazeh product puchein.'
          }
        });
      }
      if (!prodRes.match) {
        return cacheAndReturn({
          status: 404,
          ok: false,
          lifecycle: 'ERROR',
          error: `Product "${rawItem.productName || rawItem.productId || ''}" not found.`,
          toolResponse: {
            ok: false,
            error: `Product "${rawItem.productName || ''}" dukan ke database mein nahi mila. Kisi aur product se replace na karein.`,
            availableProducts: store.products.map(p => p.nameRoman)
          }
        });
      }

      const qty = Number(rawItem.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        return cacheAndReturn({
          status: 400,
          ok: false,
          lifecycle: 'ERROR',
          error: 'Invalid quantity.',
          toolResponse: { ok: false, error: `${prodRes.match.nameRoman} ki sahih miqdar batayein.` }
        });
      }

      const norm = AiMunshiService.normalizeQuantityForProduct(prodRes.match, qty, rawItem.unit);
      if (!norm.ok || !norm.normalizedQuantity) {
        return cacheAndReturn({
          status: 400,
          ok: false,
          lifecycle: 'ERROR',
          error: norm.errorEn || 'Unit conversion error.',
          toolResponse: { ok: false, error: norm.errorEn, errorUrdu: norm.errorUr }
        });
      }

      if (prodRes.match.stockQuantity < norm.normalizedQuantity) {
        return cacheAndReturn({
          status: 400,
          ok: false,
          lifecycle: 'ERROR',
          error: `Insufficient stock for ${prodRes.match.nameRoman}.`,
          toolResponse: {
            ok: false,
            error: `Stock kam hai! ${prodRes.match.nameRoman} sirf ${prodRes.match.stockQuantity} ${prodRes.match.inventoryUnit || prodRes.match.unit} mojood hai, jabke ${norm.normalizedQuantity} darkar hai.`
          }
        });
      }

      previewItems.push({
        product: prodRes.match,
        quantity: norm.normalizedQuantity,
        requestedQuantity: qty,
        requestedUnit: norm.requestedUnit,
        conversionNote: norm.conversionNote,
        unitPrice: prodRes.match.sellingPrice,
        subtotal: Math.round(norm.normalizedQuantity * prodRes.match.sellingPrice)
      });
      normalizedItemsForDb.push({
        productId: prodRes.match.id,
        quantity: norm.normalizedQuantity
      });
    }

    const totalAmount = previewItems.reduce((sum, i) => sum + i.subtotal, 0);
    if (paymentType === 'UDHAAR' && resolvedCustomer) {
      const projected = resolvedCustomer.totalUdhaar + totalAmount;
      if (resolvedCustomer.creditLimit > 0 && projected > resolvedCustomer.creditLimit) {
        return cacheAndReturn({
          status: 400,
          ok: false,
          lifecycle: 'ERROR',
          error: 'Customer credit limit exceeded.',
          toolResponse: {
            ok: false,
            error: `${resolvedCustomer.nameRoman} ki udhaar had Rs. ${resolvedCustomer.creditLimit} hai, aur is sale ke baad udhaar Rs. ${projected} ho jayega.`
          }
        });
      }
    }

    const itemsDesc = previewItems
      .map(i => `${i.quantity} ${i.product.inventoryUnit || i.product.unit} ${i.product.nameRoman}`)
      .join(', ');
    const confirmEn =
      paymentType === 'UDHAAR' && resolvedCustomer
        ? `${resolvedCustomer.nameRoman} ko ${itemsDesc} udhaar dena hai. Kul Rs. ${totalAmount.toLocaleString('en-PK')} ban rahe hain. Kya main confirm kar doon?`
        : `${itemsDesc} ki cash sale Rs. ${totalAmount.toLocaleString('en-PK')} darj kar doon?`;
    const confirmUr =
      paymentType === 'UDHAAR' && resolvedCustomer
        ? `${resolvedCustomer.nameUr || resolvedCustomer.nameRoman} کے کھاتے میں ${totalAmount.toLocaleString('en-PK')} روپے ادھار درج کر دوں؟`
        : `${totalAmount.toLocaleString('en-PK')} روپے کی نقد فروخت تصدیق کریں؟`;

    const preview: InterpretedAction = {
      id: actionId,
      intent: paymentType === 'UDHAAR' ? 'CREDIT_SALE' : 'SALE',
      customer: resolvedCustomer,
      items: previewItems,
      paymentType,
      totalAmount,
      confirmationText: confirmEn,
      confirmationTextUrdu: confirmUr,
      rawInput: `Live Voice: ${itemsDesc} (${paymentType}${resolvedCustomer ? ` - ${resolvedCustomer.nameRoman}` : ''})`,
      needsConfirmation: true,
      modelUsed: LIVE_MODEL
    };

    pendingLiveActions.set(actionId, {
      actionId,
      storeId,
      toolName: 'create_sale',
      normalizedArgs: {
        customerId: resolvedCustomer?.id,
        paymentType,
        items: normalizedItemsForDb
      },
      preview,
      createdAt: Date.now()
    });

    return cacheAndReturn({
      status: 200,
      ok: true,
      lifecycle: 'CONFIRMATION_REQUIRED',
      pendingActionId: actionId,
      preview,
      toolResponse: {
        ok: true,
        status: 'CONFIRMATION_REQUIRED',
        pendingActionId: actionId,
        customerName: resolvedCustomer?.nameRoman,
        paymentType,
        items: previewItems.map(i => ({
          productName: i.product.nameRoman,
          quantity: i.quantity,
          unit: i.product.inventoryUnit || i.product.unit,
          unitPrice: i.unitPrice,
          subtotal: i.subtotal,
          conversionNote: i.conversionNote
        })),
        totalAmount,
        confirmationPrompt: confirmEn,
        instruction: 'Speak the exact total and details in polite Urdu and ask the shopkeeper to confirm. Do NOT say it is saved yet. Only call create_sale with confirmationMode="CONFIRM" and this pendingActionId after the shopkeeper says yes.'
      }
    });
  }

  if (toolName === 'update_inventory') {
    const prodInput = args.productId || args.productName || args.productQuery || args.product;
    const prodRes = resolveStoreProduct(store.products, args.productId, prodInput);
    if (prodRes.ambiguous) {
      return cacheAndReturn({
        status: 400,
        ok: false,
        lifecycle: 'ERROR',
        error: 'Ambiguous product.',
        toolResponse: {
          ok: false,
          ambiguous: true,
          matches: prodRes.ambiguous.map(p => ({ id: p.id, nameRoman: p.nameRoman, nameUr: p.nameUr })),
          error: 'Ek se zyada products milte julte hain. Barah-e-karam wazeh product batayein.'
        }
      });
    }
    if (!prodRes.match) {
      return cacheAndReturn({
        status: 404,
        ok: false,
        lifecycle: 'ERROR',
        error: 'Product not found.',
        toolResponse: {
          ok: false,
          error: `Product "${prodInput || ''}" store mein nahi mila.`,
          availableProducts: store.products.map(p => p.nameRoman)
        }
      });
    }

    const qty = Number(args.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return cacheAndReturn({
        status: 400,
        ok: false,
        lifecycle: 'ERROR',
        error: 'Invalid restock quantity.',
        toolResponse: { ok: false, error: 'Restock ke liye sahih miqdar batayein.' }
      });
    }

    const norm = AiMunshiService.normalizeQuantityForProduct(prodRes.match, qty, args.unit);
    if (!norm.ok || !norm.normalizedQuantity) {
      return cacheAndReturn({
        status: 400,
        ok: false,
        lifecycle: 'ERROR',
        error: norm.errorEn || 'Unit conversion error.',
        toolResponse: { ok: false, error: norm.errorEn, errorUrdu: norm.errorUr }
      });
    }

    const invUnit = prodRes.match.inventoryUnit || prodRes.match.unit;
    const convText = norm.conversionNote ? ` (${norm.conversionNote})` : '';
    const confirmEn = `${prodRes.match.nameRoman} ke stock mein ${norm.normalizedQuantity} ${invUnit}${convText} add kar doon?`;
    const confirmUr = `کیا ${prodRes.match.nameUr || prodRes.match.nameRoman} کے اسٹاک میں ${norm.normalizedQuantity} ${invUnit} شامل کر دوں؟`;

    const preview: InterpretedAction = {
      id: actionId,
      intent: 'RESTOCK',
      items: [
        {
          product: prodRes.match,
          quantity: norm.normalizedQuantity,
          requestedQuantity: qty,
          requestedUnit: norm.requestedUnit,
          conversionNote: norm.conversionNote,
          unitPrice: prodRes.match.costPrice,
          subtotal: 0
        }
      ],
      paymentType: 'CASH',
      totalAmount: 0,
      confirmationText: confirmEn,
      confirmationTextUrdu: confirmUr,
      rawInput: `Live Voice: Restock ${qty} ${args.unit || invUnit} ${prodRes.match.nameRoman}`,
      needsConfirmation: true,
      modelUsed: LIVE_MODEL
    };

    pendingLiveActions.set(actionId, {
      actionId,
      storeId,
      toolName: 'update_inventory',
      normalizedArgs: {
        productId: prodRes.match.id,
        quantity: norm.normalizedQuantity,
        unit: invUnit
      },
      preview,
      createdAt: Date.now()
    });

    return cacheAndReturn({
      status: 200,
      ok: true,
      lifecycle: 'CONFIRMATION_REQUIRED',
      pendingActionId: actionId,
      preview,
      toolResponse: {
        ok: true,
        status: 'CONFIRMATION_REQUIRED',
        pendingActionId: actionId,
        productName: prodRes.match.nameRoman,
        currentStock: prodRes.match.stockQuantity,
        addingQuantity: norm.normalizedQuantity,
        unit: invUnit,
        projectedStock: prodRes.match.stockQuantity + norm.normalizedQuantity,
        conversionNote: norm.conversionNote,
        confirmationPrompt: confirmEn,
        instruction: 'Speak the restock quantity (including any packet conversion) and ask for confirmation before calling update_inventory with confirmationMode="CONFIRM".'
      }
    });
  }

  // record_customer_payment PREVIEW
  const custInput = args.customerId || args.customerName || args.customerQuery || args.customer;
  const custRes = resolveStoreCustomer(store.customers, args.customerId, custInput);
  if (custRes.ambiguous) {
    return cacheAndReturn({
      status: 400,
      ok: false,
      lifecycle: 'ERROR',
      error: 'Ambiguous customer.',
      toolResponse: {
        ok: false,
        ambiguous: true,
        matches: custRes.ambiguous.map(c => ({ id: c.id, nameRoman: c.nameRoman, nameUr: c.nameUr })),
        error: 'Ek se zyada gahak milte julte hain. Barah-e-karam wazeh naam puchein.'
      }
    });
  }
  if (!custRes.match) {
    return cacheAndReturn({
      status: 404,
      ok: false,
      lifecycle: 'ERROR',
      error: 'Customer not found.',
      toolResponse: {
        ok: false,
        error: `Gahak "${custInput || ''}" khata database mein nahi mila.`,
        availableCustomers: store.customers.map(c => c.nameRoman)
      }
    });
  }

  const amount = Math.round(Number(args.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    return cacheAndReturn({
      status: 400,
      ok: false,
      lifecycle: 'ERROR',
      error: 'Invalid payment amount.',
      toolResponse: { ok: false, error: 'Wasooli ki sahih raqam batayein.' }
    });
  }

  const remainingAfter = Math.max(0, custRes.match.totalUdhaar - amount);
  const confirmEn = `Kya ${custRes.match.nameRoman} se Rs. ${amount.toLocaleString('en-PK')} wasooli darj kar doon? Baaqi udhaar Rs. ${remainingAfter.toLocaleString('en-PK')} reh jayega.`;
  const confirmUr = `کیا ${custRes.match.nameUr || custRes.match.nameRoman} سے ${amount.toLocaleString('en-PK')} روپے وصولی درج کر دوں؟`;

  const preview: InterpretedAction = {
    id: actionId,
    intent: 'CUSTOMER_PAYMENT',
    customer: custRes.match,
    items: [],
    paymentType: 'CASH',
    totalAmount: amount,
    confirmationText: confirmEn,
    confirmationTextUrdu: confirmUr,
    rawInput: `Live Voice: ${custRes.match.nameRoman} ne Rs. ${amount} wasooli di`,
    needsConfirmation: true,
    modelUsed: LIVE_MODEL
  };

  pendingLiveActions.set(actionId, {
    actionId,
    storeId,
    toolName: 'record_customer_payment',
    normalizedArgs: {
      customerId: custRes.match.id,
      amount
    },
    preview,
    createdAt: Date.now()
  });

  return cacheAndReturn({
    status: 200,
    ok: true,
    lifecycle: 'CONFIRMATION_REQUIRED',
    pendingActionId: actionId,
    preview,
    toolResponse: {
      ok: true,
      status: 'CONFIRMATION_REQUIRED',
      pendingActionId: actionId,
      customerName: custRes.match.nameRoman,
      currentUdhaar: custRes.match.totalUdhaar,
      paymentAmount: amount,
      projectedRemainingUdhaar: remainingAfter,
      confirmationPrompt: confirmEn,
      instruction: 'Tell the shopkeeper the customer name, amount, and projected remaining udhaar, and ask for confirmation before calling record_customer_payment with confirmationMode="CONFIRM".'
    }
  });
}
