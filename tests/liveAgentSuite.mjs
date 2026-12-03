import { GoogleGenAI } from '@google/genai';
import assert from 'node:assert/strict';

const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';
const STORE_TOKEN = 'demo-al-rehman-session';

console.log('====================================================');
console.log('🤖 Munshi.ai Live Voice Agent Comprehensive QA Suite');
console.log('====================================================\n');

async function resetStore() {
  const res = await fetch(`${BASE_URL}/api/reset`, {
    method: 'POST',
    headers: { 'x-store-token': STORE_TOKEN }
  });
  assert.equal(res.status, 200, 'Store reset failed');
}

async function test1_EphemeralTokenAuth() {
  console.log('Test 1: Ephemeral Token Generation & Security...');
  
  // 1. Without auth header -> 401
  const unauthRes = await fetch(`${BASE_URL}/api/live/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  assert.equal(unauthRes.status, 401, 'Unauthorized request should be 401');
  console.log('  ✓ 401 Unauthorized correctly returned when header is missing');

  // 2. With valid store token -> returns ephemeral token
  const authRes = await fetch(`${BASE_URL}/api/live/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    }
  });
  assert.equal(authRes.status, 200, 'Authorized token creation failed');
  const tokenData = await authRes.json();
  assert.ok(tokenData.ok, 'Token response ok should be true');
  assert.ok(tokenData.token, 'Token string should exist');
  assert.equal(tokenData.model, 'gemini-3.8-live', 'Model should be gemini-3.8-live');
  assert.ok(tokenData.sessionId, 'Session ID should exist');
  console.log(`  ✓ Token generated successfully for model ${tokenData.model} (Session: ${tokenData.sessionId})`);
}

async function test2_ReadOnlyLiveTools() {
  console.log('\nTest 2: Read-Only Tool Execution...');
  await resetStore();

  // 1. get_daily_sales
  const salesRes = await fetch(`${BASE_URL}/api/live/tool`, {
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
  const salesData = await salesRes.json();
  assert.equal(salesData.status, 200);
  assert.ok(salesData.ok);
  assert.ok(salesData.toolResponse.todaySalesAmount > 0);
  console.log(`  ✓ get_daily_sales returned Rs. ${salesData.toolResponse.todaySalesAmount} with honest notes`);

  // 2. get_inventory (low stock query)
  const stockRes = await fetch(`${BASE_URL}/api/live/tool`, {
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
  const stockData = await stockRes.json();
  assert.equal(stockData.status, 200);
  assert.ok(stockData.ok);
  assert.ok(Array.isArray(stockData.toolResponse.lowStockItems));
  console.log(`  ✓ get_inventory low stock returned ${stockData.toolResponse.lowStockItems.length} low stock items`);

  // 3. get_customer_ledger (fuzzy name matching)
  const ledgerRes = await fetch(`${BASE_URL}/api/live/tool`, {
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
  const ledgerData = await ledgerRes.json();
  assert.equal(ledgerData.status, 200);
  assert.ok(ledgerData.ok);
  assert.equal(ledgerData.toolResponse.customer.id, 'cust-ahmed');
  assert.ok(ledgerData.toolResponse.customer.totalUdhaar > 0);
  console.log(`  ✓ get_customer_ledger resolved "ahmed" -> ${ledgerData.toolResponse.customer.nameRoman} (Balance: Rs. ${ledgerData.toolResponse.customer.totalUdhaar})`);
}

async function test3_TwoPhaseMutationLifecycle() {
  console.log('\nTest 3: Two-Phase Mutation Lifecycle (Preview -> Cancel -> Confirm)...');
  await resetStore();

  // Step A: Stage PREVIEW for credit sale: 2 kg Cheeni to Ahmed
  const previewRes = await fetch(`${BASE_URL}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'create_sale',
      args: {
        confirmationMode: 'PREVIEW',
        customerQuery: 'Ahmed',
        paymentType: 'UDHAAR',
        items: [{ productQuery: 'cheeni', quantity: 2 }]
      }
    })
  });
  const previewData = await previewRes.json();
  assert.equal(previewData.status, 200);
  assert.ok(previewData.ok);
  assert.equal(previewData.toolResponse.status, 'CONFIRMATION_REQUIRED');
  const actionId = previewData.toolResponse.pendingActionId;
  assert.ok(actionId, 'pendingActionId must be returned');
  assert.equal(previewData.toolResponse.totalAmount, 300);
  console.log(`  ✓ PREVIEW staged action ${actionId}: Rs. ${previewData.toolResponse.totalAmount} (No database mutation yet)`);

  // Step B: CANCEL the staged action
  const cancelRes = await fetch(`${BASE_URL}/api/live/cancel`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({ actionId })
  });
  const cancelData = await cancelRes.json();
  assert.ok(cancelData.ok, 'Cancel should succeed');
  console.log(`  ✓ CANCEL successfully purged action ${actionId}`);

  // Confirming a cancelled action should fail
  const rejectedConfirmRes = await fetch(`${BASE_URL}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'create_sale',
      args: {
        confirmationMode: 'CONFIRM',
        pendingActionId: actionId
      }
    })
  });
  const rejectedConfirmData = await rejectedConfirmRes.json();
  assert.ok(rejectedConfirmData.status === 404 || rejectedConfirmData.status === 400, 'Should fail after cancel');
  console.log('  ✓ Re-confirming cancelled action was correctly rejected');

  // Step C: Re-preview and CONFIRM
  const preview2 = await fetch(`${BASE_URL}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'create_sale',
      args: {
        confirmationMode: 'PREVIEW',
        customerQuery: 'Ahmed',
        paymentType: 'UDHAAR',
        items: [{ productQuery: 'cheeni', quantity: 2 }]
      }
    })
  });
  const prev2Data = await preview2.json();
  const validActionId = prev2Data.toolResponse.pendingActionId;

  const confirmRes = await fetch(`${BASE_URL}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'create_sale',
      args: {
        confirmationMode: 'CONFIRM',
        pendingActionId: validActionId
      }
    })
  });
  const confirmData = await confirmRes.json();
  assert.equal(confirmData.status, 200);
  assert.ok(confirmData.ok);
  assert.equal(confirmData.toolResponse.status, 'EXECUTED_AND_VERIFIED');
  assert.ok(confirmData.toolResponse.invoiceNumber);
  console.log(`  ✓ CONFIRM executed and verified: Invoice ${confirmData.toolResponse.invoiceNumber}`);
}

