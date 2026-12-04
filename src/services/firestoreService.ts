import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp,
  Unsubscribe
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  Product,
  Customer,
  Sale,
  KhataEntry,
  InventoryMovement,
  PaymentRecord,
  ExecutionEvent,
  SupplierOrderDraft
} from '../types';
import {
  INITIAL_PRODUCTS,
  INITIAL_CUSTOMERS,
  INITIAL_SALES,
  INITIAL_KHATA_ENTRIES
} from '../data/initialData';

export type CloudSyncState = 'CLOUD_CONNECTED' | 'OFFLINE' | 'CLOUD_SYNC_FAILED';

const asText = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback;

const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const asUnit = (value: unknown): Product['unit'] => {
  const units: Product['unit'][] = ['kg', 'g', 'litre', 'packet', 'piece', 'dozen', 'carton'];
  return units.includes(value as Product['unit']) ? (value as Product['unit']) : 'piece';
};

export interface CloudSyncStatus {
  state: CloudSyncState;
  error?: string;
  updatedAt: string;
}

/**
 * Prompt Requirement #9: Low Stock Alert Condition
 * Exact condition: product.stock <= 4 (or product.stockQuantity <= 4)
 * Count each product exactly once, include products with exactly 4 units.
 */
export function isLowStockProduct(product: { stockQuantity?: number; stock?: number }): boolean {
  const stock = typeof product.stockQuantity === 'number'
    ? product.stockQuantity
    : typeof product.stock === 'number'
    ? product.stock
    : 0;
  return stock <= 4;
}

export function filterLowStockProducts<T extends { stockQuantity?: number; stock?: number }>(products: T[]): T[] {
  return products.filter(isLowStockProduct);
}

// Collections references helper
export const storeCollections = {
  storeDoc: (storeId: string) => doc(db, 'stores', storeId),
  products: (storeId: string) => collection(db, 'stores', storeId, 'products'),
  productDoc: (storeId: string, productId: string) => doc(db, 'stores', storeId, 'products', productId),
  customers: (storeId: string) => collection(db, 'stores', storeId, 'customers'),
  customerDoc: (storeId: string, customerId: string) => doc(db, 'stores', storeId, 'customers', customerId),
  transactions: (storeId: string) => collection(db, 'stores', storeId, 'transactions'),
  transactionDoc: (storeId: string, transactionId: string) => doc(db, 'stores', storeId, 'transactions', transactionId),
  khata: (storeId: string) => collection(db, 'stores', storeId, 'khata'),
  khataDoc: (storeId: string, entryId: string) => doc(db, 'stores', storeId, 'khata', entryId),
  inventoryMovements: (storeId: string) => collection(db, 'stores', storeId, 'inventoryMovements'),
  movementDoc: (storeId: string, movementId: string) => doc(db, 'stores', storeId, 'inventoryMovements', movementId),
  activity: (storeId: string) => collection(db, 'stores', storeId, 'activity'),
  activityDoc: (storeId: string, activityId: string) => doc(db, 'stores', storeId, 'activity', activityId),
  suppliers: (storeId: string) => collection(db, 'stores', storeId, 'suppliers'),
  supplierDoc: (storeId: string, orderId: string) => doc(db, 'stores', storeId, 'suppliers', orderId)
};

export class FirestoreService {
  private static syncStatus: CloudSyncStatus = {
    state: typeof navigator !== 'undefined' && !navigator.onLine ? 'OFFLINE' : 'CLOUD_CONNECTED',
    error: undefined,
    updatedAt: new Date().toISOString()
  };
  private static syncListeners = new Set<(status: CloudSyncStatus) => void>();
  private static networkListenersAttached = false;

  private static attachNetworkListeners() {
    if (this.networkListenersAttached || typeof window === 'undefined') return;
    this.networkListenersAttached = true;
    window.addEventListener('offline', () => {
      this.updateSyncStatus('OFFLINE', 'Browser network is offline');
    });
    window.addEventListener('online', () => {
      if (this.syncStatus.state === 'OFFLINE') {
        this.updateSyncStatus('CLOUD_SYNC_FAILED', 'Reconnecting to Cloud Firestore...');
      }
    });
  }

