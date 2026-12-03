// server/storeDb.ts
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

// src/data/initialData.ts
var INITIAL_PRODUCTS = [
  {
    id: "prod-cheeni",
    nameEn: "Sugar (Cheeni)",
    nameUr: "\u0686\u06CC\u0646\u06CC",
    nameRoman: "Cheeni",
    aliases: ["cheeni", "chini", "sugar", "shakar", "\u0686\u06CC\u0646\u06CC"],
    category: "Groceries",
    unit: "kg",
    packageSize: 1,
    packageUnit: "kg",
    inventoryUnit: "kg",
    sellingUnit: "kg",
    conversionFactor: 1,
    costPrice: 135,
    sellingPrice: 150,
    stockQuantity: 45,
    minStockThreshold: 15,
    imageEmoji: "\u{1F35A}"
  },
  {
    id: "prod-oil",
    nameEn: "Cooking Oil 1L",
    nameUr: "\u06A9\u0648\u06A9\u0646\u06AF \u0622\u0626\u0644 1 \u0644\u06CC\u0679\u0631",
    nameRoman: "Cooking Oil 1L",
    aliases: ["oil", "cooking oil", "tel", "tail", "\u0622\u0626\u0644", "\u062A\u06CC\u0644", "\u06A9\u0648\u06A9\u0646\u06AF \u0622\u0626\u0644"],
    category: "Cooking Essentials",
    unit: "litre",
    packageSize: 1,
    packageUnit: "litre",
    inventoryUnit: "litre",
    sellingUnit: "litre",
    conversionFactor: 1,
    costPrice: 480,
    sellingPrice: 550,
    stockQuantity: 18,
    minStockThreshold: 10,
    imageEmoji: "\u{1F6E2}\uFE0F"
  },
  {
    id: "prod-atta-5kg",
    nameEn: "Atta 5kg",
    nameUr: "\u0622\u0679\u0627 5 \u06A9\u0644\u0648",
    nameRoman: "Atta 5kg",
    aliases: ["atta", "aata", "ata", "flour", "\u0622\u0679\u0627", "\u0627\u0679\u0627", "\u0622\u0679\u06D2", "\u0627\u0679\u06D2"],
    category: "Flour & Grains",
    unit: "packet",
    packageSize: 5,
    packageUnit: "kg",
    inventoryUnit: "packet",
    sellingUnit: "packet",
    conversionFactor: 5,
    costPrice: 580,
    sellingPrice: 650,
    stockQuantity: 2,
    // 2 left! Matches mockup
    minStockThreshold: 5,
    imageEmoji: "\u{1F33E}"
  },
  {
    id: "prod-milk-1l",
    nameEn: "Milk 1L",
    nameUr: "\u062F\u0648\u062F\u06BE 1 \u0644\u06CC\u0679\u0631",
    nameRoman: "Doodh 1L",
    aliases: ["milk", "doodh", "dudh", "\u062F\u0648\u062F\u06BE"],
    category: "Dairy",
    unit: "litre",
    packageSize: 1,
    packageUnit: "litre",
    inventoryUnit: "litre",
    sellingUnit: "litre",
    conversionFactor: 1,
    costPrice: 190,
    sellingPrice: 220,
    stockQuantity: 14,
    minStockThreshold: 8,
    imageEmoji: "\u{1F95B}"
  },
  {
    id: "prod-bread",
    nameEn: "Bread (Double Roti)",
    nameUr: "\u0688\u0628\u0644 \u0631\u0648\u0679\u06CC",
    nameRoman: "Double Roti",
    aliases: ["bread", "double roti", "roti", "\u0688\u0628\u0644 \u0631\u0648\u0679\u06CC"],
    category: "Bakery",
    unit: "piece",
    costPrice: 90,
    sellingPrice: 110,
    stockQuantity: 12,
    minStockThreshold: 6,
    imageEmoji: "\u{1F35E}"
  },
  {
    id: "prod-tea",
    nameEn: "Tea (Tapal Danedar) 1 Packet",
    nameUr: "\u0686\u0627\u0626\u06D2 \u06A9\u06CC \u067E\u062A\u06CC",
    nameRoman: "Tapal Danedar Chai (Tea)",
    aliases: ["tea", "chai", "patti", "tapal", "\u0686\u0627\u0626\u06D2", "\u067E\u062A\u06CC"],
    category: "Beverages",
    unit: "packet",
    costPrice: 280,
    sellingPrice: 320,
    stockQuantity: 3,
    // Low stock
    minStockThreshold: 8,
    imageEmoji: "\u{1F375}"
  },
  {
    id: "prod-rice-5kg",
    nameEn: "Basmati Rice 5kg",
    nameUr: "\u0628\u0627\u0633\u0645\u062A\u06CC \u0686\u0627\u0648\u0644 5 \u06A9\u0644\u0648",
    nameRoman: "Chawal 5kg (Rice)",
    aliases: ["rice", "chawal", "basmati", "\u0686\u0627\u0648\u0644"],
    category: "Grains",
    unit: "packet",
    packageSize: 5,
    packageUnit: "kg",
    inventoryUnit: "packet",
    sellingUnit: "packet",
    conversionFactor: 5,
    costPrice: 1400,
    sellingPrice: 1600,
    stockQuantity: 4,
    // Low stock
    minStockThreshold: 6,
    imageEmoji: "\u{1F33E}"
  },
  {
    id: "prod-daal-chana",
    nameEn: "Daal Chana 1kg",
    nameUr: "\u062F\u0627\u0644 \u0686\u0646\u0627",
    nameRoman: "Daal Chana",
    aliases: ["daal", "dal", "chana", "daal chana", "\u062F\u0627\u0644", "\u062F\u0627\u0644 \u0686\u0646\u0627"],
    category: "Pulses",
    unit: "kg",
    costPrice: 220,
    sellingPrice: 260,
    stockQuantity: 3,
    // Low stock
    minStockThreshold: 10,
    imageEmoji: "\u{1F963}"
  },
  {
    id: "prod-ghee-1kg",
    nameEn: "Dalda Ghee 1kg",
    nameUr: "\u06AF\u06BE\u06CC 1 \u06A9\u0644\u0648",
    nameRoman: "Ghee 1kg",
    aliases: ["ghee", "dalda", "\u06AF\u06BE\u06CC"],
    category: "Cooking Essentials",
    unit: "packet",
    costPrice: 470,
    sellingPrice: 530,
    stockQuantity: 2,
    // Low stock
    minStockThreshold: 8,
    imageEmoji: "\u{1F9C8}"
  },
  {
    id: "prod-surf",
    nameEn: "Detergent Surf 500g",
    nameUr: "\u0633\u0631\u0641 \u0648\u0627\u0634\u0646\u06AF \u067E\u0627\u0624\u0688\u0631",
    nameRoman: "Surf Packet",
    aliases: ["surf", "detergent", "washing powder", "\u0633\u0631\u0641"],
    category: "Cleaning",
    unit: "packet",
    costPrice: 150,
    sellingPrice: 180,
    stockQuantity: 4,
    // Low stock
    minStockThreshold: 10,
    imageEmoji: "\u{1F9FC}"
  },
  {
    id: "prod-soap",
    nameEn: "Lifebuoy Soap",
    nameUr: "\u0644\u0627\u0626\u0641 \u0628\u0648\u0627\u0626\u06D2 \u0635\u0627\u0628\u0646",
    nameRoman: "Sabun",
    aliases: ["soap", "sabun", "lifebuoy", "\u0635\u0627\u0628\u0646"],
    category: "Personal Care",
    unit: "piece",
    costPrice: 75,
    sellingPrice: 95,
    stockQuantity: 4,
    // Low stock (total 7 low stock items)
    minStockThreshold: 12,
    imageEmoji: "\u{1FAE7}"
  }
];
var INITIAL_CUSTOMERS = [
  {
    id: "cust-ahmed",
    nameEn: "Ahmed",
    nameUr: "\u0627\u062D\u0645\u062F",
    nameRoman: "Ahmed",
    phone: "0300-1234567",
    totalUdhaar: 4200,
    creditLimit: 15e3,
    lastTransactionAt: "Today, 4:20 PM"
  },
  {
    id: "cust-tariq",
    nameEn: "Tariq Sahab",
    nameUr: "\u0637\u0627\u0631\u0642 \u0635\u0627\u062D\u0628",
    nameRoman: "Tariq Sahab",
    phone: "0321-9876543",
    totalUdhaar: 18500,
    creditLimit: 25e3,
    lastTransactionAt: "Yesterday"
  },
  {
    id: "cust-bilal",
    nameEn: "Bilal Bhai",
    nameUr: "\u0628\u0644\u0627\u0644 \u0628\u06BE\u0627\u0626\u06CC",
    nameRoman: "Bilal",
    phone: "0333-5551234",
    totalUdhaar: 8400,
    creditLimit: 12e3,
    lastTransactionAt: "3 days ago"
  },
  {
    id: "cust-zahid",
    nameEn: "Zahid General Store Contractor",
    nameUr: "\u0632\u0627\u06C1\u062F \u0628\u06BE\u0627\u0626\u06CC",
    nameRoman: "Zahid Bhai",
    phone: "0312-4447788",
    totalUdhaar: 24600,
    creditLimit: 4e4,
    lastTransactionAt: "5 days ago"
  },
  {
    id: "cust-usman",
    nameEn: "Usman Tailor",
    nameUr: "\u0639\u062B\u0645\u0627\u0646 \u062F\u0631\u0632\u06CC",
    nameRoman: "Usman",
    phone: "0345-6663322",
    totalUdhaar: 12800,
    creditLimit: 2e4,
    lastTransactionAt: "1 week ago"
  }
];
var INITIAL_SALES = [
  {
    id: "sale-001",
    invoiceNumber: "INV-1094",
    customerId: "cust-ahmed",
    customerName: "Ahmed",
    items: [
      { productId: "prod-cheeni", productName: "Sugar", quantity: 2, unit: "kg", unitPrice: 150, subtotal: 300 }
    ],
    totalAmount: 300,
    paymentType: "UDHAAR",
    cashPaid: 0,
    udhaarAmount: 300,
    createdAt: "Today, 4:20 PM",
    summary: "Sugar 2kg, Oil 1L"
  },
  {
    id: "sale-002",
    invoiceNumber: "INV-1093",
    items: [
      { productId: "prod-milk-1l", productName: "Milk", quantity: 1, unit: "L", unitPrice: 110, subtotal: 110 },
      { productId: "prod-bread", productName: "Bread", quantity: 1, unit: "pc", unitPrice: 70, subtotal: 70 }
    ],
    totalAmount: 180,
    paymentType: "CASH",
    cashPaid: 180,
    udhaarAmount: 0,
    createdAt: "Today, 3:45 PM",
    summary: "Milk 1L, Bread 1"
  },
  {
    id: "sale-003",
    invoiceNumber: "INV-1092",
    items: [
      { productId: "prod-tea", productName: "Tea", quantity: 1, unit: "packet", unitPrice: 120, subtotal: 120 }
    ],
    totalAmount: 120,
    paymentType: "CASH",
    cashPaid: 120,
    udhaarAmount: 0,
    createdAt: "Today, 2:30 PM",
    summary: "Tea 1 Packet"
  },
  {
    id: "sale-004",
    invoiceNumber: "INV-1091",
    items: [
      { productId: "prod-rice-5kg", productName: "Rice", quantity: 5, unit: "kg", unitPrice: 150, subtotal: 750 }
    ],
    totalAmount: 750,
    paymentType: "CASH",
    cashPaid: 750,
    udhaarAmount: 0,
    createdAt: "Today, 1:20 PM",
    summary: "Rice 5kg"
  }
];
var INITIAL_KHATA_ENTRIES = [
  {
    id: "khata-1",
    customerId: "cust-ahmed",
    customerName: "Ahmed",
    type: "DEBIT_SALE",
    amount: 300,
    balanceAfter: 4200,
    referenceSaleId: "sale-001",
    description: "Cheeni 2kg (Udhaar)",
    createdAt: "Today, 4:20 PM"
  },
  {
    id: "khata-2",
    customerId: "cust-tariq",
    customerName: "Tariq Sahab",
    type: "DEBIT_SALE",
    amount: 2500,
    balanceAfter: 18500,
    description: "Atta 10kg & Ghee",
    createdAt: "Yesterday, 6:15 PM"
  },
  {
    id: "khata-3",
    customerId: "cust-ahmed",
    customerName: "Ahmed",
    type: "CREDIT_PAYMENT",
    amount: 2e3,
    balanceAfter: 3900,
    description: "Cash Wasooli (Payment received)",
    createdAt: "Yesterday, 11:00 AM"
  }
];

