import React from 'react';
import { Printer, Download, Database } from 'lucide-react';

interface QuickToolsBarProps {
  onPrintBill: () => void;
  onExportReport: () => void;
  onBackupData: () => void;
  language?: 'en' | 'ur';
}

export const QuickToolsBar: React.FC<QuickToolsBarProps> = ({
  onPrintBill,
  onExportReport,
  onBackupData,
  language = 'en'
}) => {
  const isUrdu = language === 'ur';

  return (
    <div className="fixed bottom-0 left-0 lg:left-60 right-0 z-30 bg-[#0d1a14]/95 backdrop-blur-md border-t border-[#1a3a2a] px-6 py-2.5">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-4 text-xs">
        <span className="font-semibold text-gray-400">
          {isUrdu ? 'فوری ٹولز:' : 'Quick Tools:'}
        </span>

        <button
          type="button"
          onClick={onPrintBill}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111f18] hover:bg-[#162b1f] border border-[#1a3a2a] text-gray-200 hover:text-emerald-400 font-medium transition"
        >
          <Printer className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isUrdu ? 'بل پرنٹ' : 'Print Bill'}</span>
        </button>

        <button
          type="button"
          onClick={onExportReport}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111f18] hover:bg-[#162b1f] border border-[#1a3a2a] text-gray-200 hover:text-emerald-400 font-medium transition"
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isUrdu ? 'رپورٹ ڈاؤنلوڈ' : 'Export Report'}</span>
        </button>

        <button
          type="button"
          onClick={onBackupData}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111f18] hover:bg-[#162b1f] border border-[#1a3a2a] text-gray-200 hover:text-emerald-400 font-medium transition"
        >
          <Database className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isUrdu ? 'ڈیٹا بیک اپ' : 'Backup Data'}</span>
        </button>
      </div>
    </div>
  );
};