  static updateSyncStatus(state: CloudSyncState, error?: string) {
    const next: CloudSyncStatus = {
      state: typeof navigator !== 'undefined' && !navigator.onLine ? 'OFFLINE' : state,
      error: typeof navigator !== 'undefined' && !navigator.onLine ? 'Browser network is offline' : error,
      updatedAt: new Date().toISOString()
    };
    this.syncStatus = next;
    for (const listener of this.syncListeners) {
      listener(next);
    }
  }

  static getSyncStatus(): CloudSyncStatus {
    return this.syncStatus;
  }

  static subscribeSyncStatus(listener: (status: CloudSyncStatus) => void): () => void {
    this.attachNetworkListeners();
    this.syncListeners.add(listener);
    listener(this.syncStatus);
    return () => {
      this.syncListeners.delete(listener);
    };
  }

  /**
   * Initialize and seed Pakistani Kiryana Store data deterministically if store is empty
   */
  static async initializeStore(storeId: string, storeName: string): Promise<boolean> {
    try {
      const storeRef = storeCollections.storeDoc(storeId);
      const storeSnap = await getDoc(storeRef);

      if (storeSnap.exists() && storeSnap.data()?.isInitialized) {
        this.updateSyncStatus('CLOUD_CONNECTED');
        return false; // Already initialized, never overwrite
      }

      // Check if products exist
      const prodSnap = await getDocs(storeCollections.products(storeId));
      if (!prodSnap.empty) {
        // Mark as initialized
        await setDoc(storeRef, { storeId, storeName, isInitialized: true, updatedAt: serverTimestamp() }, { merge: true });
        this.updateSyncStatus('CLOUD_CONNECTED');
        return false;
      }

      const batch = writeBatch(db);

      // Set store metadata
      batch.set(storeRef, {
        storeId,
        storeName,
        isInitialized: true,
        seededAt: serverTimestamp(),
        createdAt: new Date().toISOString()
      }, { merge: true });

      // Seed Default Pakistani Kiryana Products
      for (const p of INITIAL_PRODUCTS) {
        const pRef = storeCollections.productDoc(storeId, p.id);
        batch.set(pRef, {
          ...p,
          storeId,
          stock: p.stockQuantity // Maintain both stock and stockQuantity for compatibility
        });
      }

      // Seed Default Customers
      for (const c of INITIAL_CUSTOMERS) {
        const cRef = storeCollections.customerDoc(storeId, c.id);
        batch.set(cRef, { ...c, storeId });
      }

      // Seed Initial Sales / Transactions
      for (const s of INITIAL_SALES) {
        const sRef = storeCollections.transactionDoc(storeId, s.id);
        batch.set(sRef, { ...s, storeId, kind: 'SALE' });
      }

      // Seed Initial Khata Ledger
      for (const k of INITIAL_KHATA_ENTRIES) {
        const kRef = storeCollections.khataDoc(storeId, k.id);
        batch.set(kRef, { ...k, storeId });
      }

      await batch.commit();
      this.updateSyncStatus('CLOUD_CONNECTED');
      console.log(`[Firestore] Successfully seeded store: ${storeName} (${storeId})`);
      return true;
    } catch (err: any) {
      this.updateSyncStatus('CLOUD_SYNC_FAILED', err?.message || 'Cloud seed failed');
      console.warn(`[Firestore] Cloud seed notice for store ${storeId}:`, err?.message);
      return false;
    }
  }

  /**
   * Real-time listener for Products
   */
  static subscribeProducts(storeId: string, onUpdate: (products: Product[]) => void): Unsubscribe {
    const q = query(storeCollections.products(storeId));
    return onSnapshot(
      q,
      snap => {
        this.updateSyncStatus('CLOUD_CONNECTED');
        if (!snap.empty) {
          const prods: Product[] = [];
          snap.forEach(d => {
            const data = d.data() as Partial<Product> & { stock?: unknown };
            const name = asText(data.nameRoman, asText(data.nameEn, d.id));
            prods.push({
              ...data,
              id: d.id,
              nameEn: asText(data.nameEn, name),
              nameUr: asText(data.nameUr, name),
              nameRoman: name,
              category: asText(data.category, 'General'),
              unit: asUnit(data.unit),
              costPrice: asNumber(data.costPrice),
              sellingPrice: asNumber(data.sellingPrice),
              stockQuantity: asNumber(data.stockQuantity ?? data.stock),
              minStockThreshold: asNumber(data.minStockThreshold, 4)
            });
          });
          onUpdate(prods);
        }
      },
      err => {
        if (err.code === 'permission-denied') {
          console.warn(`[Firestore] Products listener awaiting authorization (${storeId})`);
        } else {
          this.updateSyncStatus('CLOUD_SYNC_FAILED', err.message);
          console.warn(`[Firestore] Products listener warning (${storeId}):`, err.message);
        }
      }
    );
  }

