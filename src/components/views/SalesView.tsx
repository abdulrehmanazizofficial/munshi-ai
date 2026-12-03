import React, { useState } from 'react';
import { Search, ArrowLeft, Plus } from 'lucide-react';
import { Sale } from '../../types';
import { BusinessService } from '../../services/businessService';

interface SalesViewProps {
  sales: Sale[];
  todaySalesAmount: number;
  onBackToHome: () => void;
  onNewSale: () => void;
  language?: 'en' | 'ur';
}

export const SalesView: React.FC<SalesViewProps> = ({
  sales,
  todaySalesAmount,
  onBackToHome,
  onNewSale,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'CASH' | 'UDHAAR'>('ALL');

  const filteredSales = sales.filter(s => {
    const matchesFilter = filter === 'ALL' || s.paymentType === filter;
    const matchesSearch =
      s.invoiceNumber.toLowerCase().includes(search.toLowerCase()) ||
      (s.customerName && s.customerName.toLowerCase().includes(search.toLowerCase())) ||
      s.summary.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#111f18] p-5 rounded-2xl border border-[#1a3a2a] shadow-lg">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToHome}
            className="p-2 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] hover:bg-[#162b1f] text-gray-300 transition"
            title="Wapas Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-white">
              {isUrdu ? 'سیلز کا رجسٹر (Sales Register)' : 'Sales & Receipts Register'}
            </h2>
            <p className="text-xs text-gray-400">
              {isUrdu ? 'تمام نقد اور ادھار فروخت کا تفصیلی ریکارڈ' : 'All cash and udhaar sales records'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right px-4 py-2 bg-[#0d1a14] rounded-xl border border-[#1a3a2a]">
            <span className="text-[11px] text-gray-400 block">
              {isUrdu ? 'آج کی کل فروخت' : "Today's Total Sales"}
            </span>
            <span className="text-base font-black text-emerald-400">
              {BusinessService.formatCurrency(todaySalesAmount)}
            </span>
          </div>

          <button
            onClick={onNewSale}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>{isUrdu ? 'نئی سیل' : 'New Sale'}</span>
          </button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={isUrdu ? 'گاہک، رسید نمبر یا آئٹم تلاش کریں...' : 'Search by customer, invoice # or item...'}
            className="w-full pl-10 pr-4 py-2.5 bg-[#111f18] border border-[#1a3a2a] rounded-xl text-sm font-medium text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => setFilter('ALL')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              filter === 'ALL'
                ? 'bg-emerald-500 text-white border-emerald-500'
                : 'bg-[#111f18] text-gray-300 border-[#1a3a2a] hover:bg-[#162b1f]'
            }`}
          >
            {isUrdu ? 'تمام' : 'All'}
          </button>
          <button
            onClick={() => setFilter('CASH')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              filter === 'CASH'
                ? 'bg-emerald-500 text-white border-emerald-500'
                : 'bg-[#111f18] text-gray-300 border-[#1a3a2a] hover:bg-[#162b1f]'
            }`}
          >
            {isUrdu ? 'نقد (Cash)' : 'Cash'}
          </button>
          <button
            onClick={() => setFilter('UDHAAR')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
              filter === 'UDHAAR'
                ? 'bg-emerald-500 text-white border-emerald-500'
                : 'bg-[#111f18] text-gray-300 border-[#1a3a2a] hover:bg-[#162b1f]'
            }`}
          >
            {isUrdu ? 'ادھار (Udhaar)' : 'Udhaar'}
          </button>
        </div>
      </div>

      {/* Sales Table / List */}
      <div className="bg-[#111f18] rounded-2xl border border-[#1a3a2a] shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0d1a14] text-gray-300 font-bold border-b border-[#1a3a2a]">
              <tr>
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">{isUrdu ? 'تاریخ / وقت' : 'Date / Time'}</th>
                <th className="py-3 px-4">{isUrdu ? 'گاہک' : 'Customer'}</th>
                <th className="py-3 px-4">{isUrdu ? 'اشیاء' : 'Items Sold'}</th>
                <th className="py-3 px-4">{isUrdu ? 'ادائیگی' : 'Payment'}</th>
                <th className="py-3 px-4 text-right">{isUrdu ? 'کل رقم' : 'Total Amount'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a3a2a] font-medium">
              {filteredSales.map(sale => (
                <tr key={sale.id} className="hover:bg-[#162b1f]/60 transition">
                  <td className="py-3.5 px-4 font-mono font-bold text-emerald-400">
                    {sale.invoiceNumber}
                  </td>
                  <td className="py-3.5 px-4 text-gray-400 whitespace-nowrap">
                    {sale.createdAt}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-white">
                    {sale.customerName || (isUrdu ? 'عام گاہک (Cash)' : 'Walk-in Cash')}
                  </td>
                  <td className="py-3.5 px-4 text-gray-300">
                    {sale.summary || sale.items.map(i => `${i.productName} (${i.quantity})`).join(', ')}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                        sale.paymentType === 'UDHAAR'
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-emerald-500/20 text-emerald-400'
                      }`}
                    >
                      {sale.paymentType}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold text-white text-sm">
                    {BusinessService.formatCurrency(sale.totalAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
