import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import {
  InvoiceRecord,
  MonthlyAccountingSummary,
  SequenceSeriesGapReport,
} from '../types/invoice';
import { generateInvoicePdfBlob } from './pdfGenerator';
import { sortInvoicesStandardized } from './invoiceLogic';

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function buildLedgerRows(invoices: InvoiceRecord[]) {
  return invoices.map((inv, idx) => ({
    'م': idx + 1,
    'التصنيف': inv.invoiceType === 'sale' ? 'بيع' : 'شراء',
    'رقم الفاتورة': inv.invoiceNumber || '-',
    'التاريخ': inv.date,
    'اسم الجهة (العميل / المورد)': inv.partyName,
    'الرقم الضريبي': inv.taxNumber || '-',
    'البند المحاسبي': inv.category,
    'عدد الأصناف': inv.lineItems.length,
    'المجموع قبل الضريبة': inv.subtotal,
    'الخصم': inv.discount,
    'نسبة الضريبة (%)': inv.taxRate,
    'مبلغ الضريبة': inv.taxAmount,
    'الإجمالي النهائي': inv.totalAmount,
    'العملة': inv.currency,
    'التدقيق الحسابي': inv.mathMatched ? 'مطابق' : `فرق (${inv.mathDifference})`,
    'اسم ملف PDF الموحد': inv.standardizedFileName,
    'ملاحظات': inv.notes || inv.confidenceNote || '-',
  }));
}

export function buildAccountantWorkbook(
  invoices: InvoiceRecord[],
  monthKey: string,
  summary: MonthlyAccountingSummary,
  gaps: SequenceSeriesGapReport[]
): XLSX.WorkBook {
  const sorted = sortInvoicesStandardized(invoices);
  const sales = sorted.filter((i) => i.invoiceType === 'sale');
  const purchases = sorted.filter((i) => i.invoiceType === 'purchase');

  const wb = XLSX.utils.book_new();
  wb.Workbook = {
    Views: [{ RTL: true }],
  };

  // Sheet 1: Monthly Summary
  const summaryRows = [
    ['تقرير البريد المنظَّم للفواتير — ملخص الإقفال الشهري للمحاسب', ''],
    ['الفترة المحاسبية', monthKey === 'all' ? 'كامل الأرشيف' : monthKey],
    ['تاريخ التصدير', new Date().toISOString().slice(0, 10)],
    ['', ''],
    ['بيان ملخص المبيعات والمشتريات', 'القيمة'],
    ['عدد فواتير البيع', summary.salesCount],
    ['صافي المبيعات قبل الضريبة', summary.salesSubtotal],
    ['إجمالي خصومات المبيعات', summary.salesDiscount],
    ['ضريبة القيمة المضافة على المبيعات (مخرجات)', summary.salesTax],
    ['إجمالي فواتير البيع شامل الضريبة', summary.salesTotal],
    ['', ''],
    ['عدد فواتير الشراء والمصروفات', summary.purchasesCount],
    ['صافي المشتريات قبل الضريبة', summary.purchasesSubtotal],
    ['إجمالي خصومات المشتريات', summary.purchasesDiscount],
    ['ضريبة القيمة المضافة على المشتريات (مدخلات)', summary.purchasesTax],
    ['إجمالي فواتير الشراء شامل الضريبة', summary.purchasesTotal],
    ['', ''],
    ['صافي الضريبة المستحقة / المستردة', summary.netVat],
    ['صافي التدفق (المبيعات - المشتريات)', summary.netCashflow],
    ['فواتير مفقودة في التسلسل الرقمي', summary.missingSequenceCount],
    ['فواتير مكررة في التسلسل', summary.duplicateSequenceCount],
    ['فواتير بها فروقات حسابية', summary.mathMismatchCount],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 44 }, { wch: 24 }];
  wsSummary['!views'] = [{ RTL: true }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص الشهر');

  // Sheet 2: Sales Ledger
  const salesRows = buildLedgerRows(sales);
  const wsSales = XLSX.utils.json_to_sheet(
    salesRows.length > 0
      ? salesRows
      : [
          {
            'م': '-',
            'التصنيف': 'بيع',
            'رقم الفاتورة': 'لا توجد فواتير بيع في هذه الفترة',
          },
        ]
  );
  wsSales['!cols'] = [
    { wch: 6 },
    { wch: 10 },
    { wch: 16 },
    { wch: 14 },
    { wch: 28 },
    { wch: 18 },
    { wch: 20 },
    { wch: 12 },
    { wch: 18 },
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
    { wch: 18 },
    { wch: 10 },
    { wch: 16 },
    { wch: 36 },
    { wch: 26 },
  ];
  wsSales['!views'] = [{ RTL: true }];
  XLSX.utils.book_append_sheet(wb, wsSales, 'فواتير البيع');

  // Sheet 3: Purchases Ledger
  const purchaseRows = buildLedgerRows(purchases);
  const wsPurchases = XLSX.utils.json_to_sheet(
    purchaseRows.length > 0
      ? purchaseRows
      : [
          {
            'م': '-',
            'التصنيف': 'شراء',
            'رقم الفاتورة': 'لا توجد فواتير شراء في هذه الفترة',
          },
        ]
  );
  wsPurchases['!cols'] = wsSales['!cols'];
  wsPurchases['!views'] = [{ RTL: true }];
  XLSX.utils.book_append_sheet(wb, wsPurchases, 'فواتير الشراء');

  // Sheet 4: Sequence Gap Audit
  const gapRows =
    gaps.length > 0
      ? gaps.map((g) => ({
          'نوع الفواتير': g.invoiceType === 'sale' ? 'بيع' : 'شراء',
          'البادئة / السلسلة': g.prefix || 'بدون بادئة',
          'بداية التسلسل': g.minSeq,
          'نهاية التسلسل': g.maxSeq,
          'عدد الفواتير المستلمة': g.presentNumbers.length,
          'عدد الأرقام المفقودة': g.missingNumbers.length,
          'الأرقام المفقودة': g.formattedMissing.join(' ، ') || 'مكتمل لا يوجد نقص',
          'الأرقام المكررة': g.formattedDuplicates.join(' ، ') || 'لا يوجد تكرار',
        }))
      : [
          {
            'نوع الفواتير': '-',
            'البادئة / السلسلة': '-',
            'الأرقام المفقودة': 'لا توجد سلاسل رقمية بعد',
          },
        ];

  const wsGaps = XLSX.utils.json_to_sheet(gapRows);
  wsGaps['!cols'] = [
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
    { wch: 20 },
    { wch: 36 },
    { wch: 28 },
  ];
  wsGaps['!views'] = [{ RTL: true }];
  XLSX.utils.book_append_sheet(wb, wsGaps, 'فحص التسلسل الرقمي');

  return wb;
}