  /**
   * Real-time listener for Customers
   */
  static subscribeCustomers(storeId: string, onUpdate: (customers: Customer[]) => void): Unsubscribe {
    const q = query(storeCollections.customers(storeId));
    return onSnapshot(
      q,
      snap => {
        if (!snap.empty) {
          const custs: Customer[] = [];
          snap.forEach(d => {
            const data = d.data() as Partial<Customer>;
            const name = asText(data.nameRoman, asText(data.nameEn, d.id));
            custs.push({
              ...data,
              id: d.id,
              nameEn: asText(data.nameEn, name),
              nameUr: asText(data.nameUr, name),
              nameRoman: name,
              phone: asText(data.phone, '-'),
              totalUdhaar: asNumber(data.totalUdhaar),
              creditLimit: asNumber(data.creditLimit)
            });
          });
          onUpdate(custs);
        }
      },
      err => {
        console.warn(`[Firestore] Customers listener warning (${storeId}):`, err.message);
      }
    );
  }

  /**
   * Real-time listener for Transactions / Sales
   */
  static subscribeSales(storeId: string, onUpdate: (sales: Sale[]) => void): Unsubscribe {
    const q = query(storeCollections.transactions(storeId));
    return onSnapshot(
      q,
      snap => {
        if (!snap.empty) {
          const salesWithOrder: Array<{ sale: Sale; sortTs: number }> = [];
          snap.forEach(d => {
            const data = d.data() as Partial<Sale> & { kind?: unknown; createdAtServer?: { toMillis?: () => number } };
            if (data.kind !== 'PAYMENT') {
              const items = Array.isArray(data.items)
                ? data.items
                    .filter(item => item && typeof item === 'object')
                    .map(item => ({
                      productId: asText(item.productId),
                      productName: asText(item.productName, 'Item'),
                      quantity: asNumber(item.quantity),
                      unit: asText(item.unit, 'piece'),
                      unitPrice: asNumber(item.unitPrice),
                      subtotal: asNumber(item.subtotal)
                    }))
                : [];
              const summary = asText(data.summary, items.map(item => `${item.productName} ${item.quantity}`).join(', '));
              // Ignore incomplete legacy documents instead of allowing one bad
              // Firestore record to crash the whole dashboard.
              if (!summary && items.length === 0) return;
              const serverMs =
                typeof data.createdAtServer?.toMillis === 'function'
                  ? data.createdAtServer.toMillis()
                  : Number.isFinite(Date.parse(asText(data.createdAt)))
                  ? Date.parse(asText(data.createdAt))
                  : 0;
              salesWithOrder.push({
                sale: {
                  ...data,
                  id: d.id,
                  invoiceNumber: asText(data.invoiceNumber, d.id),
                  customerName: asText(data.customerName),
                  items,
                  totalAmount: asNumber(data.totalAmount),
                  paymentType: data.paymentType === 'UDHAAR' ? 'UDHAAR' : 'CASH',
                  cashPaid: asNumber(data.cashPaid),
                  udhaarAmount: asNumber(data.udhaarAmount),
                  createdAt: asText(data.createdAt, new Date(serverMs || Date.now()).toISOString()),
                  summary
                },
                sortTs: serverMs
              });
            }
          });
          salesWithOrder.sort((a, b) => b.sortTs - a.sortTs);
          onUpdate(salesWithOrder.map(x => x.sale));
        }
      },
      err => {
        console.warn(`[Firestore] Transactions listener warning (${storeId}):`, err.message);
      }
    );
  }

  /**
   * Real-time listener for Khata Ledger
   */
  static subscribeKhata(storeId: string, onUpdate: (entries: KhataEntry[]) => void): Unsubscribe {
    const q = query(storeCollections.khata(storeId));
    return onSnapshot(
      q,
      snap => {
        if (!snap.empty) {
          const entries: KhataEntry[] = [];
          snap.forEach(d => {
            entries.push({ ...(d.data() as KhataEntry), id: d.id });
          });
          entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          onUpdate(entries);
        }
      },
      err => {
        console.warn(`[Firestore] Khata listener warning (${storeId}):`, err.message);
      }
    );
  }

