export type InvoiceType = 'sale' | 'purchase';

export type EnhanceMode = 'enhance_color' | 'scan_bw' | 'original';

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface InvoiceRecord {
  id: string;
  createdAt: string;
  invoiceType: InvoiceType;
  invoiceNumber: string;
  seriesPrefix: string;
  sequenceNumber: number | null;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  partyName: string;
  taxNumber: string;
  currency: string;
  category: string;
  lineItems: LineItem[];
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  calculatedTotal: number;
  mathMatched: boolean;
  mathDifference: number;
  standardizedFileName: string;
  enhanceMode: EnhanceMode;
  rotation: 0 | 90 | 180 | 270;
  originalImageUrl: string;
  enhancedImageUrl: string;
  confidenceNote: string;
  notes: string;
  verifiedByClient: boolean;
}

export interface SequenceSeriesGapReport {
  seriesKey: string;
  invoiceType: InvoiceType;
  prefix: string;
  minSeq: number;
  maxSeq: number;
  presentNumbers: number[];
  missingNumbers: number[];
  duplicateNumbers: number[];
  formattedMissing: string[];
  formattedDuplicates: string[];
}

export interface MonthlyAccountingSummary {
  monthKey: string;
  totalCount: number;
  salesCount: number;
  purchasesCount: number;
  salesSubtotal: number;
  salesDiscount: number;
  salesTax: number;
  salesTotal: number;
  purchasesSubtotal: number;
  purchasesDiscount: number;
  purchasesTax: number;
  purchasesTotal: number;
  netVat: number; // salesTax - purchasesTax
  netCashflow: number; // salesTotal - purchasesTotal
  missingSequenceCount: number;
  duplicateSequenceCount: number;
  mathMismatchCount: number;
  primaryCurrency: string;
}

export const ACCOUNTING_CATEGORIES: Record<InvoiceType, string[]> = {
  sale: ['مبيعات بضاعة', 'مبيعات خدمات', 'أخرى'],
  purchase: [
    'مشتريات بضاعة',
    'مستلزمات مكتبية',
    'مصاريف تشغيل ونقل',
    'صيانة ومرافق',
    'أخرى',
  ],
};
