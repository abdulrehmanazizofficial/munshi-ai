import assert from 'node:assert/strict';

const BASE = 'http://localhost:5173';
const STORE_TOKEN = 'demo-al-rehman-session';

async function resetDb() {
  const res = await fetch(`${BASE}/api/reset`, {
    method: 'POST',
    headers: { 'x-store-token': STORE_TOKEN }
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  return data.state;
}

async function getState() {
  const res = await fetch(`${BASE}/api/state`, {
    headers: { 'x-store-token': STORE_TOKEN }
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  return data.state;
}

async function runLiveVoiceE2ETests() {
  console.log('====================================================');
  console.log('🎙️ Munshi.ai Real-Time Urdu Voice Agent E2E Flow');
  console.log('====================================================\n');

  await resetDb();

  // 1. Token Provisioning & Constraints
  console.log('Step 1: Ephemeral Token & Live Constraints Check...');
  const tokenRes = await fetch(`${BASE}/api/live/token`, {
    method: 'POST',
    headers: { 'x-store-token': STORE_TOKEN }
  });
  assert.equal(tokenRes.status, 200, 'Live token endpoint must return 200');
  const tokenData = await tokenRes.json();
  assert.ok(tokenData.token, 'Must return a signed ephemeral token');
  assert.equal(tokenData.model, 'gemini-3.8-live', 'Model must be gemini-3.8-live');
  assert.equal(tokenData.storeName, 'Al-Rehman General Store', 'Store name must match authenticated session');
  console.log(`  ✓ Ephemeral token issued for store "${tokenData.storeName}" with model "${tokenData.model}"`);

  // 2. Read-Only Spoken Inquiry: Daily Sales
  console.log('\nStep 2: Spoken Sales Query -> get_daily_sales tool execution...');
  const salesToolRes = await fetch(`${BASE}/api/live/tool`, {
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
  assert.equal(salesToolRes.status, 200);
  const salesToolData = await salesToolRes.json();
  assert.equal(salesToolData.ok, true);
  assert.equal(salesToolData.toolResponse.todaySalesAmount, 24850);
  console.log(`  ✓ Tool returned: Aaj ki sale = Rs. ${salesToolData.toolResponse.todaySalesAmount}`);

  // 3. Read-Only Spoken Inquiry: Customer Ledger
  console.log('\nStep 3: Spoken Customer Khata Query -> get_customer_ledger tool execution...');
  const ledgerToolRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'get_customer_ledger',
      args: { customerQuery: 'ahmed' }
    })
  });
  assert.equal(ledgerToolRes.status, 200);
  const ledgerData = await ledgerToolRes.json();
  assert.equal(ledgerData.ok, true);
  assert.equal(ledgerData.toolResponse.customer.nameRoman, 'Ahmed');
  assert.equal(ledgerData.toolResponse.customer.totalUdhaar, 4200);
  console.log(`  ✓ Customer found: ${ledgerData.toolResponse.customer.nameRoman}, Udhaar: Rs. ${ledgerData.toolResponse.customer.totalUdhaar}`);

  // 4. Read-Only Spoken Inquiry: Inventory Stock
  console.log('\nStep 4: Spoken Inventory Check -> get_inventory tool execution...');
  const invToolRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'get_inventory',
      args: { productQuery: 'atta' }
    })
  });
  assert.equal(invToolRes.status, 200);
  const invData = await invToolRes.json();
  assert.equal(invData.ok, true);
  assert.equal(invData.toolResponse.products[0].nameRoman, 'Atta 5kg');
  assert.equal(invData.toolResponse.products[0].stockQuantity, 2);
  console.log(`  ✓ Inventory resolved: ${invData.toolResponse.products[0].nameRoman} (${invData.toolResponse.products[0].stockQuantity} packets left)`);

  // 5. Two-Phase Mutation: Preview -> Cancel Lifecycle
  console.log('\nStep 5: Two-Phase Safety Test (Credit Sale Preview -> Cancel)...');
  const previewRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'create_sale',
      args: {
        customerName: 'Ahmed',
        paymentType: 'UDHAAR',
        items: [{ productName: 'cheeni', quantity: 2, unit: 'kg' }],
        confirmationMode: 'PREVIEW'
      }
    })
  });
  assert.equal(previewRes.status, 200);
  const previewData = await previewRes.json();
  assert.equal(previewData.toolResponse.status, 'CONFIRMATION_REQUIRED');
  const pendingId = previewData.toolResponse.pendingActionId;
  assert.ok(pendingId, 'Must issue pendingActionId');
  console.log(`  ✓ Staged Action: ${pendingId} (Total: Rs. ${previewData.toolResponse.totalAmount})`);

  // Verify DB state is unmodified
  const stateBeforeCancel = await getState();
  const cheeniBefore = stateBeforeCancel.products.find(p => p.id === 'prod-cheeni');
  assert.equal(cheeniBefore.stockQuantity, 45, 'Stock MUST NOT change during PREVIEW');

  // Cancel action
  const cancelRes = await fetch(`${BASE}/api/live/cancel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({ actionId: pendingId })
  });
  assert.equal(cancelRes.status, 200);
  console.log(`  ✓ Action ${pendingId} cancelled cleanly.`);

  // 6. Two-Phase Mutation: Preview -> Confirm Execution & Verification
  console.log('\nStep 6: Two-Phase Execution Test (Preview -> Confirm -> Verified DB Write)...');
  const stageRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'create_sale',
      args: {
        customerName: 'Ahmed',
        paymentType: 'UDHAAR',
        items: [{ productName: 'cheeni', quantity: 2, unit: 'kg' }],
        confirmationMode: 'PREVIEW'
      }
    })
  });
  const stagedAction = (await stageRes.json()).toolResponse;
  const newActionId = stagedAction.pendingActionId;

  // Confirm execution
  const confirmRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'create_sale',
      args: {
        pendingActionId: newActionId,
        confirmationMode: 'CONFIRM'
      }
    })
  });
  assert.equal(confirmRes.status, 200);
  const confirmedData = await confirmRes.json();
  assert.equal(confirmedData.toolResponse.status, 'EXECUTED_AND_VERIFIED');
  assert.ok(confirmedData.toolResponse.invoiceNumber, 'Must generate verified invoice number');
  console.log(`  ✓ Executed & Verified: Invoice ${confirmedData.toolResponse.invoiceNumber}`);

  // Check DB state reflects sale
  const stateAfterSale = await getState();
  const cheeniAfter = stateAfterSale.products.find(p => p.id === 'prod-cheeni');
  const ahmedAfter = stateAfterSale.customers.find(c => c.id === 'cust-ahmed');
  assert.equal(cheeniAfter.stockQuantity, 43, 'Stock must decrease from 45 to 43');
  assert.equal(ahmedAfter.totalUdhaar, 4500, 'Udhaar must increase from 4200 to 4500');
  console.log(`  ✓ Database Verified: Cheeni stock = 43 kg, Ahmed Udhaar = Rs. 4,500`);

  // 7. Customer Payment Settlement
  console.log('\nStep 7: Customer Payment Settlement (Ahmed Rs. 1,000 Payment)...');
  const payStageRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'record_customer_payment',
      args: {
        customerName: 'Ahmed',
        amount: 1000,
        confirmationMode: 'PREVIEW'
      }
    })
  });
  const payStaged = (await payStageRes.json()).toolResponse;

  const payConfirmRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'record_customer_payment',
      args: {
        pendingActionId: payStaged.pendingActionId,
        confirmationMode: 'CONFIRM'
      }
    })
  });
  assert.equal(payConfirmRes.status, 200);
  const payConfirmed = await payConfirmRes.json();
  assert.equal(payConfirmed.toolResponse.status, 'EXECUTED_AND_VERIFIED');

  const stateAfterPayment = await getState();
  const ahmedFinal = stateAfterPayment.customers.find(c => c.id === 'cust-ahmed');
  assert.equal(ahmedFinal.totalUdhaar, 3500, 'Udhaar must decrease from 4500 to 3500');
  console.log(`  ✓ Payment Recorded & Verified: Ahmed remaining balance = Rs. ${ahmedFinal.totalUdhaar}`);

  // 8. Restock with Unit Conversion
  console.log('\nStep 8: Inventory Restock with Unit Conversion (10 kg -> 2 packets of Atta 5kg)...');
  const restockStageRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'update_inventory',
      args: {
        productName: 'atta',
        quantity: 10,
        unit: 'kg',
        confirmationMode: 'PREVIEW'
      }
    })
  });
  const restockStaged = (await restockStageRes.json()).toolResponse;
  assert.equal(restockStaged.addingQuantity, 2, '10 kg Atta 5kg must convert to 2 packets');

  const restockConfirmRes = await fetch(`${BASE}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'update_inventory',
      args: {
        pendingActionId: restockStaged.pendingActionId,
        confirmationMode: 'CONFIRM'
      }
    })
  });
  assert.equal(restockConfirmRes.status, 200);

  const stateAfterRestock = await getState();
  const attaFinal = stateAfterRestock.products.find(p => p.id === 'prod-atta-5kg');
  assert.equal(attaFinal.stockQuantity, 4, 'Atta stock must increase from 2 to 4 packets');
  console.log(`  ✓ Restock Verified: Atta stock = 4 packets (2 -> 4)`);

  console.log('\n====================================================');
  console.log('🎉 ALL 8 REAL-TIME VOICE E2E SCENARIOS PASSED CLEANLY');
  console.log('====================================================\n');
}

runLiveVoiceE2ETests().catch(err => {
  console.error('❌ E2E TEST FAILED:', err);
  process.exit(1);
});
