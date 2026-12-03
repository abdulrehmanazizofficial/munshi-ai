import type { SupplierOrderDraft, SupplierOrderItem, ToolCallTrace } from '../src/types';
import {
  readDb,
  executeSaleOnServer,
  recordPaymentOnServer,
  restockProductOnServer
} from './storeDb';

export interface ToolDefinition {
  name: string;
  description: string;
  mutatesDb: boolean;
  inputSchema: Record<string, unknown>;
}

export const BUSINESS_TOOLS: ToolDefinition[] = [
  {
    name: 'get_inventory',
    description: 'Read current store inventory, package sizes, conversion factors, and low-stock items.',
    mutatesDb: false,
    inputSchema: {
      type: 'object',
      properties: {
        productId: { type: 'string' },
        lowStockOnly: { type: 'boolean' }
      }
    }
  },
  {
    name: 'update_inventory',
    description: 'Restock or adjust product inventory with normalized unit validation and movement logging.',
    mutatesDb: true,
    inputSchema: {
      type: 'object',
      properties: {
        actionId: { type: 'string' },
        productId: { type: 'string' },
        quantity: { type: 'number' },
        unit: { type: 'string' }
      },
      required: ['productId', 'quantity']
    }
  },
  {
    name: 'create_sale',
    description: 'Create an atomic cash or credit sale, decrement inventory, and record inventory movements.',
    mutatesDb: true,
    inputSchema: {
      type: 'object',
      properties: {
        actionId: { type: 'string' },
        customerId: { type: 'string' },
        paymentType: { type: 'string', enum: ['CASH', 'UDHAAR'] },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              productId: { type: 'string' },
              quantity: { type: 'number' }
            },
            required: ['productId', 'quantity']
          }
        }
      },
      required: ['actionId', 'paymentType', 'items']
    }
  },
  {
    name: 'update_khata',
    description: 'Read or reconcile customer khata ledger entries against stored customer balance.',
    mutatesDb: false,
    inputSchema: {
      type: 'object',
      properties: {
        customerId: { type: 'string' }
      },
      required: ['customerId']
    }
  },
  {
    name: 'record_customer_payment',
    description: 'Record a customer cash payment (wasooli), create a credit ledger entry, and reduce outstanding udhaar.',
    mutatesDb: true,
    inputSchema: {
      type: 'object',
      properties: {
        actionId: { type: 'string' },
        customerId: { type: 'string' },
        amount: { type: 'number' }
      },
      required: ['customerId', 'amount']
    }
  },
  {
    name: 'get_customer_ledger',
    description: 'Fetch customer balance, credit limit, and ledger history from the database.',
    mutatesDb: false,
    inputSchema: {
      type: 'object',
      properties: {
        customerId: { type: 'string' }
      },
      required: ['customerId']
    }
  },
  {
    name: 'get_daily_sales',
    description: 'Fetch today total sales amount and recent invoices from the database.',
    mutatesDb: false,
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'get_low_stock_products',
    description: 'Fetch all products where current stock is less than or equal to 4 units (the standard kiryana low stock threshold) and calculate recommended reorders.',
    mutatesDb: false,
    inputSchema: {
      type: 'object',
      properties: {
        threshold: { type: 'number', description: 'Stock threshold (defaults to 4)' }
      }
    }
  },
  {
    name: 'verify_transaction',
    description: 'Verify that a committed sale, payment, or inventory movement is persisted and reconciled.',
    mutatesDb: false,
    inputSchema: {
      type: 'object',
      properties: {
        referenceId: { type: 'string' },
        kind: { type: 'string', enum: ['SALE', 'RESTOCK', 'PAYMENT'] }
      },
      required: ['referenceId', 'kind']
    }
  },
  {
    name: 'generate_supplier_order_draft',
    description: 'Analyze low-stock items and recent sales velocity to prepare an editable supplier reorder draft.',
    mutatesDb: false,
    inputSchema: {
      type: 'object',
      properties: {
        supplierName: { type: 'string' },
        supplierPhone: { type: 'string' }
      }
    }
  }
];

