import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Compass, Play, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { getVietnamCountdown } from '../utils/caseLogic';
import {
  CitationLink,
  DongSonBackdropDrum,
  LacBirdDivider,
  VietnamMapIllustration,
  VietnamRedFlagEmblem,
} from '../components/VietnamHeritageMotifs';
import { OFFICIAL_ASSETS } from '../config/officialAssets';
import { ExhibitionIntroOverlay } from '../components/ExhibitionIntroOverlay';
import { VietnamDigitalMapSection } from '../components/VietnamDigitalMapSection';
import { HISTORICAL_PERIODS } from '../data/history';
import { REFERENCES_DATA } from '../data/references';
import { AUTHOR_INFO } from '../data/author';

export const HomePage: React.FC = () => {
  const { startTour, getResolvedImage } = useApp();
  const [countdown, setCountdown] = useState(() => getVietnamCountdown());
  const heroBg = getResolvedImage('img-home-hero-drum');

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getVietnamCountdown());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const featuredRefs = REFERENCES_DATA.slice(0, 4);
  const keyMilestones = [
    HISTORICAL_PERIODS[0],
    HISTORICAL_PERIODS[1],
    HISTORICAL_PERIODS[5],
    HISTORICAL_PERIODS[6],
  ];

  return (
    <div>
      <ExhibitionIntroOverlay />

      {/* HALL 01: NATIONAL EXHIBITION ENTRANCE HERO */}
      <section className="relative min-h-[88vh] flex items-center overflow-hidden bg-[#240303] text-[#FAF7EF]">
        {/* Layered Museum Backdrop & Depth */}
        <img
          src={heroBg?.src || '/src/assets/images/hero_heritage_drum_1797464748389.jpg'}
          alt={heroBg?.altText || 'Không gian trưng bày họa tiết trống đồng Đông Sơn và sắc đỏ truyền thống'}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_72%_46%,rgba(165,24,24,0.62)_0%,rgba(92,5,5,0.88)_48%,rgba(22,3,3,0.97)_100%)]"
          aria-hidden="true"
        />
        <div
          className="exhibition-glow-pulse absolute inset-0 bg-[radial-gradient(circle_at_72%_46%,rgba(246,222,134,0.16)_0%,transparent_52%)] pointer-events-none"
          aria-hidden="true"
        />

        {/* Slowly Rotating Dong Son Bronze Drum Backdrop */}
        <div
          className="pointer-events-none absolute inset-y-0 right-[-180px] lg:right-[-40px] flex items-center justify-center opacity-70"
          aria-hidden="true"
        >
          <DongSonBackdropDrum className="dongson-slow-spin w-[700px] h-[700px] lg:w-[880px] lg:h-[880px]" />
        </div>

        {/* Fine Architectural Exhibition Border Frame */}
        <div
          className="pointer-events-none absolute inset-4 sm:inset-7 border border-[#D4AF37]/20"
          aria-hidden="true"
        >
          <span className="absolute -top-px -left-px h-5 w-5 border-t-2 border-l-2 border-[#F6DE86]/65" />
          <span className="absolute -top-px -right-px h-5 w-5 border-t-2 border-r-2 border-[#F6DE86]/65" />
          <span className="absolute -bottom-px -left-px h-5 w-5 border-b-2 border-l-2 border-[#F6DE86]/65" />
          <span className="absolute -bottom-px -right-px h-5 w-5 border-b-2 border-r-2 border-[#F6DE86]/65" />
        </div>

        <div className="relative z-10 mx-auto max-w-[1220px] w-full px-6 sm:px-10 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Exhibition Narrative & Hierarchy */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-7 space-y-6 text-center lg:text-left"
            >
              <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center lg:justify-start gap-3 text-xs sm:text-sm font-medium tracking-[0.14em] text-[#F6DE86]/95 uppercase">
                <VietnamRedFlagEmblem className="w-10 h-6.5 shrink-0" />
                <span>60 NĂM NGÀY TRUYỀN THỐNG LỰC LƯỢNG THANH TRA CÔNG AN NHÂN DÂN</span>
                <span aria-hidden="true" className="hidden sm:inline text-[#D4AF37]/60">
                  ·
                </span>
                <span className="font-mono tracking-wider tabular-nums">28/5/1967 – 28/5/2027</span>
              </div>

              <h1 className="font-editorial text-3xl sm:text-4xl lg:text-[3.25rem] font-bold leading-[1.15] text-white">
                THANH TRA CÔNG AN NHÂN DÂN
                <span className="block mt-2.5 gold-shimmer-text text-2xl sm:text-3xl lg:text-[2.45rem] font-bold leading-tight">
                  60 NĂM – MỘT CHẶNG ĐƯỜNG VẺ VANG
                </span>
              </h1>

              <div className="h-px w-28 bg-gradient-to-r from-[#F6DE86]/80 to-transparent mx-auto lg:mx-0" />

              <p className="font-editorial italic text-base sm:text-xl text-amber-100/95 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                &ldquo;Phát huy truyền thống – Đổi mới sáng tạo – Vì Nhân dân phục vụ&rdquo;
              </p>

              {/* Architectural Hairline Countdown Ribbon (No boxy cards) */}
              <div className="border-y border-[#D4AF37]/30 py-4 max-w-xl mx-auto lg:mx-0">
                {countdown.isCelebrationActive ? (
                  <p className="text-sm sm:text-base font-semibold text-[#F6DE86]">
                    CHÀO MỪNG KỶ NIỆM 60 NĂM NGÀY TRUYỀN THỐNG LỰC LƯỢNG THANH TRA CÔNG AN NHÂN DÂN (28/5/1967 – 28/5/2027)
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs tracking-wide text-amber-200/80">
                      Đếm ngược tới Lễ kỷ niệm 60 năm (28/5/2027 · Múi giờ Việt Nam UTC+7)
                    </p>
                    <div className="grid grid-cols-4 divide-x divide-[#D4AF37]/25 text-center">
                      {[
                        { val: countdown.days, label: 'Ngày' },
                        { val: countdown.hours, label: 'Giờ' },
                        { val: countdown.minutes, label: 'Phút' },
                        { val: countdown.seconds, label: 'Giây' },
                      ].map((u) => (
                        <div key={u.label} className="px-2">
                          <div className="font-mono text-2xl sm:text-3xl font-bold text-[#F6DE86] tabular-nums">
                            {String(u.val).padStart(2, '0')}
                          </div>
                          <div className="mt-0.5 text-[11px] tracking-wider uppercase text-stone-300">
                            {u.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Primary Focal CTA + Secondary Exhibition Navigation */}
              <div className="space-y-4 pt-1">
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
                  <button
                    type="button"
                    onClick={startTour}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#F6DE86] bg-gradient-to-r from-[#B91C1C] to-[#8F1111] px-4 sm:px-6 py-3 sm:py-3.5 text-xs sm:text-sm font-bold tracking-wide text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] hover:from-[#DC2626] hover:to-[#991B1B] transition-all whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current text-[#F6DE86] shrink-0" />
                    TRẢI NGHIỆM DÀNH CHO BAN GIÁM KHẢO
                  </button>

                  <Link
                    to="/sang-kien"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#34D399]/35 bg-[#124734]/90 px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#175B43] transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4 text-[#F6DE86]" />
                    Trải nghiệm sáng kiến số
                  </Link>
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-sm text-amber-100/90">
                  <Link
                    to="/dau-an-60-nam"
                    className="inline-flex items-center gap-1.5 border-b border-transparent hover:border-[#F6DE86] hover:text-[#F6DE86] py-1 transition-colors whitespace-nowrap"
                  >
                    <Compass className="h-4 w-4 text-[#F6DE86]" />
                    Khám phá hành trình 60 năm
                  </Link>
                  <Link
                    to="/tai-lieu"
                    className="inline-flex items-center gap-1.5 border-b border-transparent hover:border-[#F6DE86] hover:text-[#F6DE86] py-1 transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="h-4 w-4 text-[#F6DE86]" />
                    Xem tài liệu tham khảo
                  </Link>
                </div>
              </div>
            </motion.div>

            {/* Right Pedestal: Official Thanh tra Bộ Công an Emblem & 60-Year Anniversary Frame */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center">
              <div className="relative flex flex-col items-center">
                {/* Ambient golden exhibition aura + concentric fine gold circle */}
                <div className="relative flex h-[288px] w-[288px] sm:h-[368px] sm:w-[368px] items-center justify-center p-6 sm:p-8">
                  <div
                    className="exhibition-glow-pulse pointer-events-none absolute -inset-4 rounded-full bg-[radial-gradient(circle,rgba(246,222,134,0.3)_0%,rgba(212,175,55,0.1)_48%,transparent_72%)]"
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 rounded-full border border-[#F6DE86]/40 shadow-[inset_0_0_36px_rgba(212,175,55,0.14)]"
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-[#D4AF37]/45"
                    aria-hidden="true"
                  />
                  <div className="relative z-10 flex items-center justify-center">
                    <img
                      src={OFFICIAL_ASSETS.thanhTraBca.src || '/images/branding/thanh-tra-bo-cong-an.webp'}
                      alt={OFFICIAL_ASSETS.thanhTraBca.alt}
                      decoding="async"
                      className="h-52 sm:h-[276px] w-auto object-contain select-none drop-shadow-[0_18px_40px_rgba(0,0,0,0.62)] transition-transform duration-500 hover:scale-[1.03]"
                    />
                  </div>
                </div>

                {/* Stately 60-Year Anniversary Ribbon / Plaque */}
                <div className="relative z-20 -mt-5 inline-flex flex-col items-center rounded-xl border border-[#F6DE86]/65 bg-gradient-to-b from-[#5F0707]/95 to-[#330303]/95 px-6 py-2.5 text-center shadow-[0_12px_28px_rgba(0,0,0,0.52)] backdrop-blur-xs">
                  <span className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-[#FFE9A0]">
                    60 năm truyền thống
                  </span>
                  <span className="mt-0.5 font-mono text-xs sm:text-sm font-semibold tracking-wider text-white tabular-nums">
                    28/5/1967 – 28/5/2027
                  </span>
                </div>

                <div className="mt-4 h-px w-44 bg-gradient-to-r from-transparent via-[#D4AF37]/65 to-transparent" />
                <p className="mt-2.5 text-center text-xs text-amber-100/85 max-w-xs leading-relaxed">
                  Biểu tượng Thanh tra Bộ Công an · Kỷ niệm 60 năm Ngày truyền thống lực lượng Thanh tra Công an nhân dân.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HALL 02: MUSEUM WALL INSCRIPTION (HO CHI MINH QUOTE) */}
      <section className="bg-[#F6F1E4] dark:bg-stone-900 py-16 sm:py-20 px-4 sm:px-6 border-b border-[#D6CEBE] dark:border-stone-800">
        <div className="mx-auto max-w-4xl text-center">
          <LacBirdDivider className="mb-8" />
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#800000]/75 dark:text-amber-400/80 mb-4">
            Kim chỉ nam tư tưởng &amp; Hành động
          </p>
          <blockquote className="font-editorial italic text-2xl sm:text-4xl font-semibold text-[#800000] dark:text-amber-300 leading-snug">
            &ldquo;Thanh tra là tai mắt của trên, là người bạn của dưới&rdquo;
          </blockquote>
          <p className="mt-5 text-sm sm:text-base font-semibold tracking-wide text-stone-800 dark:text-stone-200">
            – Chủ tịch Hồ Chí Minh –
          </p>
          <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
            Nguồn trích dẫn: Huấn thị của Chủ tịch Hồ Chí Minh tại Hội nghị cán bộ Thanh tra toàn miền Bắc, ngày 19/4/1957{' '}
            <CitationLink refId="ref-02" tag="[02]" />
          </p>
          <LacBirdDivider className="mt-8" />
        </div>
      </section>

      {/* HALL 03: CURATED ESSAY & GEOGRAPHIC EXHIBIT (ASYMMETRIC EDITORIAL LAYOUT) */}
      <section className="py-18 sm:py-22 px-4 sm:px-6">
        <div className="mx-auto max-w-[1220px] grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-7 space-y-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B91C1C] dark:text-amber-400">
                Không gian 01 · Lời mở đầu &amp; Khái quát lực lượng
              </p>
              <h2 className="mt-2.5 font-editorial text-2xl sm:text-4xl font-bold text-stone-900 dark:text-white leading-tight">
                Sáu thập kỷ giữ gìn kỷ cương, bảo vệ pháp chế và đồng hành cùng Nhân dân
              </h2>
            </div>

            <div className="space-y-5 text-base leading-[1.8] text-stone-700 dark:text-stone-300 max-w-2xl">
              <p className="first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-editorial first-letter:text-5xl first-letter:font-bold first-letter:leading-none first-letter:text-[#800000] dark:first-letter:text-amber-300">
                {AUTHOR_INFO.motivation}
              </p>
              <p>
                Từ dấu mốc lịch sử ngày <strong>28/5/1967</strong>, khi Bộ trưởng Bộ Công an Trần Quốc Hoàn ký Quyết định số{' '}
                <strong>295/QĐ-BCA</strong> thành lập Ban Thanh tra Bộ Công an <CitationLink refId="ref-03" tag="[03]" />, lực lượng Thanh tra Công an nhân dân đã không ngừng lớn mạnh về tổ chức và năng lực chuyên môn, thực hiện hiệu quả vai trò tham mưu, thanh tra hành chính, thanh tra chuyên ngành, tiếp công dân, giải quyết khiếu nại, tố cáo và phòng, chống tham nhũng <CitationLink refId="ref-07" tag="[07]" />.
              </p>
            </div>

            {/* Unboxed Architectural Ledger Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 border-t border-stone-300 dark:border-stone-700 pt-7">
              <div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#800000] dark:text-amber-300 tabular-nums">
                  28/5/1967
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                  Ngày thành lập Ban Thanh tra Bộ Công an (QĐ 295/QĐ-BCA)
                </p>
              </div>
              <div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#800000] dark:text-amber-300 tabular-nums">
                  60 năm
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                  Chặng đường xây dựng, trưởng thành (1967–2027)
                </p>
              </div>
              <div>
                <div className="font-mono text-2xl sm:text-3xl font-bold text-[#124734] dark:text-emerald-400 tabular-nums">
                  10 bước
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                  Quy trình mô hình sáng kiến Thanh tra số kết nối Nhân dân
                </p>
              </div>
            </div>
          </div>

          {/* Right Exhibition Specimen Column */}
          <div className="lg:col-span-5 space-y-6">
            <figure className="relative space-y-2.5">
              <div className="relative overflow-hidden rounded-xl border border-[#D4AF37]/45 bg-[#1B0303] shadow-sm">
                <img
                  src="/assets/aistudio/library-20251229190550-28ba3159-ca08-4b28-ba40-16a74428ad4e-dsc8484-2_cef03c4b.JPG"
                  alt="Lễ mừng Thanh tra Bộ Công an đón nhận danh hiệu Anh hùng Lực lượng vũ trang nhân dân (Hà Nội, 29/12/2025)"
                  className="block h-auto w-full object-contain"
                />
              </div>
              <figcaption className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                Lễ mừng Thanh tra Bộ Công an được phong tặng danh hiệu Anh hùng Lực lượng vũ trang nhân dân (Hà Nội, 29/12/2025).
              </figcaption>
            </figure>

            <VietnamMapIllustration />
          </div>
        </div>
      </section>

      {/* HALL 04: EXHIBITION GALLERY CORRIDOR (NO ADMIN RECTANGULAR CARDS) */}
      <section className="border-y border-stone-300/80 dark:border-stone-800 bg-white dark:bg-stone-900/70 py-18 px-4 sm:px-6">
        <div className="mx-auto max-w-[1220px]">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B91C1C] dark:text-amber-400">
                Không gian 02 · Dòng chảy truyền thống 1945 – 2027
              </p>
              <h2 className="mt-2 font-editorial text-2xl sm:text-4xl font-bold text-stone-900 dark:text-white">
                Những dấu mốc lịch sử tiêu biểu
              </h2>
            </div>
            <Link
              to="/dau-an-60-nam"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#800000] dark:text-amber-300 border-b border-[#800000]/30 dark:border-amber-300/30 pb-1 hover:border-[#800000] dark:hover:border-amber-300 transition-colors whitespace-nowrap"
            >
              Xem toàn bộ 8 giai đoạn
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-t border-stone-300 dark:border-stone-700 divide-y md:divide-y-0 lg:divide-x divide-stone-200 dark:divide-stone-800">
            {keyMilestones.map((m) => (
              <article
                key={m.id}
                className="flex flex-col justify-between py-7 lg:py-8 lg:px-6 first:lg:pl-0 last:lg:pr-0 md:odd:pr-6 md:even:pl-6 lg:odd:px-6 lg:even:px-6"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-editorial text-3xl font-bold text-[#D4AF37] tabular-nums">
                      {m.orderNumber}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#800000] dark:text-amber-300">
                      {m.periodLabel}
                    </span>
                  </div>
                  <h3 className="mt-4 font-editorial text-lg font-bold text-stone-900 dark:text-white leading-snug">
                    {m.title}
                  </h3>
                  <p className="mt-3 text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                    {m.milestoneHighlight}
                  </p>
                </div>
                <Link
                  to={`/dau-an-60-nam?period=${m.id}`}
                  className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#800000] dark:text-amber-300 hover:underline w-fit"
                >
                  Xem chi tiết giai đoạn
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* HALL 05: MODERN DIGITAL GOVERNANCE PAVILION */}
      <section className="relative overflow-hidden py-18 px-4 sm:px-6 bg-gradient-to-br from-[#0A2F22] via-[#124734] to-[#082218] text-white">
        {/* Subtle architectural digital grid lines */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto max-w-[1220px] grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F6DE86]">
                Không gian 03 · Giao điểm chuyển đổi số
              </p>
              <h2 className="font-editorial text-2xl sm:text-4xl font-bold leading-tight">
                Mô hình &ldquo;Thanh tra số – Kết nối với Nhân dân&rdquo;
              </h2>
              <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed max-w-xl">
                Ứng dụng công nghệ số hỗ trợ công dân phân biệt chính xác khiếu nại, tố cáo, kiến nghị, phản ánh ngay từ đầu; hỗ trợ cán bộ rà soát thiếu sót, cảnh báo trùng lặp và đồng bộ tiến độ giải quyết minh bạch trên nền tảng mô phỏng an toàn.
              </p>

              {/* Hairline architectural list instead of rectangular boxes */}
              <ul className="border-t border-emerald-300/20 divide-y divide-emerald-300/15 text-sm text-emerald-50">
                <li className="py-3 flex items-baseline gap-3">
                  <span className="font-mono text-xs text-[#F6DE86] shrink-0">01</span>
                  <span>Hướng dẫn phân biệt 4 nhóm đơn thư &amp; chuẩn hóa hồ sơ trực tuyến</span>
                </li>
                <li className="py-3 flex items-baseline gap-3">
                  <span className="font-mono text-xs text-[#F6DE86] shrink-0">02</span>
                  <span>Rà soát thiếu sót tự động, cảnh báo trùng lặp và gợi ý phân công</span>
                </li>
                <li className="py-3 flex items-baseline gap-3">
                  <span className="font-mono text-xs text-[#F6DE86] shrink-0">03</span>
                  <span>Tra cứu mã hồ sơ minh bạch theo thời gian thực trong phiên mô phỏng</span>
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/tiep-nhan"
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#1C1917] hover:bg-[#f1cd5a] transition-colors whitespace-nowrap"
              >
                Thử gửi đơn mẫu (5 bước)
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/can-bo"
                className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                Xem Dashboard Cán bộ (Mô phỏng)
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 flex items-center justify-center">
            <figure className="relative w-full max-w-[420px] space-y-2.5">
              <div className="relative overflow-hidden rounded-2xl border border-[#F6DE86]/45 bg-[#240303] shadow-[0_20px_48px_rgba(0,0,0,0.45)]">
                <img
                  src="/assets/aistudio/Unknown-3_8d7b958d.png"
                  alt="Sáng kiến chuyển đổi số Thanh tra số – Lắng nghe nhân dân, dự kiến thử nghiệm tại Công an phường Tân Định, TP. Hồ Chí Minh"
                  className="block h-auto w-full object-contain"
                />
              </div>
              <figcaption className="text-center text-xs text-emerald-100/85 leading-relaxed">
                Ấn phẩm minh họa sáng kiến &ldquo;Thanh tra số – Lắng nghe nhân dân&rdquo; (dự kiến thử nghiệm tại Công an phường Tân Định, TP. Hồ Chí Minh).
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* DIGITAL MAP OF VIETNAM (34 PROVINCES & CITIES) */}
      <VietnamDigitalMapSection />

      {/* HALL 06: ARCHIVAL CATALOG INDEX & CLOSING TRIBUTE */}
      <section className="py-18 px-4 sm:px-6">
        <div className="mx-auto max-w-[1220px] space-y-16">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B91C1C] dark:text-amber-400">
                  Thư khố tư liệu · Cơ sở khoa học &amp; Pháp lý
                </p>
                <h2 className="mt-2 font-editorial text-2xl sm:text-4xl font-bold text-stone-900 dark:text-white">
                  Tài liệu tham khảo nổi bật
                </h2>
              </div>
              <Link
                to="/tai-lieu"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#800000] dark:text-amber-300 border-b border-[#800000]/30 dark:border-amber-300/30 pb-1 hover:border-[#800000] dark:hover:border-amber-300 transition-colors whitespace-nowrap"
              >
                Mở toàn bộ danh mục ({REFERENCES_DATA.length} tài liệu)
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {/* Clean Archival Ledger Rows instead of repetitive bordered cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 border-t border-stone-300 dark:border-stone-700">
              {featuredRefs.map((r) => (
                <Link
                  key={r.id}
                  to={`/tai-lieu?ref=${r.id}`}
                  className="group border-b border-stone-200 dark:border-stone-800 py-6 transition-colors hover:border-[#B91C1C] dark:hover:border-amber-400"
                >
                  <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                    <span className="font-mono font-semibold text-[#800000] dark:text-amber-300">
                      {r.citationTag}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{r.group}</span>
                    <span aria-hidden="true">·</span>
                    <span>{r.issuedDate}</span>
                  </div>
                  <h3 className="mt-2 font-editorial text-base sm:text-lg font-bold text-stone-900 dark:text-white group-hover:text-[#800000] dark:group-hover:text-amber-300 transition-colors leading-snug">
                    {r.title}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
                    {r.summary}
                  </p>
                </Link>
              ))}
            </div>
          </div>

          {/* Closing Museum Epilogue */}
          <div className="mx-auto max-w-4xl py-8 text-center">
            <LacBirdDivider className="mb-8" />
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#800000] dark:text-amber-300">
              Lời tri ân các thế hệ cán bộ, chiến sĩ
            </h2>
            <p className="mt-4 mx-auto max-w-3xl text-sm sm:text-base leading-[1.8] text-stone-700 dark:text-stone-300">
              {AUTHOR_INFO.gratitude}
            </p>
            <LacBirdDivider className="mt-8" />
          </div>
        </div>
      </section>
    </div>
  );
};