// server/storeDb.ts
var DB_DIR = process.env.VERCEL ? path.join(os.tmpdir(), "munshi-data") : path.resolve(process.cwd(), "data");
var DB_FILE = path.join(DB_DIR, "munshi-db.json");
function hashPin(pin) {
  return crypto.createHash("sha256").update(`munshi-salt:${pin}`).digest("hex");
}
var listeners = /* @__PURE__ */ new Set();
function emitExecutionEvent(storeId, partial) {
  const event = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    ...partial
  };
  for (const fn of listeners) {
    try {
      fn(storeId, event);
    } catch {
    }
  }
  return event;
}
function createStoreSeed(storeId, storeName, pin) {
  if (storeId === "store-al-rehman") {
    return {
      storeId,
      storeName,
      pinHash: hashPin(pin),
      products: structuredClone(INITIAL_PRODUCTS).map((p) => ({ ...p, storeId })),
      customers: structuredClone(INITIAL_CUSTOMERS).map((c) => ({ ...c, storeId })),
      sales: structuredClone(INITIAL_SALES).map((s) => ({ ...s, storeId })),
      khataEntries: structuredClone(INITIAL_KHATA_ENTRIES).map((k) => ({ ...k, storeId })),
      inventoryMovements: [],
      payments: [],
      supplierOrders: [],
      todaySalesAmount: 24850,
      totalUdhaarAmount: 68500,
      processedActionIds: []
    };
  }
  return {
    storeId,
    storeName,
    pinHash: hashPin(pin),
    products: [
      {
        id: "prod-karachi-tea",
        storeId,
        nameEn: "Lipton Yellow Label",
        nameUr: "\u0644\u067E\u0679\u0646 \u0686\u0627\u0626\u06D2",
        nameRoman: "Lipton Tea",
        aliases: ["lipton", "tea", "chai"],
        category: "Beverages",
        unit: "packet",
        packageSize: 1,
        packageUnit: "packet",
        inventoryUnit: "packet",
        sellingUnit: "packet",
        conversionFactor: 1,
        costPrice: 300,
        sellingPrice: 350,
        stockQuantity: 20,
        minStockThreshold: 5
      }
    ],
    customers: [
      {
        id: "cust-karachi-salman",
        storeId,
        nameEn: "Salman",
        nameUr: "\u0633\u0644\u0645\u0627\u0646",
        nameRoman: "Salman",
        phone: "0321-1112233",
        totalUdhaar: 1500,
        creditLimit: 1e4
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
function createInitialMultiDb() {
  const defaultToken = "demo-al-rehman-session";
  return {
    version: 2,
    stores: {
      "store-al-rehman": createStoreSeed("store-al-rehman", "Al-Rehman General Store", "1234"),
      "store-karachi-mart": createStoreSeed("store-karachi-mart", "Karachi Super Mart", "5678")
    },
    sessions: {
      [defaultToken]: { storeId: "store-al-rehman", createdAt: (/* @__PURE__ */ new Date()).toISOString() }
    }
  };
}
var writeQueue = Promise.resolve();
function withLock(fn) {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {
  });
  return next;
}
function readDb() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      const initial = createInitialMultiDb();
      fs.mkdirSync(DB_DIR, { recursive: true });
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (!parsed.stores || parsed.version !== 2) {
      const migrated = createInitialMultiDb();
      if (parsed.products && parsed.customers) {
        migrated.stores["store-al-rehman"] = {
          storeId: "store-al-rehman",
          storeName: parsed.storeName || "Al-Rehman General Store",
          pinHash: hashPin("1234"),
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
    return parsed;
  } catch {
    return createInitialMultiDb();
  }
}
function writeDb(state) {
  try {
    fs.mkdirSync(DB_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), "utf-8");
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn("[storeDb] Filesystem write bypassed or failed in serverless environment:", err);
  }
}
function publicStoreState(store) {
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
async function authenticateToken(token) {
  if (!token) return null;
  const db = readDb();
  const sess = db.sessions[token];
  if (!sess) return null;
  const store = db.stores[sess.storeId];
  if (!store) return null;
  return { storeId: store.storeId, storeName: store.storeName };
}
async function loginStore(storeId, pin) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store || store.pinHash !== hashPin(pin)) {
      return { status: 401, body: { ok: false, error: "Ghalat Store ID ya PIN." } };
    }
    const token = crypto.randomBytes(24).toString("hex");
    db.sessions[token] = { storeId, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
    writeDb(db);
    return {
      status: 200,
      body: { ok: true, token, storeId: store.storeId, storeName: store.storeName }
    };
  });
}
async function getPublicState(storeId) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) throw new Error("Store not found");
    return publicStoreState(store);
  });
}
async function executeSaleOnServer(storeId, payload) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: "Store not found" } };
    const actionId = payload.actionId || `sale-${Date.now()}`;
    const events = [];
    const pushEvt = (partial) => {
      events.push(emitExecutionEvent(storeId, { actionId, ...partial }));
    };
    if (!payload.actionId) {
      pushEvt({
        eventType: "SALE_VALIDATION",
        operationName: "validate_sale",
        status: "failed",
        messageUrdu: "\u063A\u0644\u0637 \u062F\u0631\u062E\u0648\u0627\u0633\u062A: \u0679\u0631\u0627\u0646\u0632\u06CC\u06A9\u0634\u0646 \u0622\u0626\u06CC \u0688\u06CC \u0645\u0648\u062C\u0648\u062F \u0646\u06C1\u06CC\u06BA",
        messageEn: "Missing idempotency actionId",
        error: "Missing idempotency actionId"
      });
      return { status: 400, body: { ok: false, error: "Missing idempotency actionId", events } };
    }
    if (store.processedActionIds.includes(payload.actionId)) {
      const msg = "Yeh transaction pehle hi darj ho chuka hai (Duplicate prevented).";
      pushEvt({
        eventType: "IDEMPOTENCY_CHECK",
        operationName: "check_duplicate",
        status: "failed",
        messageUrdu: "\u06CC\u06C1 \u0644\u06CC\u0646 \u062F\u06CC\u0646 \u067E\u06C1\u0644\u06D2 \u06C1\u06CC \u0645\u062D\u0641\u0648\u0638 \u06C1\u0648 \u0686\u06A9\u0627 \u06C1\u06D2",
        messageEn: msg,
        error: msg
      });
      return { status: 409, body: { ok: false, error: msg, events } };
    }
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      const msg = "Koi item muntakhib nahi ki gayi (No items in transaction).";
      pushEvt({
        eventType: "SALE_VALIDATION",
        operationName: "validate_items",
        status: "failed",
        messageUrdu: "\u06A9\u0648\u0626\u06CC \u0622\u0626\u0679\u0645 \u0645\u0646\u062A\u062E\u0628 \u0646\u06C1\u06CC\u06BA \u06A9\u06CC \u06AF\u0626\u06CC",
        messageEn: msg,
        error: msg
      });
      return { status: 400, body: { ok: false, error: msg, events } };
    }
    pushEvt({
      eventType: "SALE_RECORDING",
      operationName: "record_sale",
      status: "running",
      messageUrdu: "\u0633\u06CC\u0644 \u0631\u06CC\u06A9\u0627\u0631\u0688 \u06C1\u0648 \u0631\u06C1\u06CC \u06C1\u06D2",
      messageEn: "Recording sale..."
    });
    const resolvedItems = [];
    for (const reqItem of payload.items) {
      if (!reqItem.quantity || reqItem.quantity <= 0 || !Number.isFinite(reqItem.quantity)) {
        const msg = "Invalid item quantity.";
        pushEvt({
          eventType: "SALE_VALIDATION",
          operationName: "validate_quantity",
          status: "failed",
          messageUrdu: "\u063A\u0644\u0637 \u0645\u0642\u062F\u0627\u0631 \u062F\u0631\u062C \u06A9\u06CC \u06AF\u0626\u06CC \u06C1\u06D2",
          messageEn: msg,
          error: msg
        });
        return { status: 400, body: { ok: false, error: msg, events } };
      }
      const product = store.products.find((p) => p.id === reqItem.productId);
      if (!product) {
        const msg = `Product "${reqItem.productId}" nahi mila.`;
        pushEvt({
          eventType: "PRODUCT_LOOKUP",
          operationName: "lookup_product",
          status: "failed",
          messageUrdu: "\u067E\u0631\u0648\u0688\u06A9\u0679 \u0688\u06CC\u0679\u0627\u0628\u06CC\u0633 \u0645\u06CC\u06BA \u0646\u06C1\u06CC\u06BA \u0645\u0644\u0627",
          messageEn: msg,
          error: msg
        });
        return { status: 404, body: { ok: false, error: msg, events } };
      }
      if (product.stockQuantity < reqItem.quantity) {
        const msg = `Stock kam hai! "${product.nameUr || product.nameEn}" sirf ${product.stockQuantity} ${product.unit} mojood hai.`;
        pushEvt({
          eventType: "STOCK_VALIDATION",
          operationName: "check_stock",
          status: "failed",
          messageUrdu: `\u0627\u0633\u0679\u0627\u06A9 \u06A9\u0645 \u06C1\u06D2! ${product.nameUr} \u0635\u0631\u0641 ${product.stockQuantity} ${product.unit} \u0645\u0648\u062C\u0648\u062F \u06C1\u06D2`,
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
    let customer;
    if (payload.paymentType === "UDHAAR") {
      if (!payload.customerId) {
        const msg = "Udhaar ke liye gahak (customer) ka naam zaroori hai.";
        pushEvt({
          eventType: "CUSTOMER_VALIDATION",
          operationName: "validate_customer",
          status: "failed",
          messageUrdu: "\u0627\u062F\u06BE\u0627\u0631 \u06A9\u06D2 \u0644\u06CC\u06D2 \u06AF\u0627\u06C1\u06A9 \u06A9\u0627 \u0646\u0627\u0645 \u0636\u0631\u0648\u0631\u06CC \u06C1\u06D2",
          messageEn: msg,
          error: msg
        });
        return { status: 400, body: { ok: false, error: msg, events } };
      }
      customer = store.customers.find((c) => c.id === payload.customerId);
      if (!customer) {
        const msg = "Customer record mein nahi mila.";
        pushEvt({
          eventType: "CUSTOMER_LOOKUP",
          operationName: "lookup_customer",
          status: "failed",
          messageUrdu: "\u06AF\u0627\u06C1\u06A9 \u0631\u06CC\u06A9\u0627\u0631\u0688 \u0645\u06CC\u06BA \u0646\u06C1\u06CC\u06BA \u0645\u0644\u0627",
          messageEn: msg,
          error: msg
        });
        return { status: 404, body: { ok: false, error: msg, events } };
      }
      const projectedBalance = customer.totalUdhaar + totalAmount;
      if (customer.creditLimit > 0 && projectedBalance > customer.creditLimit) {
        const msg = `${customer.nameRoman} ki udhaar had (Limit: Rs. ${customer.creditLimit.toLocaleString("en-PK")}) se barh rahi hai!`;
        pushEvt({
          eventType: "CREDIT_LIMIT_CHECK",
          operationName: "check_credit_limit",
          status: "failed",
          messageUrdu: `${customer.nameUr} \u06A9\u06CC \u0627\u062F\u06BE\u0627\u0631 \u062D\u062F \u067E\u0648\u0631\u06CC \u06C1\u0648 \u0686\u06A9\u06CC \u06C1\u06D2`,
          messageEn: msg,
          entityRef: customer.id,
          error: msg
        });
        return { status: 400, body: { ok: false, error: msg, events } };
      }
    } else if (payload.customerId) {
      customer = store.customers.find((c) => c.id === payload.customerId);
    }
    const now = /* @__PURE__ */ new Date();
    const formattedDate = `Today, ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    const invoiceNumber = `INV-${1095 + store.sales.length}`;
    const summary = saleItems.map((i) => `${i.productName} ${i.quantity}${i.unit === "packet" || i.unit === "piece" ? " " + i.unit : i.unit}`).join(", ");
    const newSale = {
      id: `sale-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      storeId,
      invoiceNumber,
      customerId: customer?.id,
      customerName: customer?.nameRoman,
      items: saleItems,
      totalAmount,
      paymentType: payload.paymentType,
      cashPaid: payload.paymentType === "CASH" ? totalAmount : 0,
      udhaarAmount: payload.paymentType === "UDHAAR" ? totalAmount : 0,
      createdAt: formattedDate,
      summary
    };
    pushEvt({
      eventType: "STOCK_UPDATING",
      operationName: "update_inventory",
      status: "running",
      messageUrdu: "\u0627\u0633\u0679\u0627\u06A9 \u0627\u067E\u0688\u06CC\u0679 \u06C1\u0648 \u0631\u06C1\u0627 \u06C1\u06D2",
      messageEn: "Updating inventory..."
    });
    const newMovements = [];
    store.products = store.products.map((p) => {
      const sold = resolvedItems.find((i) => i.product.id === p.id);
      if (!sold) return p;
      const newStock = p.stockQuantity - sold.quantity;
      newMovements.push({
        id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        storeId,
        productId: p.id,
        productName: p.nameRoman,
        type: "SALE",
        quantityChange: -sold.quantity,
        previousStock: p.stockQuantity,
        newStock,
        referenceId: newSale.id,
        notes: `${invoiceNumber} (${payload.paymentType})`,
        createdAt: formattedDate
      });
      return { ...p, stockQuantity: newStock };
    });
    if (payload.paymentType === "UDHAAR" && customer) {
      pushEvt({
        eventType: "KHATA_UPDATING",
        operationName: "update_khata",
        status: "running",
        messageUrdu: "\u06A9\u06BE\u0627\u062A\u06C1 \u0627\u067E\u0688\u06CC\u0679 \u06C1\u0648 \u0631\u06C1\u0627 \u06C1\u06D2",
        messageEn: "Updating customer khata...",
        entityRef: customer.id
      });
      const newBalance = customer.totalUdhaar + totalAmount;
      store.customers = store.customers.map(
        (c) => c.id === customer.id ? { ...c, totalUdhaar: newBalance, lastTransactionAt: formattedDate } : c
      );
      const entry = {
        id: `khata-${Date.now()}`,
        storeId,
        customerId: customer.id,
        customerName: customer.nameRoman,
        type: "DEBIT_SALE",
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
      eventType: "SALE_COMPLETED",
      operationName: "commit_sale",
      status: "completed",
      messageUrdu: `\u062A\u0645\u0627\u0645 \u062A\u0628\u062F\u06CC\u0644\u06CC\u0627\u06BA \u0645\u062D\u0641\u0648\u0638 \u06C1\u0648\u06AF\u0626\u06CC\u06BA (${summary} \u2014 Rs. ${totalAmount.toLocaleString("en-PK")})`,
      messageEn: `All changes saved (${summary} \u2014 Rs. ${totalAmount.toLocaleString("en-PK")})`,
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
async function recordPaymentOnServer(storeId, payload) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: "Store not found" } };
    const actionId = payload.actionId || `pay-${Date.now()}`;
    const events = [];
    const pushEvt = (partial) => {
      events.push(emitExecutionEvent(storeId, { actionId, ...partial }));
    };
    if (payload.actionId && store.processedActionIds.includes(payload.actionId)) {
      const msg = "Yeh wasooli pehle hi darj ho chuki hai (Duplicate prevented).";
      pushEvt({
        eventType: "IDEMPOTENCY_CHECK",
        operationName: "check_duplicate",
        status: "failed",
        messageUrdu: "\u06CC\u06C1 \u0648\u0635\u0648\u0644\u06CC \u067E\u06C1\u0644\u06D2 \u06C1\u06CC \u0645\u062D\u0641\u0648\u0638 \u06C1\u0648 \u0686\u06A9\u06CC \u06C1\u06D2",
        messageEn: msg,
        error: msg
      });
      return { status: 409, body: { ok: false, error: msg, events } };
    }
    const customer = store.customers.find((c) => c.id === payload.customerId);
    if (!customer) {
      const msg = "Customer record nahi mila.";
      pushEvt({
        eventType: "CUSTOMER_LOOKUP",
        operationName: "lookup_customer",
        status: "failed",
        messageUrdu: "\u06AF\u0627\u06C1\u06A9 \u0631\u06CC\u06A9\u0627\u0631\u0688 \u0645\u06CC\u06BA \u0646\u06C1\u06CC\u06BA \u0645\u0644\u0627",
        messageEn: msg,
        error: msg
      });
      return { status: 404, body: { ok: false, error: msg, events } };
    }
    if (!payload.amount || payload.amount <= 0 || !Number.isFinite(payload.amount)) {
      const msg = "Raqam 0 se zyada honi chahiye.";
      pushEvt({
        eventType: "PAYMENT_VALIDATION",
        operationName: "validate_amount",
        status: "failed",
        messageUrdu: "\u0631\u0642\u0645 \u0635\u0641\u0631 \u0633\u06D2 \u0632\u06CC\u0627\u062F\u06C1 \u06C1\u0648\u0646\u06CC \u0686\u0627\u06C1\u06CC\u06D2",
        messageEn: msg,
        error: msg
      });
      return { status: 400, body: { ok: false, error: msg, events } };
    }
    pushEvt({
      eventType: "PAYMENT_RECORDING",
      operationName: "record_payment",
      status: "running",
      messageUrdu: "\u0648\u0635\u0648\u0644\u06CC \u06A9\u06BE\u0627\u062A\u06D2 \u0645\u06CC\u06BA \u062F\u0631\u062C \u06C1\u0648 \u0631\u06C1\u06CC \u06C1\u06D2",
      messageEn: "Recording payment in khata...",
      entityRef: customer.id
    });
    const amount = Math.round(payload.amount);
    const formattedDate = `Today, ${(/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    const newBalance = Math.max(0, customer.totalUdhaar - amount);
    const actualReduction = customer.totalUdhaar - newBalance;
    store.customers = store.customers.map(
      (c) => c.id === customer.id ? { ...c, totalUdhaar: newBalance, lastTransactionAt: formattedDate } : c
    );
    const paymentRecord = {
      id: `pmt-${Date.now()}`,
      storeId,
      customerId: customer.id,
      customerName: customer.nameRoman,
      amount,
      referenceActionId: payload.actionId,
      createdAt: formattedDate
    };
    const entry = {
      id: `khata-${Date.now()}`,
      storeId,
      customerId: customer.id,
      customerName: customer.nameRoman,
      type: "CREDIT_PAYMENT",
      amount,
      balanceAfter: newBalance,
      referenceSaleId: paymentRecord.id,
      description: "Naqad Wasooli (Payment Received)",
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
      eventType: "PAYMENT_COMPLETED",
      operationName: "commit_payment",
      status: "completed",
      messageUrdu: `${customer.nameUr} \u0633\u06D2 ${amount.toLocaleString("en-PK")} \u0631\u0648\u067E\u06D2 \u0648\u0635\u0648\u0644\u06CC \u0645\u062D\u0641\u0648\u0638 \u06C1\u0648\u06AF\u0626\u06CC (\u0628\u0627\u0642\u06CC: ${newBalance.toLocaleString("en-PK")} \u0631\u0648\u067E\u06D2)`,
      messageEn: `Payment of Rs. ${amount.toLocaleString("en-PK")} saved (Remaining: Rs. ${newBalance.toLocaleString("en-PK")})`,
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
async function restockProductOnServer(storeId, payload) {
  return withLock(async () => {
    const db = readDb();
    const store = db.stores[storeId];
    if (!store) return { status: 404, body: { ok: false, error: "Store not found" } };
    const actionId = payload.actionId || `restock-${Date.now()}`;
    const events = [];
    const pushEvt = (partial) => {
      events.push(emitExecutionEvent(storeId, { actionId, ...partial }));
    };
    if (payload.actionId && store.processedActionIds.includes(payload.actionId)) {
      const msg = "Yeh restock pehle hi darj ho chuka hai (Duplicate prevented).";
      pushEvt({
        eventType: "IDEMPOTENCY_CHECK",
        operationName: "check_duplicate",
        status: "failed",
        messageUrdu: "\u06CC\u06C1 \u0627\u0633\u0679\u0627\u06A9 \u067E\u06C1\u0644\u06D2 \u06C1\u06CC \u0634\u0627\u0645\u0644 \u06C1\u0648 \u0686\u06A9\u0627 \u06C1\u06D2",
        messageEn: msg,
        error: msg
      });
      return { status: 409, body: { ok: false, error: msg, events } };
    }
    const product = store.products.find((p) => p.id === payload.productId);
    if (!product) {
      const msg = "Product nahi mila.";
      pushEvt({
        eventType: "PRODUCT_LOOKUP",
        operationName: "lookup_product",
        status: "failed",
        messageUrdu: "\u067E\u0631\u0648\u0688\u06A9\u0679 \u0688\u06CC\u0679\u0627\u0628\u06CC\u0633 \u0645\u06CC\u06BA \u0646\u06C1\u06CC\u06BA \u0645\u0644\u0627",
        messageEn: msg,
        error: msg
      });
      return { status: 404, body: { ok: false, error: msg, events } };
    }
    if (!payload.quantity || payload.quantity <= 0 || !Number.isFinite(payload.quantity)) {
      const msg = "Quantity 0 se zyada honi chahiye.";
      pushEvt({
        eventType: "RESTOCK_VALIDATION",
        operationName: "validate_quantity",
        status: "failed",
        messageUrdu: "\u0645\u0642\u062F\u0627\u0631 \u0635\u0641\u0631 \u0633\u06D2 \u0632\u06CC\u0627\u062F\u06C1 \u06C1\u0648\u0646\u06CC \u0686\u0627\u06C1\u06CC\u06D2",
        messageEn: msg,
        error: msg
      });
      return { status: 400, body: { ok: false, error: msg, events } };
    }
    pushEvt({
      eventType: "INVENTORY_UPDATING",
      operationName: "update_inventory",
      status: "running",
      messageUrdu: "\u0627\u0646\u0648\u06CC\u0646\u0679\u0631\u06CC \u0627\u067E\u0688\u06CC\u0679 \u06C1\u0648 \u0631\u06C1\u06CC \u06C1\u06D2",
      messageEn: "Updating inventory...",
      entityRef: product.id
    });
    const addedQty = Math.round(payload.quantity);
    const previousStock = product.stockQuantity;
    const newStock = previousStock + addedQty;
    const formattedDate = `Today, ${(/* @__PURE__ */ new Date()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    store.products = store.products.map(
      (p) => p.id === payload.productId ? { ...p, stockQuantity: newStock } : p
    );
    const movement = {
      id: `mov-${Date.now()}`,
      storeId,
      productId: product.id,
      productName: product.nameRoman,
      type: "RESTOCK",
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
      eventType: "RESTOCK_COMPLETED",
      operationName: "commit_restock",
      status: "completed",
      messageUrdu: `${product.nameUr || product.nameRoman} \u0627\u0633\u0679\u0627\u06A9 \u06A9\u0627\u0645\u06CC\u0627\u0628\u06CC \u0633\u06D2 \u0627\u067E\u0688\u06CC\u0679 \u06C1\u0648\u06AF\u06CC\u0627 (\u0646\u06CC\u0627 \u0627\u0633\u0679\u0627\u06A9: ${newStock} ${product.unit})`,
      messageEn: `${product.nameRoman} stock updated successfully (New stock: ${newStock} ${product.unit})`,
      entityRef: movement.id
    });
    return {
      status: 200,
      body: {
        ok: true,
        product: store.products.find((p) => p.id === payload.productId),
        movement,
        events,
        products: store.products,
        state: publicStoreState(store)
      }
    };
  });
}

// server/tools.ts
var BUSINESS_TOOLS = [
  {
    name: "get_inventory",
    description: "Read current store inventory, package sizes, conversion factors, and low-stock items.",
    mutatesDb: false,
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string" },
        lowStockOnly: { type: "boolean" }
      }
    }
  },
  {
    name: "update_inventory",
    description: "Restock or adjust product inventory with normalized unit validation and movement logging.",
    mutatesDb: true,
    inputSchema: {
      type: "object",
      properties: {
        actionId: { type: "string" },
        productId: { type: "string" },
        quantity: { type: "number" },
        unit: { type: "string" }
      },
      required: ["productId", "quantity"]
    }
  },
  {
    name: "create_sale",
    description: "Create an atomic cash or credit sale, decrement inventory, and record inventory movements.",
    mutatesDb: true,
    inputSchema: {
      type: "object",
      properties: {
        actionId: { type: "string" },
        customerId: { type: "string" },
        paymentType: { type: "string", enum: ["CASH", "UDHAAR"] },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              productId: { type: "string" },
              quantity: { type: "number" }
            },
            required: ["productId", "quantity"]
          }
        }
      },
      required: ["actionId", "paymentType", "items"]
    }
  },
  {
    name: "update_khata",
    description: "Read or reconcile customer khata ledger entries against stored customer balance.",
    mutatesDb: false,
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" }
      },
      required: ["customerId"]
    }
  },
  {
    name: "record_customer_payment",
    description: "Record a customer cash payment (wasooli), create a credit ledger entry, and reduce outstanding udhaar.",
    mutatesDb: true,
    inputSchema: {
      type: "object",
      properties: {
        actionId: { type: "string" },
        customerId: { type: "string" },
        amount: { type: "number" }
      },
      required: ["customerId", "amount"]
    }
  },
  {
    name: "get_customer_ledger",
    description: "Fetch customer balance, credit limit, and ledger history from the database.",
    mutatesDb: false,
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" }
      },
      required: ["customerId"]
    }
  },
  {
    name: "get_daily_sales",
    description: "Fetch today total sales amount and recent invoices from the database.",
    mutatesDb: false,
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "get_low_stock_products",
    description: "Fetch all products where current stock is less than or equal to 4 units (the standard kiryana low stock threshold) and calculate recommended reorders.",
    mutatesDb: false,
    inputSchema: {
      type: "object",
      properties: {
        threshold: { type: "number", description: "Stock threshold (defaults to 4)" }
      }
    }
  },
  {
    name: "verify_transaction",
    description: "Verify that a committed sale, payment, or inventory movement is persisted and reconciled.",
    mutatesDb: false,
    inputSchema: {
      type: "object",
      properties: {
        referenceId: { type: "string" },
        kind: { type: "string", enum: ["SALE", "RESTOCK", "PAYMENT"] }
      },
      required: ["referenceId", "kind"]
    }
  },
  {
    name: "generate_supplier_order_draft",
    description: "Analyze low-stock items and recent sales velocity to prepare an editable supplier reorder draft.",
    mutatesDb: false,
    inputSchema: {
      type: "object",
      properties: {
        supplierName: { type: "string" },
        supplierPhone: { type: "string" }
      }
    }
  }
];
async function runBusinessTool(storeId, toolName, args) {
  const timestamp = (/* @__PURE__ */ new Date()).toISOString();
  const db = readDb();
  const store = db.stores[storeId];
  if (!store) {
    return {
      ok: false,
      error: "Unauthorized or unknown store",
      trace: { toolName, args, status: "failed", resultSummary: "Store not found", timestamp }
    };
  }
  switch (toolName) {
    case "get_inventory": {
      let list = store.products;
      if (args.productId) {
        list = list.filter((p) => p.id === args.productId);
      }
      const rawQuery = typeof args.productName === "string" && args.productName.trim() ? args.productName.trim() : typeof args.productQuery === "string" && args.productQuery.trim() ? args.productQuery.trim() : typeof args.query === "string" && args.query.trim() ? args.query.trim() : "";
      if (rawQuery) {
        const q = rawQuery.toLowerCase();
        list = list.filter(
          (p) => p.id.toLowerCase() === q || p.nameRoman.toLowerCase().includes(q) || p.nameEn.toLowerCase().includes(q) || p.nameUr.includes(rawQuery) || (p.aliases || []).some((a) => a.toLowerCase().includes(q) || q.includes(a.toLowerCase()))
        );
      }
      if (args.lowStockOnly) {
        list = list.filter((p) => (typeof p.stockQuantity === "number" ? p.stockQuantity : p.stock ?? 0) <= 4);
      }
      const lowStockItems = store.products.filter((p) => (typeof p.stockQuantity === "number" ? p.stockQuantity : p.stock ?? 0) <= 4).map((p) => ({
        id: p.id,
        nameRoman: p.nameRoman,
        nameUr: p.nameUr,
        stockQuantity: p.stockQuantity,
        minStockThreshold: 4,
        unit: p.inventoryUnit || p.unit
      }));
      return {
        ok: true,
        data: {
          products: list,
          lowStockCount: lowStockItems.length,
          lowStockItems
        },
        trace: {
          toolName,
          args,
          status: "success",
          resultSummary: `Returned ${list.length} product(s) (low stock count: ${lowStockItems.length})`,
          timestamp
        }
      };
    }
    case "get_low_stock_products": {
      const threshold = typeof args.threshold === "number" ? args.threshold : 4;
      const lowStockProducts = store.products.filter((p) => (typeof p.stockQuantity === "number" ? p.stockQuantity : p.stock ?? 0) <= threshold).sort((a, b) => a.stockQuantity - b.stockQuantity);
      return {
        ok: true,
        data: {
          threshold,
          lowStockCount: lowStockProducts.length,
          products: lowStockProducts.map((p) => ({
            id: p.id,
            nameRoman: p.nameRoman,
            nameUr: p.nameUr,
            stockQuantity: p.stockQuantity,
            unit: p.inventoryUnit || p.unit,
            costPrice: p.costPrice,
            sellingPrice: p.sellingPrice,
            isLowStock: true
          }))
        },
        trace: {
          toolName,
          args,
          status: "success",
          resultSummary: `Found ${lowStockProducts.length} low stock product(s) (stock <= ${threshold})`,
          timestamp
        }
      };
    }
    case "update_inventory": {
      const res = await restockProductOnServer(storeId, {
        actionId: args.actionId,
        productId: args.productId,
        quantity: Number(args.quantity),
        unit: args.unit
      });
      return {
        ok: res.status === 200,
        data: res.body,
        error: res.status === 200 ? void 0 : res.body.error,
        trace: {
          toolName,
          args,
          status: res.status === 200 ? "success" : "failed",
          resultSummary: res.status === 200 ? `Stock updated` : res.body.error,
          timestamp
        }
      };
    }
    case "create_sale": {
      const res = await executeSaleOnServer(storeId, {
        actionId: args.actionId,
        customerId: args.customerId,
        paymentType: args.paymentType,
        items: args.items
      });
      return {
        ok: res.status === 200,
        data: res.body,
        error: res.status === 200 ? void 0 : res.body.error,
        trace: {
          toolName,
          args,
          status: res.status === 200 ? "success" : "failed",
          resultSummary: res.status === 200 ? `Sale ${res.body.sale?.invoiceNumber} created` : res.body.error,
          timestamp
        }
      };
    }
    case "update_khata":
    case "get_customer_ledger": {
      let customer = args.customerId ? store.customers.find((c) => c.id === args.customerId) : void 0;
      const rawCustQuery = typeof args.customerName === "string" && args.customerName.trim() ? args.customerName.trim() : typeof args.customerQuery === "string" && args.customerQuery.trim() ? args.customerQuery.trim() : typeof args.query === "string" && args.query.trim() ? args.query.trim() : "";
      if (!customer && rawCustQuery) {
        const q = rawCustQuery.toLowerCase();
        const matches = store.customers.filter((c) => {
          const firstToken = c.nameRoman.toLowerCase().split(" ")[0];
          return c.nameRoman.toLowerCase().includes(q) || c.nameEn.toLowerCase().includes(q) || q.includes(c.nameRoman.toLowerCase()) || firstToken.length >= 3 && (q.includes(firstToken) || firstToken.includes(q)) || c.nameUr && (c.nameUr.includes(rawCustQuery) || rawCustQuery.includes(c.nameUr));
        });
        if (matches.length > 1) {
          return {
            ok: false,
            error: `Multiple customers matched "${rawCustQuery}": ${matches.map((m) => m.nameRoman).join(", ")}. Please ask the shopkeeper to clarify which customer.`,
            data: {
              ambiguous: true,
              matches: matches.map((m) => ({ id: m.id, nameRoman: m.nameRoman, nameUr: m.nameUr }))
            },
            trace: { toolName, args, status: "failed", resultSummary: "Ambiguous customer name", timestamp }
          };
        }
        customer = matches[0];
      }
      if (!customer && !args.customerId && !rawCustQuery) {
        return {
          ok: true,
          data: {
            totalUdhaarAmount: store.totalUdhaarAmount,
            customers: store.customers.map((c) => ({
              id: c.id,
              nameRoman: c.nameRoman,
              nameUr: c.nameUr,
              totalUdhaar: c.totalUdhaar,
              creditLimit: c.creditLimit
            }))
          },
          trace: {
            toolName,
            args,
            status: "success",
            resultSummary: `Returned ${store.customers.length} customer balance(s)`,
            timestamp
          }
        };
      }
      if (!customer) {
        return {
          ok: false,
          error: "Customer not found in this store",
          data: {
            availableCustomers: store.customers.map((c) => ({ id: c.id, nameRoman: c.nameRoman, nameUr: c.nameUr }))
          },
          trace: { toolName, args, status: "failed", resultSummary: "Customer not found", timestamp }
        };
      }
      const entries = store.khataEntries.filter((k) => k.customerId === customer.id);
      return {
        ok: true,
        data: {
          customer: {
            id: customer.id,
            nameRoman: customer.nameRoman,
            nameUr: customer.nameUr,
            totalUdhaar: customer.totalUdhaar,
            creditLimit: customer.creditLimit,
            lastTransactionAt: customer.lastTransactionAt
          },
          entries: entries.slice(0, 10)
        },
        trace: {
          toolName,
          args,
          status: "success",
          resultSummary: `${customer.nameRoman} balance: Rs. ${customer.totalUdhaar}`,
          timestamp
        }
      };
    }
    case "record_customer_payment": {
      const res = await recordPaymentOnServer(storeId, {
        actionId: args.actionId,
        customerId: args.customerId,
        amount: Number(args.amount)
      });
      return {
        ok: res.status === 200,
        data: res.body,
        error: res.status === 200 ? void 0 : res.body.error,
        trace: {
          toolName,
          args,
          status: res.status === 200 ? "success" : "failed",
          resultSummary: res.status === 200 ? `Payment recorded` : res.body.error,
          timestamp
        }
      };
    }
    case "get_daily_sales": {
      return {
        ok: true,
        data: {
          todaySalesAmount: store.todaySalesAmount,
          totalUdhaarAmount: store.totalUdhaarAmount,
          recentSalesCount: store.sales.length,
          recentSales: store.sales.slice(0, 8).map((s) => ({
            invoiceNumber: s.invoiceNumber,
            customerName: s.customerName || "Cash",
            summary: s.summary,
            totalAmount: s.totalAmount,
            paymentType: s.paymentType,
            createdAt: s.createdAt
          })),
          note: "Only today sales total and recent invoices are stored. Yesterday historical total is not separately tracked in this database."
        },
        trace: {
          toolName,
          args,
          status: "success",
          resultSummary: `Today's sales: Rs. ${store.todaySalesAmount}`,
          timestamp
        }
      };
    }
    case "verify_transaction": {
      const { referenceId, kind } = args;
      let verified = false;
      let detail = "Record not found";
      if (kind === "SALE") {
        const sale = store.sales.find((s) => s.id === referenceId);
        const movs = store.inventoryMovements.filter((m) => m.referenceId === referenceId);
        verified = Boolean(sale && movs.length > 0);
        detail = verified ? `Verified ${sale.invoiceNumber} + ${movs.length} inventory movement(s)` : "Sale or movement missing";
      } else if (kind === "RESTOCK") {
        const mov = store.inventoryMovements.find((m) => m.id === referenceId || m.referenceId === referenceId);
        verified = Boolean(mov);
        detail = verified ? `Verified restock movement (${mov.previousStock} -> ${mov.newStock})` : "Movement missing";
      } else if (kind === "PAYMENT") {
        const pmt = store.payments.find((p) => p.id === referenceId);
        const entry = store.khataEntries.find((k) => k.referenceSaleId === referenceId);
        verified = Boolean(pmt && entry);
        detail = verified ? `Verified payment Rs. ${pmt.amount} in ledger` : "Payment or ledger entry missing";
      }
      return {
        ok: verified,
        data: { verified, detail },
        error: verified ? void 0 : detail,
        trace: {
          toolName,
          args,
          status: verified ? "success" : "failed",
          resultSummary: detail,
          timestamp
        }
      };
    }
    case "generate_supplier_order_draft": {
      const lowStockProducts = store.products.filter((p) => (typeof p.stockQuantity === "number" ? p.stockQuantity : p.stock ?? 0) <= 4).sort((a, b) => a.stockQuantity - b.stockQuantity);
      const items = lowStockProducts.map((p) => {
        const recentSalesQty = store.sales.flatMap((s) => s.items).filter((i) => i.productId === p.id).reduce((sum, i) => sum + i.quantity, 0);
        const targetStock = Math.max(p.minStockThreshold * 2, p.minStockThreshold + recentSalesQty);
        const suggestedQuantity = Math.max(1, targetStock - p.stockQuantity);
        const estimatedCost = Math.round(suggestedQuantity * p.costPrice);
        return {
          productId: p.id,
          productName: p.nameRoman,
          productNameUr: p.nameUr,
          currentStock: p.stockQuantity,
          reorderThreshold: p.minStockThreshold,
          unit: p.inventoryUnit || p.unit,
          recentSalesQty,
          suggestedQuantity,
          unitCost: p.costPrice,
          estimatedCost
        };
      });
      const draft = {
        id: `draft-${Date.now()}`,
        storeId,
        storeName: store.storeName,
        supplierName: typeof args.supplierName === "string" ? args.supplierName : "",
        supplierPhone: typeof args.supplierPhone === "string" ? args.supplierPhone : "",
        items,
        totalEstimatedCost: items.reduce((sum, i) => sum + i.estimatedCost, 0),
        status: "DRAFT",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      return {
        ok: true,
        data: { draft },
        trace: {
          toolName,
          args,
          status: "success",
          resultSummary: `Prepared draft for ${items.length} low-stock item(s)`,
          timestamp
        }
      };
    }
    default:
      return {
        ok: false,
        error: `Unknown tool: ${toolName}`,
        trace: { toolName, args, status: "failed", resultSummary: "Unknown tool", timestamp }
      };
  }
}

// server/liveAgent.ts
import crypto2 from "node:crypto";
import { GoogleGenAI, Modality, ActivityHandling, Type } from "@google/genai";
var LIVE_MODEL = "gemini-3.8-live";
var LIVE_VOICE_NAME = "Orus";
var TOKEN_RATE_WINDOW_MS = 5 * 60 * 1e3;
var TOKEN_MAX_PER_WINDOW = 15;
var PENDING_ACTION_TTL_MS = 5 * 60 * 1e3;
var CALL_DEDUP_TTL_MS = 10 * 60 * 1e3;
var tokenRateMap = /* @__PURE__ */ new Map();
function checkLiveTokenRateLimit(storeId) {
  const now = Date.now();
  const timestamps = (tokenRateMap.get(storeId) || []).filter((ts) => now - ts < TOKEN_RATE_WINDOW_MS);
  if (timestamps.length >= TOKEN_MAX_PER_WINDOW) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((TOKEN_RATE_WINDOW_MS - (now - oldest)) / 1e3));
    tokenRateMap.set(storeId, timestamps);
    return { allowed: false, retryAfterSec };
  }
  timestamps.push(now);
  tokenRateMap.set(storeId, timestamps);
  return { allowed: true };
}
function buildMunshiLiveSystemInstruction(storeName) {
  return [
    `You are Munshi.ai ("Munshi Sahib"), a real-time, respectful, Pakistani Urdu-speaking digital assistant for "${storeName}" (a Pakistani kiryana / general store).`,
    "",
    "LANGUAGE & PERSONALITY:",
    '- Always speak naturally in polite Pakistani Urdu (using "Aap", e.g., "Ji bilkul", "Aap ki aaj ki sale...", "Kya main confirm kar doon?").',
    "- Understand Pakistani Urdu, Roman Urdu, English, and mixed Urdu-English shopkeeping terms (e.g., udhaar, khata, wasooli, restock, kilo, packet, litre, cheeni, atta, tel, doodh).",
    "- Keep spoken answers concise, clear, warm, and natural \u2014 like a trustworthy Pakistani shop munshi. Avoid long speeches or robotic phrasing.",
    '- Speak rupee amounts clearly in Urdu (e.g., "chaubees hazaar aath so pachaas rupay" or "300 rupay").',
    "- NEVER invent, guess, or fabricate sales figures, stock counts, prices, customer balances, or yesterday's totals. Always call the backend tools first and report ONLY the real values returned by the backend.",
    "- If the database does not track a requested metric (for example, yesterday's separate sales total), honestly say so in polite Urdu instead of guessing.",
    "",
    "STRICT TOOL & CONFIRMATION RULES:",
    "- For read-only questions (sales, stock, low-stock items, customer udhaar/khata, supplier reorder draft), call the appropriate read-only tool immediately (get_daily_sales, get_inventory, get_customer_ledger, update_khata, generate_supplier_order_draft) and answer directly from the tool output.",
    "- For ANY financial or inventory mutation (create_sale, update_inventory, record_customer_payment):",
    '  1. FIRST call the tool with confirmationMode: "PREVIEW". The backend validates customer, product, unit conversion (e.g. Atta 5kg packet vs kg), available stock, credit limit, and calculates the exact rupee total.',
    '  2. Read the exact backend preview details aloud to the shopkeeper and ask for explicit confirmation (e.g., "Ahmed ko 2 kilo cheeni udhaar deni hai, kul 300 rupay ban rahe hain. Kya main confirm kar doon?"). NEVER claim a transaction succeeded during PREVIEW.',
    '  3. ONLY after the shopkeeper explicitly confirms ("haan", "ji", "confirm kar do", "theek hai"), call the SAME tool with confirmationMode: "CONFIRM" and the exact pendingActionId returned from PREVIEW.',
    '  4. If the shopkeeper rejects or cancels ("nahi", "cancel", "rehne do"), call the SAME tool with confirmationMode: "CANCEL" and the pendingActionId, then confirm nothing was changed.',
    "  5. After CONFIRM returns EXECUTED_AND_VERIFIED, speak the actual verified outcome (invoice/new stock/new balance).",
    "- If a tool returns ambiguous matches or an unknown customer/product or unit mismatch, ask the shopkeeper to clarify clearly and NEVER guess."
  ].join("\n");
}
function getLiveToolDeclarations() {
  return [
    {
      name: "get_inventory",
      description: "Read real store inventory from the database. Can check all items, filter by productId or product name query (Urdu/Roman Urdu/English), or list only low-stock items.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          productId: { type: Type.STRING, description: "Optional exact product ID." },
          query: { type: Type.STRING, description: 'Optional product name in Urdu, Roman Urdu, or English (e.g. "atta", "cheeni", "oil").' },
          lowStockOnly: { type: Type.BOOLEAN, description: "Set true to return only items at or below their reorder threshold." }
        }
      }
    },
    {
      name: "get_daily_sales",
      description: "Read today total sales amount, total udhaar, and recent sales invoices from the database.",
      parameters: {
        type: Type.OBJECT,
        properties: {}
      }
    },
    {
      name: "get_customer_ledger",
      description: "Read a customer udhaar balance, credit limit, and recent khata ledger entries by customerId or customerName. Omit both to list all customers and total udhaar.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          customerId: { type: Type.STRING, description: "Optional exact customer ID." },
          customerName: { type: Type.STRING, description: 'Customer name in Urdu, Roman Urdu, or English (e.g. "Ahmed", "Bilal").' }
        }
      }
    },
    {
      name: "update_khata",
      description: "Read and reconcile customer khata ledger entries against stored customer balance.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          customerId: { type: Type.STRING, description: "Optional exact customer ID." },
          customerName: { type: Type.STRING, description: "Optional customer name." }
        }
      }
    },
    {
      name: "create_sale",
      description: 'Create a CASH or UDHAAR sale. MUST be called with confirmationMode="PREVIEW" first to validate stock/customer/prices and generate a pendingActionId; only call with confirmationMode="CONFIRM" and pendingActionId after explicit shopkeeper approval, or "CANCEL" if rejected.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          confirmationMode: {
            type: Type.STRING,
            enum: ["PREVIEW", "CONFIRM", "CANCEL"],
            description: "Always PREVIEW first. Use CONFIRM only after user explicitly says yes; CANCEL if user says no."
          },
          pendingActionId: {
            type: Type.STRING,
            description: "Required when confirmationMode is CONFIRM or CANCEL. Exact ID returned by PREVIEW."
          },
          customerName: {
            type: Type.STRING,
            description: "Customer name (required for UDHAAR sales)."
          },
          customerId: {
            type: Type.STRING,
            description: "Optional exact customer ID."
          },
          paymentType: {
            type: Type.STRING,
            enum: ["CASH", "UDHAAR"],
            description: "Payment method: CASH or UDHAAR."
          },
          items: {
            type: Type.ARRAY,
            description: "Items to sell (required for PREVIEW).",
            items: {
              type: Type.OBJECT,
              properties: {
                productId: { type: Type.STRING },
                productName: { type: Type.STRING, description: "Product name e.g. cheeni, oil, atta, milk, bread." },
                quantity: { type: Type.NUMBER, description: "Numeric quantity requested by shopkeeper." },
                unit: { type: Type.STRING, description: "Spoken unit e.g. kg, litre, packet, piece." }
              },
              required: ["quantity"]
            }
          }
        },
        required: ["confirmationMode"]
      }
    },
    {
      name: "update_inventory",
      description: 'Restock/add inventory for a product with server-side unit conversion (e.g. 5 kg atta = 1 packet). MUST use confirmationMode="PREVIEW" first, then "CONFIRM" with pendingActionId after explicit user approval, or "CANCEL".',
      parameters: {
        type: Type.OBJECT,
        properties: {
          confirmationMode: {
            type: Type.STRING,
            enum: ["PREVIEW", "CONFIRM", "CANCEL"],
            description: "Always PREVIEW first. Use CONFIRM only after explicit approval."
          },
          pendingActionId: {
            type: Type.STRING,
            description: "Exact pendingActionId returned by PREVIEW (required for CONFIRM/CANCEL)."
          },
          productId: { type: Type.STRING },
          productName: { type: Type.STRING, description: "Product name e.g. atta, cheeni, milk." },
          quantity: { type: Type.NUMBER, description: "Quantity to add." },
          unit: { type: Type.STRING, description: "Unit spoken by user e.g. kg, packet, litre." }
        },
        required: ["confirmationMode"]
      }
    },
    {
      name: "record_customer_payment",
      description: 'Record customer cash payment (wasooli) reducing their udhaar balance. MUST use confirmationMode="PREVIEW" first, then "CONFIRM" with pendingActionId after explicit user approval, or "CANCEL".',
      parameters: {
        type: Type.OBJECT,
        properties: {
          confirmationMode: {
            type: Type.STRING,
            enum: ["PREVIEW", "CONFIRM", "CANCEL"],
            description: "Always PREVIEW first. Use CONFIRM only after explicit approval."
          },
          pendingActionId: {
            type: Type.STRING,
            description: "Exact pendingActionId returned by PREVIEW (required for CONFIRM/CANCEL)."
          },
          customerId: { type: Type.STRING },
          customerName: { type: Type.STRING, description: "Customer name e.g. Ahmed, Bilal." },
          amount: { type: Type.NUMBER, description: "Rupee amount paid by the customer." }
        },
        required: ["confirmationMode"]
      }
    },
    {
      name: "verify_transaction",
      description: "Verify that a committed sale, restock, or payment is persisted in the store database.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          referenceId: { type: Type.STRING, description: "Sale ID, movement ID, or payment ID." },
          kind: { type: Type.STRING, enum: ["SALE", "RESTOCK", "PAYMENT"] }
        },
        required: ["referenceId", "kind"]
      }
    },
    {
      name: "generate_supplier_order_draft",
      description: "Analyze low-stock products and recent sales to prepare an editable supplier reorder draft (does not send automatically).",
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
async function createLiveEphemeralToken(apiKey, storeId, storeName) {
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
    httpOptions: { apiVersion: "v1alpha" }
  });
  const now = Date.now();
  const expireTime = new Date(now + 20 * 60 * 1e3).toISOString();
  const newSessionExpireTime = new Date(now + 2 * 60 * 1e3).toISOString();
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
            languageCodes: ["ur-PK", "en-PK"]
          },
          outputAudioTranscription: {
            languageCodes: ["ur-PK", "en-PK"]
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
      body: { ok: false, error: "Failed to create Gemini Live ephemeral token." }
    };
  }
  const sessionId = `live-${crypto2.randomBytes(8).toString("hex")}`;
  return {
    status: 200,
    body: {
      ok: true,
      token: token.name,
      model: LIVE_MODEL,
      apiVersion: "v1alpha",
      sessionId,
      storeName,
      expiresAt: expireTime,
      newSessionExpiresAt: newSessionExpireTime
    }
  };
}

