import { buildBrandedQrPosterSvg } from './qrLinks';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Rút trích SVG vector thực tế từ QRCodeSVG DOM node và xuất tệp SVG khung đỏ đô - viền vàng.
 */
export function downloadBrandedQrSvg(params: {
  qrSvgElement: SVGSVGElement | null;
  title: string;
  subtitle: string;
  caption?: string;
  targetUrl: string;
  filenameSlug: string;
}): boolean {
  if (!params.qrSvgElement) return false;
  const qrSvgMarkup = new XMLSerializer().serializeToString(params.qrSvgElement);
  const posterSvg = buildBrandedQrPosterSvg({
    title: params.title,
    subtitle: params.subtitle,
    caption: params.caption,
    targetUrl: params.targetUrl,
    qrSvgMarkup,
  });

  const blob = new Blob([posterSvg], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, `${params.filenameSlug}.svg`);
  return true;
}

/**
 * Render poster SVG chất lượng cao (1200x1560 px) sang Canvas để tải PNG sắc nét phục vụ in ấn.
 */
export async function downloadBrandedQrPng(params: {
  qrSvgElement: SVGSVGElement | null;
  title: string;
  subtitle: string;
  caption?: string;
  targetUrl: string;
  filenameSlug: string;
}): Promise<boolean> {
  if (!params.qrSvgElement) return false;

  const qrSvgMarkup = new XMLSerializer().serializeToString(params.qrSvgElement);
  const posterSvg = buildBrandedQrPosterSvg({
    title: params.title,
    subtitle: params.subtitle,
    caption: params.caption,
    targetUrl: params.targetUrl,
    qrSvgMarkup,
  });

  const svgBlob = new Blob([posterSvg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Không thể kết xuất hình ảnh PNG từ SVG mã QR.'));
      image.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1560;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    ctx.fillStyle = '#800000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0)
    );
    if (!pngBlob) return false;

    triggerBlobDownload(pngBlob, `${params.filenameSlug}.png`);
    return true;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
