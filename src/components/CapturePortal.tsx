import React, { useRef, useState } from 'react';
import {
  Camera,
  FileCheck2,
  Loader2,
  RotateCcw,
  Upload,
  AlertCircle,
  X,
} from 'lucide-react';
import { EnhanceMode, InvoiceType } from '../types/invoice';

export type HintInvoiceType = 'auto' | InvoiceType;

interface CapturePortalProps {
  selectedHint: HintInvoiceType;
  onChangeHint: (hint: HintInvoiceType) => void;
  selectedEnhanceMode: EnhanceMode;
  onChangeEnhanceMode: (mode: EnhanceMode) => void;
  expectedMissingNumber: string | null;
  onClearExpectedMissing: () => void;
  isProcessing: boolean;
  processingStatus: string;
  errorMessage: string | null;
  onDismissError: () => void;
  onFilesSelected: (files: File[]) => void;
  onOpenLiveCamera: () => void;
  onTestSampleInvoice: (sampleUrl: string, hint: InvoiceType) => void;
}

const SAMPLE_SALES_URL = '/src/assets/images/sample_sales_invoice_1796086010495.jpg';
const SAMPLE_PURCHASE_URL = '/src/assets/images/sample_purchase_receipt_1796086011161.jpg';

export const CapturePortal: React.FC<CapturePortalProps> = ({
  selectedHint,
  onChangeHint,
  selectedEnhanceMode,
  onChangeEnhanceMode,
  expectedMissingNumber,
  onClearExpectedMissing,
  isProcessing,
  processingStatus,
  errorMessage,
  onDismissError,
  onFilesSelected,
  onOpenLiveCamera,
  onTestSampleInvoice,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      onFilesSelected(Array.from(fileList));
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    const dropped = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (dropped.length > 0) {
      onFilesSelected(dropped);
    }
  };

  return (
    <section
      aria-label="بوابة تصوير الفواتير بزر واحد"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-2xl border bg-white p-6 sm:p-8 transition-colors ${
        isDragging ? 'border-teal-600 bg-teal-50/40' : 'border-slate-200'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Right side (RTL start): Title + Simple Classification + One-Button Action */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-teal-700">
              بوابة تسليم الفواتير السريعة — بديل فوضى واتساب
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-snug text-balance">
              صوّر الفاتورة بزر واحد، واترك التحسين والحساب والترتيب للتطبيق
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              اختر نوع الفاتورة ثم التقط صورة أو ارفع دفعة صور من جهازك. يتم تحسين جودة الورقة
              آلياً وتحويلها إلى ملف PDF موحد واستخراج البنود والضريبة وكشف أي نقص في التسلسل.
            </p>
          </div>

          {expectedMissingNumber && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3">
              <div className="text-sm text-amber-950">
                جاري استكمال الفاتورة المفقودة رقم{' '}
                <span className="font-mono-num font-bold">{expectedMissingNumber}</span>
              </div>
              <button
                type="button"
                onClick={onClearExpectedMissing}
                className="text-amber-800 hover:text-amber-950 p-1 rounded"
                aria-label="إلغاء الاستكمال المحدد"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Controls Row: Simple 3-way Type Selector + Scan Filter Mode */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-500">
                تصنيف الفاتورة
              </span>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
                {(
                  [
                    { id: 'auto', label: 'تصنيف تلقائي' },
                    { id: 'sale', label: 'فاتورة بيع' },
                    { id: 'purchase', label: 'فاتورة شراء' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeHint(opt.id)}
                    className={`px-3.5 py-2 min-h-[40px] rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedHint === opt.id
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-500">
                معالجة الصورة الآلية
              </span>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
                {(
                  [
                    { id: 'enhance_color', label: 'تحسين ألوان' },
                    { id: 'scan_bw', label: 'مسح ضوئي نقي' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeEnhanceMode(opt.id)}
                    className={`px-3.5 py-2 min-h-[40px] rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedEnhanceMode === opt.id
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Primary Single-Button Portal CTA + Live Camera */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-3 px-7 py-4 min-h-[54px] rounded-xl bg-teal-700 text-white text-base font-bold hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              {isProcessing ? (
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              ) : (
                <Upload className="w-5 h-5 shrink-0" />
              )}
              <span>
                {isProcessing ? 'جاري المعالجة...' : 'تصوير أو رفع فاتورة الآن'}
              </span>
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={onOpenLiveCamera}
              className="inline-flex items-center justify-center gap-2.5 px-5 py-4 min-h-[54px] rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-5 h-5 text-teal-700 shrink-0" />
              <span>الكاميرا المباشرة</span>
            </button>
          </div>

          {/* Processing or Error Feedback */}
          {isProcessing && (
            <div className="rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3 flex items-center gap-3 text-sm text-teal-900">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700 shrink-0" />
              <span>{processingStatus || 'جاري تحسين الصورة وتحليل الحسابات...'}</span>
            </div>
          )}

          {errorMessage && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 flex items-start justify-between gap-3 text-sm text-rose-900">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={onDismissError}
                className="text-rose-700 hover:text-rose-950 p-0.5 rounded"
                aria-label="إغلاق رسالة الخطأ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Left side (RTL end): Dropzone & Real Sample Receipts for Instant Test */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>إفلات عدة فواتير دفعة واحدة</span>
              <span>JPG · PNG · WEBP</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => onTestSampleInvoice(SAMPLE_SALES_URL, 'sale')}
                className="group text-right rounded-lg border border-slate-200 bg-white p-2.5 hover:border-teal-600 transition-colors disabled:opacity-50"
              >
                <div className="aspect-[4/3] w-full rounded bg-slate-100 overflow-hidden mb-2 flex items-center justify-center">
                  <img
                    src={SAMPLE_SALES_URL}
                    alt="نموذج فاتورة بيع ورقية"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                </div>
                <div className="text-xs font-semibold text-slate-900">
                  تجربة فاتورة بيع
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  فاتورة ضريبية ورقية
                </div>
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => onTestSampleInvoice(SAMPLE_PURCHASE_URL, 'purchase')}
                className="group text-right rounded-lg border border-slate-200 bg-white p-2.5 hover:border-teal-600 transition-colors disabled:opacity-50"
              >
                <div className="aspect-[4/3] w-full rounded bg-slate-100 overflow-hidden mb-2 flex items-center justify-center">
                  <img
                    src={SAMPLE_PURCHASE_URL}
                    alt="نموذج إيصال شراء حراري"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                </div>
                <div className="text-xs font-semibold text-slate-900">
                  تجربة فاتورة شراء
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  إيصال مشتريات حراري
                </div>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5 text-teal-700" />
                <span>تحويل تلقائي إلى PDF موحد التسمية</span>
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <RotateCcw className="w-3 h-3" />
                <span>دعم التعديل الفوري</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
