import { Product, Customer, Sale, KhataEntry } from '../types';

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-cheeni',
    nameEn: 'Sugar (Cheeni)',
    nameUr: 'چینی',
    nameRoman: 'Cheeni',
    aliases: ['cheeni', 'chini', 'sugar', 'shakar', 'چینی'],
    category: 'Groceries',
    unit: 'kg',
    packageSize: 1,
    packageUnit: 'kg',
    inventoryUnit: 'kg',
    sellingUnit: 'kg',
    conversionFactor: 1,
    costPrice: 135,
    sellingPrice: 150,
    stockQuantity: 45,
    minStockThreshold: 15,
    imageEmoji: '🍚'
  },
  {
    id: 'prod-oil',
    nameEn: 'Cooking Oil 1L',
    nameUr: 'کوکنگ آئل 1 لیٹر',
    nameRoman: 'Cooking Oil 1L',
    aliases: ['oil', 'cooking oil', 'tel', 'tail', 'آئل', 'تیل', 'کوکنگ آئل'],
    category: 'Cooking Essentials',
    unit: 'litre',
    packageSize: 1,
    packageUnit: 'litre',
    inventoryUnit: 'litre',
    sellingUnit: 'litre',
    conversionFactor: 1,
    costPrice: 480,
    sellingPrice: 550,
    stockQuantity: 18,
    minStockThreshold: 10,
    imageEmoji: '🛢️'
  },
  {
    id: 'prod-atta-5kg',
    nameEn: 'Atta 5kg',
    nameUr: 'آٹا 5 کلو',
    nameRoman: 'Atta 5kg',
    aliases: ['atta', 'aata', 'ata', 'flour', 'آٹا', 'اٹا', 'آٹے', 'اٹے'],
    category: 'Flour & Grains',
    unit: 'packet',
    packageSize: 5,
    packageUnit: 'kg',
    inventoryUnit: 'packet',
    sellingUnit: 'packet',
    conversionFactor: 5,
    costPrice: 580,
    sellingPrice: 650,
    stockQuantity: 2, // 2 left! Matches mockup
    minStockThreshold: 5,
    imageEmoji: '🌾'
  },
  {
    id: 'prod-milk-1l',
    nameEn: 'Milk 1L',
    nameUr: 'دودھ 1 لیٹر',
    nameRoman: 'Doodh 1L',
    aliases: ['milk', 'doodh', 'dudh', 'دودھ'],
    category: 'Dairy',
    unit: 'litre',
    packageSize: 1,
    packageUnit: 'litre',
    inventoryUnit: 'litre',
    sellingUnit: 'litre',
    conversionFactor: 1,
    costPrice: 190,
    sellingPrice: 220,
    stockQuantity: 14,
    minStockThreshold: 8,
    imageEmoji: '🥛'
  },
  {
    id: 'prod-bread',
    nameEn: 'Bread (Double Roti)',
    nameUr: 'ڈبل روٹی',
    nameRoman: 'Double Roti',
    aliases: ['bread', 'double roti', 'roti', 'ڈبل روٹی'],
    category: 'Bakery',
    unit: 'piece',
    costPrice: 90,
    sellingPrice: 110,
    stockQuantity: 12,
    minStockThreshold: 6,
    imageEmoji: '🍞'
  },
  {
    id: 'prod-tea',
    nameEn: 'Tea (Tapal Danedar) 1 Packet',
    nameUr: 'چائے کی پتی',
    nameRoman: 'Tapal Danedar Chai (Tea)',
    aliases: ['tea', 'chai', 'patti', 'tapal', 'چائے', 'پتی'],
    category: 'Beverages',
    unit: 'packet',
    costPrice: 280,
    sellingPrice: 320,
    stockQuantity: 3, // Low stock
    minStockThreshold: 8,
    imageEmoji: '🍵'
  },
  {
    id: 'prod-rice-5kg',
    nameEn: 'Basmati Rice 5kg',
    nameUr: 'باسمتی چاول 5 کلو',
    nameRoman: 'Chawal 5kg (Rice)',
    aliases: ['rice', 'chawal', 'basmati', 'چاول'],
    category: 'Grains',
    unit: 'packet',
    packageSize: 5,
    packageUnit: 'kg',
    inventoryUnit: 'packet',
    sellingUnit: 'packet',
    conversionFactor: 5,
    costPrice: 1400,
    sellingPrice: 1600,
    stockQuantity: 4, // Low stock
    minStockThreshold: 6,
    imageEmoji: '🌾'
  },
  {
    id: 'prod-daal-chana',
    nameEn: 'Daal Chana 1kg',
    nameUr: 'دال چنا',
    nameRoman: 'Daal Chana',
    aliases: ['daal', 'dal', 'chana', 'daal chana', 'دال', 'دال چنا'],
    category: 'Pulses',
    unit: 'kg',
    costPrice: 220,
    sellingPrice: 260,
    stockQuantity: 3, // Low stock
    minStockThreshold: 10,
    imageEmoji: '🥣'
  },
  {
    id: 'prod-ghee-1kg',
    nameEn: 'Dalda Ghee 1kg',
    nameUr: 'گھی 1 کلو',
    nameRoman: 'Ghee 1kg',
    aliases: ['ghee', 'dalda', 'گھی'],
    category: 'Cooking Essentials',
    unit: 'packet',
    costPrice: 470,
    sellingPrice: 530,
    stockQuantity: 2, // Low stock
    minStockThreshold: 8,
    imageEmoji: '🧈'
  },
  {
    id: 'prod-surf',
    nameEn: 'Detergent Surf 500g',
    nameUr: 'سرف واشنگ پاؤڈر',
    nameRoman: 'Surf Packet',
    aliases: ['surf', 'detergent', 'washing powder', 'سرف'],
    category: 'Cleaning',
    unit: 'packet',
    costPrice: 150,
    sellingPrice: 180,
    stockQuantity: 4, // Low stock
    minStockThreshold: 10,
    imageEmoji: '🧼'
  },
  {
    id: 'prod-soap',
    nameEn: 'Lifebuoy Soap',
    nameUr: 'لائف بوائے صابن',
    nameRoman: 'Sabun',
    aliases: ['soap', 'sabun', 'lifebuoy', 'صابن'],
    category: 'Personal Care',
    unit: 'piece',
    costPrice: 75,
    sellingPrice: 95,
    stockQuantity: 4, // Low stock (total 7 low stock items)
    minStockThreshold: 12,
    imageEmoji: '🫧'
  }
];

