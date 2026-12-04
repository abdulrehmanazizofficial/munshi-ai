import React, { useState } from 'react';
import { Store, Globe, RotateCcw, ArrowLeft, Check } from 'lucide-react';

interface SettingsViewProps {
  storeName: string;
  storeId: string;
  onUpdateStoreName: (newName: string) => void;
  onResetData: () => void;
  onBackToHome: () => void;
  language: 'en' | 'ur';
  onLanguageToggle: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  storeName,
  storeId,
  onUpdateStoreName,
  onResetData,
  onBackToHome,
  language,
  onLanguageToggle
}) => {
  const isUrdu = language === 'ur';
  const [editingName, setEditingName] = useState(storeName);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSaveStore = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingName.trim()) {
      onUpdateStoreName(editingName.trim());
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto animate-in fade-in duration-150">
      {/* Top Banner */}
      <div className="flex items-center gap-3 bg-[#111f18] p-5 rounded-2xl border border-[#1a3a2a] shadow-lg">
        <button
          onClick={onBackToHome}
          className="p-2 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] hover:bg-[#162b1f] text-gray-300 transition"
          title="Wapas Dashboard"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-xl font-bold text-white">
            {isUrdu ? 'سیٹنگز اور ترتیبات' : 'Settings & Preferences'}
          </h2>
          <p className="text-xs text-gray-400">
            {isUrdu ? 'دکان کی معلومات، آواز اور زبان کی ترتیبات' : 'Store profile, voice preferences and language settings'}
          </p>
        </div>
      </div>

      {/* Store Profile Card */}
      <div className="bg-[#111f18] p-6 rounded-2xl border border-[#1a3a2a] shadow-lg">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#1a3a2a]">
          <Store className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-bold text-white">
            {isUrdu ? 'دکان کا پروفائل' : 'Store Profile'}
          </h3>
        </div>

        <form onSubmit={handleSaveStore} className="space-y-4">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
            <p className="text-xs font-bold text-emerald-300">Store ID — use this on another device</p>
            <code className="mt-1 block select-all text-sm font-black text-white">{storeId}</code>
            <p className="mt-1 text-[11px] text-gray-400">Login screen par Store ID aur apna private PIN enter karein.</p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">
              {isUrdu ? 'دکان کا نام' : 'Store Name'}
            </label>
            <input
              type="text"
              value={editingName}
              onChange={e => setEditingName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0d1a14] border border-[#1a3a2a] text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">
              {isUrdu ? 'مالک کا نام' : 'Shopkeeper Name'}
            </label>
            <input
              type="text"
              readOnly
              value="Haji Abdul Rehman"
              className="w-full px-4 py-2.5 rounded-xl border border-[#1a3a2a] text-sm bg-[#0d1a14]/70 text-gray-400 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">
              {isUrdu ? 'پتہ' : 'Address'}
            </label>
            <input
              type="text"
              readOnly
              value="Shop #14, Main Kiryana Market, Lahore"
              className="w-full px-4 py-2.5 rounded-xl border border-[#1a3a2a] text-sm bg-[#0d1a14]/70 text-gray-400 cursor-not-allowed"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedSuccess ? (
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                <Check className="w-4 h-4" /> محفوظ ہو گیا! (Saved!)
              </span>
            ) : <span />}
            <button
              type="submit"
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition shadow-sm active:scale-95"
            >
              {isUrdu ? 'تبدیلی محفوظ کریں' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Voice & Language Settings */}
      <div className="bg-[#111f18] p-6 rounded-2xl border border-[#1a3a2a] shadow-lg">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#1a3a2a]">
          <Globe className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-bold text-white">
            {isUrdu ? 'زبان اور وائس ترتیبات' : 'Language & Voice AI Settings'}
          </h3>
        </div>

        <div className="space-y-4 text-xs font-medium text-gray-300">
          <div className="flex items-center justify-between p-3 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl">
            <div>
              <p className="font-bold text-white">
                {isUrdu ? 'انٹرفیس زبان' : 'Interface Display Language'}
              </p>
              <p className="text-gray-400">
                {language === 'ur' ? 'اردو رسم الخط (Urdu Script)' : 'Roman Urdu & English'}
              </p>
            </div>
            <button
              onClick={onLanguageToggle}
              className="px-4 py-2 bg-[#111f18] border border-[#1a3a2a] font-bold rounded-xl text-emerald-400 hover:bg-[#162b1f] transition"
            >
              {language === 'ur' ? 'Switch to English' : 'اردو کریں'}
            </button>
          </div>

          <div className="flex items-center justify-between p-3 bg-[#0d1a14] border border-[#1a3a2a] rounded-xl">
            <div>
              <p className="font-bold text-white">
                {isUrdu ? 'آواز کی شناخت (Speech Model)' : 'Urdu Voice Recognition Engine'}
              </p>
              <p className="text-gray-400">Web Speech API / ur-PK (Pakistani Urdu)</p>
            </div>
            <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-400 rounded-full font-bold text-[10px]">
              Active
            </span>
          </div>
        </div>
      </div>

      {/* Reset Data */}
      <div className="bg-[#111f18] p-6 rounded-2xl border border-red-500/25 shadow-lg">
        <div className="flex items-center gap-2 mb-2">
          <RotateCcw className="w-4 h-4 text-red-400" />
          <h3 className="text-sm font-bold text-red-400">
            {isUrdu ? 'ڈیمو ڈیٹا ری سیٹ' : 'Reset Demo Data'}
          </h3>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          {isUrdu
            ? 'تمام ریکارڈز کو موک اپ کی ابتدائی حالت پر واپس لائیں۔'
            : 'Restore all products, sales, and khata balances back to the exact initial mockup values.'}
        </p>
        <button
          onClick={onResetData}
          className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 rounded-xl text-xs font-bold transition"
        >
          {isUrdu ? 'ری سیٹ کریں' : 'Reset to Mockup Defaults'}
        </button>
      </div>
    </div>
  );
};
