import React, { useState, useEffect } from 'react';
import { X, Loader2, MessageCircle, CheckCircle, Sparkles, AlertTriangle } from 'lucide-react';
import type { SupplierOrderDraft } from '../../types';
import { BusinessService } from '../../services/businessService';

interface SmartReorderModalProps {
  storeToken: string;
  onClose: () => void;
  onOrderApproved: (draft: SupplierOrderDraft) => void;
  language?: 'en' | 'ur';
}

export const SmartReorderModal: React.FC<SmartReorderModalProps> = ({
  storeToken,
  onClose,
  onOrderApproved,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<SupplierOrderDraft | null>(null);
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [approving, setApproving] = useState(false);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch('/api/tools/reorder-draft', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-store-token': storeToken
      },
      body: JSON.stringify({})
    })
      .then(res => res.json())
      .then(payload => {
        if (cancelled) return;
        if (payload?.ok && payload.data?.draft) {
          setDraft(payload.data.draft);
        } else {
          setError(payload?.error || 'Failed to generate reorder draft');
        }
      })
      .catch(() => {
        if (!cancelled) setError('Server se rabta nahi ho saka.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storeToken]);

  const handleQtyChange = (productId: string, newQty: number) => {
    if (!draft || newQty < 0) return;
    const updatedItems = draft.items.map(item =>
      item.productId === productId
        ? {
            ...item,
            suggestedQuantity: newQty,
            estimatedCost: Math.round(newQty * item.unitCost)
          }
        : item
    );
    setDraft({
      ...draft,
      items: updatedItems,
      totalEstimatedCost: updatedItems.reduce((sum, i) => sum + i.estimatedCost, 0)
    });
  };

  const buildWhatsAppMessage = () => {
    if (!draft) return '';
    const lines = [
      `Assalam-o-Alaikum${supplierName ? ` ${supplierName}` : ''},`,
      `${draft.storeName} ke liye naya stock order:`,
      '',
      ...draft.items
        .filter(i => i.suggestedQuantity > 0)
        .map(i => `- ${i.productName}: ${i.suggestedQuantity} ${i.unit} (Est. Rs. ${i.estimatedCost.toLocaleString('en-PK')})`),
      '',
      `Kul Andazan Raqam: Rs. ${draft.totalEstimatedCost.toLocaleString('en-PK')}`,
      `Shukriya!`
    ];
    return lines.join('\n');
  };

  const getWhatsAppUrl = () => {
    const digits = supplierPhone.replace(/[^\d]/g, '');
    const normalized = digits.startsWith('03') ? `92${digits.slice(1)}` : digits;
    const text = encodeURIComponent(buildWhatsAppMessage());
    return normalized ? `https://wa.me/${normalized}?text=${text}` : `https://wa.me/?text=${text}`;
  };

  const handleApproveDraft = async () => {
    if (!draft) return;
    setApproving(true);
    setError(null);
    try {
      const res = await fetch('/api/tools/approve-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-store-token': storeToken
        },
        body: JSON.stringify({
          ...draft,
          supplierName,
          supplierPhone
        })
      });
      const data = await res.json();
      if (res.ok && data.ok && data.order) {
        setApproved(true);
        onOrderApproved(data.order);
      } else {
        setError(data.error || 'Order approve nahi ho saka.');
      }
    } catch {
      setError('Server se rabta nahi ho saka.');
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#111f18] rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-[#1a3a2a] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[#1a3a2a] mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {isUrdu ? 'اسمارٹ ری آرڈر تجاویز' : 'Smart Reorder Suggestions'}
              </h3>
              <p className="text-[11px] text-gray-400">
                {isUrdu ? 'کم اسٹاک اشیاء کا سپلائر آرڈر ڈرافٹ' : 'Supplier order draft generated from actual low-stock inventory'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-[#1a3a2a] text-gray-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
            <span>{isUrdu ? 'اسٹاک کا جائزہ لیا جا رہا ہے...' : 'Analyzing inventory & sales...'}</span>
          </div>
        ) : error ? (
          <div className="p-3 bg-red-500/10 border border-red-500/25 text-red-400 text-xs rounded-xl flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : !draft || draft.items.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-400">
            {isUrdu ? 'تمام اشیاء کا اسٹاک وافر ہے!' : 'All products are above their reorder thresholds.'}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Supplier Info Inputs (never fabricated) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  {isUrdu ? 'سپلائر کا نام (اختیاری)' : 'Supplier Name (Optional)'}
                </label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={e => setSupplierName(e.target.value)}
                  placeholder="e.g. Haji Wholesaler"
                  className="w-full px-3 py-2 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] text-xs font-medium text-white placeholder-gray-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  {isUrdu ? 'واٹس ایپ نمبر' : 'Supplier WhatsApp Number'}
                </label>
                <input
                  type="text"
                  value={supplierPhone}
                  onChange={e => setSupplierPhone(e.target.value)}
                  placeholder="e.g. 03001234567"
                  className="w-full px-3 py-2 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] text-xs font-medium text-white placeholder-gray-500"
                />
              </div>
            </div>

            {/* Reorder Items */}
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {draft.items.map(item => (
                <div
                  key={item.productId}
                  className="p-3 bg-[#0d1a14] rounded-xl border border-[#1a3a2a] flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-white">{item.productName}</p>
                    <p className="text-[11px] text-gray-400">
                      Stock: <span className="text-red-400 font-bold">{item.currentStock}</span> / Min: {item.reorderThreshold} {item.unit}
                      {item.recentSalesQty > 0 ? ` • Sold: ${item.recentSalesQty}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      value={item.suggestedQuantity}
                      onChange={e => handleQtyChange(item.productId, parseInt(e.target.value, 10) || 0)}
                      className="w-16 px-2 py-1 bg-[#111f18] border border-[#1a3a2a] rounded-lg text-center font-bold text-white"
                    />
                    <span className="text-gray-400">{item.unit}</span>
                    <span className="font-bold text-emerald-400 w-20 text-right">
                      {BusinessService.formatCurrency(item.estimatedCost)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 bg-[#0d1a14] border border-[#1a3a2a] rounded-2xl flex items-center justify-between text-sm">
              <span className="font-bold text-gray-200">
                {isUrdu ? 'کل اندازاً لاگت:' : 'Estimated Order Total:'}
              </span>
              <span className="font-black text-emerald-400">
                {BusinessService.formatCurrency(draft.totalEstimatedCost)}
              </span>
            </div>

            {approved && (
              <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs rounded-xl flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400" />
                <span>
                  {isUrdu ? 'آرڈر ڈرافٹ محفوظ ہو گیا۔ اب آپ واٹس ایپ پر بھیج سکتے ہیں۔' : 'Order draft approved & saved. You can now review and send via WhatsApp.'}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-300 hover:bg-[#1a3a2a] transition"
              >
                {isUrdu ? 'بند کریں' : 'Close'}
              </button>

              <button
                type="button"
                onClick={handleApproveDraft}
                disabled={approving || approved}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition"
              >
                {approving ? 'Saving...' : approved ? 'Approved' : isUrdu ? 'ڈرافٹ منظور کریں' : 'Approve Draft'}
              </button>

              <a
                href={getWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-bold shadow-sm transition"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isUrdu ? 'واٹس ایپ پر بھیجیں' : 'Send on WhatsApp'}</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
