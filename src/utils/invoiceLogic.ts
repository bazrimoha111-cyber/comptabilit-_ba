import {
  InvoiceRecord,
  InvoiceType,
  LineItem,
  MonthlyAccountingSummary,
  SequenceSeriesGapReport,
} from '../types/invoice';

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function parseInvoiceSequence(invoiceNumber: string): {
  prefix: string;
  sequenceNumber: number | null;
} {
  const trimmed = (invoiceNumber || '').trim();
  if (!trimmed) {
    return { prefix: '', sequenceNumber: null };
  }
  // Match trailing digits, optionally preceded by a prefix (e.g. INV-104, #208, 2026/0012)
  const match = trimmed.match(/^(.*?)(\d+)$/);
  if (!match) {
    return { prefix: trimmed, sequenceNumber: null };
  }
  const prefix = match[1].trim();
  const seq = parseInt(match[2], 10);
  if (!Number.isFinite(seq)) {
    return { prefix: trimmed, sequenceNumber: null };
  }
  return { prefix, sequenceNumber: seq };
}

export function sanitizeSlug(input: string): string {
  const cleaned = (input || 'غير_محدد')
    .trim()
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s_-]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 28);
  return cleaned || 'فاتورة';
}

export function buildStandardizedFileName(params: {
  date: string;
  invoiceType: InvoiceType;
  invoiceNumber: string;
  sequenceNumber: number | null;
  partyName: string;
}): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(params.date)
    ? params.date
    : new Date().toISOString().slice(0, 10);
  const typeTag = params.invoiceType === 'sale' ? 'بيع' : 'شراء';
  const seqTag =
    params.sequenceNumber !== null
      ? String(params.sequenceNumber).padStart(4, '0')
      : sanitizeSlug(params.invoiceNumber || '0000');
  const partyTag = sanitizeSlug(params.partyName);
  return `${safeDate}_${typeTag}_${seqTag}_${partyTag}.pdf`;
}

export function recalculateInvoiceTotals(params: {
  lineItems: LineItem[];
  discount: number;
  taxRate: number;
  printedTotalAmount?: number;
  useManualTotals?: boolean;
  manualSubtotal?: number;
  manualTaxAmount?: number;
}): {
  lineItems: LineItem[];
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  calculatedTotal: number;
  totalAmount: number;
  mathMatched: boolean;
  mathDifference: number;
} {
  const updatedItems = params.lineItems.map((item) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    return {
      ...item,
      quantity: qty,
      unitPrice: price,
      total: roundMoney(qty * price),
    };
  });

  const itemsSum = roundMoney(updatedItems.reduce((acc, it) => acc + it.total, 0));
  const subtotal =
    params.useManualTotals && params.manualSubtotal !== undefined
      ? roundMoney(params.manualSubtotal)
      : updatedItems.length > 0
        ? itemsSum
        : roundMoney(params.manualSubtotal || 0);

  const discount = roundMoney(Math.max(0, Number(params.discount) || 0));
  const taxableBase = roundMoney(Math.max(0, subtotal - discount));
  const taxRate = roundMoney(Math.max(0, Number(params.taxRate) || 0));

  const calculatedTax =
    params.useManualTotals && params.manualTaxAmount !== undefined
      ? roundMoney(params.manualTaxAmount)
      : roundMoney((taxableBase * taxRate) / 100);

  const calculatedTotal = roundMoney(taxableBase + calculatedTax);
  const printedTotal =
    params.printedTotalAmount !== undefined && Number.isFinite(params.printedTotalAmount)
      ? roundMoney(params.printedTotalAmount)
      : calculatedTotal;

  const diff = roundMoney(printedTotal - calculatedTotal);
  const mathMatched = Math.abs(diff) <= 0.05;

  return {
    lineItems: updatedItems,
    subtotal,
    discount,
    taxRate,
    taxAmount: calculatedTax,
    calculatedTotal,
    totalAmount: printedTotal,
    mathMatched,
    mathDifference: diff,
  };
}

export function normalizeInvoiceRecord(
  partial: Omit<
    InvoiceRecord,
    | 'seriesPrefix'
    | 'sequenceNumber'
    | 'monthKey'
    | 'standardizedFileName'
    | 'calculatedTotal'
    | 'mathMatched'
    | 'mathDifference'
  >
): InvoiceRecord {
  const { prefix, sequenceNumber } = parseInvoiceSequence(partial.invoiceNumber);
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(partial.date)
    ? partial.date
    : new Date().toISOString().slice(0, 10);
  const monthKey = safeDate.slice(0, 7);

  const calc = recalculateInvoiceTotals({
    lineItems: partial.lineItems,
    discount: partial.discount,
    taxRate: partial.taxRate,
    printedTotalAmount: partial.totalAmount,
    manualSubtotal: partial.subtotal,
    manualTaxAmount: partial.taxAmount,
    useManualTotals: partial.lineItems.length === 0,
  });

  const standardizedFileName = buildStandardizedFileName({
    date: safeDate,
    invoiceType: partial.invoiceType,
    invoiceNumber: partial.invoiceNumber,
    sequenceNumber,
    partyName: partial.partyName,
  });

  return {
    ...partial,
    date: safeDate,
    monthKey,
    seriesPrefix: prefix,
    sequenceNumber,
    lineItems: calc.lineItems,
    subtotal: calc.subtotal,
    discount: calc.discount,
    taxRate: calc.taxRate,
    taxAmount: calc.taxAmount,
    totalAmount: calc.totalAmount,
    calculatedTotal: calc.calculatedTotal,
    mathMatched: calc.mathMatched,
    mathDifference: calc.mathDifference,
    standardizedFileName,
  };
}

