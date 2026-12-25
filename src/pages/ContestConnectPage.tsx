import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  Globe,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { REFERENCES_DATA } from '../data/references';
import { ReferenceGroup } from '../types';
import {
  buildPrimaryContestQrTargets,
  buildReferenceQrTargets,
  ContestQrTarget,
  normalizePublishedBaseUrl,
} from '../utils/qrLinks';
import { downloadBrandedQrPng, downloadBrandedQrSvg } from '../utils/qrPosterExport';
import { ContestQrCard } from '../components/ContestQrCard';

const REF_GROUPS: ('Tất cả' | ReferenceGroup)[] = [
  'Tất cả',
  'Văn kiện của Đảng',
  'Văn bản quy phạm pháp luật',
  'Văn bản công khai của Bộ Công an',
  'Sách và tài liệu lịch sử',
  'Giáo trình, tài liệu nghiên cứu',
  'Báo chí, tạp chí',
  'Cổng thông tin điện tử',
  'Hình ảnh, video, tư liệu khác',
];

const CONTEST_9_INDEX = [
  { num: '01', label: 'Trang chủ website', anchor: '#qr-primary-grid' },
  { num: '02', label: 'Hành trình lịch sử 60 năm', anchor: '#qr-primary-grid' },
  { num: '03', label: 'Thư viện ảnh và video', anchor: '#qr-primary-grid' },
  { num: '04', label: 'Danh mục tài liệu tham khảo', anchor: '#qr-primary-grid' },
  { num: '05', label: 'Từng tài liệu tham khảo công khai', anchor: '#qr-references-section' },
  { num: '06', label: 'Toàn văn bài dự thi', anchor: '#qr-primary-grid' },
  { num: '07', label: 'Sáng kiến chuyển đổi số', anchor: '#qr-primary-grid' },
  { num: '08', label: 'Trải nghiệm mô phỏng tiếp nhận đơn thư', anchor: '#qr-primary-grid' },
  { num: '09', label: 'Chế độ trình diễn dành cho Ban Giám khảo', anchor: '#qr-primary-grid' },
];

