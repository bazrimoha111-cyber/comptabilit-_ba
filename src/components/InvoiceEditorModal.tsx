import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Plus,
  RotateCw,
  Trash2,
  X,
  AlertTriangle,
  Save,
} from 'lucide-react';
import {
  ACCOUNTING_CATEGORIES,
  EnhanceMode,
  InvoiceRecord,
  InvoiceType,
  LineItem,
} from '../types/invoice';
import {
  formatCurrency,
  normalizeInvoiceRecord,
  recalculateInvoiceTotals,
} from '../utils/invoiceLogic';
import { processInvoiceImage } from '../utils/imageProcessor';
import { downloadSingleInvoicePdf } from '../utils/pdfGenerator';

interface InvoiceEditorModalProps {
  invoice: InvoiceRecord;
  onClose: () => void;
  onSave: (updated: InvoiceRecord) => void;
}

export const InvoiceEditorModal: React.FC<InvoiceEditorModalProps> = ({
  invoice,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<InvoiceRecord>(invoice);
  const [viewMode, setViewMode] = useState<'enhanced' | 'original'>('enhanced');
  const [isReprocessing, setIsReprocessing] = useState(false);

  const updateFields = (patch: Partial<InvoiceRecord>) => {
    setDraft((prev) => {
      const merged = { ...prev, ...patch };
      return normalizeInvoiceRecord(merged);
    });
  };

  const handleRecalcItems = (
    items: LineItem[],
    discount = draft.discount,
    taxRate = draft.taxRate,
    printedTotal = draft.totalAmount
  ) => {
    const calc = recalculateInvoiceTotals({
      lineItems: items,
      discount,
      taxRate,
      printedTotalAmount: printedTotal,
      useManualTotals: items.length === 0,
      manualSubtotal: draft.subtotal,
      manualTaxAmount: draft.taxAmount,
    });
    updateFields({
      lineItems: calc.lineItems,
      subtotal: calc.subtotal,
      discount: calc.discount,
      taxRate: calc.taxRate,
      taxAmount: calc.taxAmount,
      totalAmount: calc.totalAmount,
    });
  };

  const handleLineItemChange = (
    itemId: string,
    field: 'description' | 'quantity' | 'unitPrice',
    rawValue: string
  ) => {
    const updated = draft.lineItems.map((it) => {
      if (it.id !== itemId) return it;
      if (field === 'description') {
        return { ...it, description: rawValue };
      }
      const num = parseFloat(rawValue);
      return { ...it, [field]: Number.isFinite(num) ? num : 0 };
    });
    handleRecalcItems(updated, draft.discount, draft.taxRate, undefined);
  };

  const handleAddLineItem = () => {
    const newItem: LineItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: 'بند جديد',
      quantity: 1,
      unitPrice: 0,
      total: 0,
    };
    handleRecalcItems(
      [...draft.lineItems, newItem],
      draft.discount,
      draft.taxRate,
      undefined
    );
  };

  const handleRemoveLineItem = (itemId: string) => {
    const filtered = draft.lineItems.filter((it) => it.id !== itemId);
    handleRecalcItems(filtered, draft.discount, draft.taxRate, undefined);
  };

  const handleReprocessImage = async (
    nextMode: EnhanceMode,
    nextRotation: 0 | 90 | 180 | 270
  ) => {
    setIsReprocessing(true);
    try {
      const result = await processInvoiceImage(
        draft.originalImageUrl,
        nextMode,
        nextRotation
      );
      setDraft((prev) =>
        normalizeInvoiceRecord({
          ...prev,
          enhanceMode: nextMode,
          rotation: nextRotation,
          enhancedImageUrl: result.enhancedDataUrl,
        })
      );
    } catch (err) {
      console.error('Image reprocess failed:', err);
    } finally {
      setIsReprocessing(false);
    }
  };

  const handleSyncTotalToCalculated = () => {
    updateFields({ totalAmount: draft.calculatedTotal });
  };

  const handleSave = () => {
    onSave({ ...draft, verifiedByClient: true });
    onClose();
  };

  const categories = ACCOUNTING_CATEGORIES[draft.invoiceType];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="مراجعة وتعديل الفاتورة"
    >
      <div className="bg-white rounded-2xl border border-slate-200 max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-slate-900 truncate">
              مراجعة وتعديل الفاتورة{' '}
              <span className="font-mono-num text-teal-800">
                {draft.invoiceNumber || 'بدون رقم'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 font-mono-num truncate mt-0.5">
              اسم الملف الموحد: {draft.standardizedFileName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="إغلاق نافذة التعديل"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: 2-Column Workbench */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Document Image Enhancer & PDF Preview */}
          <div className="lg:col-span-5 bg-slate-50 border-b lg:border-b-0 lg:border-l border-slate-200 p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-1 rounded-lg bg-slate-200/70">
                <button
                  type="button"
                  onClick={() => setViewMode('enhanced')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    viewMode === 'enhanced'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  النسخة المحسّنة
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('original')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    viewMode === 'original'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  الأصلية
                </button>
              </div>

              <button
                type="button"
                disabled={isReprocessing}
                onClick={() =>
                  handleReprocessImage(
                    draft.enhanceMode,
                    ((draft.rotation + 90) % 360) as 0 | 90 | 180 | 270
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>تدوير 90°</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'enhance_color', label: 'تحسين ألوان' },
                  { id: 'scan_bw', label: 'مسح ضوئي نقي' },
                  { id: 'original', label: 'بدون فلتر' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={isReprocessing}
                  onClick={() => handleReprocessImage(m.id, draft.rotation)}
                  className={`flex-1 py-1.5 px-2 rounded-md border text-xs font-medium transition-colors ${
                    draft.enhanceMode === m.id
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-[280px] rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-center overflow-hidden">
              <img
                src={
                  viewMode === 'enhanced'
                    ? draft.enhancedImageUrl
                    : draft.originalImageUrl
                }
                alt={`صورة الفاتورة ${draft.invoiceNumber}`}
                className="max-h-[420px] w-auto object-contain rounded"
              />
            </div>

            <button
              type="button"
              onClick={() => downloadSingleInvoicePdf(draft)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-300 bg-white text-slate-800 text-xs sm:text-sm font-semibold hover:bg-slate-100 transition-colors"
            >
              <Download className="w-4 h-4 text-teal-700" />
              <span>تحميل ملف PDF الموحد</span>
            </button>
          </div>

          {/* Accounting Form & Live Calculation */}
          <div className="lg:col-span-7 p-5 sm:p-6 space-y-5">
            {draft.confidenceNote && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                ملاحظة القراءة الآلية: {draft.confidenceNote}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  نوع الفاتورة
                </label>
                <select
                  value={draft.invoiceType}
                  onChange={(e) => {
                    const nextType = e.target.value as InvoiceType;
                    updateFields({
                      invoiceType: nextType,
                      category: ACCOUNTING_CATEGORIES[nextType][0],
                    });
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="sale">فاتورة بيع</option>
                  <option value="purchase">فاتورة شراء</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  رقم الفاتورة (للتسلسل)
                </label>
                <input
                  type="text"
                  value={draft.invoiceNumber}
                  onChange={(e) => updateFields({ invoiceNumber: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  تاريخ الفاتورة
                </label>
                <input
                  type="date"
                  value={draft.date}
                  onChange={(e) => updateFields({ date: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {draft.invoiceType === 'sale' ? 'اسم العميل' : 'اسم المورد / المتجر'}
                </label>
                <input
                  type="text"
                  value={draft.partyName}
                  onChange={(e) => updateFields({ partyName: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  التصنيف المحاسبي
                </label>
                <select
                  value={draft.category}
                  onChange={(e) => updateFields({ category: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  {!categories.includes(draft.category) && (
                    <option value={draft.category}>{draft.category}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  الرقم الضريبي (إن وجد)
                </label>
                <input
                  type="text"
                  value={draft.taxNumber}
                  onChange={(e) => updateFields({ taxNumber: e.target.value })}
                  placeholder="مثال: 300123456789123"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  العملة
                </label>
                <input
                  type="text"
                  value={draft.currency}
                  onChange={(e) =>
                    updateFields({ currency: e.target.value.toUpperCase().slice(0, 6) })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono-num text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            {/* Line Items Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700">
                  بنود الفاتورة ({draft.lineItems.length})
                </h3>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة بند</span>
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 text-right font-semibold">الوصف</th>
                      <th className="py-2 px-2 text-center font-semibold w-20">الكمية</th>
                      <th className="py-2 px-2 text-center font-semibold w-28">سعر الوحدة</th>
                      <th className="py-2 px-3 text-left font-semibold w-28">الإجمالي</th>
                      <th className="py-2 px-2 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draft.lineItems.map((item) => (
                      <tr key={item.id}>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) =>
                              handleLineItemChange(item.id, 'description', e.target.value)
                            }
                            className="w-full px-2 py-1.5 rounded border border-transparent hover:border-slate-200 focus:border-teal-600 focus:outline-none text-slate-900"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="any"
                            value={item.quantity}
                            onChange={(e) =>
                              handleLineItemChange(item.id, 'quantity', e.target.value)
                            }
                            className="w-full px-2 py-1.5 rounded border border-transparent hover:border-slate-200 focus:border-teal-600 focus:outline-none text-center font-mono-num text-slate-900"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="any"
                            value={item.unitPrice}
                            onChange={(e) =>
                              handleLineItemChange(item.id, 'unitPrice', e.target.value)
                            }
                            className="w-full px-2 py-1.5 rounded border border-transparent hover:border-slate-200 focus:border-teal-600 focus:outline-none text-center font-mono-num text-slate-900"
                          />
                        </td>
                        <td className="p-2 text-left font-mono-num font-medium text-slate-800">
                          {item.total.toFixed(2)}
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveLineItem(item.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            aria-label="حذف البند"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Financial Totals & Discrepancy Check */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="block text-[11px] text-slate-500">المجموع الفرعي</span>
                  <span className="text-sm font-mono-num font-semibold text-slate-900">
                    {formatCurrency(draft.subtotal, draft.currency)}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    الخصم
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={draft.discount}
                    onChange={(e) =>
                      handleRecalcItems(
                        draft.lineItems,
                        parseFloat(e.target.value) || 0,
                        draft.taxRate,
                        undefined
                      )
                    }
                    className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-xs font-mono-num text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    الضريبة (%)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={draft.taxRate}
                    onChange={(e) =>
                      handleRecalcItems(
                        draft.lineItems,
                        draft.discount,
                        parseFloat(e.target.value) || 0,
                        undefined
                      )
                    }
                    className="w-full h-8 px-2 rounded border border-slate-300 bg-white text-xs font-mono-num text-slate-900"
                  />
                </div>

                <div>
                  <span className="block text-[11px] text-slate-500">مبلغ الضريبة</span>
                  <span className="text-sm font-mono-num font-semibold text-slate-900">
                    {formatCurrency(draft.taxAmount, draft.currency)}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      الإجمالي النهائي بالفاتورة
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={draft.totalAmount}
                      onChange={(e) =>
                        updateFields({ totalAmount: parseFloat(e.target.value) || 0 })
                      }
                      className="w-36 h-9 px-2.5 rounded border border-slate-300 bg-white text-sm font-mono-num font-bold text-slate-900"
                    />
                  </div>
                  <div className="text-xs text-slate-600">
                    <div>المحسوب آلياً:</div>
                    <div className="font-mono-num font-semibold text-slate-900">
                      {formatCurrency(draft.calculatedTotal, draft.currency)}
                    </div>
                  </div>
                </div>

                {draft.mathMatched ? (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>الحسابات مطابقة 100%</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>فرق: {draft.mathDifference.toFixed(2)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleSyncTotalToCalculated}
                      className="px-2.5 py-1.5 rounded-md bg-amber-100 text-amber-950 text-xs font-semibold hover:bg-amber-200 transition-colors"
                    >
                      اعتماد الحساب الآلي
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ملاحظات محاسبية
              </label>
              <input
                type="text"
                value={draft.notes}
                onChange={(e) => updateFields({ notes: e.target.value })}
                placeholder="مثال: مسددة نقداً / تحويل بنكي..."
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-100 transition-colors"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>حفظ التعديلات وتحديث PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
