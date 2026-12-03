import type {
  Product,
  Customer,
  InterpretedAction,
  PaymentType,
  BusinessIntent,
  ClarificationOption,
  ToolCallTrace
} from '../types';

export interface StructuredAiOutput {
  intent: BusinessIntent;
  customerId?: string;
  customerQuery?: string;
  paymentType?: PaymentType;
  paymentAmount?: number;
  items?: Array<{
    productId?: string;
    productQuery?: string;
    quantity?: number;
    unit?: string;
  }>;
}

const URDU_NUMBER_WORDS: Array<[RegExp, number]> = [
  [/\b(aik|ek|one)\b|ایک/i, 1],
  [/\b(do|two)\b|دو/i, 2],
  [/\b(teen|three)\b|تین/i, 3],
  [/\b(chaar|char|four)\b|چار/i, 4],
  [/\b(paanch|panch|five)\b|پانچ/i, 5],
  [/\b(chhay|chay|six)\b|چھ/i, 6],
  [/\b(saat|seven)\b|سات/i, 7],
  [/\b(aath|eight)\b|آٹھ/i, 8],
  [/\b(nau|nine)\b|نو/i, 9],
  [/\b(das|ten)\b|دس/i, 10],
  [/\b(aadha|adha|half)\b|آدھا/i, 0.5]
];

const UNIT_CANONICAL_MAP: Record<string, string> = {
  kg: 'kg',
  kilo: 'kg',
  kilogram: 'kg',
  کلو: 'kg',
  g: 'g',
  gram: 'g',
  گرام: 'g',
  l: 'litre',
  litre: 'litre',
  liter: 'litre',
  لیٹر: 'litre',
  packet: 'packet',
  packets: 'packet',
  pkt: 'packet',
  pack: 'packet',
  پیکٹ: 'packet',
  پیکٹس: 'packet',
  piece: 'piece',
  pc: 'piece',
  pcs: 'piece',
  dana: 'piece',
  عدد: 'piece',
  dozen: 'dozen',
  darjan: 'dozen',
  درجن: 'dozen',
  carton: 'carton',
  کارٹن: 'carton'
};

const DEFAULT_ALIASES: Record<string, string[]> = {
  'prod-cheeni': ['cheeni', 'chini', 'sugar', 'shakar', 'چینی'],
  'prod-oil': ['oil', 'cooking oil', 'tel', 'tail', 'آئل', 'تیل', 'کوکنگ آئل'],
  'prod-atta-5kg': ['atta', 'aata', 'ata', 'flour', 'آٹا', 'اٹا', 'آٹے', 'اٹے'],
  'prod-milk-1l': ['milk', 'doodh', 'dudh', 'دودھ'],
  'prod-bread': ['bread', 'double roti', 'roti', 'ڈبل روٹی'],
  'prod-tea': ['tea', 'chai', 'patti', 'tapal', 'چائے', 'پتی'],
  'prod-rice-5kg': ['rice', 'chawal', 'basmati', 'چاول'],
  'prod-daal-chana': ['daal', 'dal', 'chana', 'daal chana', 'دال', 'دال چنا'],
  'prod-ghee-1kg': ['ghee', 'dalda', 'گھی'],
  'prod-surf': ['surf', 'detergent', 'washing powder', 'سرف'],
  'prod-soap': ['soap', 'sabun', 'lifebuoy', 'صابن']
};

export class AiMunshiService {
  static normalizeUnitName(rawUnit?: string): string | undefined {
    if (!rawUnit) return undefined;
    const clean = rawUnit.toLowerCase().trim();
    return UNIT_CANONICAL_MAP[clean];
  }

