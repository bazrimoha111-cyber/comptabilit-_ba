import { jsPDF } from 'jspdf';
import { InvoiceRecord } from '../types/invoice';

function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.width, height: img.height });
    img.onerror = () => reject(new Error('تعذر قراءة أبعاد الصورة لإنشاء PDF.'));
    img.src = dataUrl;
  });
}

export async function generateInvoicePdfBlob(invoice: InvoiceRecord): Promise<Blob> {
  const imageSource = invoice.enhancedImageUrl || invoice.originalImageUrl;
  const { width, height } = await getImageDimensions(imageSource);

  const orientation = width > height ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 8;
  const footerHeight = 7;

  const availW = pageWidth - margin * 2;
  const availH = pageHeight - margin * 2 - footerHeight;

  const imgRatio = width / height;
  const boxRatio = availW / availH;

  let drawW = availW;
  let drawH = availH;

  if (imgRatio > boxRatio) {
    drawW = availW;
    drawH = availW / imgRatio;
  } else {
    drawH = availH;
    drawW = availH * imgRatio;
  }

  const x = (pageWidth - drawW) / 2;
  const y = margin + (availH - drawH) / 2;

  const format = imageSource.startsWith('data:image/png') ? 'PNG' : 'JPEG';
  doc.addImage(imageSource, format, x, y, drawW, drawH, undefined, 'FAST');

  // Subtle ASCII/metadata archival footer line on the PDF margin
  doc.setFontSize(8);
  doc.setTextColor(120, 130, 145);
  const typeLabel = invoice.invoiceType === 'sale' ? 'SALE' : 'PURCHASE';
  const footerText = `Ref: ${invoice.invoiceNumber || 'N/A'} | Type: ${typeLabel} | Date: ${invoice.date} | Total: ${invoice.totalAmount.toFixed(2)} ${invoice.currency}`;
  doc.text(footerText, margin, pageHeight - 5);

  doc.setProperties({
    title: invoice.standardizedFileName.replace(/\.pdf$/i, ''),
    subject: `${typeLabel} Invoice ${invoice.invoiceNumber}`,
    creator: 'Organized Invoice Inbox',
  });

  return doc.output('blob');
}

export async function downloadSingleInvoicePdf(invoice: InvoiceRecord): Promise<void> {
  const blob = await generateInvoicePdfBlob(invoice);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = invoice.standardizedFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