  /**
   * Real-time listener for Inventory Movements
   */
  static subscribeMovements(storeId: string, onUpdate: (movements: InventoryMovement[]) => void): Unsubscribe {
    const q = query(storeCollections.inventoryMovements(storeId));
    return onSnapshot(
      q,
      snap => {
        if (!snap.empty) {
          const movements: InventoryMovement[] = [];
          snap.forEach(d => {
            movements.push({ ...(d.data() as InventoryMovement), id: d.id });
          });
          movements.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          onUpdate(movements);
        }
      },
      err => {
        console.warn(`[Firestore] Inventory Movements listener warning (${storeId}):`, err.message);
      }
    );
  }

  /**
   * Real-time listener for Activity Timeline
   */
  static subscribeActivity(storeId: string, onUpdate: (activity: ExecutionEvent[]) => void): Unsubscribe {
    const q = query(storeCollections.activity(storeId), orderBy('timestamp', 'desc'), limit(50));
    return onSnapshot(
      q,
      snap => {
        if (!snap.empty) {
          const events: ExecutionEvent[] = [];
          snap.forEach(d => {
            events.push({ ...(d.data() as ExecutionEvent), id: d.id });
          });
          onUpdate(events);
        }
      },
      err => {
        console.warn(`[Firestore] Activity listener warning (${storeId}):`, err.message);
      }
    );
  }

  /**
   * Atomic Sale Execution: Cash or Credit Sale with Inventory Deduction and Ledger Update
   */
  static async executeSale(
    storeId: string,
    sale: Sale,
    itemsToDeduct: Array<{ product: Product; quantity: number }>,
    customer?: Customer
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const batch = writeBatch(db);

      // 1. Record Sale in transactions
      const saleRef = storeCollections.transactionDoc(storeId, sale.id);
      batch.set(saleRef, {
        ...sale,
        storeId,
        kind: 'SALE',
        createdAtServer: serverTimestamp()
      });

      // 2. Decrement inventory for each product & log movement
      for (const item of itemsToDeduct) {
        const prodRef = storeCollections.productDoc(storeId, item.product.id);
        const newStock = Math.max(0, item.product.stockQuantity - item.quantity);
        batch.update(prodRef, {
          stockQuantity: newStock,
          stock: newStock,
          updatedAt: serverTimestamp()
        });

        const movId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const movRef = storeCollections.movementDoc(storeId, movId);
        const movement: InventoryMovement = {
          id: movId,
          storeId,
          productId: item.product.id,
          productName: item.product.nameRoman,
          type: 'SALE',
          quantityChange: -item.quantity,
          previousStock: item.product.stockQuantity,
          newStock,
          referenceId: sale.id,
          notes: `Sold ${item.quantity} ${item.product.unit} (Invoice: ${sale.invoiceNumber})`,
          createdAt: new Date().toISOString()
        };
        batch.set(movRef, movement);
      }

      // 3. If UDHAAR sale, update Customer outstanding balance and create Khata entry
      if (sale.paymentType === 'UDHAAR' && customer) {
        const custRef = storeCollections.customerDoc(storeId, customer.id);
        const newUdhaar = customer.totalUdhaar + sale.totalAmount;
        batch.update(custRef, {
          totalUdhaar: newUdhaar,
          lastTransactionAt: new Date().toISOString()
        });

        const khataId = `khata-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const khataRef = storeCollections.khataDoc(storeId, khataId);
        const khataEntry: KhataEntry = {
          id: khataId,
          storeId,
          customerId: customer.id,
          customerName: customer.nameRoman,
          type: 'DEBIT_SALE',
          amount: sale.totalAmount,
          balanceAfter: newUdhaar,
          referenceSaleId: sale.id,
          description: `Credit Sale: ${sale.summary} (Invoice: ${sale.invoiceNumber})`,
          createdAt: new Date().toISOString()
        };
        batch.set(khataRef, khataEntry);
      }

      await batch.commit();
      this.updateSyncStatus('CLOUD_CONNECTED');
      return { ok: true };
    } catch (err: any) {
      this.updateSyncStatus('CLOUD_SYNC_FAILED', err?.message || 'Cloud sale write failed');
      console.warn('[Firestore] executeSale transaction notice:', err.message);
      return { ok: false, error: err.message };
    }
  }

  /**
   * Atomic Customer Payment (Wasooli)
   */
  static async recordPayment(
    storeId: string,
    payment: PaymentRecord,
    customer: Customer
  ): Promise<{ ok: boolean; newUdhaar?: number; error?: string }> {
    try {
      const batch = writeBatch(db);
      const newUdhaar = Math.max(0, customer.totalUdhaar - payment.amount);

      // 1. Update customer balance
      const custRef = storeCollections.customerDoc(storeId, customer.id);
      batch.update(custRef, {
        totalUdhaar: newUdhaar,
        lastTransactionAt: new Date().toISOString()
      });

      // 2. Record payment in transactions
      const txRef = storeCollections.transactionDoc(storeId, payment.id);
      batch.set(txRef, {
        ...payment,
        storeId,
        kind: 'PAYMENT',
        totalAmount: payment.amount,
        createdAtServer: serverTimestamp()
      });

      // 3. Record in Khata
      const khataId = `khata-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const khataRef = storeCollections.khataDoc(storeId, khataId);
      const khataEntry: KhataEntry = {
        id: khataId,
        storeId,
        customerId: customer.id,
        customerName: customer.nameRoman,
        type: 'CREDIT_PAYMENT',
        amount: payment.amount,
        balanceAfter: newUdhaar,
        referenceSaleId: payment.id,
        description: `Customer payment (Wasooli) received: Rs. ${payment.amount.toLocaleString('en-PK')}`,
        createdAt: new Date().toISOString()
      };
      batch.set(khataRef, khataEntry);

      await batch.commit();
      this.updateSyncStatus('CLOUD_CONNECTED');
      return { ok: true, newUdhaar };
    } catch (err: any) {
      this.updateSyncStatus('CLOUD_SYNC_FAILED', err?.message || 'Cloud payment write failed');
      console.warn('[Firestore] recordPayment notice:', err.message);
      return { ok: false, error: err.message };
    }
  }

