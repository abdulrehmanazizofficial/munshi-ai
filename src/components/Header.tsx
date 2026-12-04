import React, { useState } from 'react';
import { Store, ChevronDown, Bell, Check, Globe, Cloud, CloudOff, AlertTriangle } from 'lucide-react';
import { AppNotification } from '../types';
import type { CloudSyncStatus } from '../services/firestoreService';

interface HeaderProps {
  storeName: string;
  language: 'en' | 'ur';
  onLanguageToggle: () => void;
  notifications: AppNotification[];
  onOpenNotifications: () => void;
  cloudSyncStatus?: CloudSyncStatus;
}

export const Header: React.FC<HeaderProps> = ({
  storeName,
  language,
  onLanguageToggle,
  notifications,
  onOpenNotifications,
  cloudSyncStatus
}) => {
  const [storeMenuOpen, setStoreMenuOpen] = useState(false);
  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <header className="flex items-center justify-between gap-2 py-3 sm:py-4 sm:px-2 bg-transparent">
      <div className="relative min-w-0 flex-1 sm:flex-none">
        <button
          onClick={() => setStoreMenuOpen(!storeMenuOpen)}
          className="flex w-full items-center gap-2 px-3 py-2 bg-[#111f18] rounded-full border border-[#1a3a2a] shadow-sm hover:bg-[#162b1f] text-white font-semibold text-sm transition sm:w-auto sm:px-4"
        >
          <Store className="w-4 h-4 text-emerald-400" />
          <span className="truncate">{storeName}</span>
          <ChevronDown className="w-3.5 h-3.5 text-gray-500 ml-1" />
        </button>

        {storeMenuOpen && (
          <div className="absolute left-0 mt-2 w-64 bg-[#111f18] rounded-2xl shadow-xl border border-[#1a3a2a] py-2 z-50 animate-in fade-in zoom-in-95 duration-100">
            <div className="px-4 py-2 border-b border-[#1a3a2a]">
              <p className="text-xs text-gray-500 font-medium">Muntakhib Dukan (Active Store)</p>
              <p className="text-sm font-bold text-white">{storeName}</p>
              <p className="text-xs text-gray-500">Shop #14, Main Bazar, Lahore</p>
            </div>
            <div className="px-3 py-1">
              <button
                onClick={() => setStoreMenuOpen(false)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-emerald-400 bg-emerald-500/10 rounded-lg"
              >
                <span>{storeName}</span>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        {cloudSyncStatus && (
          <div
            data-testid="cloud-sync-badge"
            title={cloudSyncStatus.error || 'Cloud Firestore synchronized'}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold tracking-wide transition ${
              cloudSyncStatus.state === 'CLOUD_CONNECTED'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : cloudSyncStatus.state === 'OFFLINE'
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                : 'bg-red-500/15 border-red-500/30 text-red-300'
            }`}
          >
            {cloudSyncStatus.state === 'CLOUD_CONNECTED' ? (
              <Cloud className="w-3.5 h-3.5 text-emerald-400" />
            ) : cloudSyncStatus.state === 'OFFLINE' ? (
              <CloudOff className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
            )}
            <span className="hidden sm:inline">
              {cloudSyncStatus.state === 'CLOUD_CONNECTED'
                ? 'CLOUD CONNECTED'
                : cloudSyncStatus.state === 'OFFLINE'
                ? 'OFFLINE'
                : 'CLOUD SYNC FAILED'}
            </span>
          </div>
        )}

        <button
          onClick={onLanguageToggle}
          className="flex items-center gap-1.5 px-2.5 py-2 sm:px-3.5 bg-[#111f18] rounded-full border border-[#1a3a2a] shadow-sm hover:bg-[#162b1f] text-sm font-semibold text-white transition"
        >
          <Globe className="w-4 h-4 text-emerald-400" />
          <span className="hidden sm:inline">{language === 'ur' ? 'اردو' : 'English'}</span>
          <ChevronDown className="hidden sm:block w-3.5 h-3.5 text-gray-500 ml-0.5" />
        </button>

        <button
          onClick={onOpenNotifications}
          className="relative p-2.5 bg-[#111f18] rounded-full border border-[#1a3a2a] shadow-sm hover:bg-[#162b1f] text-gray-400 transition"
        >
          <Bell className="w-4 h-4 text-gray-400" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-[#0a0f0d]">
              {unreadCount}
            </span>
          )}
        </button>

        <div className="hidden sm:flex w-9 h-9 rounded-full bg-emerald-500 text-white items-center justify-center font-bold text-sm shadow-sm ring-2 ring-emerald-500/30">
          A
        </div>
      </div>
    </header>
  );
};