  /**
   * Normalize requested quantity & unit into the product's inventory tracking unit.
   * Prevents confusing "5kg packet" with "5 packets".
   */
  static normalizeQuantityForProduct(
    product: Product,
    requestedQty: number,
    rawUnit?: string
  ): {
    ok: boolean;
    normalizedQuantity?: number;
    requestedUnit?: string;
    conversionNote?: string;
    errorEn?: string;
    errorUr?: string;
  } {
    const invUnit = product.inventoryUnit || product.unit;
    if (!rawUnit) {
      return { ok: true, normalizedQuantity: requestedQty, requestedUnit: invUnit };
    }

    const canonical = this.normalizeUnitName(rawUnit);
    if (!canonical) {
      return {
        ok: false,
        errorEn: `Unit "${rawUnit}" support nahi hai. Barah-e-karam ${invUnit} mein batayein.`,
        errorUr: `یونٹ "${rawUnit}" درست نہیں۔ براہ کرم ${invUnit} میں بتائیں۔`
      };
    }

    if (canonical === invUnit) {
      return { ok: true, normalizedQuantity: requestedQty, requestedUnit: canonical };
    }

    // Conversion: e.g. Atta 5kg (inventoryUnit: 'packet', packageUnit: 'kg', conversionFactor: 5)
    if (invUnit === 'packet' && product.packageUnit && product.conversionFactor && product.conversionFactor > 0) {
      let effectiveRequestedInPkgUnit: number | null = null;
      if (canonical === product.packageUnit) {
        effectiveRequestedInPkgUnit = requestedQty;
      } else if (canonical === 'kg' && product.packageUnit === 'g') {
        effectiveRequestedInPkgUnit = requestedQty * 1000;
      } else if (canonical === 'g' && product.packageUnit === 'kg') {
        effectiveRequestedInPkgUnit = requestedQty / 1000;
      }

      if (effectiveRequestedInPkgUnit !== null) {
        const packets = effectiveRequestedInPkgUnit / product.conversionFactor;
        if (!Number.isInteger(packets) || packets <= 0) {
          return {
            ok: false,
            errorEn: `${product.nameRoman} ${product.packageSize}${product.packageUnit} ke packet mein aata hai; ${requestedQty} ${canonical} poora packet nahi banta. Kitne packets chahiye?`,
            errorUr: `${product.nameUr || product.nameRoman} ${product.packageSize}${product.packageUnit} کے پیکٹ میں آتا ہے؛ ${requestedQty} ${canonical} پورا پیکٹ نہیں بنتا۔ کتنے پیکٹس درکار ہیں؟`
          };
        }
        return {
          ok: true,
          normalizedQuantity: packets,
          requestedUnit: canonical,
          conversionNote: `${requestedQty} ${canonical} = ${packets} ${invUnit} (${product.packageSize}${product.packageUnit}/${invUnit})`
        };
      }
    }

    // Conversion: e.g. 1L Milk packet -> litre when packageUnit is 'litre'
    if (invUnit === 'litre' && canonical === 'packet' && product.packageUnit === 'litre' && product.conversionFactor && product.conversionFactor > 0) {
      const litres = requestedQty * product.conversionFactor;
      return {
        ok: true,
        normalizedQuantity: litres,
        requestedUnit: canonical,
        conversionNote: `${requestedQty} packet = ${litres} ${invUnit}`
      };
    }

    return {
      ok: false,
      errorEn: `${product.nameRoman} ${invUnit} mein track hota hai, ${canonical} mein nahi. Barah-e-karam ${invUnit} mein batayein.`,
      errorUr: `${product.nameUr || product.nameRoman} ${invUnit} میں ٹریک ہوتا ہے، ${canonical} میں نہیں۔`
    };
  }

  static extractQuantity(text: string): number | null {
    // Prefer numbers not immediately glued inside product name like "5kg" if there is a separate qty,
    // or extract the leading/quantity number cleanly.
    const digitMatch = text.match(/(\d+(?:\.\d+)?)/);
    if (digitMatch) {
      const val = parseFloat(digitMatch[1]);
      return Number.isFinite(val) && val > 0 ? val : null;
    }

    for (const [pattern, val] of URDU_NUMBER_WORDS) {
      if (pattern.test(text)) {
        return val;
      }
    }

    return null;
  }

  static extractUnit(text: string): { unit?: string; unsupported?: string } {
    const lower = text.toLowerCase();
    const unsupportedMatch = lower.match(/\b(metre|meter|meters|km|kilometer|inch|foot|feet|gallon|ounce)\b/);
    if (unsupportedMatch) {
      return { unsupported: unsupportedMatch[1] };
    }

    const unitMatch = lower.match(
      /\b(kg|kilo|kilogram|g|gram|litre|liter|l|packets|packet|pkt|pack|piece|pc|pcs|dana|dozen|darjan|carton)\b|کلو|گرام|لیٹر|پیکٹس|پیکٹ|درجن/
    );
    if (unitMatch) {
      return { unit: unitMatch[0] };
    }
    return {};
  }

  private static getProductTerms(product: Product): string[] {
    const terms = new Set<string>();
    const add = (s?: string) => {
      if (s && s.trim()) terms.add(s.trim().toLowerCase());
    };
    add(product.nameEn);
    add(product.nameRoman);
    add(product.nameUr);
    product.aliases?.forEach(add);
    DEFAULT_ALIASES[product.id]?.forEach(add);

    const stopWords = new Set([
      '1kg', '5kg', '1l', '500g', 'packet', 'packets', 'pack', 'kg', 'kilo',
      'litre', 'liter', 'gram', 'grams', 'piece', 'pieces', 'and', 'the',
      'کلو', 'لیٹر', 'پیکٹ', 'پیکٹس', 'گرام', 'عدد', 'اور', 'کی', 'کا', 'کے'
    ]);
    for (const field of [product.nameEn, product.nameRoman, product.nameUr]) {
      if (!field) continue;
      for (const word of field.toLowerCase().split(/[\s()]+/)) {
        if (word.length >= 3 && !stopWords.has(word) && !/^\d+$/.test(word)) {
          terms.add(word);
        }
      }
    }
    return Array.from(terms);
  }