export const ContestConnectPage: React.FC = () => {
  const defaultOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://thanhtra-cand-60nam.vn';

  const [baseUrlInput, setBaseUrlInput] = useState<string>(defaultOrigin);
  const [captionText, setCaptionText] = useState<string>('Quét mã để trải nghiệm');
  const [refSearch, setRefSearch] = useState<string>('');
  const [refGroup, setRefGroup] = useState<'Tất cả' | ReferenceGroup>('Tất cả');
  const [selectedRefId, setSelectedRefId] = useState<string>(REFERENCES_DATA[0]?.id ?? 'ref-01');

  // Preview poster modal
  const [inspectedTarget, setInspectedTarget] = useState<ContestQrTarget | null>(null);
  const modalQrRef = useRef<HTMLDivElement | null>(null);
  const [modalNotice, setModalNotice] = useState<string>('');

  // Track last valid normalized URL so even while typing invalid input, live QRs stay valid
  const [lastValidBaseUrl, setLastValidBaseUrl] = useState<string>(defaultOrigin);

  const urlCheck = useMemo(
    () => normalizePublishedBaseUrl(baseUrlInput, lastValidBaseUrl),
    [baseUrlInput, lastValidBaseUrl]
  );

  useEffect(() => {
    if (urlCheck.valid) {
      setLastValidBaseUrl(urlCheck.normalized);
    }
  }, [urlCheck]);

  const activeBaseUrl = urlCheck.valid ? urlCheck.normalized : lastValidBaseUrl;

  const primaryTargets = useMemo(
    () => buildPrimaryContestQrTargets(activeBaseUrl),
    [activeBaseUrl]
  );

  const allReferenceTargets = useMemo(
    () => buildReferenceQrTargets(activeBaseUrl, REFERENCES_DATA),
    [activeBaseUrl]
  );

  const filteredReferenceTargets = useMemo(() => {
    const q = refSearch.trim().toLowerCase();
    return allReferenceTargets.filter((item) => {
      if (refGroup !== 'Tất cả' && item.referenceMeta?.group !== refGroup) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.subtitle.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allReferenceTargets, refSearch, refGroup]);

  const spotlightReferenceTarget = useMemo(
    () =>
      allReferenceTargets.find((r) => r.id === `qr-ref-${selectedRefId}`) ??
      allReferenceTargets[0],
    [allReferenceTargets, selectedRefId]
  );

  // Escape key closes preview modal
  useEffect(() => {
    if (!inspectedTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedTarget]);

  const handleModalDownloadSvg = () => {
    if (!inspectedTarget) return;
    const svgEl = modalQrRef.current?.querySelector('svg') ?? null;
    const ok = downloadBrandedQrSvg({
      qrSvgElement: svgEl,
      title: inspectedTarget.title,
      subtitle: inspectedTarget.subtitle,
      caption: captionText.trim() || 'Quét mã để trải nghiệm',
      targetUrl: inspectedTarget.fullUrl,
      filenameSlug: inspectedTarget.filenameSlug,
    });
    setModalNotice(ok ? 'Đã tải xuống SVG chất lượng vector.' : 'Không thể xuất SVG.');
  };

  const handleModalDownloadPng = async () => {
    if (!inspectedTarget) return;
    const svgEl = modalQrRef.current?.querySelector('svg') ?? null;
    const ok = await downloadBrandedQrPng({
      qrSvgElement: svgEl,
      title: inspectedTarget.title,
      subtitle: inspectedTarget.subtitle,
      caption: captionText.trim() || 'Quét mã để trải nghiệm',
      targetUrl: inspectedTarget.fullUrl,
      filenameSlug: inspectedTarget.filenameSlug,
    });
    setModalNotice(ok ? 'Đã tải xuống PNG độ phân giải 1200×1560 px.' : 'Không thể xuất PNG.');
  };

  return (
    <div className="bg-[#FAF7EF] dark:bg-stone-950 min-h-screen">
      {/* Editorial Exhibition Header */}
      <section className="relative overflow-hidden bg-[#260404] text-[#FAF7EF] py-12 px-4 sm:px-6 border-b-2 border-[#D4AF37]/60 no-print">
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_75%_35%,rgba(185,28,28,0.45)_0%,rgba(90,5,5,0.88)_55%,rgba(26,3,3,0.98)_100%)]"
          aria-hidden="true"
        />
        <div className="relative z-10 mx-auto max-w-[1260px] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-3.5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F6DE86]">
              Trung tâm mã QR bản in · SẢN PHẨM DỰ THI – MÔ HÌNH MINH HỌA
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl lg:text-[2.65rem] font-bold text-white leading-tight">
              Kết nối bài dự thi
            </h1>
            <p className="text-sm sm:text-base text-amber-100/90 max-w-3xl leading-relaxed">
              Khởi tạo hệ thống mã QR thực tế cho toàn bộ <strong>9 hạng mục</strong> của website bài dự thi để in trực tiếp lên bài dự thi giấy, phụ lục tài liệu tham khảo và phiếu trải nghiệm dành cho Ban Giám khảo.
            </p>
          </div>

          <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#F6DE86]/60 bg-black/30 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#F6DE86] hover:bg-[#D4AF37] hover:text-[#1C1917] transition-colors whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              In bảng mã QR tổng hợp
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1260px] py-10 px-4 sm:px-6 space-y-10">
        {/* Published Base URL Configurator */}
        <section
          aria-label="Cấu hình địa chỉ website sau khi xuất bản"
          className="rounded-2xl border border-[#D4AF37]/50 bg-white dark:bg-stone-900 p-5 sm:p-7 space-y-5 no-print"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#800000] dark:text-amber-300 flex items-center gap-1.5">
                <Globe className="h-4 w-4" />
                Bước 1 · Nhập địa chỉ website sau khi xuất bản
              </p>
              <h2 className="mt-1 font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
                Cấu hình tên miền tạo mã QR đồng bộ toàn bộ chuyên mục
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setBaseUrlInput(defaultOrigin)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Dùng địa chỉ hiện tại
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-8 space-y-2">
              <label
                htmlFor="published-base-url"
                className="block text-xs font-semibold text-stone-700 dark:text-stone-300"
              >
                Địa chỉ website đã xuất bản (ví dụ: https://baiduthi-thanhtra60nam.vn)
              </label>
              <div className="relative">
                <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <input
                  id="published-base-url"
                  type="url"
                  value={baseUrlInput}
                  onChange={(e) => setBaseUrlInput(e.target.value)}
                  placeholder="https://tenmien-cua-ban.vn"
                  className={`w-full rounded-xl border bg-[#FAF7EF] dark:bg-stone-950 pl-10 pr-4 py-2.5 text-sm font-mono text-stone-900 dark:text-white focus:outline-none focus:ring-2 ${
                    urlCheck.valid
                      ? 'border-stone-300 dark:border-stone-700 focus:ring-[#124734]'
                      : 'border-red-500 focus:ring-red-500'
                  }`}
                />
              </div>

              {urlCheck.valid ? (
                <p className="text-xs text-[#124734] dark:text-emerald-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Đang gắn mã QR tới tên miền:</span>
                  <span className="font-mono font-bold break-all" data-testid="active-base-url">
                    {activeBaseUrl}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-[#B91C1C] dark:text-red-400 flex items-center gap-1.5 font-medium" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {urlCheck.error} (Mã QR đang tạm giữ liên kết hợp lệ gần nhất: {lastValidBaseUrl})
                </p>
              )}
            </div>

            <div className="lg:col-span-4 space-y-2">
              <label
                htmlFor="qr-caption-input"
                className="block text-xs font-semibold text-stone-700 dark:text-stone-300"
              >
                Dòng chú thích trên khung QR bản in
              </label>
              <input
                id="qr-caption-input"
                type="text"
                value={captionText}
                onChange={(e) => setCaptionText(e.target.value)}
                placeholder="Quét mã để trải nghiệm"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-[#FAF7EF] dark:bg-stone-950 px-3.5 py-2.5 text-sm text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#800000]"
              />
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Mặc định: &ldquo;Quét mã để trải nghiệm&rdquo;. Tự động cập nhật lên cả ảnh PNG và SVG tải về.
              </p>
            </div>
          </div>

          {/* 9-item Quick Reference Index */}
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-2.5">
              Đầy đủ 9 hạng mục tạo mã QR phục vụ bài dự thi:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {CONTEST_9_INDEX.map((idxItem) => (
                <a
                  key={idxItem.num}
                  href={idxItem.anchor}
                  className="flex items-center gap-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-[#FAF7EF]/70 dark:bg-stone-950 px-3 py-2 text-stone-800 dark:text-stone-200 hover:border-[#800000] transition-colors"
                >
                  <span className="font-mono font-bold text-[#800000] dark:text-[#F6DE86]">
                    {idxItem.num}.
                  </span>
                  <span className="font-medium truncate">{idxItem.label}</span>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Primary 8 Categories Grid (Items 1-4 and 6-9) */}
        <section id="qr-primary-grid" className="scroll-mt-24 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#800000] dark:text-amber-300 flex items-center gap-1.5">
                <QrCode className="h-4 w-4" />
                Hạng mục 01 – 04 &amp; 06 – 09 · Liên kết các chuyên mục trọng tâm
              </p>
              <h2 className="mt-1 font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white">
                Mã QR trang chủ, triển lãm, toàn văn và trình diễn sáng kiến
              </h2>
            </div>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              Mã QR thực chuẩn ISO · Tải PNG 1200×1560 px hoặc SVG vector
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {primaryTargets.map((item) => (
              <ContestQrCard
                key={item.id}
                item={item}
                captionText={captionText.trim() || 'Quét mã để trải nghiệm'}
                onInspectPoster={(target) => {
                  setModalNotice('');
                  setInspectedTarget(target);
                }}
              />
            ))}
          </div>
        </section>

        {/* Section 5: Individual Public Reference Documents QR Studio */}
        <section id="qr-references-section" className="scroll-mt-24 space-y-6 pt-4">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#124734] dark:text-emerald-400 flex items-center gap-1.5">
                <BookOpen className="h-4 w-4" />
                Hạng mục 05 · Từng tài liệu tham khảo công khai ({REFERENCES_DATA.length} tài liệu)
              </p>
              <h2 className="mt-1 font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white">
                Sinh mã QR riêng cho từng tài liệu tham khảo công khai
              </h2>
              <p className="mt-1.5 max-w-3xl text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                Quét mã sẽ mở thẳng trang Danh mục tài liệu và hiển thị chi tiết đúng văn bản được trích dẫn trong bài dự thi bản in.
              </p>
            </div>
          </div>

          {/* Quick Interactive Single-Document Selector Spotlight */}
          <div className="rounded-2xl border border-[#800000]/25 dark:border-amber-700/40 bg-white dark:bg-stone-900 p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center no-print">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#800000] dark:text-amber-300">
                <Sparkles className="h-4 w-4" />
                Chọn nhanh một tài liệu để tạo khung QR in ngay
              </div>

              <div>
                <label
                  htmlFor="select-reference-qr"
                  className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                >
                  Chọn tài liệu tham khảo công khai ([01] – [{String(REFERENCES_DATA.length).padStart(2, '0')}])
                </label>
                <select
                  id="select-reference-qr"
                  value={selectedRefId}
                  onChange={(e) => setSelectedRefId(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-[#FAF7EF] dark:bg-stone-950 px-3.5 py-2.5 text-sm text-stone-900 dark:text-white"
                >
                  {REFERENCES_DATA.map((ref) => (
                    <option key={ref.id} value={ref.id}>
                      {ref.citationTag} {ref.code} – {ref.title}
                    </option>
                  ))}
                </select>
              </div>

              {spotlightReferenceTarget && (
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-4 space-y-1.5 text-xs">
                  <p className="font-bold text-stone-900 dark:text-white">
                    {spotlightReferenceTarget.title}
                  </p>
                  <p className="text-stone-600 dark:text-stone-400">
                    {spotlightReferenceTarget.description}
                  </p>
                  <p className="font-mono text-[#124734] dark:text-emerald-400 break-all">
                    Liên kết đích: {spotlightReferenceTarget.fullUrl}
                  </p>
                </div>
              )}
            </div>

            {spotlightReferenceTarget && (
              <div className="lg:col-span-5">
                <ContestQrCard
                  item={spotlightReferenceTarget}
                  captionText={captionText.trim() || 'Quét mã để trải nghiệm'}
                  flat={true}
                  onInspectPoster={(target) => {
                    setModalNotice('');
                    setInspectedTarget(target);
                  }}
                />
              </div>
            )}
          </div>

          {/* Search & Group Filter for all 15 Public Reference QR Cards */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 no-print">
              <div className="md:col-span-7 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <input
                  type="text"
                  value={refSearch}
                  onChange={(e) => setRefSearch(e.target.value)}
                  placeholder="Tìm tài liệu cần lấy mã QR (VD: 295/QĐ-BCA, Luật Khiếu nại, Đề án 06)..."
                  aria-label="Tìm tài liệu tham khảo để lấy mã QR"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-5">
                <select
                  value={refGroup}
                  onChange={(e) => setRefGroup(e.target.value as typeof refGroup)}
                  aria-label="Lọc nhóm tài liệu tham khảo"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 py-2 text-sm"
                >
                  {REF_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      Nhóm: {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredReferenceTargets.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center text-sm text-stone-500">
                Không tìm thấy tài liệu nào khớp với từ khóa hoặc nhóm lọc hiện tại.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredReferenceTargets.map((refItem) => (
                  <ContestQrCard
                    key={refItem.id}
                    item={refItem}
                    captionText={captionText.trim() || 'Quét mã để trải nghiệm'}
                    onInspectPoster={(target) => {
                      setModalNotice('');
                      setInspectedTarget(target);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Large Print-Ready Poster Preview Modal */}
      {inspectedTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm no-print"
          role="dialog"
          aria-modal="true"
          aria-label={`Xem khung QR bản in: ${inspectedTarget.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectedTarget(null);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#D4AF37]/60 bg-white dark:bg-stone-900 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#800000] dark:text-amber-300">
                  Xem trước khung QR bản in · Hạng mục {String(inspectedTarget.orderNumber).padStart(2, '0')}
                </p>
                <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-white">
                  {inspectedTarget.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedTarget(null)}
                aria-label="Đóng khung xem trước QR"
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Large Framed Maroon & Gold Poster Preview */}
            <div className="relative overflow-hidden rounded-xl border-2 border-[#D4AF37] bg-[radial-gradient(circle_at_top,_#9A1414_0%,_#800000_55%,_#540000_100%)] p-6 text-center text-[#FAF7EF]">
              <div
                className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#F6DE86]/45"
                aria-hidden="true"
              />
              <div className="relative z-10 flex flex-col items-center">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F6DE86]">
                  THANH TRA CÔNG AN NHÂN DÂN · 60 NĂM (1967 – 2027)
                </p>
                <h4 className="mt-2 font-editorial text-xl font-bold text-white leading-snug">
                  {inspectedTarget.title}
                </h4>
                <p className="mt-1 text-xs text-amber-100/90">{inspectedTarget.subtitle}</p>

                <div
                  ref={modalQrRef}
                  className="mt-4 inline-flex items-center justify-center rounded-xl border-2 border-[#D4AF37] bg-white p-4 shadow-lg"
                >
                  <QRCodeSVG
                    value={inspectedTarget.fullUrl}
                    size={220}
                    level="Q"
                    bgColor="#FFFFFF"
                    fgColor="#111827"
                    includeMargin={false}
                  />
                </div>

                <div className="mt-4 w-full border-t border-[#D4AF37]/45 pt-3">
                  <p className="font-editorial text-lg font-bold text-[#F6DE86]">
                    {captionText.trim() || 'Quét mã để trải nghiệm'}
                  </p>
                  <p className="mt-1 text-[11px] font-mono text-amber-100/85 break-all">
                    {inspectedTarget.fullUrl}
                  </p>
                  <p className="mt-1 text-[10px] tracking-[0.16em] text-[#F6DE86]/80">
                    SẢN PHẨM DỰ THI – MÔ HÌNH MINH HỌA
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleModalDownloadPng}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#800000] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#660000]"
              >
                <Download className="h-4 w-4" />
                Tải PNG chất lượng cao
              </button>
              <button
                type="button"
                onClick={handleModalDownloadSvg}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37] bg-[#FAF7EF] dark:bg-stone-950 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#800000] dark:text-[#F6DE86] hover:bg-amber-50 dark:hover:bg-stone-800"
              >
                <Download className="h-4 w-4" />
                Tải SVG vector
              </button>
            </div>

            {modalNotice && (
              <p className="text-center text-xs font-medium text-[#124734] dark:text-emerald-400">
                {modalNotice}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
