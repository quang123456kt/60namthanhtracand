import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  FileText,
  Image as ImageIcon,
  Info,
  Layers,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { HISTORICAL_PERIODS } from '../data/history';
import { ACHIEVEMENTS_DATA } from '../data/achievements';
import { REFERENCES_DATA } from '../data/references';
import { MUSEUM_ROOMS, resolveRoomIdFromPeriod } from '../data/museumRooms';
import { MuseumArtifact, MuseumGalleryRoom, ReferenceItem } from '../types';
import {
  ArchivalSampleFrame,
  CitationLink,
  DongSonBackdropDrum,
} from '../components/VietnamHeritageMotifs';
import { MuseumFloorplanMap } from '../components/MuseumFloorplanMap';
import { MuseumAudioPlayer } from '../components/MuseumAudioPlayer';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import { ManagedDocumentaryImage } from '../components/ManagedDocumentaryImage';
import { useApp } from '../context/AppContext';

export const TimelinePage: React.FC = () => {
  const { getResolvedImage } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const periodParam = searchParams.get('period');
  const roomParam = searchParams.get('phong') as MuseumGalleryRoom['id'] | null;

  const [viewMode, setViewMode] = useState<'museum' | 'timeline'>('museum');
  const [activeRoomId, setActiveRoomId] = useState<MuseumGalleryRoom['id']>(() => {
    if (roomParam && MUSEUM_ROOMS.some((r) => r.id === roomParam)) return roomParam;
    if (periodParam) return resolveRoomIdFromPeriod(periodParam);
    return 'phong-1';
  });

  const [expandedPeriodId, setExpandedPeriodId] = useState<string>(
    periodParam || MUSEUM_ROOMS[0].timelinePeriodIds[0] || HISTORICAL_PERIODS[1].id
  );
  const [selectedArtifact, setSelectedArtifact] = useState<MuseumArtifact | null>(null);
  const [pdfModalRef, setPdfModalRef] = useState<ReferenceItem | null>(null);

  useEffect(() => {
    if (roomParam && MUSEUM_ROOMS.some((r) => r.id === roomParam)) {
      setActiveRoomId(roomParam);
      const room = MUSEUM_ROOMS.find((r) => r.id === roomParam);
      if (room?.timelinePeriodIds[0]) {
        setExpandedPeriodId(room.timelinePeriodIds[0]);
      }
      return;
    }
    if (periodParam && HISTORICAL_PERIODS.some((p) => p.id === periodParam)) {
      const targetRoomId = resolveRoomIdFromPeriod(periodParam);
      setActiveRoomId(targetRoomId);
      setExpandedPeriodId(periodParam);
    }
  }, [roomParam, periodParam]);

  useEffect(() => {
    if (!selectedArtifact) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedArtifact(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedArtifact]);

  const activeRoom = useMemo(
    () => MUSEUM_ROOMS.find((r) => r.id === activeRoomId) ?? MUSEUM_ROOMS[0],
    [activeRoomId]
  );

  const roomPeriods = useMemo(
    () => HISTORICAL_PERIODS.filter((p) => activeRoom.timelinePeriodIds.includes(p.id)),
    [activeRoom]
  );

  const roomAchievements = useMemo(
    () =>
      activeRoom.achievementIds
        ? ACHIEVEMENTS_DATA.filter((a) => activeRoom.achievementIds?.includes(a.id))
        : [],
    [activeRoom]
  );

  const roomReferences = useMemo(
    () => REFERENCES_DATA.filter((r) => activeRoom.referenceIds.includes(r.id)),
    [activeRoom]
  );

  const handleSelectRoom = (nextId: MuseumGalleryRoom['id']) => {
    setActiveRoomId(nextId);
    const nextRoom = MUSEUM_ROOMS.find((r) => r.id === nextId);
    if (nextRoom?.timelinePeriodIds[0]) {
      setExpandedPeriodId(nextRoom.timelinePeriodIds[0]);
    }
    setSearchParams({ phong: nextId }, { replace: true });
    document.getElementById('active-museum-room')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  return (
    <div className="py-10 sm:py-14 px-4 sm:px-6">
      <div className="mx-auto max-w-[1220px] space-y-8">
        {/* Museum Header & Mode Switch */}
        <header className="border-b border-stone-200 dark:border-stone-800 pb-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B91C1C] dark:text-amber-400">
                Bảo tàng truyền thống số tương tác · 60 Năm (1967 – 2027)
              </p>
              <h1 className="mt-2 font-editorial text-3xl sm:text-4xl font-bold text-stone-900 dark:text-white">
                Dấu ấn 60 năm lực lượng Thanh tra Công an nhân dân
              </h1>
            </div>

            {/* Segmented Mode Switch: 6-Room Museum vs Full 8-Period Timeline */}
            <div
              className="flex flex-wrap sm:inline-flex w-full sm:w-auto rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 p-1 gap-1"
              role="tablist"
              aria-label="Chế độ xem chuyên mục Dấu ấn 60 năm"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'museum'}
                onClick={() => setViewMode('museum')}
                className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'museum'
                    ? 'bg-[#800000] text-white'
                    : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Compass className="h-3.5 w-3.5 shrink-0" />
                Tham quan 6 phòng trưng bày
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'timeline'}
                onClick={() => setViewMode('timeline')}
                className={`inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  viewMode === 'timeline'
                    ? 'bg-[#800000] text-white'
                    : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                Toàn bộ dòng thời gian (8 giai đoạn)
              </button>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-300/60 dark:border-amber-700/40 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs sm:text-sm text-stone-700 dark:text-stone-300">
            <Info className="h-5 w-5 shrink-0 text-[#B91C1C] dark:text-amber-400 mt-0.5" />
            <p>
              <strong>Lưu ý biên tập:</strong> Không gian 6 phòng trưng bày và bố cục 8 giai đoạn là cấu trúc trình bày bài dự thi khoa học, mạch lạc, không mặc định là cách phân kỳ lịch sử chính thức. Chế độ thuyết minh giọng đọc tiếng Việt chỉ sử dụng các mốc lịch sử và văn bản đã kiểm chứng; các mục chưa có tư liệu gốc được đánh dấu rõ &ldquo;Chờ tác giả bổ sung tư liệu&rdquo;.
            </p>
          </div>
        </header>

        {viewMode === 'museum' ? (
          <div className="space-y-8">
            {/* Interactive Museum Tour Map */}
            <MuseumFloorplanMap
              rooms={MUSEUM_ROOMS}
              activeRoomId={activeRoom.id}
              onSelectRoom={handleSelectRoom}
            />

            {/* Active Gallery Room Exhibition Showcase */}
            <div id="active-museum-room" className="scroll-mt-24 space-y-6">
              {/* Voice Narration Audio Guide Bar */}
              <MuseumAudioPlayer room={activeRoom} />

              {/* 1. Dedicated Visual Atmosphere Banner + Introduction */}
              <motion.section
                key={activeRoom.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900"
              >
                <div
                  className={`relative min-h-[280px] sm:min-h-[340px] flex items-end overflow-hidden ${
                    activeRoom.themeColor === 'emerald'
                      ? 'bg-[#0A2F22]'
                      : activeRoom.themeColor === 'gold'
                      ? 'bg-[#3D2306]'
                      : activeRoom.themeColor === 'stone'
                      ? 'bg-[#292524]'
                      : 'bg-[#2B0404]'
                  }`}
                >
                  <img
                    src={
                      (activeRoom.heroImageAssetId &&
                        getResolvedImage(activeRoom.heroImageAssetId)?.src) ||
                      activeRoom.heroImageUrl
                    }
                    alt={activeRoom.heroImageAlt}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover opacity-55"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/25" />

                  {/* Faint Dong Son drum crest inside gallery room banner */}
                  <div
                    className="pointer-events-none absolute -top-24 -right-24 opacity-25"
                    aria-hidden="true"
                  >
                    <DongSonBackdropDrum className="dongson-slow-spin w-80 h-80" />
                  </div>

                  <div className="relative z-10 w-full p-6 sm:p-10 text-white space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#F6DE86]">
                      <span>PHÒNG TRƯNG BÀY {activeRoom.roomNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeRoom.periodSpan}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeRoom.mapPosition.wingName}</span>
                    </div>
                    <h2 className="font-editorial text-2xl sm:text-4xl font-bold leading-tight">
                      {activeRoom.title}
                    </h2>
                    <p className="max-w-3xl text-sm sm:text-base text-stone-200 leading-relaxed">
                      {activeRoom.subtitle}
                    </p>
                  </div>
                </div>

                {/* 2. Curatorial Introduction */}
                <div className="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-8 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
                      Lời giới thiệu phòng trưng bày
                    </p>
                    <p className="text-sm sm:text-base leading-[1.8] text-stone-700 dark:text-stone-300 first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-editorial first-letter:text-4xl first-letter:font-bold first-letter:text-[#800000] dark:first-letter:text-amber-300">
                      {activeRoom.introduction}
                    </p>
                  </div>
                  <div className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-5 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#800000] dark:text-amber-300">
                      Điểm nhấn trưng bày
                    </p>
                    <p className="text-sm font-medium text-stone-800 dark:text-stone-200 leading-relaxed">
                      {activeRoom.curatorialFocus}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 border-t border-stone-200 dark:border-stone-800 pt-2.5">
                      {activeRoom.heroImageCaption}
                    </p>
                  </div>
                </div>
              </motion.section>

              {/* 3. Digital Artifacts Showcase (Hiện vật số) */}
              <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-8">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4 mb-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
                      Hiện vật số hóa trong phòng
                    </p>
                    <h3 className="mt-1 font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
                      Tủ trưng bày hiện vật &amp; văn kiện ({activeRoom.artifacts.length})
                    </h3>
                  </div>
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    Bấm vào từng hiện vật để xem hồ sơ chi tiết
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {activeRoom.artifacts.map((art) => (
                    <div
                      key={art.id}
                      className="flex flex-col justify-between rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-5 hover:border-[#D4AF37] transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                          <span className="font-mono font-bold text-[#800000] dark:text-amber-300">
                            {art.accessionCode}
                          </span>
                          <span className="font-mono">{art.era}</span>
                        </div>
                        <p className="mt-2 text-xs font-medium text-stone-500 dark:text-stone-400">
                          {art.artifactType} · {art.verificationStatus}
                        </p>
                        <h4 className="mt-1.5 font-editorial text-base font-bold text-stone-900 dark:text-white leading-snug">
                          {art.title}
                        </h4>
                        <p className="mt-2 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                          {art.summary}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
                        {art.referenceId && art.referenceTag ? (
                          <CitationLink refId={art.referenceId} tag={art.referenceTag} />
                        ) : (
                          <span className="text-xs text-stone-400">Tư liệu phòng</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedArtifact(art)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#800000] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#660000] transition-colors whitespace-nowrap"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Chiêm ngưỡng hiện vật
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* 4. Archival Photos (Ảnh tư liệu) & 5. References (Tài liệu tham khảo) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Ảnh tư liệu */}
                <section className="lg:col-span-6 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4">
                  <div className="flex items-center gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                    <ImageIcon className="h-4 w-4 text-[#B91C1C]" />
                    <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-white">
                      Ảnh tư liệu phòng trưng bày
                    </h3>
                  </div>

                  <div className="space-y-4">
                    {activeRoom.archivalPhotos.map((photo) =>
                      photo.imageAssetId ? (
                        <ManagedDocumentaryImage
                          key={photo.id}
                          assetId={photo.imageAssetId}
                          imageHeightClass={
                            photo.imageAssetId === 'img-archival-2010-2020' ||
                            photo.imageAssetId === 'img-archival-digital-2026'
                              ? 'h-64'
                              : 'h-48'
                          }
                          imageFit={
                            photo.imageAssetId === 'img-archival-2010-2020' ||
                            photo.imageAssetId === 'img-archival-digital-2026'
                              ? 'contain'
                              : 'cover'
                          }
                          imageBgClass={
                            photo.imageAssetId === 'img-archival-2010-2020'
                              ? 'bg-[#ECE5DE]'
                              : photo.imageAssetId === 'img-archival-digital-2026'
                              ? 'bg-[#033A31]'
                              : ''
                          }
                        />
                      ) : !photo.isSampleFrame && photo.imageUrl ? (
                        <figure
                          key={photo.id}
                          className="overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950"
                        >
                          <img
                            src={photo.imageUrl}
                            alt={photo.title}
                            referrerPolicy="no-referrer"
                            className="h-48 w-full object-cover"
                          />
                          <figcaption className="p-3.5 space-y-1">
                            <p className="text-sm font-semibold text-stone-900 dark:text-white">
                              {photo.title}
                            </p>
                            <p className="text-xs text-stone-600 dark:text-stone-400">
                              {photo.caption}
                            </p>
                            <p className="text-[11px] font-medium text-[#800000] dark:text-amber-300">
                              Nguồn: {photo.sourceLabel}
                            </p>
                          </figcaption>
                        </figure>
                      ) : (
                        <ArchivalSampleFrame
                          key={photo.id}
                          label={photo.title}
                          caption={`${photo.caption} (${photo.sourceLabel})`}
                        />
                      )
                    )}
                  </div>
                </section>

                {/* Tài liệu tham khảo */}
                <section className="lg:col-span-6 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-[#B91C1C]" />
                      <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-white">
                        Tài liệu tham khảo của phòng ({roomReferences.length})
                      </h3>
                    </div>
                    <Link
                      to="/tai-lieu"
                      className="text-xs font-semibold text-[#800000] dark:text-amber-300 hover:underline whitespace-nowrap"
                    >
                      Kho tài liệu
                    </Link>
                  </div>

                  <div className="divide-y divide-stone-200 dark:divide-stone-800">
                    {roomReferences.map((ref) => (
                      <div key={ref.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#800000] dark:text-amber-300">
                              {ref.citationTag}
                            </span>
                            <span>{ref.documentNumber}</span>
                            <span aria-hidden="true">·</span>
                            <span>{ref.issuedDate}</span>
                          </div>
                          <span className="text-[11px] font-medium text-[#124734] dark:text-emerald-400">
                            {ref.verificationStatus}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-stone-900 dark:text-white leading-snug">
                          {ref.title}
                        </h4>
                        <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                          {ref.summary}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <Link
                            to={`/tai-lieu?ref=${ref.id}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#800000] dark:text-amber-300 hover:underline"
                          >
                            Xem hồ sơ trích dẫn
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                          {ref.publicPdfAvailable && ref.publicPdfPages && (
                            <button
                              type="button"
                              onClick={() => setPdfModalRef(ref)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#124734] dark:text-emerald-400 hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Đọc văn bản PDF
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* 6. Room Timeline / Golden History Details */}
              <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
                      Dòng thời gian &amp; Tư liệu chi tiết
                    </p>
                    <h3 className="mt-1 font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
                      {activeRoom.id === 'phong-5'
                        ? 'Những trang sử vàng & Bài học kinh nghiệm 60 năm'
                        : `Dấu mốc lịch sử thuộc ${activeRoom.title}`}
                    </h3>
                  </div>

                  {activeRoom.id === 'phong-6' && (
                    <Link
                      to="/sang-kien"
                      className="inline-flex items-center gap-2 rounded-lg bg-[#124734] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0e3829] transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#F6DE86]" />
                      Trải nghiệm mô hình Thanh tra số
                    </Link>
                  )}
                </div>

                {/* Historical Period Detail Blocks for Rooms 1,2,3,4,6 */}
                {roomPeriods.length > 0 && (
                  <div className="space-y-4">
                    {roomPeriods.map((p) => {
                      const isExpanded = expandedPeriodId === p.id;
                      const linkedRefs = REFERENCES_DATA.filter((r) => p.referenceIds.includes(r.id));
                      return (
                        <article
                          key={p.id}
                          id={`period-${p.id}`}
                          className="scroll-mt-28 rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-5 sm:p-6"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#B91C1C] dark:text-amber-400">
                              <Calendar className="h-3.5 w-3.5" />
                              Giai đoạn {p.orderNumber} · {p.periodLabel}
                            </span>
                            {p.isFutureOrientation && (
                              <span className="font-medium text-[#124734] dark:text-emerald-400">
                                Định hướng nghiên cứu của tác giả
                              </span>
                            )}
                          </div>

                          <h4 className="mt-2 font-editorial text-lg sm:text-xl font-bold text-stone-900 dark:text-white">
                            {p.title}
                          </h4>
                          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                            {p.milestoneHighlight}
                          </p>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
                              <span>Nguồn kiểm chứng:</span>
                              {linkedRefs.map((ref) => (
                                <CitationLink key={ref.id} refId={ref.id} tag={ref.citationTag} />
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => setExpandedPeriodId(isExpanded ? '' : p.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#800000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660000] transition-colors whitespace-nowrap"
                            >
                              {isExpanded ? 'Thu gọn chi tiết' : 'Xem chi tiết giai đoạn'}
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="mt-5 pt-5 border-t border-stone-200 dark:border-stone-800 space-y-4 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                              <div>
                                <h5 className="font-semibold text-stone-900 dark:text-white">
                                  Bối cảnh lịch sử
                                </h5>
                                <p className="mt-1">{p.context}</p>
                              </div>
                              <div>
                                <h5 className="font-semibold text-stone-900 dark:text-white">
                                  Tổ chức bộ máy
                                </h5>
                                <p className="mt-1">{p.organization}</p>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                  <h5 className="font-semibold text-stone-900 dark:text-white">
                                    Nhiệm vụ trọng tâm
                                  </h5>
                                  <ul className="mt-1.5 list-disc pl-5 space-y-1">
                                    {p.keyTasks.map((t, i) => (
                                      <li key={i}>{t}</li>
                                    ))}
                                  </ul>
                                </div>
                                <div>
                                  <h5 className="font-semibold text-stone-900 dark:text-white">
                                    Kết quả tiêu biểu
                                  </h5>
                                  <ul className="mt-1.5 list-disc pl-5 space-y-1">
                                    {p.notableResults.map((r, i) => (
                                      <li key={i}>{r}</li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-white dark:bg-stone-900 p-4 border border-stone-200 dark:border-stone-800">
                                <div>
                                  <h5 className="text-xs font-semibold uppercase tracking-wider text-[#800000] dark:text-amber-300">
                                    Ý nghĩa lịch sử
                                  </h5>
                                  <p className="mt-1 text-sm">{p.historicalSignificance}</p>
                                </div>
                                <div>
                                  <h5 className="text-xs font-semibold uppercase tracking-wider text-[#124734] dark:text-emerald-400">
                                    Bài học kinh nghiệm
                                  </h5>
                                  <p className="mt-1 text-sm">{p.lessonsLearned}</p>
                                </div>
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* Golden History Hall Highlights for Room 5 */}
                {roomAchievements.length > 0 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {roomAchievements.map((item) => (
                        <article
                          key={item.id}
                          className={`rounded-xl border p-5 space-y-2 ${
                            item.isPendingAuthorData
                              ? 'border-dashed border-amber-400/70 dark:border-amber-700/50 bg-amber-50/40 dark:bg-amber-950/20'
                              : 'border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                            <span className="font-semibold text-[#800000] dark:text-amber-300">
                              {item.category}
                            </span>
                            <span className="font-mono">{item.period}</span>
                          </div>
                          <h4 className="font-editorial text-base font-bold text-stone-900 dark:text-white">
                            {item.title}
                          </h4>
                          <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 whitespace-pre-line leading-relaxed">
                            {item.fullNarrative}
                          </p>
                          <p className="text-xs text-stone-500 dark:text-stone-400 pt-1">
                            {item.isPendingAuthorData ? (
                              <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 font-medium">
                                <ShieldAlert className="h-3.5 w-3.5" />
                                {item.verificationNote}
                              </span>
                            ) : (
                              <span>Nguồn: {item.sourceCitation}</span>
                            )}
                          </p>
                        </article>
                      ))}
                    </div>

                    <div className="pt-2">
                      <Link
                        to="/nhung-trang-su-vang"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#800000] dark:text-amber-300 hover:underline"
                      >
                        Mở đầy đủ chuyên mục Những trang sử vàng
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : (
          /* CLASSIC FULL 8-PERIOD TIMELINE VIEW (PRESERVED 100%) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-3">
                Chọn giai đoạn lịch sử
              </h2>
              <div className="space-y-1.5">
                {HISTORICAL_PERIODS.map((p) => {
                  const active = expandedPeriodId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setExpandedPeriodId(p.id);
                        document.getElementById(`timeline-period-${p.id}`)?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }}
                      className={`w-full text-left rounded-lg px-3 py-2.5 transition-colors ${
                        active
                          ? 'bg-[#800000] text-white'
                          : 'hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-mono opacity-85">
                        <span>{p.orderNumber}</span>
                        <span>{p.periodLabel}</span>
                      </div>
                      <div className="mt-0.5 text-xs sm:text-sm font-semibold line-clamp-1">
                        {p.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div className="lg:col-span-8 space-y-6">
              {HISTORICAL_PERIODS.map((p) => {
                const isExpanded = expandedPeriodId === p.id;
                const linkedRefs = REFERENCES_DATA.filter((r) => p.referenceIds.includes(r.id));

                return (
                  <article
                    key={p.id}
                    id={`timeline-period-${p.id}`}
                    className={`scroll-mt-28 rounded-2xl border p-6 sm:p-8 transition-colors ${
                      p.id === '1967-1975'
                        ? 'border-[#D4AF37] bg-white dark:bg-stone-900 shadow-sm'
                        : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                      <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#B91C1C] dark:text-amber-400">
                        <Calendar className="h-3.5 w-3.5" />
                        Giai đoạn {p.orderNumber} · {p.periodLabel}
                      </span>
                      {p.isFutureOrientation && (
                        <span className="font-medium text-[#124734] dark:text-emerald-400">
                          Định hướng nghiên cứu của tác giả
                        </span>
                      )}
                    </div>

                    <h2 className="mt-2 font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
                      {p.title}
                    </h2>
                    <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{p.subtitle}</p>

                    <div className="mt-4 rounded-xl bg-[#FAF7EF] dark:bg-stone-950 border border-stone-200 dark:border-stone-800 p-4">
                      <p className="text-xs font-semibold text-[#800000] dark:text-amber-300 mb-1">
                        Mốc thời gian trọng tâm
                      </p>
                      <p className="text-sm font-medium text-stone-900 dark:text-stone-100 leading-relaxed">
                        {p.milestoneHighlight}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-1 text-xs text-stone-500 dark:text-stone-400">
                        <span>Nguồn tham khảo:</span>
                        {linkedRefs.map((ref) => (
                          <CitationLink key={ref.id} refId={ref.id} tag={ref.citationTag} />
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedPeriodId(isExpanded ? '' : p.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#800000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660000] transition-colors whitespace-nowrap shrink-0"
                      >
                        {isExpanded ? 'Thu gọn chi tiết' : 'Xem chi tiết'}
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-6 pt-6 border-t border-stone-200 dark:border-stone-800 space-y-5 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                        <div>
                          <h3 className="font-semibold text-stone-900 dark:text-white">
                            Bối cảnh lịch sử
                          </h3>
                          <p className="mt-1">{p.context}</p>
                        </div>
                        <div>
                          <h3 className="font-semibold text-stone-900 dark:text-white">
                            Tổ chức bộ máy
                          </h3>
                          <p className="mt-1">{p.organization}</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                          <div>
                            <h3 className="font-semibold text-stone-900 dark:text-white">
                              Nhiệm vụ trọng tâm
                            </h3>
                            <ul className="mt-2 list-disc pl-5 space-y-1.5">
                              {p.keyTasks.map((t, i) => (
                                <li key={i}>{t}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <h3 className="font-semibold text-stone-900 dark:text-white">
                              Kết quả tiêu biểu
                            </h3>
                            <ul className="mt-2 list-disc pl-5 space-y-1.5">
                              {p.notableResults.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                        <div>
                          <h3 className="font-semibold text-stone-900 dark:text-white mb-2">
                            Hình ảnh tư liệu
                          </h3>
                          {p.imageAssetId ? (
                            <ManagedDocumentaryImage
                              assetId={p.imageAssetId}
                              imageHeightClass="h-52"
                            />
                          ) : (
                            <ArchivalSampleFrame caption={p.mediaCaption} />
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-stone-50 dark:bg-stone-950 p-4 border border-stone-200 dark:border-stone-800">
                          <div>
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#800000] dark:text-amber-300">
                              Ý nghĩa lịch sử
                            </h3>
                            <p className="mt-1 text-sm">{p.historicalSignificance}</p>
                          </div>
                          <div>
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#124734] dark:text-emerald-400">
                              Bài học kinh nghiệm
                            </h3>
                            <p className="mt-1 text-sm">{p.lessonsLearned}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Digital Artifact Inspection Modal */}
      {selectedArtifact && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Hồ sơ hiện vật số: ${selectedArtifact.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedArtifact(null);
          }}
        >
          <div className="w-full max-w-2xl rounded-2xl border border-[#D4AF37]/50 bg-white dark:bg-stone-900 p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
              <div>
                <p className="text-xs font-mono font-bold text-[#800000] dark:text-amber-300">
                  Mã hiện vật: {selectedArtifact.accessionCode} · {selectedArtifact.era}
                </p>
                <h2 className="mt-1 font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
                  {selectedArtifact.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArtifact(null)}
                aria-label="Đóng hồ sơ hiện vật"
                className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-4 space-y-2 text-xs text-stone-600 dark:text-stone-400">
              <div className="flex flex-wrap justify-between gap-2">
                <span>
                  <strong>Phân loại:</strong> {selectedArtifact.artifactType}
                </span>
                <span>
                  <strong>Trạng thái kiểm chứng:</strong> {selectedArtifact.verificationStatus}
                </span>
              </div>
              <div>
                <strong>Quy cách / Định dạng:</strong> {selectedArtifact.dimensionsOrFormat}
              </div>
            </div>

            <div className="space-y-2 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
              <p className="font-semibold text-stone-900 dark:text-white">
                {selectedArtifact.summary}
              </p>
              <p>{selectedArtifact.detailedDescription}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200 dark:border-stone-800">
              {selectedArtifact.referenceId ? (
                <Link
                  to={`/tai-lieu?ref=${selectedArtifact.referenceId}`}
                  onClick={() => setSelectedArtifact(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#800000] dark:text-amber-300 hover:underline"
                >
                  Mở tài liệu tham khảo {selectedArtifact.referenceTag}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setSelectedArtifact(null)}
                className="rounded-lg bg-[#800000] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660000] transition-colors"
              >
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reference PDF Modal */}
      {pdfModalRef && pdfModalRef.publicPdfPages && (
        <PdfPreviewModal
          open={Boolean(pdfModalRef)}
          onClose={() => setPdfModalRef(null)}
          title={pdfModalRef.title}
          source={`${pdfModalRef.publisher} · ${pdfModalRef.documentNumber}`}
          pages={pdfModalRef.publicPdfPages}
          qrUrl={pdfModalRef.officialUrl}
          downloadName={`Tai-lieu-${pdfModalRef.code}.pdf`}
        />
      )}
    </div>
  );
};
