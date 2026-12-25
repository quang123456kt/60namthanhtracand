import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Download, ExternalLink, Maximize2 } from 'lucide-react';
import { ContestQrTarget } from '../utils/qrLinks';
import { downloadBrandedQrPng, downloadBrandedQrSvg } from '../utils/qrPosterExport';

interface ContestQrCardProps {
  item: ContestQrTarget;
  captionText?: string;
  flat?: boolean;
  onInspectPoster?: (item: ContestQrTarget, qrElement: SVGSVGElement | null) => void;
}

export const ContestQrCard: React.FC<ContestQrCardProps> = ({
  item,
  captionText = 'Quét mã để trải nghiệm',
  flat = false,
  onInspectPoster,
}) => {
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const getQrSvgElement = (): SVGSVGElement | null => {
    return qrContainerRef.current?.querySelector('svg') ?? null;
  };

  const handleDownloadSvg = () => {
    const ok = downloadBrandedQrSvg({
      qrSvgElement: getQrSvgElement(),
      title: item.title,
      subtitle: item.subtitle,
      caption: captionText,
      targetUrl: item.fullUrl,
      filenameSlug: item.filenameSlug,
    });
    setStatusMessage(ok ? 'Đã tải tệp SVG chất lượng cao.' : 'Không thể tạo tệp SVG.');
    window.setTimeout(() => setStatusMessage(''), 2500);
  };

  const handleDownloadPng = async () => {
    setDownloadingPng(true);
    try {
      const ok = await downloadBrandedQrPng({
        qrSvgElement: getQrSvgElement(),
        title: item.title,
        subtitle: item.subtitle,
        caption: captionText,
        targetUrl: item.fullUrl,
        filenameSlug: item.filenameSlug,
      });
      setStatusMessage(ok ? 'Đã tải ảnh PNG độ phân giải 1200×1560 px.' : 'Không thể tạo tệp PNG.');
    } catch {
      setStatusMessage('Có lỗi khi kết xuất ảnh PNG.');
    } finally {
      setDownloadingPng(false);
      window.setTimeout(() => setStatusMessage(''), 2500);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(item.fullUrl);
    } catch {
      // Ignore headless clipboard restriction
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <article
      data-testid={`qr-card-${item.id}`}
      className={
        flat
          ? 'flex flex-col justify-between space-y-4'
          : 'flex flex-col justify-between rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-4'
      }
    >
      {/* Khung QR màu đỏ đô (#800000), viền vàng (#D4AF37), tiêu đề và dòng chú thích "Quét mã để trải nghiệm" */}
      <div className="relative overflow-hidden rounded-xl border-2 border-[#D4AF37] bg-[radial-gradient(circle_at_top,_#9A1414_0%,_#800000_55%,_#540000_100%)] p-4 sm:p-5 text-center text-[#FAF7EF]">
        {/* Viền chỉ vàng trang trí bên trong */}
        <div
          className="pointer-events-none absolute inset-2 rounded-lg border border-[#F6DE86]/40"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col items-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#F6DE86]">
            Hạng mục {String(item.orderNumber).padStart(2, '0')} · Thanh tra CAND 60 năm
          </p>

          <h3 className="mt-1.5 font-editorial text-base sm:text-lg font-bold text-white leading-snug min-h-[3.75rem] flex items-center justify-center">
            <span className="line-clamp-3">{item.title}</span>
          </h3>

          {/* Vùng trắng tương phản cao giúp camera điện thoại quét nhạy tức thì */}
          <div
            ref={qrContainerRef}
            className="mt-3.5 inline-flex items-center justify-center rounded-xl border-2 border-[#D4AF37] bg-white p-3 shadow-md"
          >
            <QRCodeSVG
              value={item.fullUrl}
              size={172}
              level="Q"
              bgColor="#FFFFFF"
              fgColor="#111827"
              includeMargin={false}
              title={`Mã QR: ${item.title}`}
            />
          </div>

          <div className="mt-3.5 w-full border-t border-[#D4AF37]/45 pt-2.5">
            <p className="font-editorial text-sm sm:text-base font-bold text-[#F6DE86]">
              {captionText}
            </p>
            <p className="mt-0.5 text-[11px] font-mono text-amber-100/85 truncate max-w-full px-1">
              {item.path}
            </p>
          </div>
        </div>
      </div>

      {/* Mô tả & Thao tác xuất bản in / kiểm tra liên kết */}
      <div className="space-y-3">
        <div>
          <p className="text-xs font-semibold text-stone-900 dark:text-white leading-snug">
            {item.subtitle}
          </p>
          <p className="mt-1 text-xs text-stone-600 dark:text-stone-400 leading-relaxed line-clamp-2">
            {item.description}
          </p>
          <p
            className="mt-1.5 font-mono text-[11px] text-[#124734] dark:text-emerald-400 break-all"
            data-testid={`qr-url-${item.id}`}
          >
            {item.fullUrl}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 no-print">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={downloadingPng}
            aria-label={`Tải mã QR PNG cho ${item.title}`}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#800000] px-3 py-2 text-xs font-semibold text-white hover:bg-[#660000] disabled:opacity-60 transition-colors"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            {downloadingPng ? 'Đang xuất...' : 'Tải PNG'}
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            aria-label={`Tải mã QR SVG cho ${item.title}`}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#FAF7EF] dark:bg-stone-950 px-3 py-2 text-xs font-semibold text-[#800000] dark:text-[#F6DE86] hover:bg-amber-50 dark:hover:bg-stone-800 transition-colors"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            Tải SVG
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100 dark:border-stone-800 text-xs no-print">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-300 hover:text-[#800000] dark:hover:text-[#F6DE86] font-medium"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Đã sao chép' : 'Chép liên kết'}
            </button>
            {onInspectPoster && (
              <button
                type="button"
                onClick={() => onInspectPoster(item, getQrSvgElement())}
                aria-label={`Phóng to khung QR ${item.title}`}
                className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-300 hover:text-[#800000] dark:hover:text-[#F6DE86] font-medium"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Phóng to
              </button>
            )}
          </div>

          <Link
            to={item.path}
            className="inline-flex items-center gap-1 font-semibold text-[#124734] dark:text-emerald-400 hover:underline"
          >
            Mở trang đích
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        {statusMessage && (
          <p className="text-[11px] font-medium text-[#124734] dark:text-emerald-400" role="status">
            {statusMessage}
          </p>
        )}
      </div>
    </article>
  );
};
