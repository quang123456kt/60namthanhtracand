import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Download,
  Expand,
  FileText,
  Film,
  Pause,
  Play,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { GALLERY_ITEMS } from '../data/gallery';
import { GalleryItem, LibraryCategory } from '../types';
import { ArchivalSampleFrame } from '../components/VietnamHeritageMotifs';
import { ManagedDocumentaryImage } from '../components/ManagedDocumentaryImage';
import { FlipBookModal } from '../components/FlipBookModal';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import { exportSingleDocumentPdf } from '../utils/exporters';
import { useApp } from '../context/AppContext';

const CATEGORIES: ('Tất cả' | LibraryCategory)[] = [
  'Tất cả',
  'Thư viện ảnh lịch sử',
  'Thư viện video',
  'Phim tư liệu',
  'Văn bản, tài liệu',
  'Infographic',
  'Bài viết chuyên đề',
  'Bài dự thi điện tử',
];

export const LibraryPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'Tất cả' | LibraryCategory>('Tất cả');
  const [yearFilter, setYearFilter] = useState<string>('Tất cả');
  const [topicFilter, setTopicFilter] = useState<string>('Tất cả');

  const [flipBookOpen, setFlipBookOpen] = useState(false);
  const [pdfItem, setPdfItem] = useState<GalleryItem | null>(null);
  const [qrItem, setQrItem] = useState<GalleryItem | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [slideshowPlaying, setSlideshowPlaying] = useState(false);

  useEffect(() => {
    const readParam = searchParams.get('read');
    if (readParam === 'full') {
      setFlipBookOpen(true);
    }
    const tabParam = searchParams.get('tab');
    if (tabParam === 'media') {
      setCategory('Tất cả');
    }
  }, [searchParams]);

  const years = useMemo(
    () => ['Tất cả', ...Array.from(new Set(GALLERY_ITEMS.map((g) => String(g.year)))).sort()],
    []
  );
  const topics = useMemo(
    () => ['Tất cả', ...Array.from(new Set(GALLERY_ITEMS.map((g) => g.topic)))],
    []
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GALLERY_ITEMS.filter((item) => {
      if (category !== 'Tất cả' && item.category !== category) return false;
      if (yearFilter !== 'Tất cả' && String(item.year) !== yearFilter) return false;
      if (topicFilter !== 'Tất cả' && item.topic !== topicFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.summary.toLowerCase().includes(q) &&
        !item.topic.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [search, category, yearFilter, topicFilter]);

  const { getResolvedImage } = useApp();
  const photoItems = useMemo(
    () =>
      GALLERY_ITEMS.filter((g) => {
        if (g.imageAssetId) {
          return Boolean(getResolvedImage(g.imageAssetId)?.src || g.imageUrl);
        }
        return Boolean(g.imageUrl);
      }),
    [getResolvedImage]
  );

  useEffect(() => {
    if (!slideshowPlaying || lightboxIdx === null) return;
    const timer = window.setInterval(() => {
      setLightboxIdx((idx) => (idx === null ? null : (idx + 1) % photoItems.length));
    }, 3500);
    return () => window.clearInterval(timer);
  }, [slideshowPlaying, lightboxIdx, photoItems.length]);

  return (
    <div className="py-10 sm:py-14 px-4 sm:px-6">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
              Kho lưu trữ đa phương tiện công khai
            </p>
            <h1 className="mt-2 font-editorial text-3xl sm:text-4xl font-bold text-stone-900 dark:text-white">
              Thư viện số 60 năm Thanh tra CAND
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-stone-600 dark:text-stone-400">
              Chỉ đăng tải tư liệu được phép công khai. Không đưa tài liệu mật hoặc dữ liệu cá nhân chưa được phép công bố.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setLightboxIdx(0);
                setSlideshowPlaying(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-4 py-2.5 text-xs sm:text-sm font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              <Play className="h-4 w-4 text-[#B91C1C]" />
              Trình chiếu ảnh tự động
            </button>
            <button
              type="button"
              onClick={() => setFlipBookOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#800000] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#660000] transition-colors"
            >
              <BookOpen className="h-4 w-4 text-[#F6DE86]" />
              Đọc Sách điện tử lật trang
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm tư liệu theo từ khóa..."
              aria-label="Tìm kiếm trong Thư viện số"
              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#B91C1C]"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              aria-label="Lọc theo chủ đề"
              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            >
              {topics.map((t) => (
                <option key={t} value={t}>
                  Chủ đề: {t}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Lọc theo năm"
              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Năm: {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-[#800000] text-white'
                  : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Grid */}
        {filtered.length === 0 ? (
          <div className="mt-10 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-10 text-center text-sm text-stone-500">
            Không có tư liệu nào phù hợp với điều kiện lọc hiện tại.
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((item) => {
              const photoPos = photoItems.findIndex((p) => p.id === item.id);
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden"
                >
                  <div>
                    {item.imageAssetId ? (
                      <div className="relative p-3 pb-0">
                        <ManagedDocumentaryImage
                          assetId={item.imageAssetId}
                          imageHeightClass="h-44"
                          imageFit={item.imageAssetId === 'img-archival-qd295' ? 'contain' : 'cover'}
                          imageBgClass={item.imageAssetId === 'img-archival-qd295' ? 'bg-[#F0E3C8]' : ''}
                          showCaption={false}
                          compact
                        />
                        {Boolean(getResolvedImage(item.imageAssetId)?.src) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSlideshowPlaying(false);
                              setLightboxIdx(photoPos >= 0 ? photoPos : 0);
                            }}
                            aria-label={`Xem toàn màn hình: ${item.title}`}
                            className="absolute top-5 right-5 rounded-lg bg-black/65 p-2 text-white hover:bg-black/85 transition-colors"
                          >
                            <Expand className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ) : item.imageUrl ? (
                      <div
                        className={`relative h-48 group ${
                          item.id === 'gal-07' ? 'bg-[#7A0000]' : 'bg-stone-200 dark:bg-stone-800'
                        }`}
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full ${
                            item.id === 'gal-07' ? 'object-contain' : 'object-cover'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setSlideshowPlaying(false);
                            setLightboxIdx(photoPos >= 0 ? photoPos : 0);
                          }}
                          aria-label={`Xem toàn màn hình: ${item.title}`}
                          className="absolute top-3 right-3 rounded-lg bg-black/65 p-2 text-white hover:bg-black/85 transition-colors"
                        >
                          <Expand className="h-4 w-4" />
                        </button>
                      </div>
                    ) : item.videoUrl ? (
                      <div className="p-3 pb-0">
                        <div className="relative h-44 w-full overflow-hidden rounded-xl bg-black">
                          <video
                            src={item.videoUrl}
                            controls
                            preload="metadata"
                            playsInline
                            aria-label={item.title}
                            className="h-full w-full object-contain"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 pb-0">
                        <ArchivalSampleFrame
                          label={
                            item.category === 'Thư viện video' || item.category === 'Phim tư liệu'
                              ? `Khung video mẫu (${item.durationLabel || 'Chờ nguồn video'})`
                              : 'Khung tài liệu mẫu – Chờ bổ sung bản scan'
                          }
                          caption={item.caption}
                          className="h-44"
                        />
                      </div>
                    )}

                    <div className="p-5">
                      <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{item.year}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.topic}</span>
                      </div>
                      <h2 className="mt-2 text-base font-bold text-stone-900 dark:text-white leading-snug">
                        {item.title}
                      </h2>
                      <p className="mt-2 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                        {item.summary}
                      </p>
                      <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
                        Nguồn: {item.source}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-stone-200 dark:border-stone-800 px-5 py-3 flex flex-wrap items-center justify-between gap-2 bg-stone-50/70 dark:bg-stone-950/70">
                    <div className="flex items-center gap-2">
                      {item.category === 'Bài dự thi điện tử' ? (
                        <button
                          type="button"
                          onClick={() => setFlipBookOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#800000] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#660000]"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Đọc lật trang
                        </button>
                      ) : item.hasPdfPreview && item.pdfContentPages ? (
                        <button
                          type="button"
                          onClick={() => setPdfItem(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Đọc PDF trực tuyến
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                          <Film className="h-3.5 w-3.5" />
                          Tư liệu công khai
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.pdfContentPages && (
                        <button
                          type="button"
                          onClick={() =>
                            exportSingleDocumentPdf(
                              item.title,
                              item.source,
                              item.pdfContentPages!,
                              `${item.id}.pdf`
                            )
                          }
                          aria-label={`Tải xuống ${item.title}`}
                          title="Tải xuống PDF"
                          className="rounded-lg border border-stone-300 dark:border-stone-700 p-1.5 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setQrItem(item)}
                        aria-label={`Tạo mã QR cho ${item.title}`}
                        title="Mã QR tài liệu"
                        className="rounded-lg border border-stone-300 dark:border-stone-700 p-1.5 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                      >
                        <QrCode className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Fullscreen Lightbox & Slideshow */}
        {lightboxIdx !== null && photoItems[lightboxIdx] && (
          <div
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Xem ảnh toàn màn hình"
          >
            <div className="w-full max-w-5xl flex items-center justify-between text-white mb-3">
              <div className="text-sm font-medium">
                {photoItems[lightboxIdx].title} ({lightboxIdx + 1}/{photoItems.length})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSlideshowPlaying((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
                >
                  {slideshowPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {slideshowPlaying ? 'Tạm dừng trình chiếu' : 'Tự động trình chiếu'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSlideshowPlaying(false);
                    setLightboxIdx(null);
                  }}
                  aria-label="Đóng xem ảnh toàn màn hình"
                  className="rounded-lg bg-white/15 p-2 hover:bg-white/25"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <img
              src={photoItems[lightboxIdx].imageUrl}
              alt={photoItems[lightboxIdx].title}
              referrerPolicy="no-referrer"
              className="max-h-[75vh] w-auto rounded-xl object-contain"
            />
            <p className="mt-3 text-center text-xs sm:text-sm text-stone-300 max-w-2xl">
              {photoItems[lightboxIdx].caption}
            </p>
          </div>
        )}

        {/* QR Modal */}
        {qrItem && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Mã QR dẫn đến tài liệu công khai"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-stone-900 p-6 text-center shadow-2xl border border-stone-200 dark:border-stone-700">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold">Mã QR tư liệu công khai</h3>
                <button
                  type="button"
                  onClick={() => setQrItem(null)}
                  aria-label="Đóng mã QR"
                  className="p-1 text-stone-500 hover:text-stone-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="inline-block rounded-xl border border-stone-200 bg-white p-3">
                <QRCodeSVG
                  value={`${window.location.origin}/thu-vien-so?item=${qrItem.id}`}
                  size={168}
                />
              </div>
              <p className="mt-3 text-xs font-semibold text-stone-900 dark:text-white">{qrItem.title}</p>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{qrItem.source}</p>
            </div>
          </div>
        )}

        <FlipBookModal open={flipBookOpen} onClose={() => setFlipBookOpen(false)} />

        {pdfItem && pdfItem.pdfContentPages && (
          <PdfPreviewModal
            open={true}
            onClose={() => setPdfItem(null)}
            title={pdfItem.title}
            source={pdfItem.source}
            pages={pdfItem.pdfContentPages}
            qrUrl={`${window.location.origin}/thu-vien-so?item=${pdfItem.id}`}
            downloadName={`${pdfItem.id}.pdf`}
          />
        )}
      </div>
    </div>
  );
};