export function exportAccountantExcel(
  invoices: InvoiceRecord[],
  monthKey: string,
  summary: MonthlyAccountingSummary,
  gaps: SequenceSeriesGapReport[]
): void {
  const wb = buildAccountantWorkbook(invoices, monthKey, summary, gaps);
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const suffix = monthKey === 'all' ? 'الشامل' : monthKey;
  triggerDownload(blob, `كشف_المحاسب_الفواتير_${suffix}.xlsx`);
}

export async function exportMonthlyZipArchive(
  invoices: InvoiceRecord[],
  monthKey: string,
  summary: MonthlyAccountingSummary,
  gaps: SequenceSeriesGapReport[],
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const sorted = sortInvoicesStandardized(invoices);
  const zip = new JSZip();

  const salesFolder = zip.folder('01_فواتير_البيع');
  const purchasesFolder = zip.folder('02_فواتير_الشراء');

  const usedNames = new Set<string>();
  const ensureUniqueName = (folderPrefix: string, baseName: string): string => {
    let candidate = baseName;
    let counter = 2;
    while (usedNames.has(`${folderPrefix}/${candidate}`)) {
      candidate = baseName.replace(/\.pdf$/i, `_${counter}.pdf`);
      counter++;
    }
    usedNames.add(`${folderPrefix}/${candidate}`);
    return candidate;
  };

  for (let i = 0; i < sorted.length; i++) {
    const inv = sorted[i];
    const pdfBlob = await generateInvoicePdfBlob(inv);
    if (inv.invoiceType === 'sale') {
      const name = ensureUniqueName('sales', inv.standardizedFileName);
      salesFolder?.file(name, pdfBlob);
    } else {
      const name = ensureUniqueName('purchases', inv.standardizedFileName);
      purchasesFolder?.file(name, pdfBlob);
    }
    onProgress?.(i + 1, sorted.length);
  }

  // Embed ready-to-import Excel workbook in the root of the archive
  const wb = buildAccountantWorkbook(sorted, monthKey, summary, gaps);
  const xlsxBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const suffix = monthKey === 'all' ? 'الشامل' : monthKey;
  zip.file(`كشف_المحاسب_الفواتير_${suffix}.xlsx`, xlsxBuffer);

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, `أرشيف_المحاسب_المنظم_${suffix}.zip`);
}
