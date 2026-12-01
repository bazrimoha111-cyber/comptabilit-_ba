export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { imageBase64, mimeType, hintType } = req.body ?? {};

    if (typeof imageBase64 !== 'string' || imageBase64.length < 100) {
      return res.status(400).json({ error: 'بيانات الصورة غير صالحة.' });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({
        error: 'مفتاح GEMINI_API_KEY غير مضاف في إعدادات Vercel لهذا المشروع.',
      });
    }

    const safeMimeType = ['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
      ? mimeType
      : 'image/jpeg';

    const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

    const hintInstruction =
      hintType === 'sale'
        ? 'هذه الفاتورة هي فاتورة بيع (sale).'
        : hintType === 'purchase'
          ? 'هذه الفاتورة هي فاتورة شراء/مصروف (purchase).'
          : 'حدد تلقائياً هل الفاتورة بيع (sale) أم شراء (purchase).';

    const prompt = `أنت محاسب خبير. استخرج بيانات الفاتورة من الصورة بدقة بصيغة JSON فقط بدون أي نص إضافي.
${hintInstruction}
أرجع كائن JSON يحتوي على هذه الحقول بالضبط:
{
  "invoiceType": "sale أو purchase",
  "invoiceNumber": "رقم الفاتورة",
  "date": "YYYY-MM-DD",
  "partyName": "اسم المورد أو العميل",
  "taxNumber": "الرقم الضريبي NIF/RC إن وجد",
  "currency": "DZD",
  "category": "مبيعات بضاعة أو مبيعات خدمات أو مشتريات بضاعة أو مستلزمات مكتبية أو مصاريف تشغيل ونقل أو صيانة ومرافق أو أخرى",
  "lineItems": [{"description": "اسم الصنف", "quantity": 1, "unitPrice": 0, "total": 0}],
  "subtotal": 0,
  "discount": 0,
  "taxRate": 19,
  "taxAmount": 0,
  "totalAmount": 0,
  "confidenceNote": "ملاحظة قصيرة بالعربية حول وضوح الأرقام"
}`;

    let data: any = null;
    let lastError = 'خوادم الذكاء الاصطناعي مشغولة حالياً، أعد المحاولة بعد ثوانٍ';

    // محاولتان سريعتان على نموذج gemini-3.8-flash الرسمي
    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8500);

      try {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { inline_data: { mime_type: safeMimeType, data: cleanedBase64 } },
                    { text: prompt },
                  ],
                },
              ],
              generationConfig: {
                response_mime_type: 'application/json',
              },
            }),
          }
        );

        clearTimeout(timeoutId);
        const responseJson = await geminiRes.json();

        if (geminiRes.ok) {
          data = responseJson;
          break;
        }

        lastError = responseJson?.error?.message || lastError;

        if (geminiRes.status !== 503 && geminiRes.status !== 429) {
          return res.status(502).json({ error: `خطأ Gemini: ${lastError}` });
        }

        // انتظار نصف ثانية قبل المحاولة الثانية
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 500));
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        if (err?.name === 'AbortError') {
          lastError = 'انتهت مهلة الرد، تأكد أن حجم الصورة صغير وأعد المحاولة';
          break;
        }
        lastError = err?.message || lastError;
      }
    }

    if (!data) {
      return res.status(503).json({ error: `تنبيه: ${lastError}` });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);

    const finalType =
      hintType === 'sale' || hintType === 'purchase'
        ? hintType
        : parsed.invoiceType === 'sale'
          ? 'sale'
          : 'purchase';

    return res.status(200).json({
      invoiceType: finalType,
      invoiceNumber: String(parsed.invoiceNumber || ''),
      date: String(parsed.date || new Date().toISOString().slice(0, 10)),
      partyName: String(parsed.partyName || 'جهة غير محددة'),
      taxNumber: String(parsed.taxNumber || ''),
      currency: String(parsed.currency || 'DZD'),
      category: String(parsed.category || (finalType === 'sale' ? 'مبيعات بضاعة' : 'مشتريات بضاعة')),
      lineItems: Array.isArray(parsed.lineItems) ? parsed.lineItems : [],
      subtotal: Number(parsed.subtotal) || 0,
      discount: Number(parsed.discount) || 0,
      taxRate: Number(parsed.taxRate) || 0,
      taxAmount: Number(parsed.taxAmount) || 0,
      totalAmount: Number(parsed.totalAmount) || 0,
      confidenceNote: String(parsed.confidenceNote || ''),
    });
  } catch (error: any) {
    return res.status(500).json({
      error: `خطأ داخلي: ${error?.message || 'تعذر معالجة الفاتورة'}`,
    });
  }
}