export const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: 'cust-ahmed',
    nameEn: 'Ahmed',
    nameUr: 'احمد',
    nameRoman: 'Ahmed',
    phone: '0300-1234567',
    totalUdhaar: 4200,
    creditLimit: 15000,
    lastTransactionAt: 'Today, 4:20 PM'
  },
  {
    id: 'cust-tariq',
    nameEn: 'Tariq Sahab',
    nameUr: 'طارق صاحب',
    nameRoman: 'Tariq Sahab',
    phone: '0321-9876543',
    totalUdhaar: 18500,
    creditLimit: 25000,
    lastTransactionAt: 'Yesterday'
  },
  {
    id: 'cust-bilal',
    nameEn: 'Bilal Bhai',
    nameUr: 'بلال بھائی',
    nameRoman: 'Bilal',
    phone: '0333-5551234',
    totalUdhaar: 8400,
    creditLimit: 12000,
    lastTransactionAt: '3 days ago'
  },
  {
    id: 'cust-zahid',
    nameEn: 'Zahid General Store Contractor',
    nameUr: 'زاہد بھائی',
    nameRoman: 'Zahid Bhai',
    phone: '0312-4447788',
    totalUdhaar: 24600,
    creditLimit: 40000,
    lastTransactionAt: '5 days ago'
  },
  {
    id: 'cust-usman',
    nameEn: 'Usman Tailor',
    nameUr: 'عثمان درزی',
    nameRoman: 'Usman',
    phone: '0345-6663322',
    totalUdhaar: 12800,
    creditLimit: 20000,
    lastTransactionAt: '1 week ago'
  }
];

// Initial recent transactions matching mockup exact items
export const INITIAL_SALES: Sale[] = [
  {
    id: 'sale-001',
    invoiceNumber: 'INV-1094',
    customerId: 'cust-ahmed',
    customerName: 'Ahmed',
    items: [
      { productId: 'prod-cheeni', productName: 'Sugar', quantity: 2, unit: 'kg', unitPrice: 150, subtotal: 300 }
    ],
    totalAmount: 300,
    paymentType: 'UDHAAR',
    cashPaid: 0,
    udhaarAmount: 300,
    createdAt: 'Today, 4:20 PM',
    summary: 'Sugar 2kg, Oil 1L'
  },
  {
    id: 'sale-002',
    invoiceNumber: 'INV-1093',
    items: [
      { productId: 'prod-milk-1l', productName: 'Milk', quantity: 1, unit: 'L', unitPrice: 110, subtotal: 110 },
      { productId: 'prod-bread', productName: 'Bread', quantity: 1, unit: 'pc', unitPrice: 70, subtotal: 70 }
    ],
    totalAmount: 180,
    paymentType: 'CASH',
    cashPaid: 180,
    udhaarAmount: 0,
    createdAt: 'Today, 3:45 PM',
    summary: 'Milk 1L, Bread 1'
  },
  {
    id: 'sale-003',
    invoiceNumber: 'INV-1092',
    items: [
      { productId: 'prod-tea', productName: 'Tea', quantity: 1, unit: 'packet', unitPrice: 120, subtotal: 120 }
    ],
    totalAmount: 120,
    paymentType: 'CASH',
    cashPaid: 120,
    udhaarAmount: 0,
    createdAt: 'Today, 2:30 PM',
    summary: 'Tea 1 Packet'
  },
  {
    id: 'sale-004',
    invoiceNumber: 'INV-1091',
    items: [
      { productId: 'prod-rice-5kg', productName: 'Rice', quantity: 5, unit: 'kg', unitPrice: 150, subtotal: 750 }
    ],
    totalAmount: 750,
    paymentType: 'CASH',
    cashPaid: 750,
    udhaarAmount: 0,
    createdAt: 'Today, 1:20 PM',
    summary: 'Rice 5kg'
  }
];

export const INITIAL_KHATA_ENTRIES: KhataEntry[] = [
  {
    id: 'khata-1',
    customerId: 'cust-ahmed',
    customerName: 'Ahmed',
    type: 'DEBIT_SALE',
    amount: 300,
    balanceAfter: 4200,
    referenceSaleId: 'sale-001',
    description: 'Cheeni 2kg (Udhaar)',
    createdAt: 'Today, 4:20 PM'
  },
  {
    id: 'khata-2',
    customerId: 'cust-tariq',
    customerName: 'Tariq Sahab',
    type: 'DEBIT_SALE',
    amount: 2500,
    balanceAfter: 18500,
    description: 'Atta 10kg & Ghee',
    createdAt: 'Yesterday, 6:15 PM'
  },
  {
    id: 'khata-3',
    customerId: 'cust-ahmed',
    customerName: 'Ahmed',
    type: 'CREDIT_PAYMENT',
    amount: 2000,
    balanceAfter: 3900,
    description: 'Cash Wasooli (Payment received)',
    createdAt: 'Yesterday, 11:00 AM'
  }
];
