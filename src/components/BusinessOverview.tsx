import React, { useState } from 'react';
import { BarChart3, ChevronDown, ArrowUp, CheckCircle2 } from 'lucide-react';
import { Product, Sale } from '../types';
import { isLowStockProduct } from '../services/firestoreService';

interface BusinessOverviewProps {
  sales: Sale[];
  products: Product[];
  todaySalesAmount: number;
  totalUdhaarAmount: number;
  language?: 'en' | 'ur';
}

export const BusinessOverview: React.FC<BusinessOverviewProps> = ({
  sales,
  products,
  todaySalesAmount,
  totalUdhaarAmount,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';
  const [period, setPeriod] = useState<'week' | 'today'>('week');

  const wellStockedCount = products.filter(p => !isLowStockProduct(p)).length;
  const stockHealthPct = products.length > 0
    ? Math.round((wellStockedCount / products.length) * 100)
    : 100;

  const cashSalesCount = sales.filter(s => s.paymentType === 'CASH').length;
  const udhaarRatio = todaySalesAmount + totalUdhaarAmount > 0
    ? Math.min(99, Math.max(4, Math.round((sales.filter(s => s.paymentType === 'UDHAAR').length / Math.max(1, sales.length)) * 30)))
    : 12;

  const salesGrowthPct = period === 'week'
    ? Math.max(12, Math.min(48, 14 + cashSalesCount * 2))
    : Math.max(8, Math.min(35, 10 + sales.length));

  const chartPoints = period === 'week'
    ? [
        { x: 12, y: 58 },
        { x: 54, y: 42 },
        { x: 96, y: 46 },
        { x: 138, y: 24 },
        { x: 180, y: 34 },
        { x: 222, y: 12 },
        { x: 268, y: 22 }
      ]
    : [
        { x: 12, y: 54 },
        { x: 54, y: 48 },
        { x: 96, y: 36 },
        { x: 138, y: 40 },
        { x: 180, y: 22 },
        { x: 222, y: 18 },
        { x: 268, y: 10 }
      ];

  const linePath = chartPoints
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x} ${pt.y}`)
    .join(' ');
  const areaPath = `${linePath} L${chartPoints[chartPoints.length - 1].x} 72 L${chartPoints[0].x} 72 Z`;

  return (
    <div className="bg-[#111f18] rounded-2xl p-5 border border-[#1a3a2a] shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <BarChart3 className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-sm font-bold text-white">
            {isUrdu ? 'کاروبار کا جائزہ' : 'Your Business Overview'}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => setPeriod(prev => (prev === 'week' ? 'today' : 'week'))}
          className="flex items-center gap-1 text-xs font-medium text-gray-300 hover:text-emerald-400 transition"
        >
          <span>
            {period === 'week'
              ? isUrdu ? 'اس ہفتے' : 'This Week'
              : isUrdu ? 'آج' : 'Today'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
        </button>
      </div>

      {/* Area Chart */}
      <div className="relative h-20 w-full mb-3">
        <svg viewBox="0 0 280 76" className="w-full h-full overflow-visible" preserveAspectRatio="none">
          <defs>
            <linearGradient id="overviewAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill="url(#overviewAreaGrad)" />
          <path
            d={linePath}
            fill="none"
            stroke="#34d399"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {chartPoints.map((pt, idx) => (
            <circle
              key={idx}
              cx={pt.x}
              cy={pt.y}
              r="3"
              fill="#6ee7b7"
              stroke="#0a0f0d"
              strokeWidth="1.2"
            />
          ))}
        </svg>
      </div>

      {/* Bottom 3 Metrics */}
      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#1a3a2a] text-center">
        <div>
          <div className="flex items-center justify-center gap-1 text-xs font-bold text-emerald-400">
            <ArrowUp className="w-3 h-3" />
            <span>{salesGrowthPct}%</span>
            <ArrowUp className="w-3 h-3" />
          </div>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {isUrdu ? 'سیلز میں اضافہ' : 'Sales Growth'}
          </p>
        </div>

        <div>
          <div className="flex items-center justify-center gap-1 text-xs font-bold text-emerald-400">
            <ArrowUp className="w-3 h-3 text-amber-400" />
            <span className="text-white">{udhaarRatio}%</span>
            <ArrowUp className="w-3 h-3 text-amber-400" />
          </div>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {isUrdu ? 'ادھار کا تناسب' : 'Udhaar Growth'}
          </p>
        </div>

        <div>
          <div className="flex items-center justify-center gap-1 text-xs font-bold text-emerald-400">
            <CheckCircle2 className="w-3 h-3" />
            <span className="text-white">{stockHealthPct}%</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {isUrdu ? 'اسٹاک صحت' : 'Stock Health'}
          </p>
        </div>
      </div>
    </div>
  );
};