  static resolveProduct(
    query: string,
    products: Product[]
  ): { match?: Product; ambiguous?: Product[]; notFound?: boolean } {
    const lower = query.toLowerCase().trim();
    if (!lower) return { notFound: true };

    const exact = products.find(
      p =>
        p.id.toLowerCase() === lower ||
        p.nameRoman.toLowerCase() === lower ||
        p.nameEn.toLowerCase() === lower ||
        p.nameUr === query.trim()
    );
    if (exact) return { match: exact };

    const scored: Array<{ product: Product; score: number }> = [];
    for (const product of products) {
      const terms = this.getProductTerms(product);
      let bestScore = 0;
      for (const term of terms) {
        if (term === lower) {
          bestScore = Math.max(bestScore, 100);
        } else if (lower.includes(term)) {
          bestScore = Math.max(bestScore, 80 + term.length);
        } else if (term.includes(lower) && lower.length >= 3) {
          bestScore = Math.max(bestScore, 60 + lower.length);
        }
      }
      if (bestScore > 0) {
        scored.push({ product, score: bestScore });
      }
    }

    if (scored.length === 0) return { notFound: true };
    scored.sort((a, b) => b.score - a.score);

    const topScore = scored[0].score;
    const tied = scored.filter(s => topScore - s.score <= 5 && s.product.id !== scored[0].product.id);
    if (tied.length > 0) {
      return { ambiguous: [scored[0].product, ...tied.map(t => t.product)] };
    }

    return { match: scored[0].product };
  }

  static extractAllProductsFromText(
    text: string,
    products: Product[]
  ): {
    resolved: Array<{ product: Product; quantity: number | null; unit?: string; unsupportedUnit?: string }>;
    ambiguous?: Product[];
  } {
    const lower = text.toLowerCase();
    const hits: Array<{ product: Product; index: number; termLength: number }> = [];

    for (const product of products) {
      const terms = this.getProductTerms(product);
      let bestIdx = -1;
      let bestLen = 0;
      for (const term of terms) {
        const idx = lower.indexOf(term);
        if (idx !== -1 && term.length > bestLen) {
          bestIdx = idx;
          bestLen = term.length;
        }
      }
      if (bestIdx !== -1) {
        hits.push({ product, index: bestIdx, termLength: bestLen });
      }
    }

    if (hits.length === 0) {
      return { resolved: [] };
    }

    hits.sort((a, b) => a.index - b.index);
    const sameSpot = hits.filter(h => Math.abs(h.index - hits[0].index) <= 2 && h.termLength === hits[0].termLength);
    if (sameSpot.length > 1) {
      return { resolved: [], ambiguous: sameSpot.map(s => s.product) };
    }

    const resolved = hits.map((hit, idx) => {
      const start = idx === 0 ? 0 : Math.max(0, hit.index - 18);
      const end = idx + 1 < hits.length ? hits[idx + 1].index : text.length;
      const segment = text.slice(start, Math.min(end, hit.index + hit.termLength + 20));
      const qty = this.extractQuantity(segment) ?? this.extractQuantity(text);
      const unitInfo = this.extractUnit(segment.trim() ? segment : text);
      return {
        product: hit.product,
        quantity: qty,
        unit: unitInfo.unit || this.extractUnit(text).unit,
        unsupportedUnit: unitInfo.unsupported || this.extractUnit(text).unsupported
      };
    });

    return { resolved };
  }

  static resolveCustomer(
    query: string,
    customers: Customer[]
  ): { match?: Customer; ambiguous?: Customer[] } {
    const lower = query.toLowerCase().trim();
    if (!lower) return {};

    const matches = customers.filter(c => {
      const en = c.nameEn.toLowerCase();
      const roman = c.nameRoman.toLowerCase();
      const ur = c.nameUr;
      const firstToken = roman.split(' ')[0];
      return (
        lower.includes(en) ||
        lower.includes(roman) ||
        (ur && query.includes(ur)) ||
        (firstToken.length >= 3 && lower.includes(firstToken))
      );
    });

    if (matches.length === 1) return { match: matches[0] };
    if (matches.length > 1) return { ambiguous: matches };
    return {};
  }

