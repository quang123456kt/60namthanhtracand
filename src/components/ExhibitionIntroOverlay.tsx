import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { DongSonBackdropDrum, Emblem60Year } from './VietnamHeritageMotifs';
import { markExhibitionIntroSeen, shouldShowExhibitionIntro } from '../utils/introSession';

interface ExhibitionIntroOverlayProps {
  onComplete?: () => void;
}

export const ExhibitionIntroOverlay: React.FC<ExhibitionIntroOverlayProps> = ({ onComplete }) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return shouldShowExhibitionIntro(window.sessionStorage, window.location.search);
  });
  const [fadingOut, setFadingOut] = useState<boolean>(false);

  const dismissIntro = () => {
    if (typeof window !== 'undefined') {
      markExhibitionIntroSeen(window.sessionStorage);
    }
    setFadingOut(true);
    window.setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, 360);
  };

  useEffect(() => {
    if (!visible) return;

    // Đánh dấu đã hiển thị trong phiên ngay khi mở để tránh lặp lại khi điều hướng
    markExhibitionIntroSeen(window.sessionStorage);

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 2650);

    const closeTimer = window.setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, 3050);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(closeTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Không gian mở đầu Triển lãm 60 năm Thanh tra Công an nhân dân"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#230303] text-[#FAF7EF] overflow-hidden transition-opacity duration-350 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Layered crimson museum depth & warm spotlight */}
      <div
        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(165,24,24,0.68)_0%,rgba(92,5,5,0.88)_48%,rgba(24,2,2,0.98)_100%)]"
        aria-hidden="true"
      />
      <div
        className="exhibition-glow-pulse absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(246,222,134,0.16)_0%,transparent_55%)]"
        aria-hidden="true"
      />

      {/* Slowly rotating Dong Son bronze drum background */}
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden opacity-65" aria-hidden="true">
        <DongSonBackdropDrum className="dongson-slow-spin w-[740px] h-[740px] sm:w-[960px] sm:h-[960px]" />
      </div>

      {/* Architectural golden hairline frame with corner brackets */}
      <div className="pointer-events-none absolute inset-4 sm:inset-8 border border-[#D4AF37]/25" aria-hidden="true">
        <span className="absolute -top-px -left-px h-6 w-6 border-t-2 border-l-2 border-[#F6DE86]/75" />
        <span className="absolute -top-px -right-px h-6 w-6 border-t-2 border-r-2 border-[#F6DE86]/75" />
        <span className="absolute -bottom-px -left-px h-6 w-6 border-b-2 border-l-2 border-[#F6DE86]/75" />
        <span className="absolute -bottom-px -right-px h-6 w-6 border-b-2 border-r-2 border-[#F6DE86]/75" />
      </div>

      {/* Skip button (accessible, single-line, >= 40px target) */}
      <button
        type="button"
        onClick={dismissIntro}
        className="absolute top-7 right-7 sm:top-12 sm:right-12 z-20 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#F6DE86]/45 bg-black/35 px-4 py-2 text-xs sm:text-sm font-semibold text-[#F6DE86] hover:bg-[#D4AF37] hover:text-[#1C1917] transition-colors whitespace-nowrap"
      >
        Bỏ qua
        <X className="h-4 w-4" />
      </button>

      {/* Center ceremonial content */}
      <div className="relative z-10 mx-auto max-w-3xl px-6 text-center flex flex-col items-center">
        <p className="text-[11px] sm:text-xs font-semibold tracking-[0.22em] text-[#F6DE86]/90">
          SẢN PHẨM DỰ THI – MÔ HÌNH MINH HỌA
        </p>

        <div className="my-5 sm:my-6">
          <Emblem60Year sizeClass="w-44 h-44 sm:w-56 sm:h-56" />
        </div>

        <p className="text-xs sm:text-sm font-medium tracking-[0.18em] text-amber-200/90 uppercase">
          Không gian triển lãm truyền thống &amp; chuyển đổi số
        </p>

        <h2 className="mt-2 font-editorial text-2xl sm:text-4xl font-bold text-white leading-tight">
          Thanh tra Công an nhân dân
          <span className="block mt-1 gold-shimmer-text text-xl sm:text-3xl">
            60 năm – Một chặng đường vẻ vang
          </span>
        </h2>

        <p className="mt-3 font-mono text-sm sm:text-base font-semibold tracking-wider text-[#F6DE86] tabular-nums">
          28/5/1967 – 28/5/2027
        </p>

        {/* Subtle 3-second ceremonial hairline progress indicator */}
        <div className="mt-7 w-48 sm:w-64">
          <div className="h-[2px] w-full bg-white/15 overflow-hidden rounded-full">
            <div className="intro-progress-fill h-full w-full bg-gradient-to-r from-[#D4AF37] via-[#FFF3BD] to-[#D4AF37]" />
          </div>
          <p className="mt-2 text-[11px] text-amber-100/70">
            Đang mở cửa không gian triển lãm…
          </p>
        </div>
      </div>
    </div>
  );
};
