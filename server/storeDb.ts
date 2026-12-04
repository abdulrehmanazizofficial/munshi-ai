import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  Product,
  Customer,
  Sale,
  KhataEntry,
  InventoryMovement,
  PaymentRecord,
  ExecutionEvent,
  PaymentType,
  SupplierOrderDraft
} from '../src/types';
import {
  INITIAL_PRODUCTS,
  INITIAL_CUSTOMERS,
  INITIAL_SALES,
  INITIAL_KHATA_ENTRIES
} from '../src/data/initialData';

export interface StoreData {
  storeId: string;
  storeName: string;
  pinHash: string;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  khataEntries: KhataEntry[];
  inventoryMovements: InventoryMovement[];
  payments: PaymentRecord[];
  supplierOrders: SupplierOrderDraft[];
  todaySalesAmount: number;
  totalUdhaarAmount: number;
  processedActionIds: string[];
}

export interface MultiStoreDb {
  version: number;
  stores: Record<string, StoreData>;
  sessions: Record<string, { storeId: string; createdAt: string }>;
}

const DB_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'munshi-data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'munshi-db.json');

function hashPin(pin: string): string {
  return crypto.createHash('sha256').update(`munshi-salt:${pin}`).digest('hex');
}

// Real-time event listeners (for SSE), scoped by storeId
type EventListener = (storeId: string, event: ExecutionEvent) => void;
const listeners = new Set<EventListener>();

export function subscribeExecutionEvents(fn: EventListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emitExecutionEvent(
  storeId: string,
  partial: Omit<ExecutionEvent, 'id' | 'timestamp'>
): ExecutionEvent {
  const event: ExecutionEvent = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...partial
  };
  for (const fn of listeners) {
    try {
      fn(storeId, event);
    } catch {
      // ignore disconnected listener
    }
  }
  return event;
}

function createStoreSeed(storeId: string, storeName: string, pin: string): StoreData {
  if (storeId === 'store-al-rehman') {
    return {
      storeId,
      storeName,
      pinHash: hashPin(pin),
      products: structuredClone(INITIAL_PRODUCTS).map(p => ({ ...p, storeId })),
      customers: structuredClone(INITIAL_CUSTOMERS).map(c => ({ ...c, storeId })),
      sales: structuredClone(INITIAL_SALES).map(s => ({ ...s, storeId })),
      khataEntries: structuredClone(INITIAL_KHATA_ENTRIES).map(k => ({ ...k, storeId })),
      inventoryMovements: [],
      payments: [],
      supplierOrders: [],
      todaySalesAmount: 24850,
      totalUdhaarAmount: 68500,
      processedActionIds: []
    };
  }
  // Second isolated store for multi-tenant security verification
  return {
    storeId,
    storeName,
    pinHash: hashPin(pin),
    products: [
      {
        id: 'prod-karachi-tea',
        storeId,
        nameEn: 'Lipton Yellow Label',
        nameUr: 'لپٹن چائے',
        nameRoman: 'Lipton Tea',
        aliases: ['lipton', 'tea', 'chai'],
        category: 'Beverages',
        unit: 'packet',
        packageSize: 1,
        packageUnit: 'packet',
        inventoryUnit: 'packet',
        sellingUnit: 'packet',
        conversionFactor: 1,
        costPrice: 300,
        sellingPrice: 350,
        stockQuantity: 20,
        minStockThreshold: 5
      }
    ],
    customers: [
      {
        id: 'cust-karachi-salman',
        storeId,
        nameEn: 'Salman',
        nameUr: 'سلمان',
        nameRoman: 'Salman',
        phone: '0321-1112233',
        totalUdhaar: 1500,
        creditLimit: 10000
      }
    ],
    sales: [],
    khataEntries: [],
    inventoryMovements: [],
    payments: [],
    supplierOrders: [],
    todaySalesAmount: 0,
    totalUdhaarAmount: 1500,
    processedActionIds: []
  };
}

/** Real user stores start clean; demo fixtures are never copied into their books. */
function createEmptyStore(storeId: string, storeName: string, pin: string): StoreData {
  return {
    storeId,
    storeName,
    pinHash: hashPin(pin),
    products: [],
    customers: [],
    sales: [],
    khataEntries: [],
    inventoryMovements: [],
    payments: [],
    supplierOrders: [],
    todaySalesAmount: 0,
    totalUdhaarAmount: 0,
    processedActionIds: []
  };
}

