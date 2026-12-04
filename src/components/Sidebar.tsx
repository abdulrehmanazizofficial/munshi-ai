import React from 'react';
import { Home, BarChart3, BookOpen, Package, Settings, ArrowRight, Sparkles, Heart } from 'lucide-react';

export type NavTab = 'home' | 'sales' | 'khata' | 'stock' | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  language: 'en' | 'ur';
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onTabChange, language }) => {
  const isUrdu = language === 'ur';

  const navItems = [
    { id: 'home' as NavTab, labelEn: 'Home', labelUr: 'ہوم', icon: Home },
    { id: 'sales' as NavTab, labelEn: 'Sales', labelUr: 'سیلز', icon: BarChart3 },
    { id: 'khata' as NavTab, labelEn: 'Khata', labelUr: 'کھاتہ', icon: BookOpen },
    { id: 'stock' as NavTab, labelEn: 'Stock', labelUr: 'سٹاک', icon: Package },
    { id: 'settings' as NavTab, labelEn: 'Settings', labelUr: 'سیٹنگز', icon: Settings },
  ];

  return (
    <>
    <aside className="hidden w-60 shrink-0 bg-[#0d1a14] text-white lg:flex flex-col justify-between min-h-screen px-4 py-6 border-r border-[#1a3a2a] select-none">
      <div>
        <div className="flex items-center gap-3 px-2 mb-8">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
            <svg className="w-10 h-10" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M8 12L20 5L32 12V28L20 35L8 28V12Z" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M13 15V26M13 15L20 23L27 15M27 15V26" stroke="#34d399" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white leading-tight">Munshi.ai</h1>
            <p className="text-xs text-emerald-400/70 font-medium">{isUrdu ? 'آپ کا ڈیجیٹل منشی' : 'Aapka Digital Munshi'}</p>
          </div>
        </div>

        <nav className="space-y-1.5">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-semibold transition-all duration-150 outline-none ${
                  isActive
                    ? 'bg-emerald-500/20 text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.15)]'
                    : 'text-gray-500 hover:text-emerald-300 hover:bg-[#111f18]'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-emerald-400' : 'text-gray-600'}`} />
                <span>{isUrdu ? item.labelUr : item.labelEn}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-4">
        <div className="bg-[#111f18] rounded-2xl p-4 border border-[#1a3a2a]">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-bold text-white">Premium Mode</span>
          </div>
          <p className="text-xs text-gray-500 mb-3">Unlock advanced analytics & reports</p>
          <button className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 rounded-xl text-xs font-semibold transition">
            <span>Upgrade</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="relative flex justify-center opacity-30">
          <svg className="w-full h-16" viewBox="0 0 200 60" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0 60 L0 40 Q20 20 40 35 L40 25 Q50 10 60 25 L60 35 Q70 30 80 35 L80 20 Q100 0 120 20 L120 35 Q130 30 140 35 L140 25 Q150 10 160 25 L160 35 Q180 20 200 40 L200 60 Z" fill="#10b981" fillOpacity="0.3" />
          </svg>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-xs text-gray-600">
          <span>Made in Pakistan</span>
          <Heart className="w-3 h-3 text-red-500/70 fill-red-500/70" />
        </div>
      </div>
    </aside>

    {/* Thumb-friendly navigation for phones. */}
    <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[#1a3a2a] bg-[#0d1a14]/95 px-1 py-2 backdrop-blur-lg lg:hidden">
      {navItems.map(item => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onTabChange(item.id)}
            className={`flex min-w-12 flex-col items-center gap-1 rounded-xl px-2 py-1 text-[10px] font-bold transition ${isActive ? 'text-emerald-400' : 'text-gray-500'}`}
          >
            <Icon className={`h-5 w-5 ${isActive ? 'text-emerald-400' : ''}`} />
            <span>{isUrdu ? item.labelUr : item.labelEn}</span>
          </button>
        );
      })}
    </nav>
    </>
  );
};
