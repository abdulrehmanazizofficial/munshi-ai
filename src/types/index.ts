export type PaymentType = 'CASH' | 'UDHAAR';

export type MeasurementUnit = 'kg' | 'g' | 'litre' | 'packet' | 'piece' | 'dozen' | 'carton';

export interface Product {
  id: string;
  storeId?: string;
  nameEn: string;
  nameUr: string;
  nameRoman: string;
  aliases?: string[];
  category: string;
  unit: MeasurementUnit;
  packageSize?: number;
  packageUnit?: MeasurementUnit;
  inventoryUnit?: MeasurementUnit;
  sellingUnit?: MeasurementUnit;
  conversionFactor?: number; // 1 inventoryUnit = conversionFactor * packageUnit
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  minStockThreshold: number;
  imageEmoji?: string;
}

export interface Customer {
  id: string;
  storeId?: string;
  nameEn: string;
  nameUr: string;
  nameRoman: string;
  phone: string;
  totalUdhaar: number;
  creditLimit: number;
  lastTransactionAt?: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
}

export interface Sale {
  id: string;
  storeId?: string;
  invoiceNumber: string;
  customerId?: string;
  customerName?: string;
  items: SaleItem[];
  totalAmount: number;
  paymentType: PaymentType;
  cashPaid: number;
  udhaarAmount: number;
  createdAt: string;
  summary: string;
}

export interface KhataEntry {
  id: string;
  storeId?: string;
  customerId: string;
  customerName: string;
  type: 'DEBIT_SALE' | 'CREDIT_PAYMENT';
  amount: number;
  balanceAfter: number;
  referenceSaleId?: string;
  description: string;
  createdAt: string;
}

export interface InventoryMovement {
  id: string;
  storeId?: string;
  productId: string;
  productName: string;
  type: 'SALE' | 'RESTOCK' | 'ADJUSTMENT';
  quantityChange: number;
  previousStock: number;
  newStock: number;
  referenceId?: string;
  notes: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  storeId?: string;
  customerId: string;
  customerName: string;
  amount: number;
  referenceActionId?: string;
  createdAt: string;
}

export type BusinessIntent =
  | 'SALE'
  | 'CREDIT_SALE'
  | 'RESTOCK'
  | 'CUSTOMER_PAYMENT'
  | 'INVENTORY_QUERY'
  | 'CUSTOMER_LEDGER_QUERY'
  | 'SALES_QUERY'
  | 'CLARIFICATION_NEEDED'
  | 'UNKNOWN';

export interface ClarificationOption {
  id: string;
  label: string;
  kind: 'product' | 'customer';
}

export interface ToolCallTrace {
  toolName: string;
  args: Record<string, unknown>;
  status: 'success' | 'failed' | 'pending';
  resultSummary?: string;
  timestamp: string;
}

export interface InterpretedAction {
  id: string;
  intent: BusinessIntent;
  customer?: Customer;
  items: Array<{
    product: Product;
    quantity: number; // Normalized to product.inventoryUnit (unit)
    requestedQuantity?: number; // Original user quantity (e.g. 5 kg)
    requestedUnit?: string; // Original user unit (e.g. kg)
    conversionNote?: string; // e.g. "5 kg = 1 packet (5kg/packet)"
    unitPrice: number;
    subtotal: number;
  }>;
  paymentType: PaymentType;
  totalAmount: number;
  confirmationText: string;
  confirmationTextUrdu: string;
  rawInput: string;
  needsConfirmation: boolean;
  needsClarification?: boolean;
  clarificationOptions?: ClarificationOption[];
  errorReason?: string;
  queryAnswer?: string;
  queryAnswerUrdu?: string;
  toolCalls?: ToolCallTrace[];
  modelUsed?: string;
}

export type ExecutionEventStatus =
  | 'processing'
  | 'waiting_for_confirmation'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ExecutionEvent {
  id: string;
  actionId: string;
  timestamp: string;
  eventType: string;
  operationName: string;
  status: ExecutionEventStatus;
  messageUrdu: string;
  messageEn: string;
  entityRef?: string;
  error?: string;
}

export interface SupplierOrderItem {
  productId: string;
  productName: string;
  productNameUr: string;
  currentStock: number;
  reorderThreshold: number;
  unit: string;
  recentSalesQty: number;
  suggestedQuantity: number;
  unitCost: number;
  estimatedCost: number;
}

export interface SupplierOrderDraft {
  id: string;
  storeId: string;
  storeName: string;
  supplierName: string;
  supplierPhone: string;
  items: SupplierOrderItem[];
  totalEstimatedCost: number;
  status: 'DRAFT' | 'APPROVED';
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'WARNING' | 'INFO' | 'SUCCESS';
  createdAt: string;
  read: boolean;
}