import assert from 'node:assert/strict';

const BASE = 'http://localhost:5173';
const STORE_TOKEN = 'demo-al-rehman-session';

// Load AiMunshiService via Vite SSR or mirror deterministic + API call
// Since Node v24 strips types, we can import src/services/aiMunshiService.ts directly!
import { AiMunshiService } from '../src/services/aiMunshiService.ts';

async function getState(token = STORE_TOKEN) {
  const res = await fetch(`${BASE}/api/state`, {
    headers: { 'x-store-token': token }
  });
  const data = await res.json();
  assert.equal(res.status, 200);
  assert.equal(data.ok, true);
  return data.state;
}

async function resetDb(token = STORE_TOKEN) {
  const res = await fetch(`${BASE}/api/reset`, {
    method: 'POST',
    headers: { 'x-store-token': token }
  });
  const data = await res.json();
  assert.equal(res.status, 200);
  return data.state;
}

async function executeAction(action, token = STORE_TOKEN) {
  if (!action.needsConfirmation) {
    return { status: 200, body: { ok: true, readOnly: true } };
  }
  if (action.intent === 'RESTOCK') {
    const item = action.items[0];
    const res = await fetch(`${BASE}/api/restock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': token
      },
      body: JSON.stringify({
        actionId: action.id,
        productId: item.product.id,
        quantity: item.quantity,
        unit: item.requestedUnit || item.product.unit
      })
    });
    return { status: res.status, body: await res.json() };
  }
  if (action.intent === 'CUSTOMER_PAYMENT') {
    const res = await fetch(`${BASE}/api/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': token
      },
      body: JSON.stringify({
        actionId: action.id,
        customerId: action.customer.id,
        amount: action.totalAmount
      })
    });
    return { status: res.status, body: await res.json() };
  }
  const res = await fetch(`${BASE}/api/sales`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': token
    },
    body: JSON.stringify({
      actionId: action.id,
      customerId: action.customer?.id,
      paymentType: action.paymentType,
      items: action.items.map(i => ({ productId: i.product.id, quantity: i.quantity }))
    })
  });
  return { status: res.status, body: await res.json() };
}

