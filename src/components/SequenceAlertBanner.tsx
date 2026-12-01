import React from 'react';
import { AlertTriangle, Camera, CheckCircle2, Copy } from 'lucide-react';
import { InvoiceType, SequenceSeriesGapReport } from '../types/invoice';

interface SequenceAlertBannerProps {
  reports: SequenceSeriesGapReport[];
  onCaptureMissing: (invoiceType: InvoiceType, expectedNumber: string) => void;
  showCompleteState?: boolean;
}

export const SequenceAlertBanner: React.FC<SequenceAlertBannerProps> = ({
  reports,
  onCaptureMissing,
  showCompleteState = false,
}) => {
  const reportsWithIssues = reports.filter(
    (r) => r.missingNumbers.length > 0 || r.duplicateNumbers.length > 0
  );

  if (reports.length === 0) {
    if (!showCompleteState) return null;
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        لا توجد فواتير بأرقام تسلسلية مسجلة بعد لبدء فحص التسلسل الرقمي.
      </div>
    );
  }

  if (reportsWithIssues.length === 0) {
    if (!showCompleteState) return null;
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center gap-3 text-emerald-900">
        <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
        <div className="text-sm font-medium">
          التسلسل الرقمي للفواتير مكتمل ومنتظم تماماً بدون أي فواتير مفقودة أو مكررة.
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="تنبيه نقص التسلسل الرقمي"
      className="rounded-xl border border-amber-300 bg-amber-50/80 p-5 space-y-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-amber-950">
            تنبيه تلقائي: يوجد نقص أو تكرار في التسلسل الرقمي للفواتير
          </h3>
          <p className="text-sm text-amber-900/90">
            يرجى مراجعة الأرقام المفقودة أدناه وتصوير الفواتير الناقصة قبل إرسال الملف النهائي للمحاسب.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {reportsWithIssues.map((report) => {
          const typeLabel = report.invoiceType === 'sale' ? 'فواتير البيع' : 'فواتير الشراء';
          return (
            <div
              key={report.seriesKey}
              className="rounded-lg border border-amber-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-900">
                  {typeLabel} {report.prefix ? `(سلسلة ${report.prefix})` : ''}
                </span>
                <span className="font-mono-num">
                  النطاق: {report.prefix}{report.minSeq} — {report.prefix}{report.maxSeq}
                </span>
              </div>

              {report.missingNumbers.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-amber-900">
                    أرقام فواتير مفقودة ({report.missingNumbers.length}):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {report.formattedMissing.slice(0, 12).map((missingCode) => (
                      <button
                        key={missingCode}
                        type="button"
                        onClick={() => onCaptureMissing(report.invoiceType, missingCode)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-md border border-amber-300 bg-amber-50 text-amber-950 text-xs font-medium hover:bg-amber-100 transition-colors font-mono-num"
                        title={`تصوير الفاتورة المفقودة ${missingCode}`}
                      >
                        <Camera className="w-3.5 h-3.5 text-amber-700" />
                        <span>تصوير #{missingCode}</span>
                      </button>
                    ))}
                    {report.formattedMissing.length > 12 && (
                      <span className="text-xs text-amber-800 self-center">
                        و {report.formattedMissing.length - 12} أرقام أخرى
                      </span>
                    )}
                  </div>
                </div>
              )}

              {report.duplicateNumbers.length > 0 && (
                <div className="flex items-center gap-2 text-xs text-rose-700 pt-1 border-t border-slate-100">
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    أرقام مكررة:{' '}
                    <span className="font-mono-num font-semibold">
                      {report.formattedDuplicates.join(' ، ')}
                    </span>
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