export function sortInvoicesStandardized(invoices: InvoiceRecord[]): InvoiceRecord[] {
  return [...invoices].sort((a, b) => {
    if (a.invoiceType !== b.invoiceType) {
      return a.invoiceType === 'sale' ? -1 : 1;
    }
    if (a.seriesPrefix !== b.seriesPrefix) {
      return a.seriesPrefix.localeCompare(b.seriesPrefix);
    }
    if (a.sequenceNumber !== null && b.sequenceNumber !== null) {
      return a.sequenceNumber - b.sequenceNumber;
    }
    if (a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function detectSequenceGaps(invoices: InvoiceRecord[]): SequenceSeriesGapReport[] {
  const seriesMap = new Map<string, InvoiceRecord[]>();

  for (const inv of invoices) {
    if (inv.sequenceNumber === null) continue;
    const normalizedPrefix = inv.seriesPrefix.toUpperCase();
    const key = `${inv.invoiceType}::${normalizedPrefix}`;
    const list = seriesMap.get(key) ?? [];
    list.push(inv);
    seriesMap.set(key, list);
  }

  const reports: SequenceSeriesGapReport[] = [];

  for (const [key, list] of seriesMap.entries()) {
    if (list.length === 0) continue;
    const invoiceType = list[0].invoiceType;
    const prefix = list[0].seriesPrefix;

    const counts = new Map<number, number>();
    for (const item of list) {
      if (item.sequenceNumber === null) continue;
      counts.set(item.sequenceNumber, (counts.get(item.sequenceNumber) ?? 0) + 1);
    }

    const uniqueSorted = Array.from(counts.keys()).sort((a, b) => a - b);
    if (uniqueSorted.length === 0) continue;

    const minSeq = uniqueSorted[0];
    const maxSeq = uniqueSorted[uniqueSorted.length - 1];
    const missingNumbers: number[] = [];

    // Guard against huge accidental gaps (e.g. mixing invoice #1 and #999999 in the same unprefixed bucket)
    if (maxSeq - minSeq <= 500) {
      for (let n = minSeq; n <= maxSeq; n++) {
        if (!counts.has(n)) {
          missingNumbers.push(n);
        }
      }
    }

    const duplicateNumbers = uniqueSorted.filter((n) => (counts.get(n) ?? 0) > 1);

    reports.push({
      seriesKey: key,
      invoiceType,
      prefix,
      minSeq,
      maxSeq,
      presentNumbers: uniqueSorted,
      missingNumbers,
      duplicateNumbers,
      formattedMissing: missingNumbers.map((n) => `${prefix}${n}`),
      formattedDuplicates: duplicateNumbers.map((n) => `${prefix}${n}`),
    });
  }

  return reports.sort((a, b) => {
    if (a.invoiceType !== b.invoiceType) {
      return a.invoiceType === 'sale' ? -1 : 1;
    }
    return a.prefix.localeCompare(b.prefix);
  });
}

export function computeMonthlySummary(
  invoices: InvoiceRecord[],
  monthKey: string
): MonthlyAccountingSummary {
  const sales = invoices.filter((i) => i.invoiceType === 'sale');
  const purchases = invoices.filter((i) => i.invoiceType === 'purchase');
  const gaps = detectSequenceGaps(invoices);

  const salesSubtotal = roundMoney(sales.reduce((s, i) => s + i.subtotal, 0));
  const salesDiscount = roundMoney(sales.reduce((s, i) => s + i.discount, 0));
  const salesTax = roundMoney(sales.reduce((s, i) => s + i.taxAmount, 0));
  const salesTotal = roundMoney(sales.reduce((s, i) => s + i.totalAmount, 0));

  const purchasesSubtotal = roundMoney(purchases.reduce((s, i) => s + i.subtotal, 0));
  const purchasesDiscount = roundMoney(purchases.reduce((s, i) => s + i.discount, 0));
  const purchasesTax = roundMoney(purchases.reduce((s, i) => s + i.taxAmount, 0));
  const purchasesTotal = roundMoney(purchases.reduce((s, i) => s + i.totalAmount, 0));

  const missingSequenceCount = gaps.reduce((s, g) => s + g.missingNumbers.length, 0);
  const duplicateSequenceCount = gaps.reduce((s, g) => s + g.duplicateNumbers.length, 0);
  const mathMismatchCount = invoices.filter((i) => !i.mathMatched).length;

  const currencyCounts = new Map<string, number>();
  for (const inv of invoices) {
    currencyCounts.set(inv.currency, (currencyCounts.get(inv.currency) ?? 0) + 1);
  }
  const primaryCurrency =
    Array.from(currencyCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'SAR';

  return {
    monthKey,
    totalCount: invoices.length,
    salesCount: sales.length,
    purchasesCount: purchases.length,
    salesSubtotal,
    salesDiscount,
    salesTax,
    salesTotal,
    purchasesSubtotal,
    purchasesDiscount,
    purchasesTax,
    purchasesTotal,
    netVat: roundMoney(salesTax - purchasesTax),
    netCashflow: roundMoney(salesTotal - purchasesTotal),
    missingSequenceCount,
    duplicateSequenceCount,
    mathMismatchCount,
    primaryCurrency,
  };
}

export function formatCurrency(amount: number, currency = 'SAR'): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount || 0);
  return `${formatted} ${currency}`;
}

export function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'all') return 'جميع الأشهر';
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  const date = new Date(year, month - 1, 1);
  return new Intl.DateTimeFormat('ar-SA', {
    year: 'numeric',
    month: 'long',
  }).format(date);
}
