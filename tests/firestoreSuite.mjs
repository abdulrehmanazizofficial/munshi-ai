import assert from 'node:assert/strict';

const BASE = 'http://localhost:5173';
const STORE_TOKEN = 'demo-al-rehman-session';

console.log('====================================================');
console.log('📦 Munshi.ai Master Firestore & 10-Tool Audit Suite');
console.log('====================================================\n');

let passedTests = 0;
let totalTests = 0;

async function runTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✓ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ [FAIL] ${name}:`, err.message);
  }
}

async function runAudit() {
  // Reset store to known initial state
  const resetRes = await fetch(`${BASE}/api/reset`, {
    method: 'POST',
    headers: { 'x-store-token': STORE_TOKEN }
  });
  assert.equal(resetRes.status, 200, 'Store reset failed');

  // Test 1: Tool Registry - All 10 Backend Tools
  await runTest('Tool Registry: Exactly 10 production kiryana tools registered', async () => {
    const res = await fetch(`${BASE}/api/tools/meta`, {
      headers: { 'x-store-token': STORE_TOKEN }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);

    const requiredTools = [
      'get_inventory',
      'update_inventory',
      'create_sale',
      'update_khata',
      'record_customer_payment',
      'get_customer_ledger',
      'get_daily_sales',
      'get_low_stock_products',
      'verify_transaction',
      'generate_supplier_order_draft'
    ];
    const registeredNames = data.tools.map(t => t.name);
    for (const req of requiredTools) {
      assert(registeredNames.includes(req), `Missing required tool: ${req}`);
    }
    assert.equal(data.tools.length, 10, `Expected 10 tools, found ${data.tools.length}`);
  });

  // Test 2: Low Stock Condition (stock <= 4)
  await runTest('Low Stock Alert: Strict stock <= 4 condition across tools and views', async () => {
    const res = await fetch(`${BASE}/api/live/tool`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        toolName: 'get_low_stock_products',
        args: { threshold: 4 }
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.trace.status, 'success');

    const products = data.toolResponse?.products || [];
    assert(products.length > 0, 'Should find low stock items (e.g. Atta 5kg stock=2, Chawal 5kg stock=4)');
    for (const p of products) {
      assert(p.stockQuantity <= 4, `Product ${p.id} has stock ${p.stockQuantity} > 4`);
      assert.equal(p.isLowStock, true);
    }

    // Verify consistency with get_inventory (lowStockOnly)
    const invRes = await fetch(`${BASE}/api/live/tool`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        toolName: 'get_inventory',
        args: { lowStockOnly: true }
      })
    });
    const invData = await invRes.json();
    assert.equal(
      data.toolResponse.lowStockCount,
      invData.toolResponse.lowStockCount,
      'Contradictory low stock counts detected between tools'
    );
  });

  // Test 3: Multi-Store Isolation & Authentication
  await runTest('Multi-Store Isolation: Strict boundary and reject invalid credentials', async () => {
    // 1. Missing token -> 401
    const unauth = await fetch(`${BASE}/api/state`);
    assert.equal(unauth.status, 401, 'Request without store token must be 401');

    // 2. Invalid token -> 401
    const invalid = await fetch(`${BASE}/api/state`, {
      headers: { 'x-store-token': 'fake-token-123' }
    });
    assert.equal(invalid.status, 401, 'Request with invalid token must be 401');

    // 3. Valid token -> 200 and matches storeId
    const valid = await fetch(`${BASE}/api/state`, {
      headers: { 'x-store-token': STORE_TOKEN }
    });
    assert.equal(valid.status, 200);
    const body = await valid.json();
    assert.equal(body.state.storeId, 'store-al-rehman');
  });

  // Test 4: Tool Execution - get_daily_sales
  await runTest('Tool: get_daily_sales returns accurate sales and udhaar totals', async () => {
    const res = await fetch(`${BASE}/api/live/tool`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        toolName: 'get_daily_sales',
        args: {}
      })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert(typeof body.toolResponse?.todaySalesAmount === 'number');
    assert(typeof body.toolResponse?.totalUdhaarAmount === 'number');
  });

  // Test 5: Tool Execution - get_customer_ledger
  await runTest('Tool: get_customer_ledger returns customer balance and transactions', async () => {
    const res = await fetch(`${BASE}/api/live/tool`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        toolName: 'get_customer_ledger',
        args: { customerId: 'cust-ahmed' }
      })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.toolResponse?.customer?.id, 'cust-ahmed');
    assert(typeof body.toolResponse?.customer?.totalUdhaar === 'number');
  });

  let createdSaleId = '';

  // Test 6: 2-Phase Atomic Sale Preview & Confirmation
  await runTest('Tool & Mutation: 2-phase preview -> confirmation for create_sale', async () => {
    const actionId = `audit-sale-${Date.now()}`;
    
    // Phase 1: Tool execution creates preview
    const previewRes = await fetch(`${BASE}/api/live/tool`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        toolName: 'create_sale',
        args: {
          actionId,
          customerId: 'cust-ahmed',
          paymentType: 'UDHAAR',
          items: [{ productId: 'prod-cheeni', quantity: 2 }]
        }
      })
    });
    assert.equal(previewRes.status, 200);
    const previewData = await previewRes.json();
    assert.equal(previewData.ok, true);
    assert.equal(previewData.lifecycle, 'CONFIRMATION_REQUIRED');
    assert.equal(previewData.preview?.intent, 'CREDIT_SALE');

    // Verify DB not mutated before confirmation
    const statePre = await (await fetch(`${BASE}/api/state`, { headers: { 'x-store-token': STORE_TOKEN } })).json();
    const cheeniPre = statePre.state.products.find(p => p.id === 'prod-cheeni');
    assert.equal(cheeniPre.stockQuantity, 45, 'Stock must not decrement before confirmation');

    // Phase 2: Confirm mutation via /api/sales
    const confirmRes = await fetch(`${BASE}/api/sales`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        actionId,
        customerId: 'cust-ahmed',
        paymentType: 'UDHAAR',
        items: [{ productId: 'prod-cheeni', quantity: 2 }]
      })
    });
    assert.equal(confirmRes.status, 200);
    const confirmData = await confirmRes.json();
    assert.equal(confirmData.ok, true);
    createdSaleId = confirmData.sale?.id || '';
    assert(createdSaleId, 'Expected confirmed sale to have an ID');

    // Verify DB mutated atomically
    const statePost = await (await fetch(`${BASE}/api/state`, { headers: { 'x-store-token': STORE_TOKEN } })).json();
    const cheeniPost = statePost.state.products.find(p => p.id === 'prod-cheeni');
    assert.equal(cheeniPost.stockQuantity, 43, 'Stock must decrement by exactly 2');
    const ahmedPost = statePost.state.customers.find(c => c.id === 'cust-ahmed');
    assert.equal(ahmedPost.totalUdhaar, 4200 + 300, 'Customer balance must increment by 300');
  });

  // Test 7: Tool & Mutation - record_customer_payment (Wasooli)
  await runTest('Tool & Mutation: Wasooli reduces udhaar balance atomically', async () => {
    const actionId = `audit-pmt-${Date.now()}`;
    const stateBefore = await (await fetch(`${BASE}/api/state`, { headers: { 'x-store-token': STORE_TOKEN } })).json();
    const balanceBefore = stateBefore.state.customers.find(c => c.id === 'cust-ahmed').totalUdhaar;

    const res = await fetch(`${BASE}/api/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        actionId,
        customerId: 'cust-ahmed',
        amount: 300
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);

    const stateAfter = await (await fetch(`${BASE}/api/state`, { headers: { 'x-store-token': STORE_TOKEN } })).json();
    const balanceAfter = stateAfter.state.customers.find(c => c.id === 'cust-ahmed').totalUdhaar;
    assert.equal(balanceAfter, balanceBefore - 300, 'Customer balance must decrease by Rs. 300');
  });

  // Test 8: Tool & Mutation - update_inventory (Restock)
  await runTest('Tool & Mutation: Restock updates inventory quantity and logs movement', async () => {
    const actionId = `audit-restock-${Date.now()}`;
    const res = await fetch(`${BASE}/api/restock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        actionId,
        productId: 'prod-atta-5kg',
        quantity: 10,
        unit: 'packet'
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);

    const state = await (await fetch(`${BASE}/api/state`, { headers: { 'x-store-token': STORE_TOKEN } })).json();
    const atta = state.state.products.find(p => p.id === 'prod-atta-5kg');
    assert.equal(atta.stockQuantity, 12, 'Atta stock must be 2 + 10 = 12 packets');
  });

  // Test 9: Tool - verify_transaction
  await runTest('Tool: verify_transaction reconciles transaction against movements', async () => {
    assert(createdSaleId, 'Expected createdSaleId from Test 6');

    const res = await fetch(`${BASE}/api/live/tool`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        toolName: 'verify_transaction',
        args: {
          referenceId: createdSaleId,
          kind: 'SALE'
        }
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.toolResponse?.verified, true);
  });

  // Test 10: Tool - generate_supplier_order_draft
  await runTest('Tool: generate_supplier_order_draft creates smart reorder for low stock', async () => {
    const res = await fetch(`${BASE}/api/live/tool`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': STORE_TOKEN
      },
      body: JSON.stringify({
        toolName: 'generate_supplier_order_draft',
        args: {
          supplierName: 'Akbari Mandi Lahore Wholesale'
        }
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert(data.toolResponse?.draft?.items?.length > 0, 'Should generate draft items');
    assert.equal(data.toolResponse.draft.supplierName, 'Akbari Mandi Lahore Wholesale');
  });

  // Test 11: Pakistani Kiryana Default Products Seeding
  await runTest('Kiryana Seeding: Atta, Cheeni, Doodh, Chawal, Ghee, Cooking Oil, Daal, Chai present', async () => {
    const state = await (await fetch(`${BASE}/api/state`, { headers: { 'x-store-token': STORE_TOKEN } })).json();
    const productNames = state.state.products.map(p => p.nameRoman.toLowerCase());
    const requiredKiryanaItems = ['atta', 'cheeni', 'doodh', 'chawal', 'ghee', 'cooking oil', 'daal', 'chai'];

    for (const item of requiredKiryanaItems) {
      const found = productNames.some(name => name.includes(item));
      assert(found, `Missing Pakistani kiryana staple product: ${item}`);
    }
  });

  console.log('\n====================================================');
  console.log(`AUDIT RESULTS: ${passedTests} / ${totalTests} TESTS PASSED`);
  console.log('====================================================\n');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runAudit().catch(err => {
  console.error('Audit crashed:', err);
  process.exit(1);
});
