import React from 'react';
import { Clock, ArrowRight } from 'lucide-react';
import { Sale } from '../types';
import { BusinessService } from '../services/businessService';

interface RecentTransactionsCardProps {
  sales: Sale[];
  onViewAll: () => void;
  language?: 'en' | 'ur';
}

export const RecentTransactionsCard: React.FC<RecentTransactionsCardProps> = ({ sales, onViewAll, language = 'en' }) => {
  const isUrdu = language === 'ur';
  const displayedSales = sales.slice(0, 4);

  const productEmojis: Record<string, string> = {
    'Cheeni': '🍬', 'Sugar': '🍬', 'Oil': '🛢️', 'Milk': '🥛', 'Doodh': '🥛',
    'Tea': '🍵', 'Bread': '🍞', 'Rice': '🍚', 'Atta': '🌾', 'Ghee': '🧈'
  };
  const getEmoji = (s: string) => { for (const [k, e] of Object.entries(productEmojis)) if (s.toLowerCase().includes(k.toLowerCase())) return e; return '🛒'; };

  return (
    <div className="bg-[#111f18] rounded-2xl p-5 border border-[#1a3a2a] shadow-lg mb-5">
      <div className="flex items-center justify-between pb-3 border-b border-[#1a3a2a] mb-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center"><Clock className="w-3.5 h-3.5" /></div>
          <h3 className="text-sm font-bold text-white">{isUrdu ? 'حالیہ لین دین' : 'Recent Transactions'}</h3>
        </div>
        <button onClick={onViewAll} className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition">
          <span>{isUrdu ? 'سب دیکھیں' : 'View All'}</span><ArrowRight className="w-3 h-3" />
        </button>
      </div>
      <div className="divide-y divide-[#1a3a2a]">
        {displayedSales.map(sale => {
          const summary = sale.summary || sale.items.map(i => `${i.productName} ${i.quantity}`).join(', ');
          return (
            <div key={sale.id} className="py-3 flex items-center justify-between hover:bg-[#162b1f] rounded-xl px-1.5 transition">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#0d1a14] flex items-center justify-center text-lg shrink-0 border border-[#1a3a2a]">{getEmoji(summary)}</div>
                <div>
                  <p className="text-sm font-bold text-white leading-tight">{summary}</p>
                  <p className="text-xs text-gray-600 mt-0.5">{sale.createdAt}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-white">{BusinessService.formatCurrency(sale.totalAmount)}</p>
                {sale.paymentType === 'UDHAAR' && (
                  <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/15 px-1.5 py-0.5 rounded">{isUrdu ? 'ادھار' : 'Udhaar'}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
