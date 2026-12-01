import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_HINTS = new Set(['auto', 'sale', 'purchase']);

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function createServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  app.post('/api/invoices/analyze', async (req, res) => {
    try {
      const { imageBase64, mimeType, hintType } = req.body ?? {};

      if (typeof imageBase64 !== 'string' || imageBase64.length < 100 || imageBase64.length > 15_000_000) {
        res.status(400).json({ error: 'بيانات الصورة غير صالحة أو حجمها كبير جداً.' });
        return;
      }

      const safeMimeType = typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType)
        ? mimeType
        : 'image/jpeg';

      const safeHint = typeof hintType === 'string' && ALLOWED_HINTS.has(hintType)
        ? hintType
        : 'auto';

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'مفتاح Gemini API غير مهيأ. يرجى التحقق من Settings > Secrets وإضافة GEMINI_API_KEY.',
        });
        return;
      }

      const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

      const hintInstruction =
        safeHint === 'sale'
          ? 'المستخدم حدد مسبقاً أن هذه الفاتورة هي فاتورة بيع (sale).'
          : safeHint === 'purchase'
            ? 'المستخدم حدد مسبقاً أن هذه الفاتورة هي فاتورة شراء/مصروف (purchase).'
            : 'حدد تلقائياً هل الفاتورة بيع (sale) أم شراء/إيصال مورد (purchase) حسب صيغة المستند.';

      const prompt = `أنت محاسب خبير ومستخرج بيانات فواتير دقيق.
اقرأ صورة الفاتورة المرفقة واستخرج كافة البيانات المحاسبية بدقة متناهية.
${hintInstruction}
التعليمات:
1. استخرج رقم الفاتورة كما هو مكتوب (مثل INV-104 أو PUR-208 أو 1025).
2. استخرج التاريخ بصيغة YYYY-MM-DD (إذا لم يظهر تاريخ واضح استخدم تاريخ اليوم).
3. استخرج اسم الجهة (العميل في حالة البيع، أو المورد/المتجر في حالة الشراء) والرقم الضريبي إن وجد.
4. استخرج جميع البنود (الوصف، الكمية، سعر الوحدة، الإجمالي). إذا لم تكن هناك بنود مفصلة، أنشئ بنداً واحداً يمثل إجمالي الفاتورة.
5. استخرج المجموع الفرعي (subtotal) والخصم (discount) ونسبة الضريبة (taxRate كنسبة مئوية مثل 15) ومبلغ الضريبة (taxAmount) والإجمالي النهائي (totalAmount).
6. صنّف الفاتورة ضمن أحد التصنيفات المحاسبية التالية بالضبط: "مبيعات بضاعة" أو "مبيعات خدمات" أو "مشتريات بضاعة" أو "مستلزمات مكتبية" أو "مصاريف تشغيل ونقل" أو "صيانة ومرافق" أو "أخرى".
7. إذا كان هناك أي رقم غير واضح أشر إليه بإيجاز في حقل confidenceNote باللغة العربية.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMimeType,
                data: cleanedBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              invoiceType: {
                type: Type.STRING,
                description: 'Either "sale" or "purchase"',
              },
              invoiceNumber: {
                type: Type.STRING,
                description: 'Invoice or receipt number as printed',
              },
              date: {
                type: Type.STRING,
                description: 'Invoice date in YYYY-MM-DD format',
              },
              partyName: {
                type: Type.STRING,
                description: 'Vendor, supplier, or customer name',
              },
              taxNumber: {
                type: Type.STRING,
                description: 'VAT/TRN tax registration number if present, otherwise empty string',
              },
              currency: {
                type: Type.STRING,
                description: 'Currency code like SAR, AED, USD, EGP',
              },
              category: {
                type: Type.STRING,
                description: 'Accounting category in Arabic',
              },
              lineItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    description: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    unitPrice: { type: Type.NUMBER },
                    total: { type: Type.NUMBER },
                  },
                  required: ['description', 'quantity', 'unitPrice', 'total'],
                },
              },
              subtotal: { type: Type.NUMBER },
              discount: { type: Type.NUMBER },
              taxRate: { type: Type.NUMBER },
              taxAmount: { type: Type.NUMBER },
              totalAmount: { type: Type.NUMBER },
              confidenceNote: { type: Type.STRING },
            },
            required: [
              'invoiceType',
              'invoiceNumber',
              'date',
              'partyName',
              'currency',
              'category',
              'lineItems',
              'subtotal',
              'discount',
              'taxRate',
              'taxAmount',
              'totalAmount',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      const finalType =
        safeHint === 'sale' || safeHint === 'purchase'
          ? safeHint
          : parsed.invoiceType === 'sale'
            ? 'sale'
            : 'purchase';

      res.json({
        invoiceType: finalType,
        invoiceNumber: String(parsed.invoiceNumber || ''),
        date: String(parsed.date || new Date().toISOString().slice(0, 10)),
        partyName: String(parsed.partyName || 'جهة غير محددة'),
        taxNumber: String(parsed.taxNumber || ''),
        currency: String(parsed.currency || 'SAR'),
        category: String(parsed.category || (finalType === 'sale' ? 'مبيعات بضاعة' : 'مشتريات بضاعة')),
        lineItems: Array.isArray(parsed.lineItems) ? parsed.lineItems : [],
        subtotal: Number(parsed.subtotal) || 0,
        discount: Number(parsed.discount) || 0,
        taxRate: Number(parsed.taxRate) || 0,
        taxAmount: Number(parsed.taxAmount) || 0,
        totalAmount: Number(parsed.totalAmount) || 0,
        confidenceNote: String(parsed.confidenceNote || ''),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'تعذر تحليل الفاتورة';
      console.error('Invoice analysis error:', message);
      res.status(502).json({
        error: `تعذر قراءة بيانات الفاتورة بالذكاء الاصطناعي: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
