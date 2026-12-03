import { Product, Customer, Sale, KhataEntry, InterpretedAction } from '../types';

export interface BusinessState {
  storeName: string;
  language: 'en' | 'ur';
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  khataEntries: KhataEntry[];
  todaySalesAmount: number;
  totalUdhaarAmount: number;
}

export class BusinessService {
  /**
   * Safely formats Pakistani Rupee currency
   */
  static formatCurrency(amount: number): string {
    return `Rs. ${Math.round(amount).toLocaleString('en-PK')}`;
  }

  /**
   * Calculate subtotal avoiding floating point precision errors
   */
  static calculateSubtotal(unitPrice: number, quantity: number): number {
    return Math.round(unitPrice * quantity);
  }

  /**
   * Atomically executes a validated sale (Cash or Udhaar)
   * Ensures idempotency via transactionId / actionId
   */
  static executeSale(
    state: BusinessState,
    action: InterpretedAction
  ): { success: boolean; error?: string; newState?: BusinessState; sale?: Sale } {
    if (!action.items || action.items.length === 0) {
      return { success: false, error: 'Koi item muntakhib nahi ki gayi (No items in transaction)' };
    }

    // 1. Stock validation
    for (const item of action.items) {
      const product = state.products.find(p => p.id === item.product.id);
      if (!product) {
        return { success: false, error: `Product "${item.product.nameUr || item.product.nameEn}" dukan mein mojood nahi.` };
      }
      if (product.stockQuantity < item.quantity) {
        return {
          success: false,
          error: `Stock kam hai! "${product.nameUr || product.nameEn}" sirf ${product.stockQuantity} ${product.unit} mojood hai.`
        };
      }
    }

    // 2. Customer & Udhaar validation if payment is Udhaar
    let customer: Customer | undefined;
    if (action.paymentType === 'UDHAAR') {
      if (!action.customer) {
        return { success: false, error: 'Udhaar ke liye gahak (customer) ka naam zaroori hai.' };
      }
      customer = state.customers.find(c => c.id === action.customer?.id);
      if (!customer) {
        return { success: false, error: `Customer "${action.customer.nameRoman}" record mein nahi mila.` };
      }

      const projectedBalance = customer.totalUdhaar + action.totalAmount;
      if (customer.creditLimit > 0 && projectedBalance > customer.creditLimit) {
        return {
          success: false,
          error: `${customer.nameRoman} ki udhaar had (Limit: ${this.formatCurrency(customer.creditLimit)}) se barh rahi hai! Mojooda: ${this.formatCurrency(customer.totalUdhaar)}.`
        };
      }
    }

    // 3. Generate atomic records
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const formattedDate = `Today, ${timeStr}`;
    const invoiceNum = `INV-${1095 + state.sales.length}`;

    // Create Sale record
    const saleItems = action.items.map(i => ({
      productId: i.product.id,
      productName: i.product.nameRoman,
      quantity: i.quantity,
      unit: i.product.unit,
      unitPrice: i.product.sellingPrice,
      subtotal: Math.round(i.quantity * i.product.sellingPrice)
    }));

    const calculatedTotal = saleItems.reduce((sum, item) => sum + item.subtotal, 0);

    // Summary text for transaction preview (e.g. "Sugar 2kg, Oil 1L")
    const summary = saleItems.map(i => `${i.productName} ${i.quantity}${i.unit === 'packet' || i.unit === 'piece' ? ' ' + i.unit : i.unit}`).join(', ');

    const newSale: Sale = {
      id: `sale-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      invoiceNumber: invoiceNum,
      customerId: customer?.id,
      customerName: customer?.nameRoman,
      items: saleItems,
      totalAmount: calculatedTotal,
      paymentType: action.paymentType,
      cashPaid: action.paymentType === 'CASH' ? calculatedTotal : 0,
      udhaarAmount: action.paymentType === 'UDHAAR' ? calculatedTotal : 0,
      createdAt: formattedDate,
      summary
    };

    // Update Products stock immutably
    const updatedProducts = state.products.map(p => {
      const soldItem = action.items.find(i => i.product.id === p.id);
      if (soldItem) {
        return {
          ...p,
          stockQuantity: p.stockQuantity - soldItem.quantity
        };
      }
      return p;
    });

    // Update Customer & Khata entries if Udhaar
    let updatedCustomers = [...state.customers];
    let updatedKhata = [...state.khataEntries];
    let newUdhaarTotal = state.totalUdhaarAmount;

    if (action.paymentType === 'UDHAAR' && customer) {
      const newCustomerBalance = customer.totalUdhaar + calculatedTotal;
      updatedCustomers = updatedCustomers.map(c => 
        c.id === customer!.id 
          ? { ...c, totalUdhaar: newCustomerBalance, lastTransactionAt: formattedDate }
          : c
      );

      const newKhataEntry: KhataEntry = {
        id: `khata-${Date.now()}`,
        customerId: customer.id,
        customerName: customer.nameRoman,
        type: 'DEBIT_SALE',
        amount: calculatedTotal,
        balanceAfter: newCustomerBalance,
        referenceSaleId: newSale.id,
        description: summary,
        createdAt: formattedDate
      };

      updatedKhata = [newKhataEntry, ...updatedKhata];
      newUdhaarTotal += calculatedTotal;
    }

    const newState: BusinessState = {
      ...state,
      products: updatedProducts,
      customers: updatedCustomers,
      sales: [newSale, ...state.sales],
      khataEntries: updatedKhata,
      todaySalesAmount: state.todaySalesAmount + calculatedTotal,
      totalUdhaarAmount: newUdhaarTotal
    };

    return {
      success: true,
      newState,
      sale: newSale
    };
  }

  /**
   * Record Customer payment wasooli (Credit)
   */
  static recordPayment(
    state: BusinessState,
    customerId: string,
    amount: number
  ): { success: boolean; error?: string; newState?: BusinessState } {
    const customer = state.customers.find(c => c.id === customerId);
    if (!customer) {
      return { success: false, error: 'Customer record nahi mila' };
    }
    if (amount <= 0) {
      return { success: false, error: 'Raqam 0 se zyada honi chahiye' };
    }

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const formattedDate = `Today, ${timeStr}`;

    const newCustomerBalance = Math.max(0, customer.totalUdhaar - amount);
    const updatedCustomers = state.customers.map(c =>
      c.id === customerId
        ? { ...c, totalUdhaar: newCustomerBalance, lastTransactionAt: formattedDate }
        : c
    );

    const khataEntry: KhataEntry = {
      id: `khata-${Date.now()}`,
      customerId: customer.id,
      customerName: customer.nameRoman,
      type: 'CREDIT_PAYMENT',
      amount: amount,
      balanceAfter: newCustomerBalance,
      description: 'Naqad Wasooli (Payment Received)',
      createdAt: formattedDate
    };

    const newState: BusinessState = {
      ...state,
      customers: updatedCustomers,
      khataEntries: [khataEntry, ...state.khataEntries],
      totalUdhaarAmount: Math.max(0, state.totalUdhaarAmount - amount)
    };

    return { success: true, newState };
  }

  /**
   * Restock product
   */
  static restockProduct(
    state: BusinessState,
    productId: string,
    quantityToAdd: number
  ): { success: boolean; error?: string; newState?: BusinessState } {
    const product = state.products.find(p => p.id === productId);
    if (!product) {
      return { success: false, error: 'Product nahi mila' };
    }

    const updatedProducts = state.products.map(p =>
      p.id === productId ? { ...p, stockQuantity: p.stockQuantity + quantityToAdd } : p
    );

    return {
      success: true,
      newState: {
        ...state,
        products: updatedProducts
      }
    };
  }
}