async function test4_UnitConversionsAndStockValidation() {
  console.log('\nTest 4: Unit Conversion & Stock Validation...');
  await resetStore();

  // Atta is 5kg packets. User asks to restock 10 kg.
  const restockPrev = await fetch(`${BASE_URL}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'update_inventory',
      args: {
        confirmationMode: 'PREVIEW',
        productQuery: 'Atta',
        quantity: 10,
        unit: 'kg',
        operation: 'add'
      }
    })
  });
  const restockData = await restockPrev.json();
  assert.equal(restockData.status, 200);
  assert.ok(restockData.ok);
  assert.equal(restockData.toolResponse.addingQuantity, 2, '10kg should convert to 2 packets');
  console.log(`  ✓ Restock unit conversion: 10 kg -> ${restockData.toolResponse.addingQuantity} packets (${restockData.toolResponse.conversionNote})`);

  // Confirm restock
  const restockConfirm = await fetch(`${BASE_URL}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'update_inventory',
      args: {
        confirmationMode: 'CONFIRM',
        pendingActionId: restockData.toolResponse.pendingActionId
      }
    })
  });
  const restockConfData = await restockConfirm.json();
  assert.equal(restockConfData.status, 200);
  assert.ok(restockConfData.ok);
  assert.equal(restockConfData.toolResponse.newStockQuantity, 4, 'Initial 2 + 2 = 4 packets');
  console.log(`  ✓ Stock updated successfully to ${restockConfData.toolResponse.newStockQuantity} packets`);
}

async function test5_PaymentSettlement() {
  console.log('\nTest 5: Customer Payment Settlement...');
  await resetStore();

  // Ahmed pays Rs. 1,000 wasooli
  const payPrev = await fetch(`${BASE_URL}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'record_customer_payment',
      args: {
        confirmationMode: 'PREVIEW',
        customerQuery: 'Ahmed',
        amount: 1000
      }
    })
  });
  const payPrevData = await payPrev.json();
  assert.equal(payPrevData.status, 200);
  assert.ok(payPrevData.ok);

  const payConf = await fetch(`${BASE_URL}/api/live/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-store-token': STORE_TOKEN
    },
    body: JSON.stringify({
      toolName: 'record_customer_payment',
      args: {
        confirmationMode: 'CONFIRM',
        pendingActionId: payPrevData.toolResponse.pendingActionId
      }
    })
  });
  const payConfData = await payConf.json();
  assert.equal(payConfData.status, 200);
  assert.ok(payConfData.ok);
  assert.equal(payConfData.toolResponse.status, 'EXECUTED_AND_VERIFIED');
  console.log(`  ✓ Payment verified: Ahmed paid Rs. 1,000, remaining balance: Rs. ${payConfData.toolResponse.remainingUdhaar}`);
}

async function runAll() {
  try {
    await test1_EphemeralTokenAuth();
    await test2_ReadOnlyLiveTools();
    await test3_TwoPhaseMutationLifecycle();
    await test4_UnitConversionsAndStockValidation();
    await test5_PaymentSettlement();

    console.log('\n====================================================');
    console.log('🎉 ALL LIVE AGENT TESTS PASSED (5/5 SUITES CLEAN)');
    console.log('====================================================');
  } catch (err) {
    console.error('\n❌ Live Agent Suite Failed:', err);
    process.exit(1);
  }
}

runAll();