// server/firebaseAdmin.ts
import fs2 from "node:fs";
import path2 from "node:path";
import { initializeApp, getApps, cert, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
var adminApp = null;
var initAttempted = false;
var initError;
function getAdminApp() {
  if (adminApp) return adminApp;
  if (initAttempted) return null;
  initAttempted = true;
  try {
    if (getApps().length > 0) {
      adminApp = getApps()[0];
      return adminApp;
    }
    const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
    const gacPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (rawServiceAccount) {
      const parsed = rawServiceAccount.trim().startsWith("{") ? JSON.parse(rawServiceAccount) : JSON.parse(fs2.readFileSync(path2.resolve(rawServiceAccount), "utf8"));
      if (parsed.private_key && typeof parsed.private_key === "string") {
        parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
      }
      adminApp = initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || "munshi-ai-devfest-343ba"
      });
      return adminApp;
    }
    if (gacPath && fs2.existsSync(gacPath)) {
      const resolvedPath = path2.resolve(gacPath);
      const parsed = JSON.parse(fs2.readFileSync(resolvedPath, "utf8"));
      adminApp = initializeApp({
        credential: parsed.private_key && parsed.client_email ? cert(parsed) : applicationDefault(),
        projectId: parsed.project_id || "munshi-ai-devfest-343ba"
      });
      return adminApp;
    }
    initError = "Firebase Admin SDK service account not configured (set FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS).";
    return null;
  } catch (err) {
    initError = err?.message || "Failed to initialize Firebase Admin SDK";
    return null;
  }
}
async function mintFirebaseCustomToken(verifiedStoreId) {
  const app = getAdminApp();
  if (!app) {
    return {
      configured: false,
      error: initError || "Firebase Admin SDK is not configured."
    };
  }
  try {
    const customToken = await getAuth(app).createCustomToken(verifiedStoreId, {
      storeId: verifiedStoreId
    });
    return { configured: true, token: customToken };
  } catch (err) {
    return {
      configured: true,
      error: err?.message || "Failed to mint Firebase custom token"
    };
  }
}

