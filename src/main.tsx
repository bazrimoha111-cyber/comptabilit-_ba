const originalFetch = window.fetch;
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  if (url.includes('/api/invoices/analyze')) {
    for (let i = 0; i < 4; i++) {
      const res = await originalFetch(input, init);
      if (res.status !== 503 && res.status !== 429) return res;
      if (i < 3) await new Promise((r) => setTimeout(r, 2500));
    }
  }
  return originalFetch(input, init);
};
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