async function runTests() {
  let passed = 0;
  const check = (name, fn) => async () => {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  };

  // Patch global fetch relative URLs for AiMunshiService.interpretCommandWithAI in Node
  const origFetch = globalThis.fetch;
  globalThis.fetch = (url, opts) => {
    const fullUrl = typeof url === 'string' && url.startsWith('/') ? `${BASE}${url}` : url;
    return origFetch(fullUrl, opts);
  };

  // --- 10 Required Commands ---
  await check('1. "5 kg atta stock mein add karo." -> RESTOCK Atta (5kg = 1 packet, 2->3)', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('5 kg atta stock mein add karo.', s.products, s.customers, s.todaySalesAmount, STORE_TOKEN);
    assert.equal(act.intent, 'RESTOCK');
    assert.equal(act.items[0].product.id, 'prod-atta-5kg');
    assert.equal(act.items[0].quantity, 1);
    const res = await executeAction(act);
    assert.equal(res.status, 200);
    assert.equal(res.body.product.stockQuantity, 3);
    assert.equal(res.body.state.products.find(p => p.id === 'prod-cheeni').stockQuantity, 45);
    assert.equal(res.body.movement.type, 'RESTOCK');
    assert.ok(res.body.events.some(e => e.status === 'completed'));
  })();

  await check('2. "5 kilo cheeni stock mein add karo." -> RESTOCK Cheeni', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('5 kilo cheeni stock mein add karo.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'RESTOCK');
    assert.equal(act.items[0].product.id, 'prod-cheeni');
    assert.equal(act.items[0].quantity, 5);
    const res = await executeAction(act);
    assert.equal(res.status, 200);
    assert.equal(res.body.product.stockQuantity, 50);
  })();

  await check('3. "Ahmed ko 2 kilo cheeni udhaar de do." -> CREDIT_SALE', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('Ahmed ko 2 kilo cheeni udhaar de do.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'CREDIT_SALE');
    assert.equal(act.customer.id, 'cust-ahmed');
    assert.equal(act.items[0].product.id, 'prod-cheeni');
    assert.equal(act.items[0].quantity, 2);
    assert.equal(act.paymentType, 'UDHAAR');
    assert.equal(act.totalAmount, 300);
    const res = await executeAction(act);
    assert.equal(res.status, 200);
    assert.equal(res.body.state.products.find(p => p.id === 'prod-cheeni').stockQuantity, 43);
    assert.equal(res.body.state.customers.find(c => c.id === 'cust-ahmed').totalUdhaar, 4500);
  })();

  await check('4. "Ahmed ko 1 litre oil cash mein de do." -> SALE (CASH)', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('Ahmed ko 1 litre oil cash mein de do.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'SALE');
    assert.equal(act.customer.id, 'cust-ahmed');
    assert.equal(act.items[0].product.id, 'prod-oil');
    assert.equal(act.items[0].quantity, 1);
    assert.equal(act.paymentType, 'CASH');
    const res = await executeAction(act);
    assert.equal(res.status, 200);
    assert.equal(res.body.state.products.find(p => p.id === 'prod-oil').stockQuantity, 17);
    assert.equal(res.body.state.customers.find(c => c.id === 'cust-ahmed').totalUdhaar, 4200);
  })();

  await check('5. "Ahmed ne 500 rupay diye." -> CUSTOMER_PAYMENT', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('Ahmed ne 500 rupay diye.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'CUSTOMER_PAYMENT');
    assert.equal(act.customer.id, 'cust-ahmed');
    assert.equal(act.totalAmount, 500);
    const res = await executeAction(act);
    assert.equal(res.status, 200);
    assert.equal(res.body.state.customers.find(c => c.id === 'cust-ahmed').totalUdhaar, 3700);
    assert.equal(res.body.payment.amount, 500);
  })();

  await check('6. "Kitna atta stock mein baqi hai?" -> INVENTORY_QUERY (read-only)', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('Kitna atta stock mein baqi hai?', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'INVENTORY_QUERY');
    assert.equal(act.items[0].product.id, 'prod-atta-5kg');
    assert.equal(act.needsConfirmation, false);
  })();

  await check('7. "Ahmed ka khata dikhao." -> CUSTOMER_LEDGER_QUERY (read-only)', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('Ahmed ka khata dikhao.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'CUSTOMER_LEDGER_QUERY');
    assert.equal(act.customer.id, 'cust-ahmed');
    assert.equal(act.needsConfirmation, false);
  })();

  await check('8. "Aaj ki total sale batao." -> SALES_QUERY (read-only)', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('Aaj ki total sale batao.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'SALES_QUERY');
    assert.equal(act.totalAmount, 24850);
    assert.equal(act.needsConfirmation, false);
  })();

  await check('9. "2 packet milk add karo." -> RESTOCK Milk', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('2 packet milk add karo.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'RESTOCK');
    assert.equal(act.items[0].product.id, 'prod-milk-1l');
    assert.equal(act.items[0].quantity, 2);
    const res = await executeAction(act);
    assert.equal(res.status, 200);
    assert.equal(res.body.product.stockQuantity, 16);
  })();

  await check('10. "Ahmed ko 15 kilo atta udhaar de do." -> CREDIT_SALE Atta (3 packets > 2 left, fails insufficient stock)', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('Ahmed ko 15 kilo atta udhaar de do.', s.products, s.customers, s.todaySalesAmount, STORE_TOKEN);
    assert.equal(act.intent, 'CREDIT_SALE');
    assert.equal(act.customer.id, 'cust-ahmed');
    assert.equal(act.items[0].product.id, 'prod-atta-5kg');
    assert.equal(act.items[0].quantity, 3);
    assert.equal(act.paymentType, 'UDHAAR');
    // Executing should fail cleanly because Atta only has 2 left!
    const res = await executeAction(act);
    assert.equal(res.status, 400);
    assert.equal(res.body.ok, false);
  })();

  // --- Urdu Script Variations & Mandatory Acceptance Test ---
  await check('11. Mandatory Acceptance Test (Roman + Urdu script): Atta 2->3->4, Cheeni stays 43', async () => {
    await resetDb();
    // Bring Cheeni to 43 via a 2kg sale
    const s0 = await getState();
    const prep = AiMunshiService.interpretCommand('Ahmed ko 2 kilo cheeni udhaar de do.', s0.products, s0.customers, s0.todaySalesAmount);
    await executeAction(prep);

    const sBefore = await getState();
    assert.equal(sBefore.products.find(p => p.id === 'prod-atta-5kg').stockQuantity, 2);
    assert.equal(sBefore.products.find(p => p.id === 'prod-cheeni').stockQuantity, 43);

    // Roman Urdu restock (5 kg = 1 packet)
    const actRoman = await AiMunshiService.interpretCommandWithAI('5 kg atta stock mein add karo.', sBefore.products, sBefore.customers, sBefore.todaySalesAmount, STORE_TOKEN);
    assert.equal(actRoman.intent, 'RESTOCK');
    assert.equal(actRoman.items[0].product.id, 'prod-atta-5kg');
    assert.equal(actRoman.items[0].quantity, 1);
    const resRoman = await executeAction(actRoman);
    assert.equal(resRoman.status, 200);
    assert.equal(resRoman.body.product.stockQuantity, 3);
    assert.equal(resRoman.body.state.products.find(p => p.id === 'prod-cheeni').stockQuantity, 43);

    // Urdu script restock (5 kg = 1 packet)
    const sMid = await getState();
    const actUrdu = await AiMunshiService.interpretCommandWithAI('پانچ کلو آٹا اسٹاک میں شامل کر دو۔', sMid.products, sMid.customers, sMid.todaySalesAmount, STORE_TOKEN);
    assert.equal(actUrdu.intent, 'RESTOCK');
    assert.equal(actUrdu.items[0].product.id, 'prod-atta-5kg');
    assert.equal(actUrdu.items[0].quantity, 1);
    const resUrdu = await executeAction(actUrdu);
    assert.equal(resUrdu.status, 200);
    assert.equal(resUrdu.body.product.stockQuantity, 4);
    assert.equal(resUrdu.body.state.products.find(p => p.id === 'prod-cheeni').stockQuantity, 43);
  })();

  // --- Edge Cases ---
  await check('12. Unknown product -> CLARIFICATION_NEEDED (never substitutes Cheeni)', async () => {
    const s = await resetDb();
    const act = await AiMunshiService.interpretCommandWithAI('10 kg saffron stock mein add karo.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'CLARIFICATION_NEEDED');
    assert.equal(act.needsConfirmation, false);
    assert.equal(act.items.length, 0);
  })();

  await check('13. Missing quantity -> CLARIFICATION_NEEDED', async () => {
    const s = await resetDb();
    const act = AiMunshiService.interpretCommand('atta stock mein add karo.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'CLARIFICATION_NEEDED');
    assert.equal(act.needsConfirmation, false);
  })();

  await check('14. Unsupported unit -> CLARIFICATION_NEEDED', async () => {
    const s = await resetDb();
    const act = AiMunshiService.interpretCommand('5 metre cheeni de do.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'CLARIFICATION_NEEDED');
    assert.equal(act.needsConfirmation, false);
  })();

  await check('15. Ambiguous product -> CLARIFICATION_NEEDED with options', async () => {
    const s = await resetDb();
    const twoAttas = [
      ...s.products,
      {
        id: 'prod-atta-10kg',
        nameEn: 'Atta 10kg',
        nameUr: 'آٹا 10 کلو',
        nameRoman: 'Atta 10kg',
        aliases: ['atta', 'aata', 'آٹا'],
        category: 'Flour',
        unit: 'packet',
        costPrice: 1150,
        sellingPrice: 1280,
        stockQuantity: 4,
        minStockThreshold: 2
      }
    ];
    const act = AiMunshiService.interpretCommand('5 kg atta stock mein add karo.', twoAttas, s.customers, s.todaySalesAmount);
    assert.equal(act.intent, 'CLARIFICATION_NEEDED');
    assert.ok(act.clarificationOptions && act.clarificationOptions.length >= 2);
  })();

  await check('16. Duplicate submission prevention (409 Conflict)', async () => {
    const s = await resetDb();
    const act = AiMunshiService.interpretCommand('5 kg atta stock mein add karo.', s.products, s.customers, s.todaySalesAmount);
    const r1 = await executeAction(act);
    const r2 = await executeAction(act);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 409);
  })();

  await check('17. PIN-based store authentication (/api/auth/login)', async () => {
    const badRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeId: 'store-al-rehman', pin: '9999' })
    });
    assert.equal(badRes.status, 401);

    const okRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeId: 'store-al-rehman', pin: '1234' })
    });
    const okData = await okRes.json();
    assert.equal(okRes.status, 200);
    assert.equal(okData.ok, true);
    assert.ok(okData.token);
  })();

  await check('18. Unit conversion: 25 kg atta -> 5 packets, 3 kg atta -> CLARIFICATION_NEEDED', async () => {
    const s = await resetDb();
    const act25 = AiMunshiService.interpretCommand('25 kg atta stock mein add karo.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act25.intent, 'RESTOCK');
    assert.equal(act25.items[0].quantity, 5);

    const act3 = AiMunshiService.interpretCommand('3 kg atta stock mein add karo.', s.products, s.customers, s.todaySalesAmount);
    assert.equal(act3.intent, 'CLARIFICATION_NEEDED');
    assert.equal(act3.needsConfirmation, false);
  })();

  await check('19. Low-stock alert clears after restocking Atta above threshold', async () => {
    const s = await resetDb();
    assert.ok(s.products.some(p => p.id === 'prod-atta-5kg' && p.stockQuantity <= p.minStockThreshold));
    const act = AiMunshiService.interpretCommand('10 packet atta stock mein add karo.', s.products, s.customers, s.todaySalesAmount);
    const res = await executeAction(act);
    assert.equal(res.status, 200);
    const updatedAtta = res.body.state.products.find(p => p.id === 'prod-atta-5kg');
    assert.equal(updatedAtta.stockQuantity, 12);
    assert.ok(updatedAtta.stockQuantity > updatedAtta.minStockThreshold);
  })();

  await check('20. SSE /api/events emits real-time events on mutation', async () => {
    const s = await resetDb();
    const controller = new AbortController();
    const sseRes = await fetch(`${BASE}/api/events?token=${encodeURIComponent(STORE_TOKEN)}`, {
      signal: controller.signal
    });
    assert.equal(sseRes.status, 200);

    const reader = sseRes.body.getReader();
    const act = AiMunshiService.interpretCommand('5 kg atta stock mein add karo.', s.products, s.customers, s.todaySalesAmount);
    await executeAction(act);

    const decoder = new TextDecoder();
    let received = '';
    for (let i = 0; i < 5; i++) {
      const { value, done } = await reader.read();
      if (done) break;
      received += decoder.decode(value, { stream: true });
      if (received.includes('RESTOCK_COMPLETED')) break;
    }
    controller.abort();
    assert.ok(received.includes('RESTOCK_COMPLETED'));
  })();

  await check('21. Smart Reorder Draft & Approve Order', async () => {
    await resetDb();
    const draftRes = await fetch(`${BASE}/api/tools/reorder-draft`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({})
    });
    const draftData = await draftRes.json();
    assert.equal(draftRes.status, 200);
    assert.equal(draftData.ok, true);
    assert.ok(draftData.data.draft.items.length > 0);

    const appRes = await fetch(`${BASE}/api/tools/approve-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({ draft: draftData.data.draft })
    });
    assert.equal(appRes.status, 200);
  })();

  await check('22. Cross-store isolation & unauthorized access rejection', async () => {
    const unauthRes = await fetch(`${BASE}/api/state`);
    assert.equal(unauthRes.status, 401);

    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeId: 'store-karachi-mart', pin: '5678' })
    });
    const loginData = await loginRes.json();
    assert.equal(loginRes.status, 200);
    assert.ok(loginData.token);

    const kmState = await getState(loginData.token);
    assert.equal(kmState.storeName, 'Karachi Super Mart');
    assert.ok(!kmState.customers.some(c => c.id === 'cust-ahmed'));
  })();

  await resetDb();
  console.log(`\nALL ${passed} TESTS PASSED!`);
}

runTests().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