  static classifyIntent(text: string): BusinessIntent {
    const lower = text.toLowerCase();

    if (/aaj.*kitn[ia].*sale|today.*sale|total\s+sale|آج.*کتنی.*فروخت|آج.*سیل/.test(lower)) {
      return 'SALES_QUERY';
    }

    if (/stock\s*check|kitna.*baqi|kitna.*stock|stock\s*kitna|kitna\s*bacha|کتنا.*باقی|کتنا.*سٹاک|اسٹاک\s*چیک/.test(lower)) {
      return 'INVENTORY_QUERY';
    }

    if (/khata\s*dikhao|kitna\s*udhaar|hisaab|hisab|کھاتہ\s*دکھاؤ|کتنا\s*ادھار/.test(lower)) {
      return 'CUSTOMER_LEDGER_QUERY';
    }

    if (/wasool|de\s*diye|pesay\s*diye|rupay\s*diye|jama\s*karwa|payment\s*received|وصول|دے\s*دیے/.test(lower)) {
      return 'CUSTOMER_PAYMENT';
    }

    if (
      /stock\s*mein|add\s*kar|daal\s*do|shamil\s*kar|restock|mangwa|order|اسٹاک\s*میں\s*شامل|سٹاک\s*میں|ایڈ\s*کرو|منگوا/.test(lower) &&
      !/udhaar|udhar|khatay|khata|ادھار|کھاتے/.test(lower)
    ) {
      return 'RESTOCK';
    }

    if (/udhaar|udhar|khatay|khata|likh\s*do|ادھار|کھاتے/.test(lower)) {
      return 'CREDIT_SALE';
    }

    if (/de\s*do|bech\s*do|sale|cash|naqad|نقد|دے\s*دو|بیچ\s*دو/.test(lower)) {
      return 'SALE';
    }

    return 'UNKNOWN';
  }

  private static buildClarification(
    rawInput: string,
    reasonEn: string,
    reasonUr: string,
    options?: ClarificationOption[],
    toolCalls?: ToolCallTrace[],
    modelUsed?: string
  ): InterpretedAction {
    return {
      id: `act-${Date.now()}`,
      intent: 'CLARIFICATION_NEEDED',
      items: [],
      paymentType: 'CASH',
      totalAmount: 0,
      confirmationText: reasonEn,
      confirmationTextUrdu: reasonUr,
      rawInput,
      needsConfirmation: false,
      needsClarification: true,
      clarificationOptions: options,
      errorReason: reasonEn,
      toolCalls,
      modelUsed
    };
  }