// server/munshiApiHandler.ts
function readJsonBody(req) {
  const preParsed = req.body;
  if (preParsed !== void 0 && preParsed !== null) {
    if (typeof preParsed === "string") {
      try {
        return Promise.resolve(JSON.parse(preParsed || "{}"));
      } catch {
        return Promise.resolve({});
      }
    }
    if (typeof preParsed === "object") {
      return Promise.resolve(preParsed);
    }
  }
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(raw || "{}"));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}
function sendJson(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}
function extractToken(req) {
  const headerToken = req.headers["x-store-token"];
  if (typeof headerToken === "string" && headerToken.trim()) {
    return headerToken.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const url = req.url || "";
  const qIdx = url.indexOf("token=");
  if (qIdx !== -1) {
    return decodeURIComponent(url.slice(qIdx + 6).split("&")[0]);
  }
  return void 0;
}
async function requireAuth(req, res) {
  const token = extractToken(req);
  const auth = await authenticateToken(token);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: "Unauthorized: Valid store session token required." });
    return null;
  }
  return auth;
}
function attachMunshiMiddleware(middlewares, apiKey) {
  middlewares.use("/api/health", async (req, res, next) => {
    if (req.method !== "GET") return next();
    sendJson(res, 200, {
      ok: true,
      service: "munshi-ai-api",
      geminiConfigured: Boolean(apiKey || process.env.GEMINI_API_KEY),
      firebaseConfigured: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS),
      liveModel: LIVE_MODEL,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  middlewares.use("/api/auth/login", async (req, res, next) => {
    if (req.method !== "POST") return next();
    try {
      const body = await readJsonBody(req);
      const result = await loginStore(body.storeId, body.pin);
      if (result.status === 200 && result.body.ok && "storeId" in result.body && result.body.storeId) {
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
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || "Login failed" });
    }
  });
  middlewares.use("/api/auth/firebase-token", async (req, res, next) => {
    if (req.method !== "POST") return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const fbToken = await mintFirebaseCustomToken(auth.storeId);
    if (!fbToken.configured) {
      sendJson(res, 503, {
        ok: false,
        firebaseAuthConfigured: false,
        error: fbToken.error || "Firebase Admin SDK is not configured on the server."
      });
      return;
    }
    if (!fbToken.token) {
      sendJson(res, 500, {
        ok: false,
        firebaseAuthConfigured: true,
        error: fbToken.error || "Failed to mint Firebase custom token."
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
  middlewares.use("/api/auth/me", async (req, res, next) => {
    if (req.method !== "GET") return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    sendJson(res, 200, { ok: true, ...auth });
  });
  middlewares.use("/api/tools", async (req, res, next) => {
    if (req.method !== "GET") return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    sendJson(res, 200, {
      ok: true,
      storeId: auth.storeId,
      tools: BUSINESS_TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters
      }))
    });
  });
  middlewares.use("/api/tools/execute", async (req, res, next) => {
    if (req.method !== "POST") return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    try {
      const body = await readJsonBody(req);
      const result = await runBusinessTool(body.toolName, body.args || {}, auth.storeId);
      sendJson(res, 200, { ok: true, storeId: auth.storeId, result });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err?.message || "Tool execution failed" });
    }
  });
  middlewares.use("/api/live-token", async (req, res, next) => {
    if (req.method !== "POST") return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const effectiveKey = apiKey || process.env.GEMINI_API_KEY;
    if (!effectiveKey) {
      sendJson(res, 500, { ok: false, error: "GEMINI_API_KEY is not configured on the server." });
      return;
    }
    try {
      const tokenData = await createLiveEphemeralToken(effectiveKey, auth.storeId);
      sendJson(res, 200, { ok: true, ...tokenData });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || "Failed to create ephemeral token." });
    }
  });
  middlewares.use("/api/state", async (req, res, next) => {
    if (req.method !== "GET") return next();
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const state = getPublicState(auth.storeId);
    sendJson(res, 200, { ok: true, storeId: auth.storeId, state });
  });
}
async function handleMunshiApiRequest(req, res, apiKey = process.env.GEMINI_API_KEY) {
  const routes = [];
  attachMunshiMiddleware(
    {
      use: (routePath, handler2) => {
        routes.push({ prefix: routePath, handler: handler2 });
      }
    },
    apiKey
  );
  const rawUrl = req.url || "/";
  const pathname = rawUrl.split("?")[0];
  const sortedRoutes = [...routes].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const route of sortedRoutes) {
    if (pathname === route.prefix || pathname.startsWith(route.prefix + "/")) {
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

// api/index.ts
function resolveOriginalUrl(req) {
  const matchedPath = req.headers["x-matched-path"] || req.headers["x-vercel-matched-path"] || req.headers["x-original-url"] || req.headers["x-forwarded-uri"];
  if (matchedPath && matchedPath.startsWith("/api")) {
    return matchedPath;
  }
  if (req.query?.path) {
    const segments = Array.isArray(req.query.path) ? req.query.path.join("/") : req.query.path;
    return `/api/${segments}`;
  }
  const rawUrl = req.url || "/api";
  if (!rawUrl.startsWith("/api")) {
    return `/api${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;
  }
  return rawUrl;
}
async function handler(req, res) {
  try {
    req.url = resolveOriginalUrl(req);
    await handleMunshiApiRequest(req, res);
  } catch (err) {
    console.error("[Vercel Serverless Handler Error]:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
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
export {
  handler as default
};
