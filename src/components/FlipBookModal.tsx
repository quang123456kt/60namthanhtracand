import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { EBOOK_PAGES } from '../data/gallery';
import { AnimatePresence, motion } from 'framer-motion';

interface FlipBookModalProps {
  open: boolean;
  onClose: () => void;
}

export const FlipBookModal: React.FC<FlipBookModalProps> = ({ open, onClose }) => {
  const [pageIdx, setPageIdx] = useState(0);
  const [direction, setDirection] = useState(1);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const current = EBOOK_PAGES[pageIdx];

  const goPrev = () => {
    if (pageIdx > 0) {
      setDirection(-1);
      setPageIdx((p) => p - 1);
    }
  };

  const goNext = () => {
    if (pageIdx < EBOOK_PAGES.length - 1) {
      setDirection(1);
      setPageIdx((p) => p + 1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Trình đọc sách điện tử lật trang Bài dự thi"
    >
      <div className="relative w-full max-w-4xl rounded-2xl border border-amber-500/30 bg-[#FAF7EF] dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 px-6 py-4 bg-[#800000] text-[#FAF7EF]">
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-[#F6DE86]" />
            <div>
              <h2 className="text-base font-semibold">Sách điện tử: Bài dự thi 60 năm Thanh tra CAND</h2>
              <p className="text-xs text-amber-200/90">Chế độ đọc lật trang · Sản phẩm dự thi – Mô hình minh họa</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình đọc sách điện tử"
            className="rounded-lg p-2 text-amber-100 hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Book spread */}
        <div className="p-6 sm:p-10 min-h-[420px] flex flex-col justify-between bg-[radial-gradient(circle_at_top,_rgba(212,175,55,0.08),_transparent_70%)]">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={current.pageNumber}
              custom={direction}
              initial={{ opacity: 0, rotateY: direction > 0 ? 22 : -22, x: direction > 0 ? 32 : -32 }}
              animate={{ opacity: 1, rotateY: 0, x: 0 }}
              exit={{ opacity: 0, rotateY: direction > 0 ? -22 : 22, x: direction > 0 ? -32 : 32 }}
              transition={{ duration: 0.3 }}
              className="mx-auto w-full max-w-2xl rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 p-6 sm:p-10 shadow-md"
            >
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3 text-xs text-stone-500 dark:text-stone-400">
                <span>{current.chapter}</span>
                <span className="font-mono tabular-nums">
                  Trang {current.pageNumber} / {EBOOK_PAGES.length}
                </span>
              </div>

              <h3 className="mt-5 font-editorial text-xl sm:text-2xl font-bold text-[#800000] dark:text-amber-300 leading-snug">
                {current.title}
              </h3>

              <div className="mt-5 space-y-4 text-sm sm:text-base leading-relaxed text-stone-700 dark:text-stone-300 whitespace-pre-line">
                {current.body}
              </div>

              <div className="mt-8 border-t border-stone-200 dark:border-stone-800 pt-3 text-xs italic text-stone-500 dark:text-stone-400">
                {current.citation}
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Controls */}
          <div className="mt-6 flex items-center justify-between">
            <button
              type="button"
              onClick={goPrev}
              disabled={pageIdx === 0}
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 px-4 py-2 text-sm font-medium disabled:opacity-40 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Trang trước
            </button>

            <div className="flex items-center gap-1.5">
              {EBOOK_PAGES.map((p, idx) => (
                <button
                  key={p.pageNumber}
                  type="button"
                  onClick={() => {
                    setDirection(idx > pageIdx ? 1 : -1);
                    setPageIdx(idx);
                  }}
                  aria-label={`Chuyển đến trang ${p.pageNumber}`}
                  className={`h-2.5 rounded-full transition-all ${
                    idx === pageIdx ? 'w-7 bg-[#B91C1C]' : 'w-2.5 bg-stone-300 dark:bg-stone-700'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={goNext}
              disabled={pageIdx === EBOOK_PAGES.length - 1}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2 text-sm font-medium text-white disabled:opacity-40 hover:bg-[#800000] transition-colors"
            >
              Trang sau
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
