import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { ActiveTab, HeaderBar } from './components/HeaderBar';
import { CapturePortal, HintInvoiceType } from './components/CapturePortal';
import { CameraCaptureModal } from './components/CameraCaptureModal';
import { SequenceAlertBanner } from './components/SequenceAlertBanner';
import { InvoiceLedger } from './components/InvoiceLedger';
import { InvoiceEditorModal } from './components/InvoiceEditorModal';
import { AccountantExportPanel } from './components/AccountantExportPanel';
import {
  EnhanceMode,
  InvoiceRecord,
  InvoiceType,
  LineItem,
} from './types/invoice';
import {
  computeMonthlySummary,
  detectSequenceGaps,
  normalizeInvoiceRecord,
  sortInvoicesStandardized,
} from './utils/invoiceLogic';
import {
  fileToDataUrl,
  processInvoiceImage,
  urlToDataUrl,
} from './utils/imageProcessor';
import {
  clearAllInvoices,
  deleteInvoiceRecord,
  loadAllInvoices,
  saveInvoiceRecord,
} from './utils/storage';
import {
  exportAccountantExcel,
  exportMonthlyZipArchive,
} from './utils/exportArchive';

export default function App() {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('capture');
  const [selectedHint, setSelectedHint] = useState<HintInvoiceType>('auto');
  const [selectedEnhanceMode, setSelectedEnhanceMode] =
    useState<EnhanceMode>('enhance_color');
  const [expectedMissingNumber, setExpectedMissingNumber] = useState<string | null>(
    null
  );

  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | InvoiceType>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);

  const [isExportingZip, setIsExportingZip] = useState(false);
  const [exportProgress, setExportProgress] = useState('');

  useEffect(() => {
    loadAllInvoices().then((loaded) => {
      setInvoices(sortInvoicesStandardized(loaded));
      setIsLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 4500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const inv of invoices) {
      if (inv.monthKey) set.add(inv.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  const monthFilteredInvoices = useMemo(() => {
    if (selectedMonth === 'all') return invoices;
    return invoices.filter((i) => i.monthKey === selectedMonth);
  }, [invoices, selectedMonth]);

  const ledgerFilteredInvoices = useMemo(() => {
    let list = monthFilteredInvoices;
    if (typeFilter !== 'all') {
      list = list.filter((i) => i.invoiceType === typeFilter);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (i) =>
          i.invoiceNumber.toLowerCase().includes(q) ||
          i.partyName.toLowerCase().includes(q) ||
          i.category.toLowerCase().includes(q) ||
          i.standardizedFileName.toLowerCase().includes(q)
      );
    }
    return sortInvoicesStandardized(list);
  }, [monthFilteredInvoices, typeFilter, searchQuery]);

  const sequenceReports = useMemo(
    () => detectSequenceGaps(monthFilteredInvoices),
    [monthFilteredInvoices]
  );

  const monthlySummary = useMemo(
    () => computeMonthlySummary(monthFilteredInvoices, selectedMonth),
    [monthFilteredInvoices, selectedMonth]
  );

  const analyzeAndStoreSingleDataUrl = async (
    rawDataUrl: string,
    hintOverride?: HintInvoiceType
  ): Promise<InvoiceRecord> => {
    const effectiveHint = hintOverride ?? selectedHint;

    setProcessingStatus('جاري تحسين جودة الصورة وتوضيح النصوص...');
    const processed = await processInvoiceImage(
      rawDataUrl,
      selectedEnhanceMode,
      0
    );

    setProcessingStatus('جاري قراءة الفاتورة وحساب البنود والضريبة بالذكاء الاصطناعي...');
    const response = await fetch('/api/invoices/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: processed.enhancedDataUrl,
        mimeType: 'image/jpeg',
        hintType: effectiveHint,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'فشلت قراءة الفاتورة.');
    }

    const lineItems: LineItem[] = Array.isArray(data.lineItems)
      ? data.lineItems.map((it: Partial<LineItem>, idx: number) => ({
          id: `li-${Date.now()}-${idx}`,
          description: String(it.description || `بند ${idx + 1}`),
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unitPrice) || 0,
          total: Number(it.total) || 0,
        }))
      : [];

    const invoiceNum =
      String(data.invoiceNumber || '').trim() || expectedMissingNumber || '';

    const record = normalizeInvoiceRecord({
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      invoiceType: data.invoiceType === 'sale' ? 'sale' : 'purchase',
      invoiceNumber: invoiceNum,
      date: String(data.date || new Date().toISOString().slice(0, 10)),
      partyName: String(data.partyName || 'جهة غير محددة'),
      taxNumber: String(data.taxNumber || ''),
      currency: String(data.currency || 'SAR'),
      category: String(data.category || 'أخرى'),
      lineItems,
      subtotal: Number(data.subtotal) || 0,
      discount: Number(data.discount) || 0,
      taxRate: Number(data.taxRate) || 0,
      taxAmount: Number(data.taxAmount) || 0,
      totalAmount: Number(data.totalAmount) || 0,
      enhanceMode: selectedEnhanceMode,
      rotation: 0,
      originalImageUrl: processed.originalDataUrl,
      enhancedImageUrl: processed.enhancedDataUrl,
      confidenceNote: String(data.confidenceNote || ''),
      notes: '',
      verifiedByClient: false,
    });

    await saveInvoiceRecord(record);
    return record;
  };

  const handleProcessDataUrls = async (
    dataUrls: string[],
    hintOverride?: HintInvoiceType
  ) => {
    if (dataUrls.length === 0) return;
    setIsProcessing(true);
    setErrorMessage(null);

    const added: InvoiceRecord[] = [];
    try {
      for (let i = 0; i < dataUrls.length; i++) {
        if (dataUrls.length > 1) {
          setProcessingStatus(
            `معالجة الفاتورة ${i + 1} من ${dataUrls.length}...`
          );
        }
        const rec = await analyzeAndStoreSingleDataUrl(dataUrls[i], hintOverride);
        added.push(rec);
        setInvoices((prev) => sortInvoicesStandardized([rec, ...prev]));
      }
      setExpectedMissingNumber(null);
      setToastMessage(
        added.length === 1
          ? `تم حفظ الفاتورة ${added[0].invoiceNumber || ''} وتحويلها إلى PDF بنجاح.`
          : `تمت معالجة وحفظ ${added.length} فواتير بنجاح.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة الفاتورة.';
      setErrorMessage(msg);
    } finally {
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  const handleFilesSelected = async (files: File[]) => {
    try {
      const dataUrls = await Promise.all(files.map((f) => fileToDataUrl(f)));
      await handleProcessDataUrls(dataUrls);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر قراءة الملفات المحددة.'
      );
    }
  };

  const handleCameraCapture = async (dataUrl: string) => {
    await handleProcessDataUrls([dataUrl]);
  };

  const handleTestSampleInvoice = async (
    sampleUrl: string,
    hint: InvoiceType
  ) => {
    try {
      setIsProcessing(true);
      setProcessingStatus('جاري تحميل الفاتورة النموذجية...');
      const dataUrl = await urlToDataUrl(sampleUrl);
      await handleProcessDataUrls([dataUrl], hint);
    } catch (err) {
      setIsProcessing(false);
      setProcessingStatus('');
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذر تحميل الفاتورة النموذجية.'
      );
    }
  };

  const handleSaveEditedInvoice = async (updated: InvoiceRecord) => {
    await saveInvoiceRecord(updated);
    setInvoices((prev) =>
      sortInvoicesStandardized(
        prev.map((item) => (item.id === updated.id ? updated : item))
      )
    );
    setToastMessage(`تم تحديث الفاتورة ${updated.invoiceNumber} وإعادة حساب الإجماليات.`);
  };

  const handleDeleteInvoice = async (id: string) => {
    await deleteInvoiceRecord(id);
    setInvoices((prev) => prev.filter((item) => item.id !== id));
    setToastMessage('تم حذف الفاتورة من السجل.');
  };

  const handleClearAll = async () => {
    await clearAllInvoices();
    setInvoices([]);
    setSelectedMonth('all');
    setToastMessage('تم تفريغ الأرشيف المحلي.');
  };

  const handleCaptureMissing = (
    invoiceType: InvoiceType,
    expectedNumber: string
  ) => {
    setSelectedHint(invoiceType);
    setExpectedMissingNumber(expectedNumber);
    setActiveTab('capture');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExportExcel = () => {
    exportAccountantExcel(
      monthFilteredInvoices,
      selectedMonth,
      monthlySummary,
      sequenceReports
    );
    setToastMessage('تم تصدير ملف Excel الجاهز للمحاسب بنجاح.');
  };

  const handleExportZip = async () => {
    if (monthFilteredInvoices.length === 0) return;
    setIsExportingZip(true);
    setExportProgress('جاري تجهيز ملفات PDF...');
    try {
      await exportMonthlyZipArchive(
        monthFilteredInvoices,
        selectedMonth,
        monthlySummary,
        sequenceReports,
        (current, total) => {
          setExportProgress(`تحويل PDF (${current} / ${total})...`);
        }
      );
      setToastMessage('تم تنزيل أرشيف المحاسب الكامل (ZIP + PDF + Excel) بنجاح.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'حدث خطأ أثناء إنشاء الأرشيف.'
      );
    } finally {
      setIsExportingZip(false);
      setExportProgress('');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickExport={() => setActiveTab('export')}
        hasInvoices={invoices.length > 0}
        isExporting={isExportingZip}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {toastMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-2.5 text-sm font-medium text-emerald-900"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {activeTab === 'capture' && (
          <>
            <CapturePortal
              selectedHint={selectedHint}
              onChangeHint={setSelectedHint}
              selectedEnhanceMode={selectedEnhanceMode}
              onChangeEnhanceMode={setSelectedEnhanceMode}
              expectedMissingNumber={expectedMissingNumber}
              onClearExpectedMissing={() => setExpectedMissingNumber(null)}
              isProcessing={isProcessing}
              processingStatus={processingStatus}
              errorMessage={errorMessage}
              onDismissError={() => setErrorMessage(null)}
              onFilesSelected={handleFilesSelected}
              onOpenLiveCamera={() => setIsCameraOpen(true)}
              onTestSampleInvoice={handleTestSampleInvoice}
            />

            <SequenceAlertBanner
              reports={sequenceReports}
              onCaptureMissing={handleCaptureMissing}
            />

            {isLoaded && (
              <InvoiceLedger
                invoices={ledgerFilteredInvoices}
                summary={monthlySummary}
                availableMonths={availableMonths}
                selectedMonth={selectedMonth}
                onChangeMonth={setSelectedMonth}
                typeFilter={typeFilter}
                onChangeTypeFilter={setTypeFilter}
                searchQuery={searchQuery}
                onChangeSearch={setSearchQuery}
                onEditInvoice={setEditingInvoice}
                onDeleteInvoice={handleDeleteInvoice}
              />
            )}
          </>
        )}

        {activeTab === 'ledger' && (
          <>
            <SequenceAlertBanner
              reports={sequenceReports}
              onCaptureMissing={handleCaptureMissing}
            />
            <InvoiceLedger
              invoices={ledgerFilteredInvoices}
              summary={monthlySummary}
              availableMonths={availableMonths}
              selectedMonth={selectedMonth}
              onChangeMonth={setSelectedMonth}
              typeFilter={typeFilter}
              onChangeTypeFilter={setTypeFilter}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              onEditInvoice={setEditingInvoice}
              onDeleteInvoice={handleDeleteInvoice}
            />
          </>
        )}

        {activeTab === 'sequence' && (
          <div className="space-y-6">
            <SequenceAlertBanner
              reports={sequenceReports}
              onCaptureMissing={handleCaptureMissing}
              showCompleteState
            />

            {sequenceReports.length > 0 && (
              <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    سجل التسلسلات الرقمية المكتشفة
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                      <tr>
                        <th className="py-3 px-4 text-right font-semibold">النوع</th>
                        <th className="py-3 px-4 text-right font-semibold">البادئة</th>
                        <th className="py-3 px-4 text-right font-semibold">النطاق</th>
                        <th className="py-3 px-4 text-right font-semibold">المستلم</th>
                        <th className="py-3 px-4 text-right font-semibold">الأرقام المفقودة</th>
                        <th className="py-3 px-4 text-right font-semibold">المكررة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sequenceReports.map((rep) => (
                        <tr key={rep.seriesKey}>
                          <td className="py-3 px-4 font-semibold text-slate-800">
                            {rep.invoiceType === 'sale' ? 'بيع' : 'شراء'}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-600">
                            {rep.prefix || '—'}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-800">
                            {rep.minSeq} ← {rep.maxSeq}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-slate-700">
                            {rep.presentNumbers.length} فاتورة
                          </td>
                          <td className="py-3 px-4 font-mono-num text-amber-800">
                            {rep.formattedMissing.length > 0
                              ? rep.formattedMissing.join(' ، ')
                              : 'لا يوجد'}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-rose-700">
                            {rep.formattedDuplicates.length > 0
                              ? rep.formattedDuplicates.join(' ، ')
                              : 'لا يوجد'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-6">
            <SequenceAlertBanner
              reports={sequenceReports}
              onCaptureMissing={handleCaptureMissing}
            />
            <AccountantExportPanel
              invoices={monthFilteredInvoices}
              monthKey={selectedMonth}
              summary={monthlySummary}
              gaps={sequenceReports}
              isExportingZip={isExportingZip}
              exportProgress={exportProgress}
              onExportExcel={handleExportExcel}
              onExportZip={handleExportZip}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>البريد المنظَّم للفواتير — أرشفة فورية وتسليم شهري منظم للمحاسب</span>
          {invoices.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-rose-600 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>تفريغ السجل المحلي</span>
            </button>
          )}
        </div>
      </footer>

      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCaptureDataUrl={handleCameraCapture}
      />

      {editingInvoice && (
        <InvoiceEditorModal
          invoice={editingInvoice}
          onClose={() => setEditingInvoice(null)}
          onSave={handleSaveEditedInvoice}
        />
      )}
    </div>
  );
}
