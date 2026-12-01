import React from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FolderArchive,
  FolderOpen,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import {
  InvoiceRecord,
  MonthlyAccountingSummary,
  SequenceSeriesGapReport,
} from '../types/invoice';
import { formatCurrency, formatMonthLabel, sortInvoicesStandardized } from '../utils/invoiceLogic';

interface AccountantExportPanelProps {
  invoices: InvoiceRecord[];
  monthKey: string;
  summary: MonthlyAccountingSummary;
  gaps: SequenceSeriesGapReport[];
  isExportingZip: boolean;
  exportProgress: string;
  onExportExcel: () => void;
  onExportZip: () => void;
}

export const AccountantExportPanel: React.FC<AccountantExportPanelProps> = ({
  invoices,
  monthKey,
  summary,
  gaps,
  isExportingZip,
  exportProgress,
  onExportExcel,
  onExportZip,
}) => {
  const sorted = sortInvoicesStandardized(invoices);
  const salesSamples = sorted.filter((i) => i.invoiceType === 'sale').slice(0, 3);
  const purchaseSamples = sorted.filter((i) => i.invoiceType === 'purchase').slice(0, 3);
  const suffix = monthKey === 'all' ? 'الشامل' : monthKey;
  const hasGaps = gaps.some((g) => g.missingNumbers.length > 0);

  return (
    <section
      aria-label="تسليم أرشيف المحاسب الشهري"
      className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-bold text-slate-900">
            حزمة التسليم النهائية للمحاسب — {formatMonthLabel(monthKey)}
          </h2>
          <p className="text-sm text-slate-600">
            تصدير ملف Excel منظم بـ 4 أوراق عمل جاهز للإدخال المحاسبي مع مجلدات PDF مرتبة ومسمّاة بصيغة موحدة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={invoices.length === 0 || isExportingZip}
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>تحميل Excel فقط (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={invoices.length === 0 || isExportingZip}
            onClick={onExportZip}
            className="inline-flex items-center gap-2 px-6 py-3 min-h-[46px] rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {isExportingZip ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderArchive className="w-4 h-4" />
            )}
            <span>
              {isExportingZip
                ? exportProgress || 'جاري إنشاء الأرشيف...'
                : 'تحميل الأرشيف الكامل للمحاسب (ZIP)'}
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Readiness Checklist */}
        <div className="lg:col-span-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            ملخص الجاهزية المحاسبية للفترة
          </h3>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
            <div className="px-4 py-3 flex items-center justify-between text-sm">
              <span className="text-slate-600">عدد فواتير البيع المصنفة</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {summary.salesCount} ({formatCurrency(summary.salesTotal, summary.primaryCurrency)})
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between text-sm">
              <span className="text-slate-600">عدد فواتير الشراء المصنفة</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {summary.purchasesCount} ({formatCurrency(summary.purchasesTotal, summary.primaryCurrency)})
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between text-sm">
              <span className="text-slate-600">صافي ضريبة القيمة المضافة</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {formatCurrency(summary.netVat, summary.primaryCurrency)}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between text-sm">
              <span className="text-slate-600">سلامة التسلسل الرقمي</span>
              {hasGaps ? (
                <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>يوجد {summary.missingSequenceCount} رقم مفقود</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium text-xs">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>التسلسل مكتمل</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Organized Folder Preview */}
        <div className="lg:col-span-6 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            هيكل الأرشيف المنظم عند التسليم
          </h3>
          <div className="rounded-xl border border-slate-200 bg-slate-900 text-slate-100 p-4 font-mono-num text-xs space-y-2 overflow-x-auto" dir="ltr">
            <div className="flex items-center gap-2 text-teal-300 font-semibold">
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>أرشيف_المحاسب_المنظم_{suffix}.zip</span>
            </div>
            <div className="pl-5 space-y-1.5 text-slate-300">
              <div className="text-slate-200">├── 01_فواتير_البيع/ ({summary.salesCount} PDF)</div>
              {salesSamples.map((s) => (
                <div key={s.id} className="pl-5 text-slate-400 truncate">
                  │   └── {s.standardizedFileName}
                </div>
              ))}
              <div className="text-slate-200">├── 02_فواتير_الشراء/ ({summary.purchasesCount} PDF)</div>
              {purchaseSamples.map((p) => (
                <div key={p.id} className="pl-5 text-slate-400 truncate">
                  │   └── {p.standardizedFileName}
                </div>
              ))}
              <div className="text-emerald-300">
                └── كشف_المحاسب_الفواتير_{suffix}.xlsx
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
