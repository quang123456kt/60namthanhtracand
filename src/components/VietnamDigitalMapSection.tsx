import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileSearch,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Send,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  OFFICIAL_ASSETS,
  VIETNAM_MAP_SOURCE_ATTRIBUTION,
} from '../config/officialAssets';
import {
  VIETNAM_PROVINCES_34,
  buildPetitionRouteForProvince,
  clampMapZoom,
  filterProvinces,
  type ProvinceEntry,
} from '../utils/vietnamProvinces';

export const VietnamDigitalMapSection: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvince, setSelectedProvince] = useState<ProvinceEntry | null>(null);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  const filteredProvinces = useMemo(
    () => filterProvinces(searchQuery, VIETNAM_PROVINCES_34),
    [searchQuery]
  );

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const handleZoomIn = () => setZoom((z) => clampMapZoom(z + 0.25));
  const handleZoomOut = () => setZoom((z) => clampMapZoom(z - 0.25));
  const handleResetZoom = () => setZoom(1);

  const handleToggleFullscreen = async () => {
    const el = mapContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback gracefully when fullscreen API is restricted inside iframe
      setIsFullscreen((prev) => !prev);
    }
  };

  const mapAsset = OFFICIAL_ASSETS.vietnamMap34;

  return (
    <section
      id="ban-do-so-viet-nam"
      aria-labelledby="vietnam-digital-map-heading"
      className="scroll-mt-[185px] bg-gradient-to-b from-[#F4F8F5] via-white to-[#FAF7EF] dark:from-stone-950 dark:via-stone-900/90 dark:to-stone-950 border-t border-[#D4AF37]/35 py-16 sm:py-20 px-4 sm:px-6 overflow-x-clip"
    >
      <div className="mx-auto max-w-[1280px] space-y-8">
        {/* Section Heading */}
        <div className="text-center max-w-3xl mx-auto space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#006837] dark:text-emerald-400">
            <span className="h-px w-8 bg-[#D4AF37]" aria-hidden="true" />
            <span>Kết nối địa phương toàn quốc</span>
            <span className="h-px w-8 bg-[#D4AF37]" aria-hidden="true" />
          </div>
          <h2
            id="vietnam-digital-map-heading"
            className="font-editorial text-2xl sm:text-4xl font-bold text-[#8B0000] dark:text-amber-300 tracking-tight"
          >
            BẢN ĐỒ SỐ VIỆT NAM
          </h2>
          <p className="text-sm sm:text-base text-stone-700 dark:text-stone-300 leading-relaxed">
            34 tỉnh, thành phố – Kết nối người dân với hệ thống Thanh tra số
          </p>
        </div>

        {/* Two-Column Desktop Layout (55% Map / 45% Lookup) */}
        <div className="grid grid-cols-1 lg:grid-cols-[55%_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
          {/* LEFT COLUMN: Vietnam Map Viewer */}
          <div
            ref={mapContainerRef}
            className={`rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-stone-900 shadow-sm overflow-hidden flex flex-col ${
              isFullscreen ? 'fixed inset-3 z-50 shadow-2xl' : ''
            }`}
          >
            {/* Map Controls Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#8B0000] dark:text-amber-300 flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#006837] dark:text-emerald-400 shrink-0" />
                Bản đồ hành chính 34 tỉnh, thành phố
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  disabled={zoom <= 1}
                  aria-label="Thu nhỏ bản đồ"
                  title="Thu nhỏ bản đồ"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[3.25rem] text-center font-mono text-xs font-semibold text-stone-700 dark:text-stone-300 tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  disabled={zoom >= 3}
                  aria-label="Phóng to bản đồ"
                  title="Phóng to bản đồ"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  disabled={zoom === 1}
                  aria-label="Đặt lại tỷ lệ bản đồ"
                  title="Đặt lại tỷ lệ 100%"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleFullscreen()}
                  aria-label={isFullscreen ? 'Thu gọn màn hình bản đồ' : 'Xem bản đồ toàn màn hình'}
                  title={isFullscreen ? 'Thu gọn' : 'Toàn màn hình'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#006837]/40 bg-[#006837]/10 text-[#006837] dark:text-emerald-300 hover:bg-[#006837]/20"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Map Viewport (keeps full territory including Hoàng Sa & Trường Sa uncropped) */}
            <div
              data-testid="vietnam-map-viewport"
              className={`relative overflow-auto touch-pan-x touch-pan-y bg-[#EFF4F7] dark:bg-stone-950/80 ${
                isFullscreen ? 'flex-1 min-h-0' : 'min-h-[360px] sm:min-h-[520px]'
              } flex ${zoom > 1 ? 'items-start justify-start' : 'items-center justify-center'} p-2.5 sm:p-4`}
            >
              {mapAsset.src ? (
                <div
                  className="transition-all duration-150 ease-out"
                  style={{
                    width: `${zoom * 100}%`,
                    minWidth: zoom > 1 ? `${zoom * 100}%` : undefined,
                  }}
                >
                  <img
                    src={mapAsset.src}
                    alt={mapAsset.alt}
                    loading="lazy"
                    decoding="async"
                    className={`block mx-auto h-auto object-contain select-none rounded-lg ${
                      zoom === 1 && !isFullscreen ? 'w-full max-h-[760px]' : 'w-full'
                    }`}
                  />
                </div>
              ) : (
                <div className="max-w-lg text-center space-y-3 p-6 sm:p-8 rounded-xl border border-dashed border-[#8B0000]/35 bg-[#FAF7EF] dark:bg-stone-900">
                  <Upload className="h-8 w-8 text-[#8B0000] dark:text-amber-300 mx-auto" />
                  <h3 className="font-editorial text-base sm:text-lg font-bold text-[#8B0000] dark:text-amber-300">
                    Chưa có tệp ảnh bản đồ gốc trong dự án
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                    Hệ thống không tự vẽ lại địa giới hành chính và không chèn ảnh thay thế. Vui lòng tải tệp gốc{' '}
                    <code className="rounded bg-stone-200/70 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[11px] break-all">
                      {mapAsset.expectedSourceFilename}
                    </code>{' '}
                    vào đường dẫn{' '}
                    <code className="rounded bg-stone-200/70 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[11px]">
                      {mapAsset.uploadTargetPath}
                    </code>{' '}
                    để cắt giữ nguyên phần bản đồ 34 tỉnh, thành phố kèm quần đảo Hoàng Sa, Trường Sa.
                  </p>
                </div>
              )}
            </div>

            {/* Source Attribution Caption */}
            <div className="border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
              <span>{VIETNAM_MAP_SOURCE_ATTRIBUTION}</span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400">
                Giữ nguyên quần đảo Hoàng Sa, Trường Sa và toàn bộ vùng biển, đảo thể hiện trong bản đồ gốc.
              </span>
            </div>
          </div>

          {/* RIGHT COLUMN: 34-Province Search & Lookup */}
          <div className="rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-stone-900 shadow-sm p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <h3 className="font-editorial text-xl font-bold text-[#8B0000] dark:text-amber-300">
                Tra cứu tỉnh, thành phố
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Hỗ trợ tìm kiếm có dấu, không dấu hoặc theo số thứ tự từ 01 đến 34.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400"
                aria-hidden="true"
              />
              <label htmlFor="province-search-input" className="sr-only">
                Tìm kiếm tỉnh, thành phố (có dấu hoặc không dấu)
              </label>
              <input
                id="province-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="VD: Hà Nội, da nang, 29, Hồ Chí Minh..."
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-10 pr-10 py-2.5 text-sm text-stone-900 dark:text-stone-100 focus:border-[#006837] focus:outline-none focus:ring-2 focus:ring-[#006837]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm địa phương"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-stone-500 hover:bg-stone-200 dark:hover:bg-stone-800"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Count & Clear Selection Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
              <span>
                Hiển thị <strong className="font-mono text-stone-900 dark:text-white">{filteredProvinces.length}</strong> / 34 tỉnh, thành phố
              </span>
              {selectedProvince && (
                <button
                  type="button"
                  onClick={() => setSelectedProvince(null)}
                  className="inline-flex items-center gap-1 font-semibold text-[#8B0000] dark:text-amber-300 hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  Xóa lựa chọn
                </button>
              )}
            </div>

            {/* 34-Province Scrollable Grid List */}
            <div
              role="listbox"
              aria-label="Danh sách 34 tỉnh, thành phố"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[320px] lg:max-h-[455px] overflow-y-auto pr-1"
            >
              {filteredProvinces.length === 0 ? (
                <div className="sm:col-span-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-6 text-center text-xs sm:text-sm text-stone-500">
                  Không tìm thấy địa phương phù hợp với &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                filteredProvinces.map((province) => {
                  const isSelected = selectedProvince?.code === province.code;
                  return (
                    <button
                      key={province.code}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => setSelectedProvince(province)}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs sm:text-sm transition-colors ${
                        isSelected
                          ? 'border-[#8B0000] bg-[#8B0000] text-white font-semibold shadow-sm'
                          : 'border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/60 text-stone-800 dark:text-stone-200 hover:border-[#006837]/60 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40'
                      }`}
                    >
                      <span
                        className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                          isSelected ? 'text-[#FFE9A0]' : 'text-[#006837] dark:text-emerald-400'
                        }`}
                      >
                        {province.code}
                      </span>
                      <span className="truncate">{province.name}</span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Province Detail & Actions Panel */}
            <div className="rounded-xl border border-[#006837]/25 bg-[#F4F8F5] dark:bg-emerald-950/25 p-4 space-y-3">
              {selectedProvince ? (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#006837] dark:text-emerald-400">
                        Địa phương đang chọn · STT {selectedProvince.code}
                      </p>
                      <p className="mt-0.5 font-editorial text-lg font-bold text-stone-900 dark:text-white">
                        {selectedProvince.name}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    Lưu ý: Việc chọn địa phương hỗ trợ điền sẵn thông tin nơi xảy ra sự việc trong biểu mẫu; hệ thống không tự động xác định cơ quan có thẩm quyền tiếp nhận và không hiển thị thông tin liên hệ địa phương chưa được xác thực.
                  </p>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <Link
                      to={buildPetitionRouteForProvince(selectedProvince.name)}
                      className="inline-flex flex-1 min-w-[170px] items-center justify-center gap-2 rounded-xl bg-[#8B0000] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#6e0000] transition-colors"
                    >
                      <Send className="h-4 w-4 text-[#FFE9A0] shrink-0" />
                      Gửi phản ánh, kiến nghị
                    </Link>
                    <Link
                      to="/tra-cuu"
                      className="inline-flex flex-1 min-w-[140px] items-center justify-center gap-2 rounded-xl border border-[#006837] bg-white dark:bg-stone-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#006837] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                    >
                      <FileSearch className="h-4 w-4 shrink-0" />
                      Tra cứu hồ sơ
                    </Link>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                    Chọn một tỉnh hoặc thành phố trong danh sách 34 địa phương phía trên để điền sẵn khi gửi phản ánh, kiến nghị hoặc tra cứu hồ sơ trực tuyến.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <Link
                      to="/tiep-nhan"
                      className="inline-flex flex-1 min-w-[170px] items-center justify-center gap-2 rounded-xl bg-[#8B0000] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#6e0000] transition-colors"
                    >
                      <Send className="h-4 w-4 text-[#FFE9A0] shrink-0" />
                      Gửi phản ánh, kiến nghị
                    </Link>
                    <Link
                      to="/tra-cuu"
                      className="inline-flex flex-1 min-w-[140px] items-center justify-center gap-2 rounded-xl border border-[#006837] bg-white dark:bg-stone-900 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#006837] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                    >
                      <FileSearch className="h-4 w-4 shrink-0" />
                      Tra cứu hồ sơ
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