  static interpretCommand(
    rawText: string,
    products: Product[],
    customers: Customer[],
    todaySalesAmount = 0
  ): InterpretedAction {
    const text = rawText.trim();
    const intent = this.classifyIntent(text);
    const customerRes = this.resolveCustomer(text, customers);

    if (customerRes.ambiguous) {
      return this.buildClarification(
        text,
        'Ek se zyada gahak milte julte hain. Barah-e-karam sahi gahak chunein.',
        'ایک سے زیادہ گاہک ملتے جلتے ہیں۔ براہ کرم صحیح گاہک منتخب کریں۔',
        customerRes.ambiguous.map(c => ({ id: c.id, label: `${c.nameRoman} (${c.nameUr})`, kind: 'customer' }))
      );
    }

    if (intent === 'SALES_QUERY') {
      const answerEn = `Aaj ki total sale Rs. ${todaySalesAmount.toLocaleString('en-PK')} hai.`;
      const answerUr = `آج کی کل فروخت ${todaySalesAmount.toLocaleString('en-PK')} روپے ہے۔`;
      return {
        id: `act-${Date.now()}`,
        intent: 'SALES_QUERY',
        items: [],
        paymentType: 'CASH',
        totalAmount: todaySalesAmount,
        confirmationText: answerEn,
        confirmationTextUrdu: answerUr,
        queryAnswer: answerEn,
        queryAnswerUrdu: answerUr,
        rawInput: text,
        needsConfirmation: false
      };
    }

    if (intent === 'CUSTOMER_LEDGER_QUERY') {
      if (!customerRes.match) {
        return this.buildClarification(
          text,
          'Gahak ka naam nahi mila. Kis gahak ka khata dekhna hai?',
          'گاہک کا نام نہیں ملا۔ کس گاہک کا کھاتہ دیکھنا ہے؟',
          customers.map(c => ({ id: c.id, label: `${c.nameRoman} (${c.nameUr})`, kind: 'customer' }))
        );
      }
      const c = customerRes.match;
      const answerEn = `${c.nameRoman} ke zimme kul udhaar Rs. ${c.totalUdhaar.toLocaleString('en-PK')} hai.`;
      const answerUr = `${c.nameUr || c.nameRoman} کے ذمے کل ادھار ${c.totalUdhaar.toLocaleString('en-PK')} روپے ہے۔`;
      return {
        id: `act-${Date.now()}`,
        intent: 'CUSTOMER_LEDGER_QUERY',
        customer: c,
        items: [],
        paymentType: 'UDHAAR',
        totalAmount: c.totalUdhaar,
        confirmationText: answerEn,
        confirmationTextUrdu: answerUr,
        queryAnswer: answerEn,
        queryAnswerUrdu: answerUr,
        rawInput: text,
        needsConfirmation: false
      };
    }

    if (intent === 'CUSTOMER_PAYMENT') {
      if (!customerRes.match) {
        return this.buildClarification(
          text,
          'Wasooli ke liye gahak ka naam database mein nahi mila.',
          'وصولی کے لیے گاہک کا نام ڈیٹابیس میں نہیں ملا۔'
        );
      }
      const amount = this.extractQuantity(text);
      if (!amount || amount <= 0) {
        return this.buildClarification(
          text,
          `Barah-e-karam batayein ${customerRes.match.nameRoman} ne kitne rupay diye hain?`,
          `براہ کرم بتائیں ${customerRes.match.nameUr} نے کتنے روپے دیے ہیں؟`
        );
      }
      const c = customerRes.match;
      return {
        id: `act-${Date.now()}`,
        intent: 'CUSTOMER_PAYMENT',
        customer: c,
        items: [],
        paymentType: 'CASH',
        totalAmount: Math.round(amount),
        confirmationText: `Kya ${c.nameRoman} se Rs. ${Math.round(amount).toLocaleString('en-PK')} wasooli darj kar doon?`,
        confirmationTextUrdu: `کیا ${c.nameUr || c.nameRoman} سے ${Math.round(amount).toLocaleString('en-PK')} روپے وصولی درج کر دوں؟`,
        rawInput: text,
        needsConfirmation: true
      };
    }

    const extracted = this.extractAllProductsFromText(text, products);
    if (extracted.ambiguous) {
      return this.buildClarification(
        text,
        'Ek se zyada products milte julte hain. Barah-e-karam muntakhib karein:',
        'ایک سے زیادہ اشیاء ملتی جلتی ہیں۔ براہ کرم منتخب کریں:',
        extracted.ambiguous.map(p => ({ id: p.id, label: `${p.nameRoman} (${p.nameUr})`, kind: 'product' }))
      );
    }

    if (extracted.resolved.length === 0) {
      return this.buildClarification(
        text,
        'Yeh product dukan ke database mein nahi mila. Barah-e-karam sahi product ka naam likhein ya bolein.',
        'یہ پروڈکٹ دکان کے ڈیٹابیس میں نہیں ملا۔ براہ کرم صحیح نام بتائیں۔'
      );
    }

    const badUnit = extracted.resolved.find(r => r.unsupportedUnit);
    if (badUnit) {
      return this.buildClarification(
        text,
        `Unit "${badUnit.unsupportedUnit}" support nahi hai. Barah-e-karam kg, litre ya packet mein batayein.`,
        `یونٹ "${badUnit.unsupportedUnit}" درست نہیں۔ براہ کرم کلو، لیٹر یا پیکٹ میں بتائیں۔`
      );
    }

    if (intent === 'INVENTORY_QUERY') {
      const target = extracted.resolved[0].product;
      const invUnit = target.inventoryUnit || target.unit;
      const answerEn = `${target.nameRoman} ka mojooda stock ${target.stockQuantity} ${invUnit} hai.`;
      const answerUr = `${target.nameUr || target.nameRoman} کا موجودہ سٹاک ${target.stockQuantity} ${invUnit} ہے۔`;
      return {
        id: `act-${Date.now()}`,
        intent: 'INVENTORY_QUERY',
        items: [{ product: target, quantity: target.stockQuantity, unitPrice: target.sellingPrice, subtotal: 0 }],
        paymentType: 'CASH',
        totalAmount: 0,
        confirmationText: answerEn,
        confirmationTextUrdu: answerUr,
        queryAnswer: answerEn,
        queryAnswerUrdu: answerUr,
        rawInput: text,
        needsConfirmation: false
      };
    }

    const missingQty = extracted.resolved.find(r => r.quantity === null || r.quantity <= 0);
    if (missingQty) {
      return this.buildClarification(
        text,
        `Barah-e-karam ${missingQty.product.nameRoman} ki miqdar (quantity) batayein.`,
        `براہ کرم ${missingQty.product.nameUr || missingQty.product.nameRoman} کی مقدار بتائیں۔`
      );
    }

    // Normalize each item against its packageSize & inventoryUnit
    const normalizedItems: InterpretedAction['items'] = [];
    for (const r of extracted.resolved) {
      const norm = this.normalizeQuantityForProduct(r.product, r.quantity!, r.unit);
      if (!norm.ok || !norm.normalizedQuantity) {
        return this.buildClarification(
          text,
          norm.errorEn || 'Unit conversion error',
          norm.errorUr || 'یونٹ کی تبدیلی میں مسئلہ'
        );
      }
      normalizedItems.push({
        product: r.product,
        quantity: norm.normalizedQuantity,
        requestedQuantity: r.quantity!,
        requestedUnit: norm.requestedUnit,
        conversionNote: norm.conversionNote,
        unitPrice: r.product.sellingPrice,
        subtotal: Math.round(norm.normalizedQuantity * r.product.sellingPrice)
      });
    }

    if (intent === 'RESTOCK') {
      const item = normalizedItems[0];
      const invUnit = item.product.inventoryUnit || item.product.unit;
      const convText = item.conversionNote ? ` (${item.conversionNote})` : '';
      return {
        id: `act-${Date.now()}`,
        intent: 'RESTOCK',
        items: normalizedItems,
        paymentType: 'CASH',
        totalAmount: 0,
        confirmationText: `${item.product.nameRoman} ke stock mein ${item.quantity} ${invUnit}${convText} add kar doon?`,
        confirmationTextUrdu: `کیا ${item.product.nameUr || item.product.nameRoman} کے اسٹاک میں ${item.quantity} ${invUnit} شامل کر دوں؟`,
        rawInput: text,
        needsConfirmation: true
      };
    }

    const effectiveIntent: BusinessIntent = intent === 'CREDIT_SALE' ? 'CREDIT_SALE' : 'SALE';
    const paymentType: PaymentType = effectiveIntent === 'CREDIT_SALE' ? 'UDHAAR' : 'CASH';

    if (paymentType === 'UDHAAR' && !customerRes.match) {
      return this.buildClarification(
        text,
        'Udhaar ke liye gahak (customer) ka naam database mein nahi mila. Kis ke khatay mein likhna hai?',
        'ادھار کے لیے گاہک کا نام نہیں ملا۔ کس کے کھاتے میں لکھنا ہے؟',
        customers.map(c => ({ id: c.id, label: `${c.nameRoman} (${c.nameUr})`, kind: 'customer' }))
      );
    }

    const totalAmount = normalizedItems.reduce((sum, i) => sum + i.subtotal, 0);
    const customer = customerRes.match;

    let confirmationText = '';
    let confirmationTextUrdu = '';
    if (paymentType === 'UDHAAR' && customer) {
      confirmationText = `${customer.nameRoman} ke khatay mein Rs. ${totalAmount.toLocaleString('en-PK')} add kar doon?`;
      confirmationTextUrdu = `کیا ${customer.nameUr || customer.nameRoman} کے کھاتے میں ${totalAmount.toLocaleString('en-PK')} روپے جمع کر دوں؟`;
    } else if (customer) {
      confirmationText = `${customer.nameRoman} ki sale Rs. ${totalAmount.toLocaleString('en-PK')} (Cash) darj kar dein?`;
      confirmationTextUrdu = `کیا ${customer.nameUr || customer.nameRoman} کی نقد فروخت ${totalAmount.toLocaleString('en-PK')} روپے درج کر دیں؟`;
    } else {
      confirmationText = `Rs. ${totalAmount.toLocaleString('en-PK')} ki naqad sale confirm karein?`;
      confirmationTextUrdu = `کیا ${totalAmount.toLocaleString('en-PK')} روپے کی نقد فروخت تصدیق کریں؟`;
    }

    return {
      id: `act-${Date.now()}`,
      intent: effectiveIntent,
      customer,
      items: normalizedItems,
      paymentType,
      totalAmount,
      confirmationText,
      confirmationTextUrdu,
      rawInput: text,
      needsConfirmation: true
    };
  }