function createInitialMultiDb(): MultiStoreDb {
  const defaultToken = 'demo-al-rehman-session';
  return {
    version: 2,
    stores: {
      'store-al-rehman': createStoreSeed('store-al-rehman', 'Al-Rehman General Store', '1234'),
      'store-karachi-mart': createStoreSeed('store-karachi-mart', 'Karachi Super Mart', '5678')
    },
    sessions: {
      [defaultToken]: { storeId: 'store-al-rehman', createdAt: new Date().toISOString() }
    }
  };
}

let writeQueue: Promise<unknown> = Promise.resolve();

export function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {});
  return next;
}

export function readDb(): MultiStoreDb {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const initial = createInitialMultiDb();
      fs.mkdirSync(DB_DIR, { recursive: true });
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as any;

    // Safe non-breaking migration from v1 single-store shape to v2 multi-store shape
    if (!parsed.stores || parsed.version !== 2) {
      const migrated = createInitialMultiDb();
      if (parsed.products && parsed.customers) {
        migrated.stores['store-al-rehman'] = {
          storeId: 'store-al-rehman',
          storeName: parsed.storeName || 'Al-Rehman General Store',
          pinHash: hashPin('1234'),
          products: parsed.products,
          customers: parsed.customers,
          sales: parsed.sales || [],
          khataEntries: parsed.khataEntries || [],
          inventoryMovements: parsed.inventoryMovements || [],
          payments: parsed.payments || [],
          supplierOrders: parsed.supplierOrders || [],
          todaySalesAmount: parsed.todaySalesAmount ?? 24850,
          totalUdhaarAmount: parsed.totalUdhaarAmount ?? 68500,
          processedActionIds: parsed.processedActionIds || []
        };
      }
      writeDb(migrated);
      return migrated;
    }

    return parsed as MultiStoreDb;
  } catch {
    return createInitialMultiDb();
  }
}

export function writeDb(state: MultiStoreDb): void {
  try {
    fs.mkdirSync(DB_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn('[storeDb] Filesystem write bypassed or failed in serverless environment:', err);
  }
}

export function publicStoreState(store: StoreData) {
  return {
    storeId: store.storeId,
    storeName: store.storeName,
    products: store.products,
    customers: store.customers,
    sales: store.sales,
    khataEntries: store.khataEntries,
    inventoryMovements: store.inventoryMovements,
    payments: store.payments,
    supplierOrders: store.supplierOrders,
    todaySalesAmount: store.todaySalesAmount,
    totalUdhaarAmount: store.totalUdhaarAmount
  };
}

// --- Auth & Store Isolation ---

export async function authenticateToken(token: string | undefined): Promise<{ storeId: string; storeName: string } | null> {
  if (!token) return null;
  const db = readDb();
  const sess = db.sessions[token];
  if (!sess) return null;
  const store = db.stores[sess.storeId];
  if (!store) return null;
  return { storeId: store.storeId, storeName: store.storeName };
}

export async function loginStore(storeId: string, pin: string) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store || store.pinHash !== hashPin(pin)) {
      return { status: 401, body: { ok: false, error: 'Ghalat Store ID ya PIN.' } };
    }
    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = { storeId, createdAt: new Date().toISOString() };
    writeDb(db);
    return {
      status: 200,
      body: { ok: true, token, storeId: store.storeId, storeName: store.storeName }
    };
  });
}

/** Create an isolated store with its own PIN for the fast onboarding flow. */
export async function createStore(storeName: string, pin: string) {
  return withLock(async () => {
    const cleanedName = storeName.trim();
    if (cleanedName.length < 2 || cleanedName.length > 80) {
      return { status: 400, body: { ok: false, error: 'Store name 2 se 80 characters tak hona chahiye.' } };
    }
    if (!/^\d{4,8}$/.test(pin)) {
      return { status: 400, body: { ok: false, error: 'PIN 4 se 8 digits ka hona chahiye.' } };
    }

    const db = readDb();
    const baseSlug = cleanedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'new-store';
    let storeId = `store-${baseSlug}`;
    let suffix = 2;
    while (db.stores[storeId]) storeId = `store-${baseSlug}-${suffix++}`;

    db.stores[storeId] = createEmptyStore(storeId, cleanedName, pin);
    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = { storeId, createdAt: new Date().toISOString() };
    writeDb(db);
    return { status: 201, body: { ok: true, token, storeId, storeName: cleanedName } };
  });
}

