import React from 'react';
import { Download, FileText, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { exportSingleDocumentPdf } from '../utils/exporters';

interface PdfPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  source: string;
  pages: string[];
  qrUrl: string;
  downloadName: string;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  open,
  onClose,
  title,
  source,
  pages,
  qrUrl,
  downloadName,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Trình đọc tài liệu trực tuyến: ${title}`}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <FileText className="h-5 w-5 shrink-0 text-[#B91C1C]" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">{title}</h2>
              <p className="truncate text-xs text-stone-500 dark:text-stone-400">
                Nguồn công khai: {source}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportSingleDocumentPdf(title, source, pages, downloadName)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#124734] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0e3829] transition-colors whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Tải xuống PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng trình xem tài liệu"
              className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 overflow-y-auto p-6 bg-stone-100 dark:bg-stone-950">
          {/* Document pages */}
          <div className="lg:col-span-3 space-y-6">
            {pages.map((page, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-8 shadow-sm"
              >
                <div className="mb-4 flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-2 text-xs text-stone-500 dark:text-stone-400">
                  <span>TÀI LIỆU CÔNG KHAI PHỤC VỤ CUỘC THI</span>
                  <span className="font-mono tabular-nums">Trang {idx + 1}</span>
                </div>
                <div className="whitespace-pre-line text-sm sm:text-base leading-relaxed text-stone-800 dark:text-stone-200">
                  {page}
                </div>
              </div>
            ))}
          </div>

          {/* QR Sidebar */}
          <div className="lg:col-span-1">
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-stone-300 mb-3">
                <QrCode className="h-4 w-4 text-[#B91C1C]" />
                Mã QR tài liệu
              </div>
              <div className="inline-block rounded-lg bg-white p-3 border border-stone-200">
                <QRCodeSVG value={qrUrl} size={136} />
              </div>
              <p className="mt-3 text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Quét mã để mở nhanh liên kết tài liệu công khai này trên thiết bị di động.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
