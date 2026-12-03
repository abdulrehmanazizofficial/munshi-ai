import React, { useState } from 'react';
import { Search, Plus, AlertTriangle, ArrowLeft } from 'lucide-react';
import { Product } from '../../types';
import { BusinessService } from '../../services/businessService';
import { isLowStockProduct } from '../../services/firestoreService';

interface StockViewProps {
  products: Product[];
  onRestock: (productId: string, quantity: number) => void;
  onAddNewProduct: (product: Partial<Product>) => void;
  onBackToHome: () => void;
  language?: 'en' | 'ur';
}

export const StockView: React.FC<StockViewProps> = ({
  products,
  onRestock,
  onAddNewProduct,
  onBackToHome,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';
  const [search, setSearch] = useState('');
  const [filterLowStockOnly, setFilterLowStockOnly] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // New product form states
  const [nameRoman, setNameRoman] = useState('');
  const [nameUr, setNameUr] = useState('');
  const [sellingPrice, setSellingPrice] = useState(100);
  const [costPrice, setCostPrice] = useState(80);
  const [stockQuantity, setStockQuantity] = useState(20);
  const [unit, setUnit] = useState<Product['unit']>('kg');

  const filteredProducts = products.filter(p => {
    const matchesSearch =
      p.nameRoman.toLowerCase().includes(search.toLowerCase()) ||
      p.nameEn.toLowerCase().includes(search.toLowerCase()) ||
      p.nameUr.includes(search);
    const matchesLowStock = !filterLowStockOnly || isLowStockProduct(p);
    return matchesSearch && matchesLowStock;
  });

  const lowStockCount = products.filter(isLowStockProduct).length;
  const totalStockValue = products.reduce((sum, p) => sum + (p.stockQuantity * p.sellingPrice), 0);

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameRoman.trim()) return;
    onAddNewProduct({
      nameRoman: nameRoman.trim(),
      nameEn: nameRoman.trim(),
      nameUr: nameUr.trim() || nameRoman.trim(),
      category: 'General',
      unit,
      costPrice,
      sellingPrice,
      stockQuantity,
      minStockThreshold: 5
    });
    setNameRoman('');
    setNameUr('');
    setIsAddModalOpen(false);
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
              {isUrdu ? 'دکان کا مال و اسٹاک (Inventory Register)' : 'Store Inventory & Stock'}
            </h2>
            <p className="text-xs text-gray-400">
              {isUrdu ? 'تمام اشیاء کی مقدار، قیمتیں اور الرٹس' : 'Item quantities, selling rates, and low stock thresholds'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right px-4 py-2 bg-[#0d1a14] rounded-xl border border-[#1a3a2a]">
            <span className="text-[11px] text-gray-400 block">
              {isUrdu ? 'کل مال کی مالیت' : 'Total Stock Value'}
            </span>
            <span className="text-base font-black text-emerald-400">
              {BusinessService.formatCurrency(totalStockValue)}
            </span>
          </div>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>{isUrdu ? 'نیا آئٹم شامل کریں' : 'Add Item'}</span>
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
            placeholder={isUrdu ? 'آئٹم تلاش کریں (مثلاً: چینی، آٹا، تیل)...' : 'Search product (e.g. Atta, Sugar, Oil)...'}
            className="w-full pl-10 pr-4 py-2.5 bg-[#111f18] border border-[#1a3a2a] rounded-xl text-sm font-medium text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
          />
        </div>

        <button
          onClick={() => setFilterLowStockOnly(!filterLowStockOnly)}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold border transition ${
            filterLowStockOnly
              ? 'bg-red-500 text-white border-red-500'
              : 'bg-[#111f18] text-gray-300 border-[#1a3a2a] hover:bg-[#162b1f]'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>
            {isUrdu ? `صرف کم اسٹاک (${lowStockCount})` : `Low Stock Alert (${lowStockCount})`}
          </span>
        </button>
      </div>

      {/* Stock Table */}
      <div className="bg-[#111f18] rounded-2xl border border-[#1a3a2a] shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0d1a14] text-gray-300 font-bold border-b border-[#1a3a2a]">
              <tr>
                <th className="py-3 px-4">{isUrdu ? 'آئٹم کا نام' : 'Product Name'}</th>
                <th className="py-3 px-4">{isUrdu ? 'کیٹیگری' : 'Category'}</th>
                <th className="py-3 px-4 text-right">{isUrdu ? 'خرید ریٹ' : 'Cost Rate'}</th>
                <th className="py-3 px-4 text-right">{isUrdu ? 'فروخت ریٹ' : 'Selling Rate'}</th>
                <th className="py-3 px-4 text-center">{isUrdu ? 'موجودہ اسٹاک' : 'Current Stock'}</th>
                <th className="py-3 px-4 text-center">{isUrdu ? 'کارروائی' : 'Quick Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a3a2a] font-medium">
              {filteredProducts.map(product => {
                const isLow = isLowStockProduct(product);
                return (
                  <tr key={product.id} className="hover:bg-[#162b1f]/60 transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="text-base">{product.imageEmoji || '📦'}</span>
                        <div>
                          <p className="font-bold text-white text-sm leading-tight">
                            {product.nameRoman}
                          </p>
                          <p className="text-xs text-gray-400 font-arabic">
                            {product.nameUr}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-gray-300">
                      {product.category}
                    </td>
                    <td className="py-3.5 px-4 text-right text-gray-400">
                      {BusinessService.formatCurrency(product.costPrice)}/{product.unit}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-emerald-400 text-sm">
                      {BusinessService.formatCurrency(product.sellingPrice)}/{product.unit}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${
                          isLow
                            ? 'bg-red-500/20 text-red-400 ring-1 ring-red-500/30'
                            : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {product.stockQuantity} {product.unit}
                        {isLow && (
                          <span className="ml-1 text-[10px] text-red-400 block sm:inline">
                            (Kam hai!)
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => onRestock(product.id, 10)}
                        className="px-3 py-1.5 bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-white rounded-lg text-xs font-bold transition"
                      >
                        + 10 {product.unit}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Product Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#111f18] rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-[#1a3a2a] animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-white mb-4">
              {isUrdu ? 'نیا آئٹم شامل کریں' : 'Add New Product'}
            </h3>
            <form onSubmit={handleCreateProduct} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Name (Roman Urdu / English)
                </label>
                <input
                  type="text"
                  required
                  value={nameRoman}
                  onChange={e => setNameRoman(e.target.value)}
                  placeholder="e.g. Rooh Afza"
                  className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Name (Urdu Script)
                </label>
                <input
                  type="text"
                  value={nameUr}
                  onChange={e => setNameUr(e.target.value)}
                  placeholder="مثلاً: روح افزا"
                  className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white font-arabic"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Cost Rate (Rs)
                  </label>
                  <input
                    type="number"
                    value={costPrice}
                    onChange={e => setCostPrice(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Selling Rate (Rs)
                  </label>
                  <input
                    type="number"
                    value={sellingPrice}
                    onChange={e => setSellingPrice(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Initial Stock
                  </label>
                  <input
                    type="number"
                    value={stockQuantity}
                    onChange={e => setStockQuantity(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Unit
                  </label>
                  <select
                    value={unit}
                    onChange={e => setUnit(e.target.value as Product['unit'])}
                    className="w-full px-3 py-2 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl text-sm text-white"
                  >
                    <option value="kg">kg</option>
                    <option value="litre">litre</option>
                    <option value="packet">packet</option>
                    <option value="piece">piece</option>
                    <option value="dozen">dozen</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-2 text-xs font-semibold text-gray-300 hover:bg-[#1a3a2a] rounded-xl"
                >
                  {isUrdu ? 'منسوخ' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-500 text-white text-xs font-bold rounded-xl hover:bg-emerald-600"
                >
                  {isUrdu ? 'محفوظ کریں' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