  static async interpretCommandWithAI(
    rawText: string,
    products: Product[],
    customers: Customer[],
    todaySalesAmount = 0,
    storeToken = 'demo-al-rehman-session'
  ): Promise<InterpretedAction> {
    const text = rawText.trim();
    try {
      const response = await fetch('/api/munshi-interpret', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-store-token': storeToken
        },
        body: JSON.stringify({ rawText: text })
      });

      if (!response.ok) {
        return this.interpretCommand(text, products, customers, todaySalesAmount);
      }

      const payload = await response.json();
      if (!payload?.ok || !payload?.data) {
        return this.interpretCommand(text, products, customers, todaySalesAmount);
      }

      const data = payload.data as StructuredAiOutput;
      const modelUsed = payload.modelUsed as string | undefined;
      const toolCalls = (payload.toolCalls as ToolCallTrace[] | undefined) || [];

      if (data.intent === 'SALES_QUERY') {
        const answerEn = `Aaj ki total sale Rs. ${todaySalesAmount.toLocaleString('en-PK')} hai.`;
        const answerUr = `آج کی کل فروخت ${todaySalesAmount.toLocaleString('en-PK')} روپے ہے۔`;
        return {
          id: `act-${Date.now()}`,
          intent: 'SALES_QUERY',
          items: [],
          paymentType: 'CASH',
          totalAmount: todaySalesAmount,
          confirmationText: answerEn,
          confirmationTextUrdu: answerUr,
          queryAnswer: answerEn,
          queryAnswerUrdu: answerUr,
          rawInput: text,
          needsConfirmation: false,
          toolCalls,
          modelUsed
        };
      }

      // Customer resolution with ambiguity safety
      const customerFromText = this.resolveCustomer(text, customers);
      if (customerFromText.ambiguous) {
        return this.buildClarification(
          text,
          'Ek se zyada gahak milte julte hain. Barah-e-karam sahi gahak chunein.',
          'ایک سے زیادہ گاہک ملتے جلتے ہیں۔ براہ کرم صحیح گاہک منتخب کریں۔',
          customerFromText.ambiguous.map(c => ({ id: c.id, label: `${c.nameRoman} (${c.nameUr})`, kind: 'customer' })),
          toolCalls,
          modelUsed
        );
      }

