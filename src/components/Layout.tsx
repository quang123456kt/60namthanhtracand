import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUp,
  Bell,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Type,
  User,
  X,
  PauseCircle,
  PlayCircle,
  Image as ImageIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { HISTORICAL_PERIODS } from '../data/history';
import { REFERENCES_DATA } from '../data/references';
import { LEGAL_LIBRARY_DATA } from '../data/legalLibrary';
import { GALLERY_ITEMS } from '../data/gallery';
import { ACHIEVEMENTS_DATA } from '../data/achievements';
import { ChatbotWidget } from './ChatbotWidget';
import { JudgeTourBar } from './JudgeTourBar';
import { DongSonBackdropDrum } from './VietnamHeritageMotifs';
import { OFFICIAL_ASSETS } from '../config/officialAssets';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ' },
  { to: '/dau-an-60-nam', label: 'Dấu ấn 60 năm' },
  { to: '/nhung-trang-su-vang', label: 'Trang sử vàng' },
  { to: '/thu-vien-so', label: 'Thư viện số' },
  { to: '/tai-lieu', label: 'Tài liệu' },
  { to: '/sang-kien', label: 'Sáng kiến' },
  { to: '/tiep-nhan', label: 'Tiếp nhận phản ánh, kiến nghị', highlight: true },
  { to: '/tra-cuu', label: 'Tra cứu' },
  { to: '/ket-noi-bai-du-thi', label: 'QR Bài dự thi' },
  { to: '/tac-gia', label: 'Tác giả' },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    fontScale,
    cycleFontScale,
    darkMode,
    toggleDarkMode,
    reduceMotion,
    toggleReduceMotion,
    searchOpen,
    setSearchOpen,
    cases,
    authorEditMode,
    toggleAuthorEditMode,
    resetAllImageOverrides,
    imageOverrides,
  } = useApp();

  const { user, systemStatus, notifications, unreadCount, markNotificationRead, logout } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showTopBtn, setShowTopBtn] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.round((scrollTop / docHeight) * 100)) : 0;
      setScrollProgress(pct);
      setShowTopBtn(scrollTop > 360);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const results: { title: string; subtitle: string; category: string; route: string }[] = [];

    for (const p of HISTORICAL_PERIODS) {
      if (
        p.title.toLowerCase().includes(q) ||
        p.milestoneHighlight.toLowerCase().includes(q) ||
        p.context.toLowerCase().includes(q)
      ) {
        results.push({
          title: `${p.periodLabel}: ${p.title}`,
          subtitle: p.milestoneHighlight,
          category: 'Dấu ấn 60 năm',
          route: `/dau-an-60-nam?period=${p.id}`,
        });
      }
    }

    for (const r of REFERENCES_DATA) {
      if (
        r.title.toLowerCase().includes(q) ||
        r.documentNumber.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q)
      ) {
        results.push({
          title: `${r.citationTag} ${r.title}`,
          subtitle: `${r.group} · ${r.documentNumber}`,
          category: 'Tài liệu tham khảo',
          route: `/tai-lieu?ref=${r.id}`,
        });
      }
    }

    for (const doc of LEGAL_LIBRARY_DATA) {
      if (
        doc.title.toLowerCase().includes(q) ||
        doc.documentNumber.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q)
      ) {
        results.push({
          title: `${doc.documentNumber} – ${doc.title}`,
          subtitle: `${doc.legalStatus} · ${doc.topicGroup}`,
          category: 'Cơ sở pháp lý & Văn bản',
          route: `/tai-lieu?doc=${doc.id}`,
        });
      }
    }

    for (const a of ACHIEVEMENTS_DATA) {
      if (a.title.toLowerCase().includes(q) || a.shortDescription.toLowerCase().includes(q)) {
        results.push({
          title: a.title,
          subtitle: `${a.category} · ${a.period}`,
          category: 'Những trang sử vàng',
          route: '/nhung-trang-su-vang',
        });
      }
    }

    for (const g of GALLERY_ITEMS) {
      if (g.title.toLowerCase().includes(q) || g.summary.toLowerCase().includes(q)) {
        results.push({
          title: g.title,
          subtitle: `${g.category} · ${g.year}`,
          category: 'Thư viện số',
          route: '/thu-vien-so',
        });
      }
    }

    for (const c of cases) {
      if (c.caseCode.toLowerCase().includes(q) || c.title.toLowerCase().includes(q)) {
        results.push({
          title: `${c.caseCode} – ${c.petitionType}`,
          subtitle: c.title,
          category: 'Mô hình minh họa',
          route: '/sang-kien',
        });
      }
    }

    if (
      q.includes('qr') ||
      q.includes('kết nối') ||
      q.includes('bài dự thi') ||
      q.includes('toàn văn')
    ) {
      results.push({
        title: 'Kết nối bài dự thi – Trung tâm tạo mã QR 9 hạng mục',
        subtitle: 'Tải PNG/SVG khung đỏ đô viền vàng cho bản in & Ban Giám khảo',
        category: 'Kết nối bài dự thi',
        route: '/ket-noi-bai-du-thi',
      });
    }

    return results.slice(0, 12);
  }, [searchQuery, cases]);

  const appEnv = systemStatus?.appEnv || 'STAGING';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7EF] dark:bg-stone-950 text-[#1C1917] dark:text-stone-100 transition-colors">
      {/* Reading Progress Bar */}
      <div
        className="fixed top-0 left-0 right-0 z-50 h-0.5 bg-transparent pointer-events-none no-print"
        aria-hidden="true"
      >
        <div
          className="h-full bg-gradient-to-r from-[#B91C1C] via-[#D4AF37] to-[#124734] transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 dark:border-stone-800 bg-[#FAF7EF]/95 dark:bg-stone-950/95 backdrop-blur-md no-print">
        {/* Slim Server Environment Bar */}
        <div className="bg-[#5E0000] text-[#FFE9A0] px-3 py-1 text-center text-[10.5px] sm:text-[11px] font-medium tracking-wide border-b border-[#FFD700]/25">
          <span>
            {appEnv === 'STAGING'
              ? (systemStatus?.contestPreview ? 'BẢN TRÌNH DIỄN BÀI THI · CHỈ DÙNG DỮ LIỆU GIẢ LẬP · KHÔNG TIẾP NHẬN VỤ VIỆC THẬT' : 'MÔI TRƯỜNG THỬ NGHIỆM · KHÔNG GỬI THÔNG TIN THẬT')
              : 'HỆ THỐNG CHÍNH THỨC (PRODUCTION) · 28/5/1967 – 28/5/2027'}
          </span>
        </div>

        {/* Ceremonial 3-Zone Masthead */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#6E0000] via-[#8B0000] to-[#B71C1C] border-b-2 border-[#FFD700]/65 text-white">
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.09]"
            aria-hidden="true"
          >
            <DongSonBackdropDrum className="w-[420px] h-[420px] sm:w-[560px] sm:h-[560px]" />
          </div>
          <div className="relative z-10 mx-auto max-w-[1460px] px-3 sm:px-6 py-2.5 sm:py-3.5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 sm:gap-5">
            {/* Left Zone: Công an hiệu */}
            <div className="flex items-center justify-start min-w-[46px] sm:min-w-[74px] lg:min-w-[96px]">
              {OFFICIAL_ASSETS.congAnHieu.src && (
                <Link
                  to="/"
                  aria-label="Về trang chủ – Công an hiệu"
                  className="inline-flex items-center justify-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] rounded-md"
                >
                  <img
                    src={OFFICIAL_ASSETS.congAnHieu.src}
                    alt={OFFICIAL_ASSETS.congAnHieu.alt}
                    className="h-[48px] sm:h-[72px] lg:h-[92px] w-auto object-contain"
                  />
                </Link>
              )}
            </div>

            {/* Center Zone: Ceremonial Titles & Motto */}
            <div className="text-center min-w-0 space-y-0.5 sm:space-y-1">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.12em] sm:tracking-[0.16em] text-[#FFE9A0] leading-tight">
                KỶ NIỆM 60 NĂM NGÀY TRUYỀN THỐNG LỰC LƯỢNG THANH TRA CÔNG AN NHÂN DÂN
              </p>
              <Link
                to="/"
                className="inline-block font-editorial text-sm sm:text-xl lg:text-2xl font-bold tracking-wide text-white hover:text-[#FFE9A0] transition-colors leading-tight"
              >
                THANH TRA SỐ – LẮNG NGHE NHÂN DÂN
              </Link>
              <p className="hidden sm:block text-xs italic text-[#FFE9A0]/95 tracking-wide">
                &ldquo;Tiếp nhận trực tuyến – Xử lý kịp thời – Phản hồi minh bạch&rdquo;
              </p>
            </div>

            {/* Right Zone: Logo Thanh tra Bộ Công an */}
            <div className="flex items-center justify-end min-w-[46px] sm:min-w-[74px] lg:min-w-[100px]">
              {OFFICIAL_ASSETS.thanhTraBca.src && (
                <Link
                  to="/"
                  aria-label="Về trang chủ – Biểu tượng Thanh tra Bộ Công an"
                  className="inline-flex items-center justify-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] rounded-md"
                >
                  <img
                    src={OFFICIAL_ASSETS.thanhTraBca.src}
                    alt={OFFICIAL_ASSETS.thanhTraBca.alt}
                    className="h-[52px] sm:h-[76px] lg:h-[96px] w-auto object-contain shrink-0 drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]"
                  />
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Main Navigation Row */}
        <div className="mx-auto max-w-[1460px] px-3 sm:px-5">
          <div className="flex h-14 items-center justify-between gap-2">
            {/* Brand Zone */}
            <Link
              to="/"
              className="font-editorial text-sm sm:text-base font-bold tracking-tight text-[#800000] dark:text-amber-300 whitespace-nowrap shrink-0"
            >
              Thanh tra CAND · 60 Năm
            </Link>

            {/* Primary Navigation Links */}
            <nav
              className="hidden xl:flex items-center gap-1.5 2xl:gap-2.5 text-[11.5px] 2xl:text-[12px] font-medium text-stone-700 dark:text-stone-300"
              aria-label="Điều hướng chính"
            >
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    item.highlight
                      ? `whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                          isActive
                            ? 'bg-[#124734] text-white'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-[#124734] dark:text-emerald-300 border border-emerald-700/25 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                        }`
                      : `whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                          isActive
                            ? 'border-[#B91C1C] text-[#800000] dark:text-amber-300 dark:border-amber-300 font-semibold'
                            : 'border-transparent hover:text-[#B91C1C] dark:hover:text-amber-200'
                        }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            {/* Utility & Account Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Tìm kiếm toàn website"
                title="Tìm kiếm toàn website"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                <Search className="h-4 w-4" />
              </button>

              <div className="hidden sm:flex items-center rounded-lg border border-stone-200 dark:border-stone-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => cycleFontScale('down')}
                  disabled={fontScale === 'normal'}
                  aria-label="Giảm kích thước chữ"
                  title="Giảm kích thước chữ"
                  className="px-2 py-1 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => cycleFontScale('up')}
                  disabled={fontScale === 'xlarge'}
                  aria-label="Tăng kích thước chữ"
                  title="Tăng kích thước chữ"
                  className="px-2 py-1 text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 border-l border-stone-200 dark:border-stone-800 disabled:opacity-40"
                >
                  A+
                </button>
              </div>

              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={darkMode ? 'Chuyển giao diện Sáng' : 'Chuyển giao diện Tối'}
                title={darkMode ? 'Chuyển giao diện Sáng' : 'Chuyển giao diện Tối'}
                className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={toggleReduceMotion}
                aria-label={reduceMotion ? 'Bật lại hiệu ứng chuyển động' : 'Tắt hiệu ứng chuyển động'}
                title={reduceMotion ? 'Bật hiệu ứng chuyển động' : 'Tắt hiệu ứng chuyển động'}
                className="hidden md:inline-flex xl:hidden 2xl:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              >
                {reduceMotion ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={toggleAuthorEditMode}
                aria-pressed={authorEditMode}
                title="Bật/tắt chế độ biên tập tác giả để thay ảnh và chú thích"
                className={`hidden 2xl:inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  authorEditMode
                    ? 'border-[#800000] bg-[#800000] text-white'
                    : 'border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Biên tập ảnh</span>
              </button>

              {user && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setNotifOpen((o) => !o)}
                    aria-label="Thông báo hệ thống"
                    className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[10px] font-bold text-white">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 shadow-xl z-50 p-3 space-y-2">
                      <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-2">
                        <span className="text-xs font-bold">Thông báo ({unreadCount} chưa đọc)</span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void markNotificationRead('all')}
                            className="text-[11px] font-semibold text-[#124734] dark:text-emerald-400 hover:underline"
                          >
                            Đánh dấu đã đọc
                          </button>
                        )}
                      </div>
                      {notifications.length === 0 ? (
                        <p className="py-4 text-center text-xs text-stone-500">Chưa có thông báo mới.</p>
                      ) : (
                        notifications.slice(0, 12).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              void markNotificationRead(n.id);
                              setNotifOpen(false);
                              if (n.caseCode) {
                                navigate(
                                  user.roleCode === 'CONG_DAN'
                                    ? `/tra-cuu?code=${n.caseCode}`
                                    : `/can-bo?code=${n.caseCode}`
                                );
                              }
                            }}
                            className={`w-full text-left rounded-xl p-2.5 text-xs transition-colors ${
                              n.isRead
                                ? 'bg-stone-50 dark:bg-stone-950 text-stone-600 dark:text-stone-400'
                                : 'bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-stone-900 dark:text-stone-100'
                            }`}
                          >
                            <p className="font-semibold">{n.title}</p>
                            <p className="mt-0.5 line-clamp-2 opacity-90">{n.messagePreview}</p>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              {user ? (
                <div className="hidden sm:flex items-center gap-1">
                  <Link
                    to={user.roleCode === 'CONG_DAN' ? '/cong-dan' : '/can-bo'}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527] whitespace-nowrap"
                  >
                    {user.roleCode === 'CONG_DAN' ? (
                      <User className="h-3.5 w-3.5 text-[#F6DE86]" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-[#F6DE86]" />
                    )}
                    <span className="max-w-[110px] truncate">{user.fullName}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void logout().then(() => navigate('/'))}
                    title="Đăng xuất"
                    aria-label="Đăng xuất"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:bg-red-50 hover:text-red-700"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-1">
                  <Link
                    to="/cong-dan"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#124734]/40 px-2.5 py-1.5 text-xs font-semibold text-[#124734] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                  >
                    <User className="h-3.5 w-3.5" />
                    Công dân
                  </Link>
                  <Link
                    to="/can-bo/dang-nhap"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#800000] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#660000] whitespace-nowrap"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#F6DE86]" />
                    Cán bộ
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((o) => !o)}
                aria-label={mobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
                aria-expanded={mobileMenuOpen}
                className="xl:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-200"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Mobile / Tablet Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 px-4 py-4 space-y-3">
            <nav className="grid grid-cols-1 sm:grid-cols-2 gap-1.5" aria-label="Menu di động">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#B91C1C] text-white'
                        : 'text-stone-800 dark:text-stone-200 hover:bg-stone-200/60 dark:hover:bg-stone-800'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <NavLink
                to="/cong-dan"
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#124734] text-white'
                      : 'text-[#124734] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40'
                  }`
                }
              >
                Cổng Công dân & Hồ sơ cá nhân
              </NavLink>
              <NavLink
                to={user && user.roleCode !== 'CONG_DAN' ? '/can-bo' : '/can-bo/dang-nhap'}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#800000] text-white'
                      : 'text-[#800000] dark:text-amber-300 bg-red-50 dark:bg-red-950/30'
                  }`
                }
              >
                Cổng Cán bộ / Lãnh đạo
              </NavLink>
            </nav>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200 dark:border-stone-800">
              <button
                type="button"
                onClick={() => cycleFontScale('up')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-medium"
              >
                <Type className="h-3.5 w-3.5" />
                Cỡ chữ: {fontScale === 'normal' ? 'Chuẩn' : fontScale === 'large' ? 'Lớn' : 'Rất lớn'}
              </button>
              <button
                type="button"
                onClick={toggleDarkMode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-medium"
              >
                {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {darkMode ? 'Chế độ Sáng' : 'Chế độ Tối'}
              </button>
              <button
                type="button"
                onClick={toggleReduceMotion}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-medium"
              >
                {reduceMotion ? 'Đang tắt hiệu ứng' : 'Tắt hiệu ứng'}
              </button>
              <button
                type="button"
                onClick={toggleAuthorEditMode}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                  authorEditMode
                    ? 'border-[#800000] bg-[#800000] text-white'
                    : 'border-stone-300 dark:border-stone-700'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {authorEditMode ? 'Đang bật Biên tập ảnh' : 'Biên tập ảnh'}
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => void logout().then(() => navigate('/'))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-2 text-xs font-medium text-red-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Đăng xuất ({user.fullName})
                </button>
              )}
            </div>
          </div>
        )}

        {authorEditMode && (
          <div className="border-t border-amber-300/60 bg-amber-50 dark:bg-amber-950/60 px-4 py-2 text-xs text-[#800000] dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Chế độ biên tập tác giả đang bật:</strong> Bấm &ldquo;Thay ảnh / Chú thích&rdquo; tại bất kỳ khung ảnh nào để bổ sung ảnh.{' '}
              {user && (user.roleCode === 'QUAN_TRI_VIEN' || user.roleCode === 'LANH_DAO')
                ? 'Ảnh sẽ được lưu trực tiếp trên máy chủ.'
                : 'Đăng nhập Quản trị viên hoặc Lãnh đạo để lưu ảnh vĩnh viễn lên máy chủ (hiện tại là xem trước trên trình duyệt).'}
            </span>
            <div className="flex items-center gap-2">
              <Link
                to="/can-bo?view=missing_media"
                className="rounded border border-[#124734] bg-[#124734] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#0d3527]"
              >
                Trang bổ sung ảnh còn thiếu
              </Link>
              {Object.keys(imageOverrides).length > 0 && (
                <button
                  type="button"
                  onClick={resetAllImageOverrides}
                  className="rounded border border-amber-400 px-2 py-0.5 text-[11px] font-medium hover:bg-amber-100 dark:hover:bg-amber-900"
                >
                  Xóa bản nháp cục bộ ({Object.keys(imageOverrides).length})
                </button>
              )}
              <button
                type="button"
                onClick={toggleAuthorEditMode}
                className="rounded bg-[#800000] px-2.5 py-0.5 text-[11px] font-semibold text-white"
              >
                Hoàn tất biên tập
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="border-t border-stone-200 dark:border-stone-800 bg-[#1C1917] text-stone-300 py-10 px-4 sm:px-6 no-print">
        <div className="mx-auto max-w-[1200px] grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2 flex items-start gap-4">
            {OFFICIAL_ASSETS.thanhTraBca.src && (
              <img
                src={OFFICIAL_ASSETS.thanhTraBca.src}
                alt={OFFICIAL_ASSETS.thanhTraBca.alt}
                loading="lazy"
                className="h-16 sm:h-20 w-auto object-contain shrink-0"
              />
            )}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold tracking-wider text-[#F6DE86]">
                THANH TRA SỐ – LẮNG NGHE NHÂN DÂN · {appEnv}
              </p>
              <p className="text-sm sm:text-base font-medium text-white">
                &ldquo;Tiếp nhận trực tuyến – Xử lý kịp thời – Phản hồi minh bạch&rdquo; · Kỷ niệm 60 năm Ngày truyền thống lực lượng Thanh tra CAND (28/5/1967 – 28/5/2027).
              </p>
              <p className="text-xs sm:text-sm text-stone-400">
                {appEnv === 'STAGING'
                  ? (systemStatus?.contestPreview ? 'Bản trình diễn không tiếp nhận vụ việc thật. Chỉ nhập thông tin giả lập và dùng tệp mẫu tối đa 3 MB.' : 'Đang vận hành ở môi trường thử nghiệm (STAGING) với máy chủ và cơ sở dữ liệu thực tế để đánh giá, kiểm thử nghiệp vụ trước khi phê duyệt đưa vào vận hành chính thức.')
                  : 'Hệ thống đang vận hành chính thức theo phân quyền và cấu hình đơn vị.'}
              </p>
            </div>
          </div>
          <div className="space-y-2 text-xs text-stone-400">
            <p className="font-semibold text-stone-200">Liên kết nhanh</p>
            <div className="grid grid-cols-2 gap-1.5">
              <Link to="/dau-an-60-nam" className="hover:text-white transition-colors">
                Dấu ấn 60 năm
              </Link>
              <Link to="/tai-lieu?tab=phap-ly" className="hover:text-white transition-colors">
                Cơ sở pháp lý (2026)
              </Link>
              <Link to="/sang-kien" className="hover:text-white transition-colors">
                Sáng kiến trình diễn
              </Link>
              <Link to="/tiep-nhan" className="hover:text-white transition-colors">
                Tiếp nhận phản ánh, kiến nghị
              </Link>
              <Link to="/cong-dan" className="hover:text-white transition-colors">
                Cổng Công dân
              </Link>
              <Link to="/tra-cuu" className="hover:text-white transition-colors">
                Tra cứu hồ sơ
              </Link>
              <Link to="/can-bo/dang-nhap" className="hover:text-white transition-colors">
                Cổng Cán bộ
              </Link>
              <Link to="/tac-gia" className="hover:text-white transition-colors">
                Thông tin tác giả
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-20 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Tìm kiếm toàn website"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-3 border-b border-stone-200 dark:border-stone-800 px-4 py-3">
              <Search className="h-5 w-5 text-stone-400" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm mốc lịch sử (295/QĐ-BCA), tài liệu, sáng kiến, mã hồ sơ mẫu..."
                className="flex-1 bg-transparent text-sm text-stone-900 dark:text-stone-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Đóng tìm kiếm"
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-3 space-y-1.5">
              {!searchQuery.trim() ? (
                <p className="p-4 text-center text-xs text-stone-500">
                  Nhập từ khóa bất kỳ (ví dụ: &ldquo;295/QĐ-BCA&rdquo;, &ldquo;Hồ Chí Minh&rdquo;, &ldquo;Luật Tố cáo&rdquo;, &ldquo;DEMO-TT-2027&rdquo;) để tìm kiếm trên toàn bộ website.
                </p>
              ) : searchResults.length === 0 ? (
                <p className="p-4 text-center text-xs text-stone-500">
                  Không tìm thấy kết quả phù hợp với &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                searchResults.map((res, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      navigate(res.route);
                    }}
                    className="w-full text-left rounded-xl p-3 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                  >
                    <p className="text-[11px] font-semibold text-[#B91C1C] dark:text-amber-300">
                      {res.category}
                    </p>
                    <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                      {res.title}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-1">
                      {res.subtitle}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Back to top */}
      {showTopBtn && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Trở về đầu trang"
          className="fixed bottom-20 right-4 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 dark:border-stone-700 bg-white/90 dark:bg-stone-900/90 text-stone-700 dark:text-stone-200 shadow-md hover:bg-stone-100 transition-colors no-print"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}

      <JudgeTourBar />
      <ChatbotWidget />
    </div>
  );
};