  /**
   * Atomic Product Restock
   */
  static async restockProduct(
    storeId: string,
    product: Product,
    quantityToAdd: number,
    actionId: string
  ): Promise<{ ok: boolean; newStock?: number; error?: string }> {
    try {
      const batch = writeBatch(db);
      const newStock = product.stockQuantity + quantityToAdd;

      const prodRef = storeCollections.productDoc(storeId, product.id);
      batch.update(prodRef, {
        stockQuantity: newStock,
        stock: newStock,
        updatedAt: serverTimestamp()
      });

      const movId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const movRef = storeCollections.movementDoc(storeId, movId);
      const movement: InventoryMovement = {
        id: movId,
        storeId,
        productId: product.id,
        productName: product.nameRoman,
        type: 'RESTOCK',
        quantityChange: quantityToAdd,
        previousStock: product.stockQuantity,
        newStock,
        referenceId: actionId,
        notes: `Restocked +${quantityToAdd} ${product.unit}`,
        createdAt: new Date().toISOString()
      };
      batch.set(movRef, movement);

      await batch.commit();
      this.updateSyncStatus('CLOUD_CONNECTED');
      return { ok: true, newStock };
    } catch (err: any) {
      this.updateSyncStatus('CLOUD_SYNC_FAILED', err?.message || 'Cloud restock write failed');
      console.warn('[Firestore] restockProduct notice:', err.message);
      return { ok: false, error: err.message };
    }
  }

  /**
   * Emit Activity Event
   */
  static async logActivity(storeId: string, event: ExecutionEvent): Promise<void> {
    try {
      const ref = storeCollections.activityDoc(storeId, event.id);
      await setDoc(ref, {
        ...event,
        storeId,
        createdAtServer: serverTimestamp()
      });
    } catch {
      // ignore
    }
  }

  /**
   * Save Supplier Order Draft
   */
  static async saveSupplierOrderDraft(storeId: string, draft: SupplierOrderDraft): Promise<void> {
    try {
      const ref = storeCollections.supplierDoc(storeId, draft.id);
      await setDoc(ref, {
        ...draft,
        storeId,
        updatedAt: serverTimestamp()
      });
    } catch {
      // ignore
    }
  }
}
