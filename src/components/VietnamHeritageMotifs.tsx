import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import { Archive } from 'lucide-react';

export const DongSonBackdropDrum: React.FC<{ className?: string }> = ({ className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const glowId = `drumGlow-${uid}`;

  return (
    <svg
      viewBox="0 0 800 800"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F6DE86" stopOpacity="0.22" />
          <stop offset="55%" stopColor="#D4AF37" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="400" cy="400" r="390" fill={`url(#${glowId})`} />

      {/* Concentric architectural drum rings */}
      {[380, 348, 304, 260, 212, 164, 114, 72].map((r, i) => (
        <circle
          key={r}
          cx="400"
          cy="400"
          r={r}
          fill="none"
          stroke="#F6DE86"
          strokeWidth={i % 2 === 0 ? '1.2' : '0.7'}
          strokeDasharray={i === 1 || i === 4 ? '6 6' : undefined}
          opacity={0.18 - i * 0.012}
        />
      ))}

      {/* Outer radial geometric ticks (36 divisions) */}
      {Array.from({ length: 36 }).map((_, idx) => {
        const a = (idx * 10 * Math.PI) / 180;
        const x1 = 400 + Math.cos(a) * 308;
        const y1 = 400 + Math.sin(a) * 308;
        const x2 = 400 + Math.cos(a) * 344;
        const y2 = 400 + Math.sin(a) * 344;
        return (
          <line
            key={`tick-${idx}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#F6DE86"
            strokeWidth="1"
            opacity="0.16"
          />
        );
      })}

      {/* Stylized Lac bird silhouettes orbiting outer ring (12 birds) */}
      {Array.from({ length: 12 }).map((_, idx) => {
        const deg = idx * 30;
        return (
          <g
            key={`lac-${idx}`}
            transform={`rotate(${deg} 400 400) translate(400, 118)`}
            opacity="0.22"
          >
            <path
              d="M-18,2 C-10,-6 -2,-4 6,0 L18,-4 L8,3 C2,5 -6,4 -14,7 L-20,5 Z"
              fill="#F6DE86"
            />
          </g>
        );
      })}

      {/* Inner ring concentric circles motifs */}
      {Array.from({ length: 24 }).map((_, idx) => {
        const a = (idx * 15 * Math.PI) / 180;
        const cx = 400 + Math.cos(a) * 188;
        const cy = 400 + Math.sin(a) * 188;
        return (
          <circle
            key={`dot-${idx}`}
            cx={cx}
            cy={cy}
            r="4.5"
            fill="none"
            stroke="#F6DE86"
            strokeWidth="1"
            opacity="0.2"
          />
        );
      })}

      {/* Central 12-point Dong Son Sun Star */}
      {Array.from({ length: 12 }).map((_, idx) => {
        const a1 = (idx * 30 * Math.PI) / 180;
        const aPrev = ((idx * 30 - 11) * Math.PI) / 180;
        const aNext = ((idx * 30 + 11) * Math.PI) / 180;
        const tipX = 400 + Math.cos(a1) * 112;
        const tipY = 400 + Math.sin(a1) * 112;
        const base1X = 400 + Math.cos(aPrev) * 44;
        const base1Y = 400 + Math.sin(aPrev) * 44;
        const base2X = 400 + Math.cos(aNext) * 44;
        const base2Y = 400 + Math.sin(aNext) * 44;
        return (
          <polygon
            key={`ray-${idx}`}
            points={`${tipX},${tipY} ${base1X},${base1Y} ${base2X},${base2Y}`}
            fill="#F6DE86"
            opacity="0.16"
          />
        );
      })}
      <circle cx="400" cy="400" r="36" fill="none" stroke="#F6DE86" strokeWidth="1.2" opacity="0.24" />
    </svg>
  );
};

export const LacBirdDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center justify-center gap-4 ${className}`} aria-hidden="true">
    <div className="h-px flex-1 max-w-[160px] bg-gradient-to-r from-transparent to-[#D4AF37]/60" />
    <svg viewBox="0 0 64 24" className="h-5 w-14 text-[#D4AF37]">
      <path
        d="M32 3 C35 9, 39 12, 32 20 C25 12, 29 9, 32 3 Z"
        fill="currentColor"
        opacity="0.85"
      />
      <path
        d="M27 14 C21 9, 13 10, 4 14 C12 15, 20 16, 27 14 Z M37 14 C43 9, 51 10, 60 14 C52 15, 44 16, 37 14 Z"
        fill="currentColor"
        opacity="0.65"
      />
      <circle cx="32" cy="12" r="2" fill="#F8E79F" />
    </svg>
    <div className="h-px flex-1 max-w-[160px] bg-gradient-to-l from-transparent to-[#D4AF37]/60" />
  </div>
);

export const Emblem60Year: React.FC<{ className?: string; sizeClass?: string }> = ({
  className = '',
  sizeClass = 'w-56 h-56 sm:w-72 sm:h-72',
}) => {
  const uid = useId().replace(/:/g, '');
  const rimId = `goldRimRich-${uid}`;
  const faceId = `goldNumberFace-${uid}`;
  const coreId = `crimsonMedallion-${uid}`;
  const shadowId = `goldEmbossedShadow-${uid}`;

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${className}`}>
      {/* Ambient warm golden halo */}
      <div
        className="exhibition-glow-pulse absolute -inset-4 rounded-full bg-[radial-gradient(circle,rgba(246,222,134,0.22)_0%,rgba(212,175,55,0.06)_50%,transparent_72%)] pointer-events-none"
        aria-hidden="true"
      />

      <svg
        viewBox="0 0 320 320"
        className={`relative ${sizeClass} drop-shadow-[0_18px_42px_rgba(0,0,0,0.55)]`}
        aria-label="Biểu tượng số 60 năm kỷ niệm màu vàng kim nổi bật trên nền đỏ đô kết hợp họa tiết trống đồng"
      >
        <defs>
          <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF3BD" />
            <stop offset="28%" stopColor="#F0CE68" />
            <stop offset="55%" stopColor="#D4AF37" />
            <stop offset="82%" stopColor="#B8860B" />
            <stop offset="100%" stopColor="#F6DE86" />
          </linearGradient>
          <linearGradient id={faceId} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#FFF6CC" />
            <stop offset="30%" stopColor="#F6DE86" />
            <stop offset="60%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#8C6208" />
          </linearGradient>
          <radialGradient id={coreId} cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#B91C1C" />
            <stop offset="52%" stopColor="#7A0606" />
            <stop offset="88%" stopColor="#4A0303" />
            <stop offset="100%" stopColor="#2D0202" />
          </radialGradient>
          <filter id={shadowId} x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#1A0202" floodOpacity="0.65" />
          </filter>
        </defs>

        {/* Outer slow-rotating Dong Son ring */}
        <g className="dongson-slow-spin" style={{ transformOrigin: '160px 160px' }}>
          <circle
            cx="160"
            cy="160"
            r="150"
            fill="none"
            stroke={`url(#${rimId})`}
            strokeWidth="1"
            strokeDasharray="3 5"
            opacity="0.7"
          />
          {Array.from({ length: 24 }).map((_, idx) => {
            const angle = (idx * 15 * Math.PI) / 180;
            const x1 = 160 + Math.cos(angle) * 141;
            const y1 = 160 + Math.sin(angle) * 141;
            const x2 = 160 + Math.cos(angle) * 148;
            const y2 = 160 + Math.sin(angle) * 148;
            return (
              <line
                key={`outer-tick-${idx}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#F6DE86"
                strokeWidth="1.2"
                opacity="0.65"
              />
            );
          })}
        </g>

        {/* Deep layered crimson medallion */}
        <circle cx="160" cy="160" r="136" fill={`url(#${coreId})`} stroke={`url(#${rimId})`} strokeWidth="3.5" />
        <circle cx="160" cy="160" r="127" fill="none" stroke={`url(#${rimId})`} strokeWidth="0.9" opacity="0.7" />
        <circle cx="160" cy="160" r="112" fill="none" stroke="#F6DE86" strokeWidth="0.75" strokeDasharray="2 4" opacity="0.5" />

        {/* Stylized Dong Son sun rays inside medallion */}
        {Array.from({ length: 20 }).map((_, idx) => {
          const angle = (idx * 18 * Math.PI) / 180;
          const x1 = 160 + Math.cos(angle) * 98;
          const y1 = 160 + Math.sin(angle) * 98;
          const x2 = 160 + Math.cos(angle) * 110;
          const y2 = 160 + Math.sin(angle) * 110;
          return (
            <line
              key={`inner-ray-${idx}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#F6DE86"
              strokeWidth="1.3"
              opacity="0.55"
            />
          );
        })}

        {/* Symmetrical decorative laurel sprigs flanking bottom rim */}
        <path
          d="M84 226 C104 252, 130 264, 160 266 C190 264, 216 252, 236 226"
          fill="none"
          stroke={`url(#${rimId})`}
          strokeWidth="1.4"
          opacity="0.7"
        />

        {/* Five-point golden heritage star crowning the crest */}
        <polygon
          points="160,36 164.5,48.5 178,48.5 167,56 171,69 160,61 149,69 153,56 142,48.5 155.5,48.5"
          fill={`url(#${rimId})`}
          filter={`url(#${shadowId})`}
        />

        {/* Top curved heritage banner */}
        <text
          x="160"
          y="90"
          textAnchor="middle"
          fill="#F6DE86"
          opacity="0.92"
          style={{
            fontFamily: '"Be Vietnam Pro", sans-serif',
            fontWeight: 600,
            fontSize: '9.5px',
            letterSpacing: '3px',
          }}
        >
          THANH TRA CAND
        </text>

        {/* Prominent metallic gold 60 */}
        <text
          x="160"
          y="178"
          textAnchor="middle"
          fill={`url(#${faceId})`}
          stroke="#FFF8D6"
          strokeWidth="0.6"
          filter={`url(#${shadowId})`}
          style={{
            fontFamily: '"Noto Serif", Georgia, serif',
            fontWeight: 700,
            fontSize: '100px',
            letterSpacing: '-3px',
          }}
        >
          60
        </text>

        {/* Hairline separator below 60 */}
        <line x1="94" y1="194" x2="226" y2="194" stroke={`url(#${rimId})`} strokeWidth="1" opacity="0.75" />

        <text
          x="160"
          y="214"
          textAnchor="middle"
          fill="#FAF7EF"
          style={{
            fontFamily: '"Be Vietnam Pro", sans-serif',
            fontWeight: 600,
            fontSize: '12px',
            letterSpacing: '2.8px',
          }}
        >
          NĂM TRUYỀN THỐNG
        </text>

        <text
          x="160"
          y="236"
          textAnchor="middle"
          fill="#F6DE86"
          style={{
            fontFamily: '"JetBrains Mono", monospace',
            fontWeight: 600,
            fontSize: '11.5px',
            letterSpacing: '0.8px',
          }}
        >
          28/5/1967 – 28/5/2027
        </text>
      </svg>
    </div>
  );
};

const VIETNAM_MAINLAND_COORDS: [number, number][] = [
  [102.14, 22.40], // A Pa Chải (Điện Biên)
  [102.55, 22.65],
  [103.30, 22.82],
  [103.98, 22.52], // Lào Cai
  [104.60, 22.88],
  [105.32, 23.39], // Lũng Cú (Hà Giang - Cực Bắc)
  [106.05, 23.02],
  [106.72, 22.92], // Cao Bằng
  [106.78, 22.02], // Lạng Sơn
  [107.45, 21.65],
  [108.06, 21.50], // Móng Cái (Quảng Ninh)
  [107.35, 21.05], // Hạ Long
  [106.78, 20.72], // Hải Phòng
  [106.56, 20.22], // Nam Định
  [105.95, 19.78], // Thanh Hóa
  [105.72, 18.80], // Nghệ An
  [106.42, 18.08], // Hà Tĩnh
  [106.64, 17.48], // Quảng Bình
  [107.25, 16.92], // Quảng Trị
  [107.65, 16.56], // Thừa Thiên Huế
  [108.28, 16.12], // Đà Nẵng
  [108.85, 15.38], // Quảng Ngãi
  [109.22, 14.35], // Bình Định
  [109.25, 13.75], // Quy Nhơn
  [109.46, 12.89], // Mũi Đại Lãnh (Phú Yên - Cực Đông)
  [109.22, 12.15], // Nha Trang
  [109.18, 11.75], // Cam Ranh
  [109.02, 11.50], // Ninh Thuận
  [108.32, 10.92], // Bình Thuận
  [107.70, 10.55],
  [107.08, 10.34], // Vũng Tàu
  [106.78, 10.36], // Cần Giờ
  [106.52, 9.82],
  [106.05, 9.35],
  [105.45, 9.05],
  [104.73, 8.60], // Mũi Cà Mau (Cực Nam)
  [104.88, 9.25],
  [105.08, 9.98], // Rạch Giá
  [104.48, 10.38], // Hà Tiên
  [105.12, 10.75], // An Giang
  [105.82, 10.88],
  [105.92, 11.35], // Tây Ninh
  [106.58, 11.88], // Bình Phước
  [107.55, 12.30], // Đắk Nông
  [107.58, 13.45], // Đắk Lắk
  [107.52, 14.68], // Kon Tum
  [107.35, 15.55],
  [106.62, 16.58], // Lao Bảo
  [105.90, 17.42],
  [105.22, 18.38],
  [104.10, 19.38], // Kỳ Sơn
  [104.60, 20.15],
  [104.25, 20.85], // Mộc Châu
  [103.30, 21.15],
  [102.92, 21.40], // Điện Biên
  [102.42, 21.95],
];

function projectVietnamPoint(lon: number, lat: number): [number, number] {
  const x = 18 + (lon - 101.6) * 21.62;
  const y = 16 + (23.8 - lat) * 23.2;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

const VIETNAM_MAINLAND_PATH =
  VIETNAM_MAINLAND_COORDS.map(([lon, lat], idx) => {
    const [x, y] = projectVietnamPoint(lon, lat);
    return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
  }).join(' ') + ' Z';

export const VietnamMapIllustration: React.FC<{ className?: string }> = ({ className = '' }) => {
  return (
    <figure
      className={`group relative overflow-hidden rounded-2xl border border-[#D4AF37]/45 bg-white dark:bg-stone-900 shadow-sm ${className}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-stone-200/90 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 px-3.5 py-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8B0000] dark:text-amber-300">
          Bản đồ Việt Nam · 34 tỉnh, thành phố
        </span>
        <a
          href="#ban-do-so-viet-nam"
          className="text-[11px] font-semibold text-[#006837] dark:text-emerald-400 hover:underline whitespace-nowrap"
        >
          Phóng to &amp; tra cứu →
        </a>
      </div>

      <a
        href="#ban-do-so-viet-nam"
        aria-label="Chuyển tới khu vực Bản đồ số Việt Nam để phóng to và tra cứu 34 tỉnh, thành phố"
        className="block bg-[#EFF4F7] dark:bg-stone-950/70 p-2 sm:p-2.5 transition-colors hover:bg-[#E7EFF4] dark:hover:bg-stone-950"
      >
        <img
          src="/images/maps/ban-do-viet-nam-34-tinh.webp"
          alt="Bản đồ 34 tỉnh, thành phố Việt Nam sau sáp nhập, bao gồm đầy đủ quần đảo Hoàng Sa và Trường Sa – Nguồn: VnExpress"
          loading="lazy"
          decoding="async"
          className="mx-auto block w-full h-auto max-h-[520px] rounded-lg object-contain transition-transform duration-300 group-hover:scale-[1.015]"
        />
      </a>

      <figcaption className="border-t border-stone-200/80 dark:border-stone-800 bg-[#FAF7EF]/80 dark:bg-stone-950/80 px-3.5 py-2 text-center text-[11px] leading-relaxed text-stone-600 dark:text-stone-400">
        Bản đồ 34 tỉnh, thành phố Việt Nam (kèm quần đảo Hoàng Sa, Trường Sa).{' '}
        <span className="font-medium text-stone-700 dark:text-stone-300">
          Nguồn: VnExpress.
        </span>
      </figcaption>
    </figure>
  );
};

export const ArchivalSampleFrame: React.FC<{
  caption: string;
  label?: string;
  className?: string;
}> = ({ caption, label = 'Khung tư liệu mẫu – Chờ tác giả bổ sung ảnh chính thức', className = '' }) => (
  <div
    className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 dark:border-stone-700 bg-stone-100/80 dark:bg-stone-800/50 p-6 text-center ${className}`}
  >
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400">
      <Archive className="h-6 w-6" />
    </div>
    <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">{label}</p>
    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-stone-600 dark:text-stone-400">
      {caption}
    </p>
  </div>
);

export const VietnamRedFlagEmblem: React.FC<{ className?: string }> = ({ className = 'w-12 h-8' }) => (
  <svg
    viewBox="0 0 60 40"
    className={`rounded-sm shadow-sm ring-1 ring-[#F6DE86]/40 ${className}`}
    aria-label="Quốc kỳ nước Cộng hòa xã hội chủ nghĩa Việt Nam"
  >
    <rect width="60" height="40" fill="#DA251D" />
    <polygon
      points="30,8 33.4,18.2 44,18.2 35.4,24.4 38.6,34.6 30,28.4 21.4,34.6 24.6,24.4 16,18.2 26.6,18.2"
      fill="#FFCD00"
    />
  </svg>
);

export const CandDigitalPetitionSchematic: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <div
    className={`relative overflow-hidden rounded-xl border border-[#F6DE86]/35 bg-gradient-to-br from-[#2B0606] via-[#1B3B2B] to-[#0A2219] p-5 text-white ${className}`}
  >
    <svg
      viewBox="0 0 560 300"
      className="w-full h-auto"
      aria-label="Sơ đồ minh họa mô hình Tiếp công dân và Thanh tra số Công an nhân dân"
    >
      <defs>
        <linearGradient id="candGoldLine" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#F6DE86" stopOpacity="0.2" />
          <stop offset="50%" stopColor="#F6DE86" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#F6DE86" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      <rect
        x="8"
        y="8"
        width="544"
        height="284"
        rx="12"
        fill="none"
        stroke="#D4AF37"
        strokeOpacity="0.35"
        strokeWidth="1"
      />

      {/* Top banner */}
      <rect x="24" y="22" width="512" height="42" rx="6" fill="#7A0606" stroke="#D4AF37" strokeOpacity="0.45" />
      <text
        x="280"
        y="40"
        textAnchor="middle"
        fill="#F6DE86"
        style={{ fontFamily: '"Be Vietnam Pro", sans-serif', fontSize: '11px', fontWeight: 700, letterSpacing: '1.2px' }}
      >
        MÔ HÌNH MINH HỌA · ĐỊA ĐIỂM TIẾP CÔNG DÂN &amp; THANH TRA SỐ CAND
      </text>
      <text
        x="280"
        y="55"
        textAnchor="middle"
        fill="#FAF7EF"
        style={{ fontFamily: '"Be Vietnam Pro", sans-serif', fontSize: '9.5px', opacity: 0.85 }}
      >
        Căn cứ cập nhật: Luật Thanh tra 84/2025/QH15 · Luật 136/2025/QH15 · Thông tư 176/2026/TT-BCA
      </text>

      {/* Node 1: Citizen Reception */}
      <rect x="28" y="88" width="150" height="126" rx="8" fill="#0F2E23" stroke="#34D399" strokeOpacity="0.5" />
      <text x="103" y="112" textAnchor="middle" fill="#F6DE86" style={{ fontSize: '11px', fontWeight: 700 }}>
        1. TIẾP CÔNG DÂN
      </text>
      <text x="103" y="132" textAnchor="middle" fill="#D1FAE5" style={{ fontSize: '9.5px' }}>
        TT 131/2026/TT-BCA
      </text>
      <text x="103" y="152" textAnchor="middle" fill="#E7E5E4" style={{ fontSize: '9px' }}>
        Đón tiếp, hướng dẫn phân biệt
      </text>
      <text x="103" y="166" textAnchor="middle" fill="#E7E5E4" style={{ fontSize: '9px' }}>
        Khiếu nại · Tố cáo · Kiến nghị
      </text>
      <text x="103" y="180" textAnchor="middle" fill="#E7E5E4" style={{ fontSize: '9px' }}>
        Bảo vệ dữ liệu (91/2025/QH15)
      </text>
      <text x="103" y="200" textAnchor="middle" fill="#6EE7B7" style={{ fontSize: '8.5px', fontWeight: 600 }}>
        Công dân chủ động nhập liệu mẫu
      </text>

      {/* Arrow 1 -> 2 */}
      <line x1="180" y1="151" x2="204" y2="151" stroke="url(#candGoldLine)" strokeWidth="2" />
      <polygon points="204,146 212,151 204,156" fill="#F6DE86" />

      {/* Node 2: Digital Screening */}
      <rect x="212" y="88" width="144" height="126" rx="8" fill="#172A24" stroke="#F6DE86" strokeOpacity="0.55" />
      <text x="284" y="112" textAnchor="middle" fill="#F6DE86" style={{ fontSize: '11px', fontWeight: 700 }}>
        2. SÀNG LỌC &amp; PHÂN LOẠI
      </text>
      <text x="284" y="132" textAnchor="middle" fill="#FDE68A" style={{ fontSize: '9.5px' }}>
        TT 176/2026/TT-BCA
      </text>
      <text x="284" y="152" textAnchor="middle" fill="#E7E5E4" style={{ fontSize: '9px' }}>
        Kiểm tra thiếu sót (không tự bác)
      </text>
      <text x="284" y="166" textAnchor="middle" fill="#E7E5E4" style={{ fontSize: '9px' }}>
        Phát hiện trùng lặp, nhiều nội dung
      </text>
      <text x="284" y="180" textAnchor="middle" fill="#E7E5E4" style={{ fontSize: '9px' }}>
        Tách Tố cáo ≠ Tố giác tội phạm
      </text>
      <text x="284" y="200" textAnchor="middle" fill="#FCD34D" style={{ fontSize: '8.5px', fontWeight: 600 }}>
        Công nghệ gợi ý tham khảo
      </text>

      {/* Arrow 2 -> 3 */}
      <line x1="358" y1="151" x2="380" y2="151" stroke="url(#candGoldLine)" strokeWidth="2" />
      <polygon points="380,146 388,151 380,156" fill="#F6DE86" />

      {/* Node 3: Officer Review */}
      <rect x="388" y="88" width="144" height="126" rx="8" fill="#4C0909" stroke="#F6DE86" strokeOpacity="0.65" />
      <text x="460" y="112" textAnchor="middle" fill="#F6DE86" style={{ fontSize: '11px', fontWeight: 700 }}>
        3. CÁN BỘ XÁC NHẬN
      </text>
      <text x="460" y="132" textAnchor="middle" fill="#FECACA" style={{ fontSize: '9.5px' }}>
        Đúng thẩm quyền luật định
      </text>
      <text x="460" y="152" textAnchor="middle" fill="#FAF7EF" style={{ fontSize: '9px' }}>
        Tiếp nhận ≠ Thụ lý giải quyết
      </text>
      <text x="460" y="166" textAnchor="middle" fill="#FAF7EF" style={{ fontSize: '9px' }}>
        Chuyển đơn / Yêu cầu bổ sung
      </text>
      <text x="460" y="180" textAnchor="middle" fill="#FAF7EF" style={{ fontSize: '9px' }}>
        Đồng bộ tiến độ tra cứu mẫu
      </text>
      <text x="460" y="200" textAnchor="middle" fill="#FDE68A" style={{ fontSize: '8.5px', fontWeight: 600 }}>
        Con người giữ quyền quyết định
      </text>

      {/* Footer note inside schematic */}
      <rect x="28" y="232" width="504" height="44" rx="6" fill="#000000" fillOpacity="0.35" stroke="#D4AF37" strokeOpacity="0.28" />
      <text x="280" y="250" textAnchor="middle" fill="#F6DE86" style={{ fontSize: '9.5px', fontWeight: 600 }}>
        KHUNG ĐỒ HỌA NGHIỆP VỤ THANH TRA CAND · CHỜ TÁC GIẢ BỔ SUNG ẢNH ĐỊA ĐIỂM TIẾP CÔNG DÂN THỰC TẾ
      </text>
      <text x="280" y="266" textAnchor="middle" fill="#D6D3D1" style={{ fontSize: '8.8px' }}>
        Sản phẩm dự thi mô phỏng · Không sử dụng ảnh văn phòng nước ngoài · Có thể tải ảnh thật trong Chế độ biên tập tác giả
      </text>
    </svg>
  </div>
);

export const CitationLink: React.FC<{ refId: string; tag: string }> = ({ refId, tag }) => (
  <Link
    to={`/tai-lieu?ref=${refId}`}
    className="inline-flex items-center px-1.5 py-0.5 text-xs font-mono font-semibold text-[#800000] dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 rounded transition-colors mx-0.5"
    title={`Mở tài liệu tham khảo ${tag}`}
  >
    {tag}
  </Link>
);