      let resolvedCustomer: Customer | undefined = customerFromText.match;
      if (!resolvedCustomer && data.customerId) {
        resolvedCustomer = customers.find(c => c.id === data.customerId);
      }
      if (!resolvedCustomer && data.customerQuery) {
        const custQ = this.resolveCustomer(data.customerQuery, customers);
        if (custQ.ambiguous) {
          return this.buildClarification(
            text,
            'Ek se zyada gahak milte julte hain. Barah-e-karam sahi gahak chunein.',
            'ایک سے زیادہ گاہک ملتے جلتے ہیں۔ براہ کرم صحیح گاہک منتخب کریں۔',
            custQ.ambiguous.map(c => ({ id: c.id, label: `${c.nameRoman} (${c.nameUr})`, kind: 'customer' })),
            toolCalls,
            modelUsed
          );
        }
        resolvedCustomer = custQ.match;
      }

      if (data.intent === 'CUSTOMER_LEDGER_QUERY') {
        if (!resolvedCustomer) {
          return this.interpretCommand(text, products, customers, todaySalesAmount);
        }
        const answerEn = `${resolvedCustomer.nameRoman} ke zimme kul udhaar Rs. ${resolvedCustomer.totalUdhaar.toLocaleString('en-PK')} hai.`;
        const answerUr = `${resolvedCustomer.nameUr || resolvedCustomer.nameRoman} کے ذمے کل ادھار ${resolvedCustomer.totalUdhaar.toLocaleString('en-PK')} روپے ہے۔`;
        return {
          id: `act-${Date.now()}`,
          intent: 'CUSTOMER_LEDGER_QUERY',
          customer: resolvedCustomer,
          items: [],
          paymentType: 'UDHAAR',
          totalAmount: resolvedCustomer.totalUdhaar,
          confirmationText: answerEn,
          confirmationTextUrdu: answerUr,
          queryAnswer: answerEn,
          queryAnswerUrdu: answerUr,
          rawInput: text,
          needsConfirmation: false,
          toolCalls,
          modelUsed
        };
      }

      if (data.intent === 'CUSTOMER_PAYMENT') {
        if (!resolvedCustomer || !data.paymentAmount || data.paymentAmount <= 0) {
          return this.interpretCommand(text, products, customers, todaySalesAmount);
        }
        const amt = Math.round(data.paymentAmount);
        return {
          id: `act-${Date.now()}`,
          intent: 'CUSTOMER_PAYMENT',
          customer: resolvedCustomer,
          items: [],
          paymentType: 'CASH',
          totalAmount: amt,
          confirmationText: `Kya ${resolvedCustomer.nameRoman} se Rs. ${amt.toLocaleString('en-PK')} wasooli darj kar doon?`,
          confirmationTextUrdu: `کیا ${resolvedCustomer.nameUr || resolvedCustomer.nameRoman} سے ${amt.toLocaleString('en-PK')} روپے وصولی درج کر دوں؟`,
          rawInput: text,
          needsConfirmation: true,
          toolCalls,
          modelUsed
        };
      }

      const resolvedItems: InterpretedAction['items'] = [];
      for (const aiItem of data.items || []) {
        let prod = aiItem.productId ? products.find(p => p.id === aiItem.productId) : undefined;
        if (!prod && aiItem.productQuery) {
          const res = this.resolveProduct(aiItem.productQuery, products);
          if (res.ambiguous) {
            return this.buildClarification(
              text,
              'Ek se zyada products milte julte hain. Barah-e-karam muntakhib karein:',
              'ایک سے زیادہ اشیاء ملتی جلتی ہیں۔ براہ کرم منتخب کریں:',
              res.ambiguous.map(p => ({ id: p.id, label: `${p.nameRoman} (${p.nameUr})`, kind: 'product' })),
              toolCalls,
              modelUsed
            );
          }
          prod = res.match;
        }
        if (!prod) {
          return this.interpretCommand(text, products, customers, todaySalesAmount);
        }

        if (data.intent === 'INVENTORY_QUERY') {
          resolvedItems.push({
            product: prod,
            quantity: prod.stockQuantity,
            unitPrice: prod.sellingPrice,
            subtotal: 0
          });
          continue;
        }

        if (!aiItem.quantity || aiItem.quantity <= 0) {
          return this.interpretCommand(text, products, customers, todaySalesAmount);
        }

        const norm = this.normalizeQuantityForProduct(prod, aiItem.quantity, aiItem.unit);
        if (!norm.ok || !norm.normalizedQuantity) {
          return this.buildClarification(
            text,
            norm.errorEn || 'Unit conversion error',
            norm.errorUr || 'یونٹ کی تبدیلی میں مسئلہ',
            undefined,
            toolCalls,
            modelUsed
          );
        }

        resolvedItems.push({
          product: prod,
          quantity: norm.normalizedQuantity,
          requestedQuantity: aiItem.quantity,
          requestedUnit: norm.requestedUnit,
          conversionNote: norm.conversionNote,
          unitPrice: prod.sellingPrice,
          subtotal: Math.round(norm.normalizedQuantity * prod.sellingPrice)
        });
      }

