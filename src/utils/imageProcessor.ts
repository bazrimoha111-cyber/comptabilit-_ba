import { EnhanceMode } from '../types/invoice';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل صورة الفاتورة للمعالجة.'));
    img.src = src;
  });
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المحدد.'));
    reader.readAsDataURL(file);
  });
}

export async function urlToDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('تعذر تحميل الصورة النموذجية.');
  }
  const blob = await response.blob();
  return fileToDataUrl(blob);
}

function applyUnsharpMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 0.35
): void {
  const copy = new Uint8ClampedArray(data);
  const rowStride = width * 4;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * rowStride + x * 4;
      for (let c = 0; c < 3; c++) {
        const center = copy[idx + c];
        const blur =
          (copy[idx - rowStride + c] +
            copy[idx + rowStride + c] +
            copy[idx - 4 + c] +
            copy[idx + 4 + c]) *
          0.25;
        const sharpened = center + (center - blur) * amount;
        data[idx + c] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
      }
    }
  }
}

export async function processInvoiceImage(
  sourceDataUrl: string,
  mode: EnhanceMode = 'enhance_color',
  rotation: 0 | 90 | 180 | 270 = 0
): Promise<{
  originalDataUrl: string;
  enhancedDataUrl: string;
  width: number;
  height: number;
}> {
  const img = await loadImage(sourceDataUrl);

  const maxDim = 1650;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const baseW = Math.max(1, Math.round(img.width * scale));
  const baseH = Math.max(1, Math.round(img.height * scale));

  const isRotatedSideways = rotation === 90 || rotation === 270;
  const targetW = isRotatedSideways ? baseH : baseW;
  const targetH = isRotatedSideways ? baseW : baseH;

  // Render oriented original
  const origCanvas = document.createElement('canvas');
  origCanvas.width = targetW;
  origCanvas.height = targetH;
  const origCtx = origCanvas.getContext('2d');
  if (!origCtx) {
    throw new Error('المتصفح لا يدعم معالجة الصور عبر Canvas.');
  }

  origCtx.save();
  origCtx.translate(targetW / 2, targetH / 2);
  origCtx.rotate((rotation * Math.PI) / 180);
  origCtx.drawImage(img, -baseW / 2, -baseH / 2, baseW, baseH);
  origCtx.restore();

  const normalizedOriginal = origCanvas.toDataURL('image/jpeg', 0.9);

  if (mode === 'original') {
    return {
      originalDataUrl: normalizedOriginal,
      enhancedDataUrl: normalizedOriginal,
      width: targetW,
      height: targetH,
    };
  }

  const enhCanvas = document.createElement('canvas');
  enhCanvas.width = targetW;
  enhCanvas.height = targetH;
  const enhCtx = enhCanvas.getContext('2d');
  if (!enhCtx) {
    throw new Error('تعذر تهيئة سياق التحسين.');
  }

  enhCtx.drawImage(origCanvas, 0, 0);
  const imageData = enhCtx.getImageData(0, 0, targetW, targetH);
  const pixels = imageData.data;

  // Compute luminance histogram to find dynamic black/white points
  const hist = new Uint32Array(256);
  const totalPixels = targetW * targetH;
  for (let i = 0; i < pixels.length; i += 4) {
    const lum = Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]);
    hist[lum]++;
  }

  const lowTarget = Math.floor(totalPixels * 0.015);
  const highTarget = Math.floor(totalPixels * 0.96);

  let cumulative = 0;
  let blackPoint = 0;
  let whitePoint = 255;

  for (let i = 0; i < 256; i++) {
    cumulative += hist[i];
    if (cumulative >= lowTarget) {
      blackPoint = i;
      break;
    }
  }

  cumulative = 0;
  for (let i = 0; i < 256; i++) {
    cumulative += hist[i];
    if (cumulative >= highTarget) {
      whitePoint = i;
      break;
    }
  }

  if (whitePoint <= blackPoint + 20) {
    blackPoint = 12;
    whitePoint = 242;
  }

  const range = whitePoint - blackPoint;

  if (mode === 'scan_bw') {
    // High-clarity document scanner look: lifts gray paper to bright white and keeps ink crisp
    for (let i = 0; i < pixels.length; i += 4) {
      const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      let norm = ((lum - blackPoint) / range) * 255;
      // Gentle S-curve for paper crispness without destroying thin digits
      norm = norm < 0 ? 0 : norm > 255 ? 255 : norm;
      const lifted = norm > 175 ? 255 - (255 - norm) * 0.35 : norm * 0.92;
      const finalVal = lifted < 0 ? 0 : lifted > 255 ? 255 : Math.round(lifted);
      pixels[i] = finalVal;
      pixels[i + 1] = finalVal;
      pixels[i + 2] = finalVal;
    }
    applyUnsharpMask(pixels, targetW, targetH, 0.45);
  } else {
    // 'enhance_color': Auto-level contrast + subtle brightness lift + crisp ink sharpening
    const stretch = 255 / range;
    for (let i = 0; i < pixels.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        let v = (pixels[i + c] - blackPoint) * stretch;
        // Slight gamma lift for paper clarity
        v = v <= 0 ? 0 : v >= 255 ? 255 : 255 * Math.pow(v / 255, 0.92);
        pixels[i + c] = Math.round(v);
      }
    }
    applyUnsharpMask(pixels, targetW, targetH, 0.32);
  }

  enhCtx.putImageData(imageData, 0, 0);
  const enhancedDataUrl = enhCanvas.toDataURL('image/jpeg', 0.92);

  return {
    originalDataUrl: normalizedOriginal,
    enhancedDataUrl,
    width: targetW,
    height: targetH,
  };
}
