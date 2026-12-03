import React, { useState } from 'react';
import { X, Plus, PackageCheck } from 'lucide-react';
import { Product } from '../../types';

interface AddStockModalProps {
  products: Product[];
  defaultProductId?: string;
  onAddStock: (productId: string, quantity: number) => void;
  onClose: () => void;
  language?: 'en' | 'ur';
}

export const AddStockModal: React.FC<AddStockModalProps> = ({
  products,
  defaultProductId = 'prod-atta-5kg',
  onAddStock,
  onClose,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';
  const [selectedProductId, setSelectedProductId] = useState<string>(defaultProductId);
  const [quantity, setQuantity] = useState<number>(10);

  const selectedProduct = products.find(p => p.id === selectedProductId) || products[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quantity > 0 && selectedProductId) {
      onAddStock(selectedProductId, quantity);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#111f18] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#1a3a2a] animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-3 border-b border-[#1a3a2a] mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <PackageCheck className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-white">
              {isUrdu ? 'اسٹاک میں اضافہ' : 'Add Product Stock'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-[#1a3a2a] text-gray-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">
              {isUrdu ? 'پروڈکٹ منتخب کریں' : 'Select Product'}
            </label>
            <select
              value={selectedProductId}
              onChange={e => setSelectedProductId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            >
              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nameRoman} ({p.nameUr}) — Mojooda: {p.stockQuantity} {p.unit}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">
              {isUrdu ? `نئی مقدار (${selectedProduct?.unit || 'unit'})` : `Quantity to Add (${selectedProduct?.unit || 'unit'})`}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={e => setQuantity(parseInt(e.target.value, 10) || 1)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] text-base font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
              <span className="text-sm font-semibold text-gray-400 whitespace-nowrap">
                {selectedProduct?.unit}
              </span>
            </div>
          </div>

          {/* New stock preview */}
          <div className="p-3 bg-[#0d1a14] border border-[#1a3a2a] rounded-2xl flex items-center justify-between text-xs">
            <span className="text-gray-400">
              {isUrdu ? 'اپڈیٹ کے بعد نیا سٹاک:' : 'New stock after restock:'}
            </span>
            <span className="font-bold text-emerald-400">
              {(selectedProduct?.stockQuantity || 0) + quantity} {selectedProduct?.unit}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-300 hover:bg-[#1a3a2a] transition"
            >
              {isUrdu ? 'منسوخ' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>{isUrdu ? 'سٹاک میں شامل کریں' : 'Confirm Restock'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
