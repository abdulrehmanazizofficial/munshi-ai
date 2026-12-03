import React, { useState } from 'react';
import { Search, UserPlus, HandCoins, ArrowLeft } from 'lucide-react';
import { Customer, KhataEntry } from '../../types';
import { BusinessService } from '../../services/businessService';

interface KhataViewProps {
  customers: Customer[];
  khataEntries: KhataEntry[];
  totalUdhaarAmount: number;
  onRecordPayment: (customerId: string) => void;
  onAddNewCustomer: (customer: Partial<Customer>) => void;
  onBackToHome: () => void;
  language?: 'en' | 'ur';
}

export const KhataView: React.FC<KhataViewProps> = ({
  customers,
  khataEntries,
  totalUdhaarAmount,
  onRecordPayment,
  onAddNewCustomer,
  onBackToHome,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id || '');
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustLimit, setNewCustLimit] = useState(10000);

  const filteredCustomers = customers.filter(c =>
    c.nameRoman.toLowerCase().includes(search.toLowerCase()) ||
    c.nameUr.includes(search) ||
    c.phone.includes(search)
  );

  const selectedCustomer = customers.find(c => c.id === selectedCustomerId) || customers[0];
  const customerLedger = khataEntries.filter(k => k.customerId === selectedCustomer?.id);

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    onAddNewCustomer({
      nameRoman: newCustName.trim(),
      nameEn: newCustName.trim(),
      nameUr: newCustName.trim(),
      phone: newCustPhone.trim() || '0300-0000000',
      totalUdhaar: 0,
      creditLimit: newCustLimit
    });
    setNewCustName('');
    setNewCustPhone('');
    setIsAddCustomerOpen(false);
  };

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
              {isUrdu ? 'ادھار کھاتہ رجسٹر (Customer Khata)' : 'Customer Udhaar & Ledger'}
            </h2>
            <p className="text-xs text-gray-400">
              {isUrdu ? 'گاہکوں کا حساب، ادھار، اور نقد وصولیاں' : 'Customer balances, udhaar sales, and cash payments'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right px-4 py-2 bg-[#0d1a14] rounded-xl border border-[#1a3a2a]">
            <span className="text-[11px] text-gray-400 block">
              {isUrdu ? 'مارکیٹ کا کل ادھار' : 'Total Outstanding Udhaar'}
            </span>
            <span className="text-base font-black text-emerald-400">
              {BusinessService.formatCurrency(totalUdhaarAmount)}
            </span>
          </div>

          <button
            onClick={() => setIsAddCustomerOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition active:scale-95"
          >
            <UserPlus className="w-4 h-4 stroke-[2.5]" />
            <span>{isUrdu ? 'نیا گاہک' : 'Add Customer'}</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Customer List on Left, Selected Customer Ledger on Right */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Customer List Column */}
        <div className="bg-[#111f18] rounded-2xl border border-[#1a3a2a] p-4 shadow-lg">
          <div className="relative mb-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={isUrdu ? 'گاہک تلاش کریں...' : 'Search customer...'}
              className="w-full pl-9 pr-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-xs font-medium text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="space-y-1 max-h-[500px] overflow-y-auto pr-1">
            {filteredCustomers.map(customer => {
              const isSelected = customer.id === selectedCustomer?.id;
              return (
                <div
                  key={customer.id}
                  onClick={() => setSelectedCustomerId(customer.id)}
                  className={`p-3 rounded-xl cursor-pointer border transition flex items-center justify-between ${
                    isSelected
                      ? 'bg-emerald-500/15 border-emerald-500/40'
                      : 'border-transparent hover:bg-[#162b1f]'
                  }`}
                >
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      {customer.nameRoman} ({customer.nameUr})
                    </h4>
                    <p className="text-[11px] text-gray-400">{customer.phone}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-emerald-400">
                      {BusinessService.formatCurrency(customer.totalUdhaar)}
                    </p>
                    <span className="text-[10px] text-gray-500">
                      Limit: {BusinessService.formatCurrency(customer.creditLimit)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Customer Ledger History */}
        <div className="md:col-span-2 bg-[#111f18] rounded-2xl border border-[#1a3a2a] p-5 shadow-lg flex flex-col justify-between">
          {selectedCustomer ? (
            <div>
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#1a3a2a] gap-3 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">
                    {selectedCustomer.nameRoman} ({selectedCustomer.nameUr})
                  </h3>
                  <p className="text-xs text-gray-400">
                    Phone: {selectedCustomer.phone} • Limit: {BusinessService.formatCurrency(selectedCustomer.creditLimit)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right mr-2">
                    <span className="text-xs text-gray-400 block">{isUrdu ? 'باقی ادھار' : 'Current Balance'}</span>
                    <span className="text-xl font-black text-emerald-400">
                      {BusinessService.formatCurrency(selectedCustomer.totalUdhaar)}
                    </span>
                  </div>

                  <button
                    onClick={() => onRecordPayment(selectedCustomer.id)}
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition active:scale-95"
                  >
                    <HandCoins className="w-4 h-4" />
                    <span>{isUrdu ? 'وصولی درج کریں' : 'Wasooli'}</span>
                  </button>
                </div>
              </div>

              {/* Ledger Entries Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0d1a14] text-gray-300 font-bold border-b border-[#1a3a2a]">
                    <tr>
                      <th className="py-2.5 px-3">{isUrdu ? 'تاریخ' : 'Date / Time'}</th>
                      <th className="py-2.5 px-3">{isUrdu ? 'تفصیل' : 'Description'}</th>
                      <th className="py-2.5 px-3">{isUrdu ? 'نوعیت' : 'Type'}</th>
                      <th className="py-2.5 px-3 text-right">{isUrdu ? 'رقم' : 'Amount'}</th>
                      <th className="py-2.5 px-3 text-right">{isUrdu ? 'بقایا بیلنس' : 'Balance'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a3a2a]">
                    {customerLedger.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-gray-500">
                          {isUrdu ? 'اس گاہک کی کوئی لین دین نہیں ہے' : 'No transactions recorded yet for this customer.'}
                        </td>
                      </tr>
                    ) : (
                      customerLedger.map(entry => (
                        <tr key={entry.id} className="hover:bg-[#162b1f]/60">
                          <td className="py-3 px-3 text-gray-400">{entry.createdAt}</td>
                          <td className="py-3 px-3 font-semibold text-white">{entry.description}</td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                entry.type === 'DEBIT_SALE'
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-emerald-500/20 text-emerald-400'
                              }`}
                            >
                              {entry.type === 'DEBIT_SALE' ? (isUrdu ? 'ادھار خریداری' : 'Udhaar Debit') : (isUrdu ? 'نقد وصولی' : 'Payment Credit')}
                            </span>
                          </td>
                          <td className={`py-3 px-3 text-right font-bold ${
                            entry.type === 'DEBIT_SALE' ? 'text-amber-400' : 'text-emerald-400'
                          }`}>
                            {entry.type === 'DEBIT_SALE' ? '+' : '-'} {BusinessService.formatCurrency(entry.amount)}
                          </td>
                          <td className="py-3 px-3 text-right font-black text-white">
                            {BusinessService.formatCurrency(entry.balanceAfter)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-gray-500 text-xs">
              {isUrdu ? 'گاہک منتخب کریں' : 'Select a customer from the left to view ledger.'}
            </div>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      {isAddCustomerOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#111f18] rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-[#1a3a2a] animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-white mb-4">
              {isUrdu ? 'نیا گاہک رجسٹر کریں' : 'Register New Customer'}
            </h3>
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  {isUrdu ? 'نام' : 'Customer Name'}
                </label>
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={e => setNewCustName(e.target.value)}
                  placeholder="e.g. Aslam Khan"
                  className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  {isUrdu ? 'موبائل نمبر' : 'Phone Number'}
                </label>
                <input
                  type="text"
                  value={newCustPhone}
                  onChange={e => setNewCustPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  {isUrdu ? 'ادھار کی حد (Credit Limit)' : 'Credit Limit (Rs.)'}
                </label>
                <input
                  type="number"
                  value={newCustLimit}
                  onChange={e => setNewCustLimit(parseInt(e.target.value, 10) || 5000)}
                  className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddCustomerOpen(false)}
                  className="px-3 py-2 text-xs font-semibold text-gray-300 hover:bg-[#1a3a2a] rounded-xl"
                >
                  {isUrdu ? 'منسوخ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-500 text-white text-xs font-bold rounded-xl hover:bg-emerald-600"
                >
                  {isUrdu ? 'محفوظ کریں' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