      if (resolvedItems.length === 0) {
        return this.interpretCommand(text, products, customers, todaySalesAmount);
      }

      if (data.intent === 'INVENTORY_QUERY') {
        const target = resolvedItems[0].product;
        const invUnit = target.inventoryUnit || target.unit;
        const answerEn = `${target.nameRoman} ka mojooda stock ${target.stockQuantity} ${invUnit} hai.`;
        const answerUr = `${target.nameUr || target.nameRoman} کا موجودہ سٹاک ${target.stockQuantity} ${invUnit} ہے۔`;
        return {
          id: `act-${Date.now()}`,
          intent: 'INVENTORY_QUERY',
          items: resolvedItems,
          paymentType: 'CASH',
          totalAmount: 0,
          confirmationText: answerEn,
          confirmationTextUrdu: answerUr,
          queryAnswer: answerEn,
          queryAnswerUrdu: answerUr,
          rawInput: text,
          needsConfirmation: false,
          toolCalls,
          modelUsed
        };
      }

      if (data.intent === 'RESTOCK') {
        const item = resolvedItems[0];
        const invUnit = item.product.inventoryUnit || item.product.unit;
        const convText = item.conversionNote ? ` (${item.conversionNote})` : '';
        return {
          id: `act-${Date.now()}`,
          intent: 'RESTOCK',
          items: resolvedItems,
          paymentType: 'CASH',
          totalAmount: 0,
          confirmationText: `${item.product.nameRoman} ke stock mein ${item.quantity} ${invUnit}${convText} add kar doon?`,
          confirmationTextUrdu: `کیا ${item.product.nameUr || item.product.nameRoman} کے اسٹاک میں ${item.quantity} ${invUnit} شامل کر دوں؟`,
          rawInput: text,
          needsConfirmation: true,
          toolCalls,
          modelUsed
        };
      }

      const isUdhaar = data.intent === 'CREDIT_SALE' || data.paymentType === 'UDHAAR';
      if (isUdhaar && !resolvedCustomer) {
        return this.buildClarification(
          text,
          'Udhaar ke liye gahak (customer) ka naam database mein nahi mila.',
          'ادھار کے لیے گاہک کا نام نہیں ملا۔',
          customers.map(c => ({ id: c.id, label: `${c.nameRoman} (${c.nameUr})`, kind: 'customer' })),
          toolCalls,
          modelUsed
        );
      }

      const paymentType: PaymentType = isUdhaar ? 'UDHAAR' : 'CASH';
      const totalAmount = resolvedItems.reduce((acc, curr) => acc + curr.subtotal, 0);

      let confirmationText = '';
      let confirmationTextUrdu = '';
      if (paymentType === 'UDHAAR' && resolvedCustomer) {
        confirmationText = `${resolvedCustomer.nameRoman} ke khatay mein Rs. ${totalAmount.toLocaleString('en-PK')} add kar doon?`;
        confirmationTextUrdu = `کیا ${resolvedCustomer.nameUr || resolvedCustomer.nameRoman} کے کھاتے میں ${totalAmount.toLocaleString('en-PK')} روپے جمع کر دوں؟`;
      } else if (resolvedCustomer) {
        confirmationText = `${resolvedCustomer.nameRoman} ki sale Rs. ${totalAmount.toLocaleString('en-PK')} (Cash) darj kar dein?`;
        confirmationTextUrdu = `کیا ${resolvedCustomer.nameUr || resolvedCustomer.nameRoman} کی نقد فروخت ${totalAmount.toLocaleString('en-PK')} روپے درج کر دیں؟`;
      } else {
        confirmationText = `Rs. ${totalAmount.toLocaleString('en-PK')} ki naqad sale confirm karein?`;
        confirmationTextUrdu = `کیا ${totalAmount.toLocaleString('en-PK')} روپے کی نقد فروخت تصدیق کریں؟`;
      }

      return {
        id: `act-${Date.now()}`,
        intent: isUdhaar ? 'CREDIT_SALE' : 'SALE',
        customer: resolvedCustomer,
        items: resolvedItems,
        paymentType,
        totalAmount,
        confirmationText,
        confirmationTextUrdu,
        rawInput: text,
        needsConfirmation: true,
        toolCalls,
        modelUsed
      };
    } catch {
      return this.interpretCommand(text, products, customers, todaySalesAmount);
    }
  }
}
