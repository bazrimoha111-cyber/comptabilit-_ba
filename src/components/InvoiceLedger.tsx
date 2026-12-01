import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Search,
  Trash2,
} from 'lucide-react';
import {
  InvoiceRecord,
  InvoiceType,
  MonthlyAccountingSummary,
} from '../types/invoice';
import { formatCurrency, formatMonthLabel } from '../utils/invoiceLogic';
import { downloadSingleInvoicePdf } from '../utils/pdfGenerator';

interface InvoiceLedgerProps {
  invoices: InvoiceRecord[];
  summary: MonthlyAccountingSummary;
  availableMonths: string[];
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  typeFilter: 'all' | InvoiceType;
  onChangeTypeFilter: (filter: 'all' | InvoiceType) => void;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  onEditInvoice: (invoice: InvoiceRecord) => void;
  onDeleteInvoice: (id: string) => void;
}

export const InvoiceLedger: React.FC<InvoiceLedgerProps> = ({
  invoices,
  summary,
  availableMonths,
  selectedMonth,
  onChangeMonth,
  typeFilter,
  onChangeTypeFilter,
  searchQuery,
  onChangeSearch,
  onEditInvoice,
  onDeleteInvoice,
}) => {
  return (
    <section aria-label="دفتر الفواتير والحسابات" className="space-y-5">
      {/* 4-Column Accounting Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">إجمالي المبيعات</div>
          <div className="text-xl font-bold font-mono-num text-slate-900">
            {formatCurrency(summary.salesTotal, summary.primaryCurrency)}
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-1.5 font-mono-num">
            <span>{summary.salesCount} فاتورة</span>
            <span aria-hidden="true">·</span>
            <span>ضريبة {summary.salesTax.toFixed(2)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">إجمالي المشتريات</div>
          <div className="text-xl font-bold font-mono-num text-slate-900">
            {formatCurrency(summary.purchasesTotal, summary.primaryCurrency)}
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-1.5 font-mono-num">
            <span>{summary.purchasesCount} فاتورة</span>
            <span aria-hidden="true">·</span>
            <span>ضريبة {summary.purchasesTax.toFixed(2)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">صافي الضريبة (VAT)</div>
          <div className="text-xl font-bold font-mono-num text-slate-900">
            {formatCurrency(summary.netVat, summary.primaryCurrency)}
          </div>
          <div className="text-xs text-slate-500">
            {summary.netVat >= 0 ? 'ضريبة مخرجات مستحقة' : 'رصيد ضريبي مسترد'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">التسلسل والتدقيق</div>
          <div className="text-xl font-bold font-mono-num text-slate-900">
            {summary.missingSequenceCount === 0 && summary.mathMismatchCount === 0
              ? 'مكتمل'
              : `${summary.missingSequenceCount + summary.mathMismatchCount} تنبيه`}
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <span>نقص تسلسل: {summary.missingSequenceCount}</span>
            <span aria-hidden="true">·</span>
            <span>فروقات: {summary.mathMismatchCount}</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="تصفية حسب الشهر"
            value={selectedMonth}
            onChange={(e) => onChangeMonth(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">جميع الأشهر</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)} ({m})
              </option>
            ))}
          </select>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'sale', label: 'فواتير البيع' },
                { id: 'purchase', label: 'فواتير الشراء' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTypeFilter(tab.id)}
                className={`px-3 py-1.5 min-h-[34px] rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="بحث برقم الفاتورة أو الجهة أو التصنيف..."
            className="w-full h-10 pr-9 pl-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
      </div>

      {/* High-Density Accounting Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {invoices.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <h3 className="font-display text-base font-semibold text-slate-800">
              لا توجد فواتير مطابقة في هذا العرض
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              استخدم بوابة التصوير في الأعلى لالتقاط فاتورة بيع أو شراء، أو اختر شهراً آخر لعرض سجلاته.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 text-right font-semibold">النوع</th>
                  <th className="py-3 px-4 text-right font-semibold">رقم الفاتورة</th>
                  <th className="py-3 px-4 text-right font-semibold">التاريخ</th>
                  <th className="py-3 px-4 text-right font-semibold">الجهة</th>
                  <th className="py-3 px-4 text-right font-semibold">التصنيف</th>
                  <th className="py-3 px-4 text-left font-semibold">قبل الضريبة</th>
                  <th className="py-3 px-4 text-left font-semibold">الضريبة</th>
                  <th className="py-3 px-4 text-left font-semibold">الإجمالي</th>
                  <th className="py-3 px-4 text-right font-semibold">التدقيق</th>
                  <th className="py-3 px-4 text-right font-semibold">ملف PDF الموحد</th>
                  <th className="py-3 px-4 text-center font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => onEditInvoice(inv)}
                    className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          inv.invoiceType === 'sale' ? 'text-teal-700' : 'text-slate-700'
                        }`}
                      >
                        {inv.invoiceType === 'sale' ? 'بيع' : 'شراء'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNumber || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                      {inv.date}
                    </td>
                    <td className="py-3 px-4 text-slate-900 max-w-[180px] truncate">
                      {inv.partyName}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {inv.category}
                    </td>
                    <td className="py-3 px-4 text-left font-mono-num text-slate-700 whitespace-nowrap">
                      {inv.subtotal.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-left font-mono-num text-slate-600 whitespace-nowrap">
                      {inv.taxAmount.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-left font-mono-num font-bold text-slate-900 whitespace-nowrap">
                      {formatCurrency(inv.totalAmount, inv.currency)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {inv.mathMatched ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>مطابق</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>فرق {inv.mathDifference.toFixed(2)}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-500 max-w-[210px] truncate">
                      {inv.standardizedFileName}
                    </td>
                    <td
                      className="py-3 px-4 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditInvoice(inv)}
                          className="p-2 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition-colors"
                          title="مراجعة وتعديل"
                          aria-label="مراجعة وتعديل الفاتورة"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadSingleInvoicePdf(inv)}
                          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                          title="تحميل PDF الموحد"
                          aria-label="تحميل ملف PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteInvoice(inv.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="حذف الفاتورة"
                          aria-label="حذف الفاتورة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
