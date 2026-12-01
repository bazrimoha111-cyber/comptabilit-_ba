export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { imageBase64, mimeType, hintType } = req.body ?? {};

    if (typeof imageBase64 !== 'string' || imageBase64.length < 100) {
      return res.status(400).json({ error: 'بيانات الصورة غير صالحة.' });
    }

    const openrouterKey = process.env.OPENROUTER_API_KEY?.trim();
    const geminiKey = process.env.GEMINI_API_KEY?.trim();

    if (!openrouterKey && !geminiKey) {
      return res.status(503).json({
        error: 'يرجى إضافة OPENROUTER_API_KEY أو GEMINI_API_KEY في إعدادات Vercel.',
      });
    }

    const safeMimeType = ['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)
      ? mimeType
      : 'image/jpeg';

    const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const fullDataUrl = `data:${safeMimeType};base64,${cleanedBase64}`;

    const prompt = `أنت محاسب خبير. استخرج بيانات الفاتورة من الصورة بدقة بصيغة JSON فقط بدون أي نص إضافي أو علامات markdown.
أرجع كائن JSON يحتوي على هذه الحقول بالضبط:
{
  "invoiceType": "${hintType === 'sale' ? 'sale' : hintType === 'purchase' ? 'purchase' : 'sale أو purchase'}",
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

    let parsed: any = null;
    let lastError = 'تعذر تحليل الفاتورة حالياً';

    if (openrouterKey) {
      const freeVisionModels = [
        'google/gemini-2.0-flash-exp:free',
        'qwen/qwen2.5-vl-72b-instruct:free',
        'meta-llama/llama-3.2-11b-vision-instruct:free',
      ];

      for (const model of freeVisionModels) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        try {
          const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${openrouterKey}`,
            },
            signal: controller.signal,
            body: JSON.stringify({
              model,
              messages: [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: prompt },
                    { type: 'image_url', image_url: { url: fullDataUrl } },
                  ],
                },
              ],
              temperature: 0.1,
            }),
          });

          clearTimeout(timeoutId);
          const orJson = await orRes.json();

          if (orRes.ok) {
            const rawContent = orJson?.choices?.[0]?.message?.content || '{}';
            const cleanJson = rawContent.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
            parsed = JSON.parse(cleanJson);
            break;
          } else {
            lastError = orJson?.error?.message || lastError;
          }
        } catch (err: any) {
          clearTimeout(timeoutId);
          lastError = err?.message || lastError;
        }
      }
    }

    if (!parsed && geminiKey) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      try {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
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
                temperature: 0.1,
              },
            }),
          }
        );

        clearTimeout(timeoutId);
        const geminiJson = await geminiRes.json();

        if (geminiRes.ok) {
          const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
          parsed = JSON.parse(rawText);
        } else {
          lastError = geminiJson?.error?.message || lastError;
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        lastError = err?.message || lastError;
      }
    }

    if (!parsed) {
      return res.status(503).json({ error: `تنبيه: ${lastError}` });
    }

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
