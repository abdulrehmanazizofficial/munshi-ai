import React from 'react';
import { ShoppingCart, Wallet, AlertTriangle, TrendingUp } from 'lucide-react';
import { BusinessService } from '../services/businessService';

interface StatCardsProps {
  todaySales: number;
  totalUdhaar: number;
  lowStockCount: number;
  onSalesClick?: () => void;
  onUdhaarClick?: () => void;
  onLowStockClick?: () => void;
  language?: 'en' | 'ur';
}

const MiniSparkline = ({ color, variant }: { color: string; variant: 'up' | 'down' | 'wave' }) => {
  const paths: Record<string, string> = {
    up: 'M0 20 Q10 18 20 15 Q30 12 40 10 Q50 8 60 5 Q70 3 80 2',
    down: 'M0 5 Q10 7 20 10 Q30 14 40 12 Q50 16 60 18 Q70 15 80 20',
    wave: 'M0 15 Q10 5 20 12 Q30 20 40 10 Q50 18 60 8 Q70 16 80 6'
  };
  return (
    <svg className="w-20 h-8 opacity-70" viewBox="0 0 80 24" fill="none">
      <path d={paths[variant]} stroke={color} strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
};

export const StatCards: React.FC<StatCardsProps> = ({
  todaySales, totalUdhaar, lowStockCount,
  onSalesClick, onUdhaarClick, onLowStockClick,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
      <div onClick={onSalesClick} className="bg-[#111f18] rounded-2xl p-4 border border-[#1a3a2a] flex items-center justify-between cursor-pointer hover:border-emerald-500/30 transition">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <p className="text-xs text-gray-500 font-medium">{isUrdu ? 'آج کی فروخت' : "Today's Sales"}</p>
            <p className="text-xl font-bold text-white tracking-tight">{BusinessService.formatCurrency(todaySales)}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-0.5"><TrendingUp className="w-3 h-3" /> +5%</span>
          <MiniSparkline color="#10b981" variant="up" />
        </div>
      </div>

      <div onClick={onUdhaarClick} className="bg-[#111f18] rounded-2xl p-4 border border-[#1a3a2a] flex items-center justify-between cursor-pointer hover:border-amber-500/30 transition">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <p className="text-xs text-gray-500 font-medium">{isUrdu ? 'کل ادھار' : 'Total Udhaar'}</p>
            <p className="text-xl font-bold text-white tracking-tight">{BusinessService.formatCurrency(totalUdhaar)}</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-[10px] font-bold text-amber-400 flex items-center gap-0.5">+8%</span>
          <MiniSparkline color="#f59e0b" variant="wave" />
        </div>
      </div>

      <div onClick={onLowStockClick} className="bg-[#111f18] rounded-2xl p-4 border border-[#1a3a2a] flex items-center justify-between cursor-pointer hover:border-red-500/30 transition">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-red-500/15 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-red-400" />
          </div>
          <div>
            <p className="text-xs text-gray-500 font-medium">{isUrdu ? 'کم اسٹاک کی اطلاع' : 'Low Stock Alert'}</p>
            <p className="text-xl font-bold text-red-400 tracking-tight">{lowStockCount} {isUrdu ? 'اشیاء' : 'Items'}</p>
          </div>
        </div>
        <MiniSparkline color="#ef4444" variant="down" />
      </div>
    </div>
  );
};
