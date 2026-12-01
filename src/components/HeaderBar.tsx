import React from 'react';
import { FolderArchive } from 'lucide-react';

export type ActiveTab = 'capture' | 'ledger' | 'sequence' | 'export';

interface HeaderBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onQuickExport: () => void;
  hasInvoices: boolean;
  isExporting: boolean;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  onSelectTab,
  onQuickExport,
  hasInvoices,
  isExporting,
}) => {
  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'capture', label: 'بوابة التصوير' },
    { id: 'ledger', label: 'دفتر الفواتير' },
    { id: 'sequence', label: 'فحص التسلسل' },
    { id: 'export', label: 'ملف المحاسب' },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('capture')}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
        >
          البريد المنظَّم للفواتير
        </button>

        {/* Zone 2: Clean text nav links */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isActive
                    ? 'border-teal-700 text-teal-800 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onQuickExport}
            disabled={!hasInvoices || isExporting}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-teal-700 text-white text-xs sm:text-sm font-semibold hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <FolderArchive className="w-4 h-4 shrink-0" />
            <span>{isExporting ? 'جاري التجهيز...' : 'تسليم ملف المحاسب'}</span>
          </button>
        </div>
      </div>

      {/* Mobile secondary nav row (compact) */}
      <nav
        aria-label="التنقل على الجوال"
        className="md:hidden border-t border-slate-100 px-3 py-1.5 flex items-center justify-around gap-1 bg-white"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`px-2.5 py-2 min-h-[40px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-teal-50 text-teal-800 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
