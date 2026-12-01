import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

async function compressImageDataUrl(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

const originalFetch = window.fetch;
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

  if (url.includes('/api/invoices/analyze') && init?.body && typeof init.body === 'string') {
    try {
      const parsedBody = JSON.parse(init.body);
      if (typeof parsedBody.imageBase64 === 'string' && parsedBody.imageBase64.startsWith('data:image')) {
        parsedBody.imageBase64 = await compressImageDataUrl(parsedBody.imageBase64);
        parsedBody.mimeType = 'image/jpeg';
        init = { ...init, body: JSON.stringify(parsedBody) };
      }
    } catch {
      // تجاهل في حال لم يكن JSON
    }

    for (let i = 0; i < 4; i++) {
      const res = await originalFetch(input, init);
      if (res.status !== 503 && res.status !== 429 && res.status !== 504) return res;
      if (i < 3) await new Promise((r) => setTimeout(r, 2000));
    }
  }

  return originalFetch(input, init);
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
