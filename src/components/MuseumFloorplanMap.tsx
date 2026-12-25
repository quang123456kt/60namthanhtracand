import React from 'react';
import { ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import { MuseumGalleryRoom } from '../types';

interface MuseumFloorplanMapProps {
  rooms: MuseumGalleryRoom[];
  activeRoomId: MuseumGalleryRoom['id'];
  onSelectRoom: (roomId: MuseumGalleryRoom['id']) => void;
}

export const MuseumFloorplanMap: React.FC<MuseumFloorplanMapProps> = ({
  rooms,
  activeRoomId,
  onSelectRoom,
}) => {
  const activeIdx = rooms.findIndex((r) => r.id === activeRoomId);
  const activeRoom = rooms[activeIdx] ?? rooms[0];

  return (
    <section
      aria-label="Bản đồ tham quan Bảo tàng truyền thống số 6 phòng"
      className="rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-stone-900 p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#B91C1C] dark:text-amber-400">
            <Compass className="h-4 w-4" />
            Bản đồ tham quan không gian bảo tàng
          </p>
          <h2 className="mt-1 font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
            Sơ đồ 6 phòng trưng bày truyền thống &amp; chuyển đổi số
          </h2>
        </div>

        {/* Prev / Next room navigation */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={activeIdx <= 0}
            onClick={() => activeIdx > 0 && onSelectRoom(rooms[activeIdx - 1].id)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <ChevronLeft className="h-4 w-4" />
            Phòng trước
          </button>
          <span className="px-2 font-mono text-xs font-bold text-[#800000] dark:text-amber-300 tabular-nums whitespace-nowrap">
            Phòng {activeIdx + 1}/{rooms.length}
          </span>
          <button
            type="button"
            disabled={activeIdx >= rooms.length - 1}
            onClick={() => activeIdx < rooms.length - 1 && onSelectRoom(rooms[activeIdx + 1].id)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#800000] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#660000] disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            Phòng tiếp theo
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive Architectural Floorplan + Room Selector */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* SVG Architectural Map */}
        <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF7EF] dark:bg-stone-950 p-3 sm:p-4">
          <svg
            viewBox="0 0 560 360"
            className="w-full h-auto"
            role="img"
            aria-label="Bản đồ tương tác 6 phòng trưng bày Bảo tàng 60 năm Thanh tra Công an nhân dân"
          >
            {/* Outer architectural gallery walls */}
            <rect
              x="16"
              y="16"
              width="528"
              height="328"
              rx="14"
              fill="none"
              stroke="#D4AF37"
              strokeWidth="1.2"
              opacity="0.65"
            />
            <rect
              x="24"
              y="24"
              width="512"
              height="312"
              rx="10"
              fill="none"
              stroke="#D6CEBE"
              strokeWidth="0.8"
              className="dark:stroke-stone-800"
            />

            {/* Curatorial visitor loop connecting Room 1 -> 2 -> 3 -> 4 -> 5 -> 6 */}
            <path
              d="M 110 120 L 280 80 L 450 120 L 450 260 L 280 300 L 110 260"
              fill="none"
              stroke="#D4AF37"
              strokeWidth="2.2"
              strokeDasharray="6 5"
              opacity="0.8"
            />

            {/* Central Rotunda Court: Official Emblem + 60 năm */}
            <circle
              cx="280"
              cy="190"
              r="52"
              fill="#800000"
              fillOpacity="0.1"
              stroke="#D4AF37"
              strokeWidth="1.4"
            />
            <circle
              cx="280"
              cy="190"
              r="42"
              fill="none"
              stroke="#B91C1C"
              strokeWidth="0.8"
              strokeDasharray="3 3"
              opacity="0.7"
            />
            <image
              href="/images/branding/thanh-tra-bo-cong-an.webp"
              x="257"
              y="150"
              width="46"
              height="52"
              preserveAspectRatio="xMidYMid meet"
              opacity="0.95"
            />
            <text
              x="280"
              y="214"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="currentColor"
              className="font-editorial text-[#800000] dark:text-amber-300"
            >
              60 NĂM
            </text>
            <text
              x="280"
              y="225"
              textAnchor="middle"
              fontSize="7.5"
              fontWeight="600"
              fill="currentColor"
              className="text-stone-600 dark:text-stone-400"
            >
              1967 – 2027
            </text>

            {/* Interactive Room Nodes */}
            {rooms.map((room) => {
              const isActive = room.id === activeRoom.id;
              const cx = room.mapPosition.x;
              const cy = room.mapPosition.y;

              return (
                <g
                  key={room.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Chọn ${room.title}`}
                  onClick={() => onSelectRoom(room.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRoom(room.id);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {/* Room footprint pavilion */}
                  <rect
                    x={cx - 72}
                    y={cy - 32}
                    width="144"
                    height="64"
                    rx="10"
                    fill={isActive ? (room.themeColor === 'emerald' ? '#124734' : '#800000') : '#FFFFFF'}
                    stroke={isActive ? '#F6DE86' : '#D6CEBE'}
                    strokeWidth={isActive ? '2.5' : '1.2'}
                    className={isActive ? '' : 'dark:fill-stone-900 dark:stroke-stone-700 hover:stroke-[#B91C1C]'}
                  />

                  {/* Room number badge circle */}
                  <circle
                    cx={cx - 48}
                    cy={cy}
                    r="14"
                    fill={isActive ? '#F6DE86' : '#B91C1C'}
                    fillOpacity={isActive ? '1' : '0.12'}
                  />
                  <text
                    x={cx - 48}
                    y={cy + 4}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill={isActive ? '#1C1917' : '#800000'}
                    className={isActive ? '' : 'font-mono dark:fill-amber-300'}
                  >
                    {room.roomNumber}
                  </text>

                  {/* Room label using crisp shortLabel (full title appears in directory & aria-label) */}
                  <text
                    x={cx - 26}
                    y={cy - 7}
                    fontSize="9.5"
                    fontWeight="700"
                    fill={isActive ? '#FAF7EF' : 'currentColor'}
                    className={isActive ? '' : 'text-stone-900 dark:text-stone-100'}
                  >
                    {`Phòng ${Number(room.roomNumber)}`}
                  </text>
                  <text
                    x={cx - 26}
                    y={cy + 8}
                    fontSize={room.shortLabel.length > 14 ? '8' : '9.5'}
                    fontWeight="600"
                    fill={isActive ? '#FDE68A' : '#44403C'}
                    className={isActive ? '' : 'dark:fill-stone-300'}
                  >
                    {room.shortLabel}
                  </text>
                  <text
                    x={cx - 26}
                    y={cy + 21}
                    fontSize="7.5"
                    fill={isActive ? '#E7E5E4' : '#78716C'}
                    className="font-mono"
                  >
                    {room.periodSpan}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Accessible 6-Room Directory List */}
        <div className="lg:col-span-5 divide-y divide-stone-200 dark:divide-stone-800 border-y border-stone-200 dark:border-stone-800">
          {rooms.map((room) => {
            const isActive = room.id === activeRoom.id;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => onSelectRoom(room.id)}
                className={`w-full text-left py-3 px-3 transition-colors flex items-start justify-between gap-3 ${
                  isActive
                    ? room.themeColor === 'emerald'
                      ? 'bg-[#124734] text-white'
                      : 'bg-[#800000] text-white'
                    : 'hover:bg-stone-100 dark:hover:bg-stone-800/70 text-stone-800 dark:text-stone-200'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-mono opacity-85">
                    <span>{room.roomNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{room.periodSpan}</span>
                  </div>
                  <div className="mt-0.5 text-sm font-semibold leading-snug">
                    {room.title}
                  </div>
                </div>
                <span
                  className={`shrink-0 self-center text-xs font-medium ${
                    isActive ? 'text-[#F6DE86]' : 'text-stone-400'
                  }`}
                >
                  {isActive ? 'Đang xem' : 'Vào phòng'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