export async function runBusinessTool(
  storeId: string,
  toolName: string,
  args: Record<string, any>
): Promise<{ ok: boolean; data?: any; error?: string; trace: ToolCallTrace }> {
  const timestamp = new Date().toISOString();
  const db = readDb();
  const store = db.stores[storeId];

  if (!store) {
    return {
      ok: false,
      error: 'Unauthorized or unknown store',
      trace: { toolName, args, status: 'failed', resultSummary: 'Store not found', timestamp }
    };
  }

  switch (toolName) {
    case 'get_inventory': {
      let list = store.products;
      if (args.productId) {
        list = list.filter(p => p.id === args.productId);
      }
      const rawQuery = typeof args.productName === 'string' && args.productName.trim()
        ? args.productName.trim()
        : typeof args.productQuery === 'string' && args.productQuery.trim()
        ? args.productQuery.trim()
        : typeof args.query === 'string' && args.query.trim()
        ? args.query.trim()
        : '';
      if (rawQuery) {
        const q = rawQuery.toLowerCase();
        list = list.filter(p =>
          p.id.toLowerCase() === q ||
          p.nameRoman.toLowerCase().includes(q) ||
          p.nameEn.toLowerCase().includes(q) ||
          p.nameUr.includes(rawQuery) ||
          (p.aliases || []).some(a => a.toLowerCase().includes(q) || q.includes(a.toLowerCase()))
        );
      }
      if (args.lowStockOnly) {
        list = list.filter(p => (typeof p.stockQuantity === 'number' ? p.stockQuantity : (p as any).stock ?? 0) <= 4);
      }
      const lowStockItems = store.products
        .filter(p => (typeof p.stockQuantity === 'number' ? p.stockQuantity : (p as any).stock ?? 0) <= 4)
        .map(p => ({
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
          status: 'success',
          resultSummary: `Returned ${list.length} product(s) (low stock count: ${lowStockItems.length})`,
          timestamp
        }
      };
    }

    case 'get_low_stock_products': {
      const threshold = typeof args.threshold === 'number' ? args.threshold : 4;
      const lowStockProducts = store.products
        .filter(p => (typeof p.stockQuantity === 'number' ? p.stockQuantity : (p as any).stock ?? 0) <= threshold)
        .sort((a, b) => a.stockQuantity - b.stockQuantity);
      return {
        ok: true,
        data: {
          threshold,
          lowStockCount: lowStockProducts.length,
          products: lowStockProducts.map(p => ({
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
          status: 'success',
          resultSummary: `Found ${lowStockProducts.length} low stock product(s) (stock <= ${threshold})`,
          timestamp
        }
      };
    }

    case 'update_inventory': {
      const res = await restockProductOnServer(storeId, {
        actionId: args.actionId,
        productId: args.productId,
        quantity: Number(args.quantity),
        unit: args.unit
      });
      return {
        ok: res.status === 200,
        data: res.body,
        error: res.status === 200 ? undefined : (res.body as any).error,
        trace: {
          toolName,
          args,
          status: res.status === 200 ? 'success' : 'failed',
          resultSummary: res.status === 200 ? `Stock updated` : (res.body as any).error,
          timestamp
        }
      };
    }

    case 'create_sale': {
      const res = await executeSaleOnServer(storeId, {
        actionId: args.actionId,
        customerId: args.customerId,
        paymentType: args.paymentType,
        items: args.items
      });
      return {
        ok: res.status === 200,
        data: res.body,
        error: res.status === 200 ? undefined : (res.body as any).error,
        trace: {
          toolName,
          args,
          status: res.status === 200 ? 'success' : 'failed',
          resultSummary: res.status === 200 ? `Sale ${(res.body as any).sale?.invoiceNumber} created` : (res.body as any).error,
          timestamp
        }
      };
    }

    case 'update_khata':
    case 'get_customer_ledger': {
      let customer = args.customerId
        ? store.customers.find(c => c.id === args.customerId)
        : undefined;

      const rawCustQuery = typeof args.customerName === 'string' && args.customerName.trim()
        ? args.customerName.trim()
        : typeof args.customerQuery === 'string' && args.customerQuery.trim()
        ? args.customerQuery.trim()
        : typeof args.query === 'string' && args.query.trim()
        ? args.query.trim()
        : '';

      if (!customer && rawCustQuery) {
        const q = rawCustQuery.toLowerCase();
        const matches = store.customers.filter(c => {
          const firstToken = c.nameRoman.toLowerCase().split(' ')[0];
          return (
            c.nameRoman.toLowerCase().includes(q) ||
            c.nameEn.toLowerCase().includes(q) ||
            q.includes(c.nameRoman.toLowerCase()) ||
            (firstToken.length >= 3 && (q.includes(firstToken) || firstToken.includes(q))) ||
            (c.nameUr && (c.nameUr.includes(rawCustQuery) || rawCustQuery.includes(c.nameUr)))
          );
        });
        if (matches.length > 1) {
          return {
            ok: false,
            error: `Multiple customers matched "${rawCustQuery}": ${matches.map(m => m.nameRoman).join(', ')}. Please ask the shopkeeper to clarify which customer.`,
            data: {
              ambiguous: true,
              matches: matches.map(m => ({ id: m.id, nameRoman: m.nameRoman, nameUr: m.nameUr }))
            },
            trace: { toolName, args, status: 'failed', resultSummary: 'Ambiguous customer name', timestamp }
          };
        }
        customer = matches[0];
      }

      if (!customer && !args.customerId && !rawCustQuery) {
        return {
          ok: true,
          data: {
            totalUdhaarAmount: store.totalUdhaarAmount,
            customers: store.customers.map(c => ({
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
            status: 'success',
            resultSummary: `Returned ${store.customers.length} customer balance(s)`,
            timestamp
          }
        };
      }

      if (!customer) {
        return {
          ok: false,
          error: 'Customer not found in this store',
          data: {
            availableCustomers: store.customers.map(c => ({ id: c.id, nameRoman: c.nameRoman, nameUr: c.nameUr }))
          },
          trace: { toolName, args, status: 'failed', resultSummary: 'Customer not found', timestamp }
        };
      }
      const entries = store.khataEntries.filter(k => k.customerId === customer.id);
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
          status: 'success',
          resultSummary: `${customer.nameRoman} balance: Rs. ${customer.totalUdhaar}`,
          timestamp
        }
      };
    }

    case 'record_customer_payment': {
      const res = await recordPaymentOnServer(storeId, {
        actionId: args.actionId,
        customerId: args.customerId,
        amount: Number(args.amount)
      });
      return {
        ok: res.status === 200,
        data: res.body,
        error: res.status === 200 ? undefined : (res.body as any).error,
        trace: {
          toolName,
          args,
          status: res.status === 200 ? 'success' : 'failed',
          resultSummary: res.status === 200 ? `Payment recorded` : (res.body as any).error,
          timestamp
        }
      };
    }

    case 'get_daily_sales': {
      return {
        ok: true,
        data: {
          todaySalesAmount: store.todaySalesAmount,
          totalUdhaarAmount: store.totalUdhaarAmount,
          recentSalesCount: store.sales.length,
          recentSales: store.sales.slice(0, 8).map(s => ({
            invoiceNumber: s.invoiceNumber,
            customerName: s.customerName || 'Cash',
            summary: s.summary,
            totalAmount: s.totalAmount,
            paymentType: s.paymentType,
            createdAt: s.createdAt
          })),
          note: 'Only today sales total and recent invoices are stored. Yesterday historical total is not separately tracked in this database.'
        },
        trace: {
          toolName,
          args,
          status: 'success',
          resultSummary: `Today's sales: Rs. ${store.todaySalesAmount}`,
          timestamp
        }
      };
    }

    case 'verify_transaction': {
      const { referenceId, kind } = args;
      let verified = false;
      let detail = 'Record not found';
      if (kind === 'SALE') {
        const sale = store.sales.find(s => s.id === referenceId);
        const movs = store.inventoryMovements.filter(m => m.referenceId === referenceId);
        verified = Boolean(sale && movs.length > 0);
        detail = verified
          ? `Verified ${sale!.invoiceNumber} + ${movs.length} inventory movement(s)`
          : 'Sale or movement missing';
      } else if (kind === 'RESTOCK') {
        const mov = store.inventoryMovements.find(m => m.id === referenceId || m.referenceId === referenceId);
        verified = Boolean(mov);
        detail = verified ? `Verified restock movement (${mov!.previousStock} -> ${mov!.newStock})` : 'Movement missing';
      } else if (kind === 'PAYMENT') {
        const pmt = store.payments.find(p => p.id === referenceId);
        const entry = store.khataEntries.find(k => k.referenceSaleId === referenceId);
        verified = Boolean(pmt && entry);
        detail = verified ? `Verified payment Rs. ${pmt!.amount} in ledger` : 'Payment or ledger entry missing';
      }
      return {
        ok: verified,
        data: { verified, detail },
        error: verified ? undefined : detail,
        trace: {
          toolName,
          args,
          status: verified ? 'success' : 'failed',
          resultSummary: detail,
          timestamp
        }
      };
    }

    case 'generate_supplier_order_draft': {
      const lowStockProducts = store.products
        .filter(p => (typeof p.stockQuantity === 'number' ? p.stockQuantity : (p as any).stock ?? 0) <= 4)
        .sort((a, b) => a.stockQuantity - b.stockQuantity);

      const items: SupplierOrderItem[] = lowStockProducts.map(p => {
        const recentSalesQty = store.sales
          .flatMap(s => s.items)
          .filter(i => i.productId === p.id)
          .reduce((sum, i) => sum + i.quantity, 0);

        // Configurable rule: target stock = max(minStockThreshold * 2, minStockThreshold + recentSalesQty)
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

      const draft: SupplierOrderDraft = {
        id: `draft-${Date.now()}`,
        storeId,
        storeName: store.storeName,
        supplierName: typeof args.supplierName === 'string' ? args.supplierName : '',
        supplierPhone: typeof args.supplierPhone === 'string' ? args.supplierPhone : '',
        items,
        totalEstimatedCost: items.reduce((sum, i) => sum + i.estimatedCost, 0),
        status: 'DRAFT',
        createdAt: new Date().toISOString()
      };

      return {
        ok: true,
        data: { draft },
        trace: {
          toolName,
          args,
          status: 'success',
          resultSummary: `Prepared draft for ${items.length} low-stock item(s)`,
          timestamp
        }
      };
    }

    default:
      return {
        ok: false,
        error: `Unknown tool: ${toolName}`,
        trace: { toolName, args, status: 'failed', resultSummary: 'Unknown tool', timestamp }
      };
  }
}