export async function getPublicState(storeId: string) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) throw new Error('Store not found');
    return publicStoreState(store);
  });
}

// --- Core Deterministic Store Mutations ---

export async function executeSaleOnServer(
  storeId: string,
  payload: {
    actionId: string;
    customerId?: string;
    paymentType: PaymentType;
    items: Array<{ productId: string; quantity: number }>;
  }
) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: 'Store not found' } };

    const actionId = payload.actionId || `sale-${Date.now()}`;
    const events: ExecutionEvent[] = [];
    const pushEvt = (partial: Omit<ExecutionEvent, 'id' | 'timestamp' | 'actionId'>) => {
      events.push(emitExecutionEvent(storeId, { actionId, ...partial }));
    };

    if (!payload.actionId) {
      pushEvt({
        eventType: 'SALE_VALIDATION',
        operationName: 'validate_sale',
        status: 'failed',
        messageUrdu: 'غلط درخواست: ٹرانزیکشن آئی ڈی موجود نہیں',
        messageEn: 'Missing idempotency actionId',
        error: 'Missing idempotency actionId'
      });
      return { status: 400, body: { ok: false, error: 'Missing idempotency actionId', events } };
    }

    if (store.processedActionIds.includes(payload.actionId)) {
      const msg = 'Yeh transaction pehle hi darj ho chuka hai (Duplicate prevented).';
      pushEvt({
        eventType: 'IDEMPOTENCY_CHECK',
        operationName: 'check_duplicate',
        status: 'failed',
        messageUrdu: 'یہ لین دین پہلے ہی محفوظ ہو چکا ہے',
        messageEn: msg,
        error: msg
      });
      return { status: 409, body: { ok: false, error: msg, events } };
    }

    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      const msg = 'Koi item muntakhib nahi ki gayi (No items in transaction).';
      pushEvt({
        eventType: 'SALE_VALIDATION',
        operationName: 'validate_items',
        status: 'failed',
        messageUrdu: 'کوئی آئٹم منتخب نہیں کی گئی',
        messageEn: msg,
        error: msg
      });
      return { status: 400, body: { ok: false, error: msg, events } };
    }

    pushEvt({
      eventType: 'SALE_RECORDING',
      operationName: 'record_sale',
      status: 'running',
      messageUrdu: 'سیل ریکارڈ ہو رہی ہے',
      messageEn: 'Recording sale...'
    });

    const resolvedItems: Array<{ product: Product; quantity: number }> = [];
    for (const reqItem of payload.items) {
      if (!reqItem.quantity || reqItem.quantity <= 0 || !Number.isFinite(reqItem.quantity)) {
        const msg = 'Invalid item quantity.';
        pushEvt({
          eventType: 'SALE_VALIDATION',
          operationName: 'validate_quantity',
          status: 'failed',
          messageUrdu: 'غلط مقدار درج کی گئی ہے',
          messageEn: msg,
          error: msg
        });
        return { status: 400, body: { ok: false, error: msg, events } };
      }
      const product = store.products.find(p => p.id === reqItem.productId);
      if (!product) {
        const msg = `Product "${reqItem.productId}" nahi mila.`;
        pushEvt({
          eventType: 'PRODUCT_LOOKUP',
          operationName: 'lookup_product',
          status: 'failed',
          messageUrdu: 'پروڈکٹ ڈیٹابیس میں نہیں ملا',
          messageEn: msg,
          error: msg
        });
        return { status: 404, body: { ok: false, error: msg, events } };
      }
      if (product.stockQuantity < reqItem.quantity) {
        const msg = `Stock kam hai! "${product.nameUr || product.nameEn}" sirf ${product.stockQuantity} ${product.unit} mojood hai.`;
        pushEvt({
          eventType: 'STOCK_VALIDATION',
          operationName: 'check_stock',
          status: 'failed',
          messageUrdu: `اسٹاک کم ہے! ${product.nameUr} صرف ${product.stockQuantity} ${product.unit} موجود ہے`,
          messageEn: msg,
          entityRef: product.id,
          error: msg
        });
        return { status: 400, body: { ok: false, error: msg, events } };
      }
      resolvedItems.push({ product, quantity: reqItem.quantity });
    }

    const saleItems = resolvedItems.map(({ product, quantity }) => ({
      productId: product.id,
      productName: product.nameRoman,
      quantity,
      unit: product.unit,
      unitPrice: product.sellingPrice,
      subtotal: Math.round(quantity * product.sellingPrice)
    }));
    const totalAmount = saleItems.reduce((sum, i) => sum + i.subtotal, 0);

    let customer: Customer | undefined;
    if (payload.paymentType === 'UDHAAR') {
      if (!payload.customerId) {
        const msg = 'Udhaar ke liye gahak (customer) ka naam zaroori hai.';
        pushEvt({
          eventType: 'CUSTOMER_VALIDATION',
          operationName: 'validate_customer',
          status: 'failed',
          messageUrdu: 'ادھار کے لیے گاہک کا نام ضروری ہے',
          messageEn: msg,
          error: msg
        });
        return { status: 400, body: { ok: false, error: msg, events } };
      }
      customer = store.customers.find(c => c.id === payload.customerId);
      if (!customer) {
        const msg = 'Customer record mein nahi mila.';
        pushEvt({
          eventType: 'CUSTOMER_LOOKUP',
          operationName: 'lookup_customer',
          status: 'failed',
          messageUrdu: 'گاہک ریکارڈ میں نہیں ملا',
          messageEn: msg,
          error: msg
        });
        return { status: 404, body: { ok: false, error: msg, events } };
      }
      const projectedBalance = customer.totalUdhaar + totalAmount;
      if (customer.creditLimit > 0 && projectedBalance > customer.creditLimit) {
        const msg = `${customer.nameRoman} ki udhaar had (Limit: Rs. ${customer.creditLimit.toLocaleString('en-PK')}) se barh rahi hai!`;
        pushEvt({
          eventType: 'CREDIT_LIMIT_CHECK',
          operationName: 'check_credit_limit',
          status: 'failed',
          messageUrdu: `${customer.nameUr} کی ادھار حد پوری ہو چکی ہے`,
          messageEn: msg,
          entityRef: customer.id,
          error: msg
        });
        return { status: 400, body: { ok: false, error: msg, events } };
      }
    } else if (payload.customerId) {
      customer = store.customers.find(c => c.id === payload.customerId);
    }

    const now = new Date();
    const formattedDate = `Today, ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const invoiceNumber = `INV-${1095 + store.sales.length}`;
    const summary = saleItems
      .map(i => `${i.productName} ${i.quantity}${i.unit === 'packet' || i.unit === 'piece' ? ' ' + i.unit : i.unit}`)
      .join(', ');

    const newSale: Sale = {
      id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      storeId,
      invoiceNumber,
      customerId: customer?.id,
      customerName: customer?.nameRoman,
      items: saleItems,
      totalAmount,
      paymentType: payload.paymentType,
      cashPaid: payload.paymentType === 'CASH' ? totalAmount : 0,
      udhaarAmount: payload.paymentType === 'UDHAAR' ? totalAmount : 0,
      createdAt: formattedDate,
      summary
    };

    pushEvt({
      eventType: 'STOCK_UPDATING',
      operationName: 'update_inventory',
      status: 'running',
      messageUrdu: 'اسٹاک اپڈیٹ ہو رہا ہے',
      messageEn: 'Updating inventory...'
    });

    const newMovements: InventoryMovement[] = [];
    store.products = store.products.map(p => {
      const sold = resolvedItems.find(i => i.product.id === p.id);
      if (!sold) return p;
      const newStock = p.stockQuantity - sold.quantity;
      newMovements.push({
        id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        storeId,
        productId: p.id,
        productName: p.nameRoman,
        type: 'SALE',
        quantityChange: -sold.quantity,
        previousStock: p.stockQuantity,
        newStock,
        referenceId: newSale.id,
        notes: `${invoiceNumber} (${payload.paymentType})`,
        createdAt: formattedDate
      });
      return { ...p, stockQuantity: newStock };
    });

    if (payload.paymentType === 'UDHAAR' && customer) {
      pushEvt({
        eventType: 'KHATA_UPDATING',
        operationName: 'update_khata',
        status: 'running',
        messageUrdu: 'کھاتہ اپڈیٹ ہو رہا ہے',
        messageEn: 'Updating customer khata...',
        entityRef: customer.id
      });

      const newBalance = customer.totalUdhaar + totalAmount;
      store.customers = store.customers.map(c =>
        c.id === customer!.id ? { ...c, totalUdhaar: newBalance, lastTransactionAt: formattedDate } : c
      );
      const entry: KhataEntry = {
        id: `khata-${Date.now()}`,
        storeId,
        customerId: customer.id,
        customerName: customer.nameRoman,
        type: 'DEBIT_SALE',
        amount: totalAmount,
        balanceAfter: newBalance,
        referenceSaleId: newSale.id,
        description: summary,
        createdAt: formattedDate
      };
      store.khataEntries = [entry, ...store.khataEntries];
      store.totalUdhaarAmount += totalAmount;
    }

    store.inventoryMovements = [...newMovements, ...store.inventoryMovements];
    store.sales = [newSale, ...store.sales];
    store.todaySalesAmount += totalAmount;
    store.processedActionIds.push(payload.actionId);

    writeDb(db);

    pushEvt({
      eventType: 'SALE_COMPLETED',
      operationName: 'commit_sale',
      status: 'completed',
      messageUrdu: `تمام تبدیلیاں محفوظ ہوگئیں (${summary} — Rs. ${totalAmount.toLocaleString('en-PK')})`,
      messageEn: `All changes saved (${summary} — Rs. ${totalAmount.toLocaleString('en-PK')})`,
      entityRef: newSale.id
    });

    return {
      status: 200,
      body: {
        ok: true,
        sale: newSale,
        events,
        state: publicStoreState(store)
      }
    };
  });
}

export async function recordPaymentOnServer(
  storeId: string,
  payload: {
    actionId?: string;
    customerId: string;
    amount: number;
  }
) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: 'Store not found' } };

    const actionId = payload.actionId || `pay-${Date.now()}`;
    const events: ExecutionEvent[] = [];
    const pushEvt = (partial: Omit<ExecutionEvent, 'id' | 'timestamp' | 'actionId'>) => {
      events.push(emitExecutionEvent(storeId, { actionId, ...partial }));
    };

    if (payload.actionId && store.processedActionIds.includes(payload.actionId)) {
      const msg = 'Yeh wasooli pehle hi darj ho chuki hai (Duplicate prevented).';
      pushEvt({
        eventType: 'IDEMPOTENCY_CHECK',
        operationName: 'check_duplicate',
        status: 'failed',
        messageUrdu: 'یہ وصولی پہلے ہی محفوظ ہو چکی ہے',
        messageEn: msg,
        error: msg
      });
      return { status: 409, body: { ok: false, error: msg, events } };
    }

    const customer = store.customers.find(c => c.id === payload.customerId);
    if (!customer) {
      const msg = 'Customer record nahi mila.';
      pushEvt({
        eventType: 'CUSTOMER_LOOKUP',
        operationName: 'lookup_customer',
        status: 'failed',
        messageUrdu: 'گاہک ریکارڈ میں نہیں ملا',
        messageEn: msg,
        error: msg
      });
      return { status: 404, body: { ok: false, error: msg, events } };
    }

    if (!payload.amount || payload.amount <= 0 || !Number.isFinite(payload.amount)) {
      const msg = 'Raqam 0 se zyada honi chahiye.';
      pushEvt({
        eventType: 'PAYMENT_VALIDATION',
        operationName: 'validate_amount',
        status: 'failed',
        messageUrdu: 'رقم صفر سے زیادہ ہونی چاہیے',
        messageEn: msg,
        error: msg
      });
      return { status: 400, body: { ok: false, error: msg, events } };
    }

    pushEvt({
      eventType: 'PAYMENT_RECORDING',
      operationName: 'record_payment',
      status: 'running',
      messageUrdu: 'وصولی کھاتے میں درج ہو رہی ہے',
      messageEn: 'Recording payment in khata...',
      entityRef: customer.id
    });

    const amount = Math.round(payload.amount);
    const formattedDate = `Today, ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const newBalance = Math.max(0, customer.totalUdhaar - amount);
    const actualReduction = customer.totalUdhaar - newBalance;

    store.customers = store.customers.map(c =>
      c.id === customer.id ? { ...c, totalUdhaar: newBalance, lastTransactionAt: formattedDate } : c
    );

    const paymentRecord: PaymentRecord = {
      id: `pmt-${Date.now()}`,
      storeId,
      customerId: customer.id,
      customerName: customer.nameRoman,
      amount,
      referenceActionId: payload.actionId,
      createdAt: formattedDate
    };

    const entry: KhataEntry = {
      id: `khata-${Date.now()}`,
      storeId,
      customerId: customer.id,
      customerName: customer.nameRoman,
      type: 'CREDIT_PAYMENT',
      amount,
      balanceAfter: newBalance,
      referenceSaleId: paymentRecord.id,
      description: 'Naqad Wasooli (Payment Received)',
      createdAt: formattedDate
    };

    store.payments = [paymentRecord, ...store.payments];
    store.khataEntries = [entry, ...store.khataEntries];
    store.totalUdhaarAmount = Math.max(0, store.totalUdhaarAmount - actualReduction);
    if (payload.actionId) {
      store.processedActionIds.push(payload.actionId);
    }

    writeDb(db);

    pushEvt({
      eventType: 'PAYMENT_COMPLETED',
      operationName: 'commit_payment',
      status: 'completed',
      messageUrdu: `${customer.nameUr} سے ${amount.toLocaleString('en-PK')} روپے وصولی محفوظ ہوگئی (باقی: ${newBalance.toLocaleString('en-PK')} روپے)`,
      messageEn: `Payment of Rs. ${amount.toLocaleString('en-PK')} saved (Remaining: Rs. ${newBalance.toLocaleString('en-PK')})`,
      entityRef: paymentRecord.id
    });

    return {
      status: 200,
      body: {
        ok: true,
        payment: paymentRecord,
        events,
        state: publicStoreState(store)
      }
    };
  });
}

