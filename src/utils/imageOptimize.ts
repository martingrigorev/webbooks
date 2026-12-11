export interface OptimizeImageOptions {
  maxWidth: number;
  maxHeight: number;
  quality?: number;
  preserveTransparency?: boolean;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Downscales and re-encodes uploaded cover / collection images on the client
 * using WebP (or JPEG fallback) so weak devices and slow connections never
 * transfer or decode multi-megabyte raw photos.
 */
export async function optimizeImageFile(
  file: File,
  options: OptimizeImageOptions
): Promise<string> {
  const { maxWidth, maxHeight, quality = 0.82, preserveTransparency = false } = options;
  const rawDataUrl = await readFileAsDataUrl(file);

  if (typeof document === 'undefined' || !rawDataUrl.startsWith('data:image/')) {
    return rawDataUrl;
  }

  // Skip SVG vector graphics
  if (file.type === 'image/svg+xml') {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) {
        resolve(rawDataUrl);
        return;
      }

      const scale = Math.min(1, maxWidth / srcW, maxHeight / srcH);
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetW, targetH);

      // Prefer WebP (smaller & supports alpha); fallback to PNG/JPEG if browser cannot encode WebP
      const webpDataUrl = canvas.toDataURL('image/webp', quality);
      if (webpDataUrl.startsWith('data:image/webp')) {
        resolve(webpDataUrl.length < rawDataUrl.length || scale < 1 ? webpDataUrl : rawDataUrl);
        return;
      }

      const fallbackMime =
        preserveTransparency && file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const fallbackUrl = canvas.toDataURL(fallbackMime, quality);
      if (fallbackUrl.startsWith('data:image/')) {
        resolve(fallbackUrl.length < rawDataUrl.length || scale < 1 ? fallbackUrl : rawDataUrl);
        return;
      }

      resolve(rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}
