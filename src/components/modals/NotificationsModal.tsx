import React from 'react';
import { X, Bell, AlertTriangle, CheckCircle, Info } from 'lucide-react';
import { AppNotification } from '../../types';

interface NotificationsModalProps {
  notifications: AppNotification[];
  onClose: () => void;
  onClearAll: () => void;
  language?: 'en' | 'ur';
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  notifications,
  onClose,
  onClearAll,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#111f18] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#1a3a2a] animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-3 border-b border-[#1a3a2a] mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <h3 className="text-base font-bold text-white">
              {isUrdu ? 'اطلاعات (Notifications)' : 'Notifications & Alerts'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-[#1a3a2a] text-gray-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {notifications.length === 0 ? (
            <p className="text-center py-6 text-gray-500 text-xs">
              {isUrdu ? 'کوئی نئی اطلاع نہیں ہے' : 'No new notifications'}
            </p>
          ) : (
            notifications.map(n => (
              <div
                key={n.id}
                className={`p-3 rounded-2xl border flex items-start gap-3 text-xs transition ${
                  n.type === 'WARNING'
                    ? 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                    : n.type === 'SUCCESS'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-200'
                }`}
              >
                <div className="shrink-0 mt-0.5">
                  {n.type === 'WARNING' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                  ) : n.type === 'SUCCESS' ? (
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Info className="w-4 h-4 text-blue-400" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-bold text-white">{n.title}</span>
                    <span className="text-[10px] opacity-70">{n.createdAt}</span>
                  </div>
                  <p className="opacity-90 leading-relaxed">{n.message}</p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-[#1a3a2a] mt-4">
          <button
            onClick={onClearAll}
            className="text-xs font-semibold text-gray-400 hover:text-white transition"
          >
            {isUrdu ? 'سب صاف کریں' : 'Clear All'}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-emerald-500 text-white rounded-xl text-xs font-bold hover:bg-emerald-600 transition"
          >
            {isUrdu ? 'ٹھیک ہے' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