export async function restockProductOnServer(
  storeId: string,
  payload: {
    actionId?: string;
    productId: string;
    quantity: number;
    unit?: string;
  }
) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: 'Store not found' } };

    const actionId = payload.actionId || `restock-${Date.now()}`;
    const events: ExecutionEvent[] = [];
    const pushEvt = (partial: Omit<ExecutionEvent, 'id' | 'timestamp' | 'actionId'>) => {
      events.push(emitExecutionEvent(storeId, { actionId, ...partial }));
    };

    if (payload.actionId && store.processedActionIds.includes(payload.actionId)) {
      const msg = 'Yeh restock pehle hi darj ho chuka hai (Duplicate prevented).';
      pushEvt({
        eventType: 'IDEMPOTENCY_CHECK',
        operationName: 'check_duplicate',
        status: 'failed',
        messageUrdu: 'یہ اسٹاک پہلے ہی شامل ہو چکا ہے',
        messageEn: msg,
        error: msg
      });
      return { status: 409, body: { ok: false, error: msg, events } };
    }

    const product = store.products.find(p => p.id === payload.productId);
    if (!product) {
      const msg = 'Product nahi mila.';
      pushEvt({
        eventType: 'PRODUCT_LOOKUP',
        operationName: 'lookup_product',
        status: 'failed',
        messageUrdu: 'پروڈکٹ ڈیٹابیس میں نہیں ملا',
        messageEn: msg,
        error: msg
      });
      return { status: 404, body: { ok: false, error: msg, events } };
    }

    if (!payload.quantity || payload.quantity <= 0 || !Number.isFinite(payload.quantity)) {
      const msg = 'Quantity 0 se zyada honi chahiye.';
      pushEvt({
        eventType: 'RESTOCK_VALIDATION',
        operationName: 'validate_quantity',
        status: 'failed',
        messageUrdu: 'مقدار صفر سے زیادہ ہونی چاہیے',
        messageEn: msg,
        error: msg
      });
      return { status: 400, body: { ok: false, error: msg, events } };
    }

    pushEvt({
      eventType: 'INVENTORY_UPDATING',
      operationName: 'update_inventory',
      status: 'running',
      messageUrdu: 'انوینٹری اپڈیٹ ہو رہی ہے',
      messageEn: 'Updating inventory...',
      entityRef: product.id
    });

    const addedQty = Math.round(payload.quantity);
    const previousStock = product.stockQuantity;
    const newStock = previousStock + addedQty;
    const formattedDate = `Today, ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

    store.products = store.products.map(p =>
      p.id === payload.productId ? { ...p, stockQuantity: newStock } : p
    );

    const movement: InventoryMovement = {
      id: `mov-${Date.now()}`,
      storeId,
      productId: product.id,
      productName: product.nameRoman,
      type: 'RESTOCK',
      quantityChange: addedQty,
      previousStock,
      newStock,
      referenceId: payload.actionId,
      notes: `Restock +${addedQty} ${payload.unit || product.unit}`,
      createdAt: formattedDate
    };

    store.inventoryMovements = [movement, ...store.inventoryMovements];
    if (payload.actionId) {
      store.processedActionIds.push(payload.actionId);
    }

    writeDb(db);

    pushEvt({
      eventType: 'RESTOCK_COMPLETED',
      operationName: 'commit_restock',
      status: 'completed',
      messageUrdu: `${product.nameUr || product.nameRoman} اسٹاک کامیابی سے اپڈیٹ ہوگیا (نیا اسٹاک: ${newStock} ${product.unit})`,
      messageEn: `${product.nameRoman} stock updated successfully (New stock: ${newStock} ${product.unit})`,
      entityRef: movement.id
    });

    return {
      status: 200,
      body: {
        ok: true,
        product: store.products.find(p => p.id === payload.productId),
        movement,
        events,
        products: store.products,
        state: publicStoreState(store)
      }
    };
  });
}

export async function addCustomerOnServer(storeId: string, payload: Partial<Customer>) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: 'Store not found' } };
    const cust: Customer = {
      id: `cust-${Date.now()}`,
      storeId,
      nameRoman: (payload.nameRoman || 'New Customer').trim(),
      nameEn: (payload.nameEn || payload.nameRoman || 'New Customer').trim(),
      nameUr: (payload.nameUr || payload.nameRoman || 'نیا گاہک').trim(),
      phone: payload.phone || '0300-0000000',
      totalUdhaar: 0,
      creditLimit: payload.creditLimit || 10000,
      lastTransactionAt: 'Just now'
    };
    store.customers = [...store.customers, cust];
    writeDb(db);
    return { status: 200, body: { ok: true, customer: cust, customers: store.customers } };
  });
}

export async function addProductOnServer(storeId: string, payload: Partial<Product>) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: 'Store not found' } };
    const roman = (payload.nameRoman || 'New Product').trim();
    const unit = payload.unit || 'kg';
    const prod: Product = {
      id: `prod-${Date.now()}`,
      storeId,
      nameEn: (payload.nameEn || roman).trim(),
      nameUr: (payload.nameUr || roman).trim(),
      nameRoman: roman,
      aliases: payload.aliases || [roman.toLowerCase()],
      category: payload.category || 'General',
      unit,
      packageSize: payload.packageSize || 1,
      packageUnit: payload.packageUnit || unit,
      inventoryUnit: payload.inventoryUnit || unit,
      sellingUnit: payload.sellingUnit || unit,
      conversionFactor: payload.conversionFactor || 1,
      costPrice: payload.costPrice || 50,
      sellingPrice: payload.sellingPrice || 70,
      stockQuantity: payload.stockQuantity || 10,
      minStockThreshold: payload.minStockThreshold || 5
    };
    store.products = [...store.products, prod];
    writeDb(db);
    return { status: 200, body: { ok: true, product: prod, products: store.products } };
  });
}

export async function updateStoreNameOnServer(storeId: string, storeName: string) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: 'Store not found' } };
    store.storeName = storeName.trim() || store.storeName;
    writeDb(db);
    return { status: 200, body: { ok: true, storeName: store.storeName } };
  });
}

export async function saveSupplierOrderDraft(storeId: string, draft: SupplierOrderDraft) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: 'Store not found' } };
    const saved: SupplierOrderDraft = {
      ...draft,
      storeId,
      status: 'APPROVED'
    };
    store.supplierOrders = [saved, ...store.supplierOrders];
    writeDb(db);
    return { status: 200, body: { ok: true, order: saved, state: publicStoreState(store) } };
  });
}

export async function resetDbOnServer(storeId: string) {
  return withLock(async () => {
    const db = readDb();
    const existing = db.stores[storeId];
    if (!existing) return { status: 404, body: { ok: false, error: 'Store not found' } };
    const fresh = storeId === 'store-al-rehman'
      ? createStoreSeed(storeId, existing.storeName, '1234')
      : createEmptyStore(storeId, existing.storeName, '5678');
    db.stores[storeId] = fresh;
    writeDb(db);
    return {
      status: 200,
      body: {
        ok: true,
        state: publicStoreState(fresh)
      }
    };
  });
}
