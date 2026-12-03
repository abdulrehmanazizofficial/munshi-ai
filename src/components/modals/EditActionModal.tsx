import React, { useState } from 'react';
import { X, Trash2, Check } from 'lucide-react';
import { InterpretedAction, Product, Customer, PaymentType } from '../../types';

interface EditActionModalProps {
  action: InterpretedAction;
  products: Product[];
  customers: Customer[];
  onSave: (updatedAction: InterpretedAction) => void;
  onClose: () => void;
  language?: 'en' | 'ur';
}

export const EditActionModal: React.FC<EditActionModalProps> = ({
  action,
  products,
  customers,
  onSave,
  onClose,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(action.customer?.id || '');
  const [paymentType, setPaymentType] = useState<PaymentType>(action.paymentType);
  const [items, setItems] = useState(
    action.items.map(i => ({
      productId: i.product.id,
      quantity: i.quantity,
      unitPrice: i.unitPrice
    }))
  );

  const handleQuantityChange = (index: number, newQty: number) => {
    if (newQty <= 0) return;
    const updated = [...items];
    updated[index].quantity = newQty;
    setItems(updated);
  };

  const handlePriceChange = (index: number, newPrice: number) => {
    if (newPrice < 0) return;
    const updated = [...items];
    updated[index].unitPrice = newPrice;
    setItems(updated);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const handleAddItem = (prodId: string) => {
    const prod = products.find(p => p.id === prodId);
    if (!prod) return;
    setItems([...items, { productId: prod.id, quantity: 1, unitPrice: prod.sellingPrice }]);
  };

  const handleSave = () => {
    const resolvedCustomer = customers.find(c => c.id === selectedCustomerId);
    const populatedItems = items.map(item => {
      const prod = products.find(p => p.id === item.productId) || products[0];
      return {
        product: prod,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        subtotal: Math.round(item.quantity * item.unitPrice)
      };
    });

    const total = populatedItems.reduce((acc, curr) => acc + curr.subtotal, 0);

    let confirmEn = '';
    let confirmUr = '';
    if (paymentType === 'UDHAAR' && resolvedCustomer) {
      confirmEn = `${resolvedCustomer.nameRoman} ke khatay mein Rs. ${total.toLocaleString('en-PK')} add kar doon?`;
      confirmUr = `کیا ${resolvedCustomer.nameUr || resolvedCustomer.nameRoman} کے کھاتے میں ${total.toLocaleString('en-PK')} روپے جمع کر دوں؟`;
    } else {
      confirmEn = `Rs. ${total.toLocaleString('en-PK')} ki naqad sale confirm karein?`;
      confirmUr = `کیا ${total.toLocaleString('en-PK')} روپے کی نقد فروخت تصدیق کریں؟`;
    }

    onSave({
      ...action,
      customer: resolvedCustomer,
      paymentType,
      items: populatedItems,
      totalAmount: total,
      confirmationText: confirmEn,
      confirmationTextUrdu: confirmUr
    });
  };

  const calculatedTotal = items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#111f18] rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#1a3a2a] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#1a3a2a] mb-4">
          <h3 className="text-lg font-bold text-white">
            {isUrdu ? 'لین دین تبدیل کریں' : 'Edit Transaction'}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#1a3a2a] text-gray-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Customer Select */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-gray-300 mb-1">
            {isUrdu ? 'گاہک کا نام' : 'Customer Name'}
          </label>
          <select
            value={selectedCustomerId}
            onChange={e => setSelectedCustomerId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
          >
            <option value="">{isUrdu ? '-- عام گاہک (Walk-in Customer) --' : '-- Walk-in Customer --'}</option>
            {customers.map(c => (
              <option key={c.id} value={c.id}>
                {c.nameRoman} ({c.nameUr}) - Udhaar: Rs. {c.totalUdhaar.toLocaleString('en-PK')}
              </option>
            ))}
          </select>
        </div>

        {/* Payment Type */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-gray-300 mb-1">
            {isUrdu ? 'ادائیگی کی قسم' : 'Payment Type'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPaymentType('CASH')}
              className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                paymentType === 'CASH'
                  ? 'bg-emerald-500 text-white border-emerald-500'
                  : 'bg-[#0d1a14] text-gray-300 border-[#1a3a2a] hover:bg-[#162b1f]'
              }`}
            >
              {isUrdu ? 'نقد (Cash)' : 'Cash (Naqad)'}
            </button>
            <button
              type="button"
              onClick={() => setPaymentType('UDHAAR')}
              className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                paymentType === 'UDHAAR'
                  ? 'bg-emerald-500 text-white border-emerald-500'
                  : 'bg-[#0d1a14] text-gray-300 border-[#1a3a2a] hover:bg-[#162b1f]'
              }`}
            >
              {isUrdu ? 'ادھار کھاتہ (Udhaar)' : 'Udhaar (Khata)'}
            </button>
          </div>
        </div>

        {/* Items List */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-gray-300 mb-2">
            {isUrdu ? 'اشیاء' : 'Items'}
          </label>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
            {items.map((item, idx) => {
              const product = products.find(p => p.id === item.productId);
              return (
                <div key={idx} className="flex items-center gap-2 p-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-xs">
                  <div className="flex-1 font-semibold text-white">
                    {product?.nameRoman || 'Product'}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-gray-400">Qty:</span>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={e => handleQuantityChange(idx, parseFloat(e.target.value) || 1)}
                      className="w-14 px-2 py-1 bg-[#111f18] border border-[#1a3a2a] rounded text-center font-bold text-white"
                    />
                    <span className="text-gray-400">{product?.unit}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-gray-400">Rate:</span>
                    <input
                      type="number"
                      min="0"
                      value={item.unitPrice}
                      onChange={e => handlePriceChange(idx, parseInt(e.target.value, 10) || 0)}
                      className="w-16 px-2 py-1 bg-[#111f18] border border-[#1a3a2a] rounded text-center font-bold text-white"
                    />
                  </div>
                  <button
                    onClick={() => handleRemoveItem(idx)}
                    disabled={items.length <= 1}
                    className="p-1 text-gray-500 hover:text-red-400 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Quick Add Product dropdown */}
          <div className="mt-2 flex gap-2">
            <select
              onChange={e => {
                if (e.target.value) {
                  handleAddItem(e.target.value);
                  e.target.value = '';
                }
              }}
              defaultValue=""
              className="flex-1 px-3 py-1.5 rounded-lg border border-[#1a3a2a] text-xs bg-[#0d1a14] text-gray-300"
            >
              <option value="" disabled>+ Aur cheez add karein...</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nameRoman} - Rs. {p.sellingPrice}/{p.unit}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Total Summary */}
        <div className="p-3 bg-[#0d1a14] border border-[#1a3a2a] rounded-2xl flex items-center justify-between mb-5">
          <span className="text-sm font-bold text-gray-200">
            {isUrdu ? 'کل رقم:' : 'Total Amount:'}
          </span>
          <span className="text-lg font-black text-emerald-400">
            Rs. {calculatedTotal.toLocaleString('en-PK')}
          </span>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-300 hover:bg-[#1a3a2a] transition"
          >
            {isUrdu ? 'منسوخ' : 'Cancel'}
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition"
          >
            <Check className="w-4 h-4" />
            <span>{isUrdu ? 'محفوظ کریں' : 'Save Changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
