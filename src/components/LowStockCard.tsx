import React from 'react';
import { AlertTriangle, ArrowRight, Plus, CheckCircle, Sparkles } from 'lucide-react';
import { Product } from '../types';

interface LowStockCardProps {
  product?: Product;
  onAddStock: () => void;
  onSmartReorder: () => void;
  onViewAll: () => void;
  language?: 'en' | 'ur';
}

export const LowStockCard: React.FC<LowStockCardProps> = ({ product, onAddStock, onSmartReorder, onViewAll, language = 'en' }) => {
  const isUrdu = language === 'ur';

  return (
    <div className="bg-[#111f18] rounded-2xl p-5 border border-[#1a3a2a] shadow-lg">
      <div className="flex items-center justify-between pb-3 border-b border-[#1a3a2a] mb-3">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center"><AlertTriangle className="w-3.5 h-3.5" /></div>
          <h3 className="text-sm font-bold text-white">{isUrdu ? 'کم اسٹاک الرٹ' : 'Low Stock Alert'}</h3>
        </div>
        <button onClick={onViewAll} className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition">
          <span>{isUrdu ? 'سب دیکھیں' : 'View All'}</span><ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {product ? (
        <>
          <div className="flex items-center gap-4 py-2 mb-4">
            <div className="w-14 h-16 bg-[#0d1a14] rounded-xl border border-[#1a3a2a] flex flex-col items-center justify-center shrink-0 relative overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-1.5 bg-amber-500/20 border-b border-amber-500/10" />
              <div className="w-10 h-7 border border-[#1a3a2a] bg-[#162b1f] rounded-sm flex items-center justify-center px-0.5">
                <span className="text-[9px] font-black tracking-tight text-emerald-400 truncate">{product.nameRoman.split(' ')[0].toUpperCase()}</span>
              </div>
              <div className="w-4 h-1 bg-emerald-500/30 rounded-full mt-1.5 opacity-60" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white leading-tight">{product.nameRoman}</h4>
              <p className="text-sm font-bold text-red-400 mt-0.5">{isUrdu ? `صرف ${product.stockQuantity} باقی` : `Only ${product.stockQuantity} left`}</p>
            </div>
          </div>
          <div className="space-y-2">
            <button onClick={onAddStock} className="w-full flex items-center justify-center gap-2 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-sm font-semibold shadow-sm transition active:scale-[0.98]">
              <Plus className="w-4 h-4 stroke-[2.5]" /><span>{isUrdu ? 'سٹاک شامل کریں' : 'Add Stock'}</span>
            </button>
            <button onClick={onSmartReorder} className="w-full flex items-center justify-center gap-1.5 py-2 bg-[#0d1a14] hover:bg-[#162b1f] text-emerald-400 border border-[#1a3a2a] rounded-xl text-xs font-semibold transition">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" /><span>{isUrdu ? 'اسمارٹ ری آرڈر' : 'Smart Reorder'}</span>
            </button>
          </div>
        </>
      ) : (
        <div className="py-6 text-center space-y-2">
          <CheckCircle className="w-8 h-8 text-emerald-400 mx-auto" />
          <p className="text-xs font-semibold text-white">{isUrdu ? 'تمام اشیاء کا اسٹاک وافر ہے!' : 'All items are well stocked!'}</p>
        </div>
      )}
    </div>
  );
};
