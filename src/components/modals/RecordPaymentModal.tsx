import React, { useState } from 'react';
import { X, Check, HandCoins } from 'lucide-react';
import { Customer } from '../../types';
import { BusinessService } from '../../services/businessService';

interface RecordPaymentModalProps {
  customers: Customer[];
  defaultCustomerId?: string;
  onRecordPayment: (customerId: string, amount: number) => void;
  onClose: () => void;
  language?: 'en' | 'ur';
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({
  customers,
  defaultCustomerId,
  onRecordPayment,
  onClose,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    defaultCustomerId || customers[0]?.id || ''
  );
  const [amount, setAmount] = useState<number>(500);

  const selectedCustomer = customers.find(c => c.id === selectedCustomerId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount > 0 && selectedCustomerId) {
      onRecordPayment(selectedCustomerId, amount);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#111f18] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#1a3a2a] animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-3 border-b border-[#1a3a2a] mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <HandCoins className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-white">
              {isUrdu ? 'ادھار وصولی (Payment Received)' : 'Record Cash Wasooli'}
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
              {isUrdu ? 'گاہک' : 'Customer'}
            </label>
            <select
              value={selectedCustomerId}
              onChange={e => setSelectedCustomerId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            >
              {customers.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nameRoman} ({c.nameUr}) — Baaqi Udhaar: {BusinessService.formatCurrency(c.totalUdhaar)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">
              {isUrdu ? 'وصول شدہ رقم (Rs.)' : 'Amount Received (Rs.)'}
            </label>
            <input
              type="number"
              min="10"
              step="10"
              value={amount}
              onChange={e => setAmount(parseInt(e.target.value, 10) || 0)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] text-lg font-bold text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          {selectedCustomer && (
            <div className="p-3 bg-[#0d1a14] border border-[#1a3a2a] rounded-2xl flex items-center justify-between text-xs">
              <span className="text-gray-400">
                {isUrdu ? 'وصولی کے بعد باقی ادھار:' : 'Remaining udhaar after payment:'}
              </span>
              <span className="font-bold text-emerald-400">
                {BusinessService.formatCurrency(Math.max(0, selectedCustomer.totalUdhaar - amount))}
              </span>
            </div>
          )}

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
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{isUrdu ? 'وصولی درج کریں' : 'Confirm Wasooli'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
