import React, { useMemo, useState } from 'react';
import { Award, X } from 'lucide-react';
import { ACHIEVEMENTS_DATA } from '../data/achievements';
import { AchievementCardItem, AchievementCategory } from '../types';
import { ArchivalSampleFrame, CitationLink } from '../components/VietnamHeritageMotifs';
import { ManagedDocumentaryImage } from '../components/ManagedDocumentaryImage';

const CATEGORIES: ('Tất cả' | AchievementCategory)[] = [
  'Tất cả',
  'Phần thưởng cao quý',
  'Các thế hệ lãnh đạo',
  'Thành tích nổi bật',
  'Tập thể, cá nhân tiêu biểu',
  'Câu chuyện nghề Thanh tra',
  'Tấm gương tận tụy',
  'Bài học kinh nghiệm',
];

export const GoldenHistoryPage: React.FC = () => {
  const [selectedCat, setSelectedCat] = useState<'Tất cả' | AchievementCategory>('Tất cả');
  const [activeCard, setActiveCard] = useState<AchievementCardItem | null>(null);

  const items = useMemo(
    () =>
      selectedCat === 'Tất cả'
        ? ACHIEVEMENTS_DATA
        : ACHIEVEMENTS_DATA.filter((a) => a.category === selectedCat),
    [selectedCat]
  );

  return (
    <div className="py-10 sm:py-14 px-4 sm:px-6">
      <div className="mx-auto max-w-[1200px]">
        <div className="border-b border-stone-200 dark:border-stone-800 pb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
            Phòng truyền thống điện tử
          </p>
          <h1 className="mt-2 font-editorial text-3xl sm:text-4xl font-bold text-stone-900 dark:text-white">
            Những trang sử vàng Thanh tra Công an nhân dân
          </h1>
          <p className="mt-3 max-w-3xl text-sm sm:text-base text-stone-600 dark:text-stone-400">
            Không gian trưng bày truyền thống tôn vinh các thế hệ lãnh đạo, thành tích, phần thưởng cao quý (trong đó có danh hiệu Anh hùng LLVTND năm 2025 của Thanh tra Bộ Công an), câu chuyện nghề nghiệp và bài học kinh nghiệm. Thông tin hoặc hình ảnh chưa có bản gốc đều được đánh dấu rõ để tác giả bổ sung trong Chế độ biên tập tác giả.
          </p>
        </div>

        {/* Interactive Category Tabs */}
        <div className="mt-6 flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCat === cat
                  ? 'bg-[#800000] text-white'
                  : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Cards Grid */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden"
            >
              <div>
                <div className="p-3 pb-0">
                  {item.imageAssetId ? (
                    <ManagedDocumentaryImage
                      assetId={item.imageAssetId}
                      imageHeightClass="h-44"
                      imageFit={
                        item.id === 'ach-uncle-ho-1957' ||
                        item.id === 'ach-hero-2025' ||
                        item.id === 'ach-founding-1967' ||
                        item.id === 'ach-leaders-pending' ||
                        item.id === 'ach-digital-reform' ||
                        item.id === 'ach-stories-pending'
                          ? 'contain'
                          : 'cover'
                      }
                      imageBgClass={
                        item.id === 'ach-uncle-ho-1957'
                          ? 'bg-[#4A0505]'
                          : item.id === 'ach-hero-2025'
                          ? 'bg-[#F4F3F1]'
                          : item.id === 'ach-founding-1967'
                          ? 'bg-[#F0E3C8]'
                          : item.id === 'ach-leaders-pending'
                          ? 'bg-[#FAF4F2]'
                          : item.id === 'ach-digital-reform'
                          ? 'bg-[#062441]'
                          : item.id === 'ach-stories-pending'
                          ? 'bg-white'
                          : ''
                      }
                      compact
                    />
                  ) : (
                    <ArchivalSampleFrame
                      label="Khung tư liệu chờ tác giả bổ sung"
                      caption={item.verificationNote}
                      className="h-44"
                    />
                  )}
                </div>

                <div className="p-5">
                  <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.period}</span>
                  </div>
                  <h2 className="mt-2 font-editorial text-lg font-bold text-stone-900 dark:text-white leading-snug">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                    {item.shortDescription}
                  </p>
                </div>
              </div>

              <div className="border-t border-stone-200 dark:border-stone-800 px-5 py-3.5 flex items-center justify-between gap-2 bg-stone-50/60 dark:bg-stone-950/60">
                <span className="truncate text-xs text-stone-500 dark:text-stone-400">
                  {item.sourceCitation}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveCard(item)}
                  className="shrink-0 rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#800000] transition-colors"
                >
                  Xem chi tiết
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Detail Modal */}
        {activeCard && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={activeCard.title}
          >
            <div className="w-full max-w-2xl rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-6 sm:p-8 shadow-2xl">
              <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
                <div>
                  <p className="text-xs font-semibold text-[#B91C1C] dark:text-amber-400">
                    {activeCard.category} · {activeCard.period}
                  </p>
                  <h2 className="mt-1 font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
                    {activeCard.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCard(null)}
                  aria-label="Đóng chi tiết"
                  className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 space-y-4 text-sm sm:text-base leading-relaxed text-stone-700 dark:text-stone-300 whitespace-pre-line">
                <p>{activeCard.fullNarrative}</p>

                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-4 text-xs sm:text-sm space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-stone-900 dark:text-white">
                    <Award className="h-4 w-4 text-[#D4AF37]" />
                    Nguồn trích dẫn & Tình trạng kiểm chứng
                  </div>
                  <p className="text-stone-600 dark:text-stone-400">
                    Nguồn: {activeCard.sourceCitation}{' '}
                    {activeCard.referenceId && (
                      <CitationLink refId={activeCard.referenceId} tag="Xem tài liệu" />
                    )}
                  </p>
                  <p className="text-stone-500 dark:text-stone-400">
                    Ghi chú: {activeCard.verificationNote}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
