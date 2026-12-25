import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export interface TourStop {
  stepNumber: number;
  title: string;
  description: string;
  route: string;
  actionHint: string;
  onEnter?: () => void;
}

export const JudgeTourBar: React.FC = () => {
  const { tourActive, tourStep, setTourStep, startTour, stopTour, setRoleView } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [paused, setPaused] = useState(false);
  const autoLaunchedRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('judge') === '1' && !autoLaunchedRef.current) {
      autoLaunchedRef.current = true;
      if (!tourActive) {
        startTour();
      }
    }
  }, [location.search, tourActive, startTour]);

  const stops: TourStop[] = [
    {
      stepNumber: 1,
      title: '1. Giới thiệu hành trình 60 năm (1967–2027)',
      description:
        'Khám phá dòng thời gian tương tác 8 giai đoạn và dấu mốc ngày 28/5/1967 Bộ trưởng Trần Quốc Hoàn ký Quyết định 295/QĐ-BCA thành lập Ban Thanh tra Bộ Công an.',
      route: '/dau-an-60-nam',
      actionHint: 'Xem chi tiết từng giai đoạn và bấm ký hiệu [03] để kiểm tra nguồn tài liệu.',
    },
    {
      stepNumber: 2,
      title: '2. Khám phá Thư viện tài liệu số',
      description:
        'Trưng bày đa phương tiện và Danh mục tài liệu tham khảo khoa học gồm 8 nhóm, hỗ trợ đọc PDF, mã QR, sách điện tử lật trang và trích xuất Word/PDF.',
      route: '/thu-vien-so',
      actionHint: 'Thử chế độ Sách điện tử lật trang hoặc xem Danh mục tài liệu tham khảo.',
    },
    {
      stepNumber: 3,
      title: '3. Giới thiệu Sáng kiến chuyển đổi số',
      description:
        'Mô hình "Thanh tra số – Kết nối với Nhân dân" với sơ đồ quy trình 10 bước, bảng so sánh phương thức truyền thống và yêu cầu bảo vệ dữ liệu cá nhân.',
      route: '/sang-kien',
      actionHint: 'Quan sát sơ đồ quy trình tương tác và 11 mục thuyết minh sáng kiến.',
    },
    {
      stepNumber: 4,
      title: '4. Trải nghiệm tạo một đơn mẫu (Công dân)',
      description:
        'Trình diễn quy trình 5 bước tiếp nhận khiếu nại, tố cáo, kiến nghị, phản ánh với bộ dữ liệu giả lập an toàn và công cụ phân biệt loại đơn cho người cao tuổi.',
      route: '/tiep-nhan',
      actionHint: 'Chọn loại đơn, bộ hồ sơ mẫu và hoàn thành tạo mã hồ sơ DEMO-TT-2027-XXXXXX.',
      onEnter: () => setRoleView('citizen'),
    },
    {
      stepNumber: 5,
      title: '5. Xem hệ thống hỗ trợ phân loại',
      description:
        'Tại Bước 4 của quy trình tiếp nhận, hệ thống hiển thị hai cột: nội dung đơn mẫu bên trái và kết quả kiểm tra trường thiếu, gợi ý phân loại, cảnh báo trùng lặp bên phải.',
      route: '/tiep-nhan?demoStep=4',
      actionHint: 'Mọi gợi ý đều kèm căn cứ pháp luật tham khảo và do cán bộ có thẩm quyền quyết định.',
    },
    {
      stepNumber: 6,
      title: '6. Chuyển sang giao diện Cán bộ',
      description:
        'Chuyển đổi góc nhìn sang Dashboard quản lý nghiệp vụ mô phỏng để theo dõi toàn bộ hồ sơ giả lập từ cùng một cơ sở dữ liệu phiên.',
      route: '/can-bo',
      actionHint: 'Quan sát bảng 24+ hồ sơ giả lập và các thẻ KPI đồng bộ.',
      onEnter: () => setRoleView('officer'),
    },
    {
      stepNumber: 7,
      title: '7. Thực hiện phân công xử lý mẫu',
      description:
        'Cán bộ kiểm tra gợi ý phân loại, điều chỉnh đơn vị phụ trách, cập nhật trạng thái (ví dụ: Đang xem xét / Đã có kết quả) và lưu nhật ký thao tác.',
      route: '/can-bo?action=inspect-first',
      actionHint: 'Bấm "Xem & xử lý" ở dòng đầu tiên để thử cập nhật trạng thái hồ sơ.',
    },
    {
      stepNumber: 8,
      title: '8. Quay lại Tra cứu tiến độ (Công dân)',
      description:
        'Sau khi cán bộ cập nhật trạng thái, giao diện tra cứu của công dân hiển thị ngay tiến độ mới theo dòng thời gian 8 bước và cho phép đánh giá 1–5 sao.',
      route: '/tra-cuu',
      actionHint: 'Chọn mã DEMO-TT-2027-000001 hoặc mã vừa cập nhật để xem đồng bộ tức thì.',
      onEnter: () => setRoleView('citizen'),
    },
    {
      stepNumber: 9,
      title: '9. Xem báo cáo thống kê tổng hợp',
      description:
        'Kiểm tra 5 biểu đồ trực quan (tròn, cột, đường tiến độ, trạng thái, hài lòng) được tính toán thống nhất và hỗ trợ xuất báo cáo Excel/PDF tiếng Việt.',
      route: '/can-bo?tab=charts',
      actionHint: 'Tất cả số liệu đều gắn nhãn rõ ràng "Dữ liệu giả lập".',
      onEnter: () => setRoleView('officer'),
    },
    {
      stepNumber: 10,
      title: '10. Kết thúc bằng thông điệp của tác giả',
      description:
        'Lời tri ân các thế hệ cán bộ Thanh tra Công an nhân dân, tâm huyết tham gia cuộc thi và cam kết sử dụng nguồn tài liệu công khai, trung thực.',
      route: '/tac-gia',
      actionHint: 'Hoàn tất chuyến tham quan trình diễn 3–5 phút dành cho Ban Giám khảo.',
    },
  ];

  useEffect(() => {
    if (!tourActive) return;
    const current = stops[tourStep];
    if (current) {
      current.onEnter?.();
      navigate(current.route);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourActive, tourStep]);

  useEffect(() => {
    if (!tourActive || paused) return;
    const timer = window.setInterval(() => {
      setTourStep(tourStep < stops.length - 1 ? tourStep + 1 : 0);
    }, 24000); // ~4 minutes total for 10 steps
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourActive, paused, tourStep]);

  if (!tourActive) return null;

  const current = stops[tourStep];

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-2rem)] max-w-3xl rounded-2xl border border-amber-500/40 bg-[#1C1917] text-[#FAF7EF] shadow-2xl p-4 sm:p-5 no-print"
      role="region"
      aria-label="Chế độ trình diễn dành cho Ban Giám khảo"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-700 pb-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#F6DE86]">
          <span>CHẾ ĐỘ TRÌNH DIỄN DÀNH CHO BAN GIÁM KHẢO</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Bước {current.stepNumber}/{stops.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-800 px-2.5 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700 transition-colors"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? 'Tiếp tục' : 'Tạm dừng'}
          </button>
          <button
            type="button"
            onClick={stopTour}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-800 px-2.5 py-1.5 text-xs font-medium text-stone-200 hover:bg-red-900/60 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            Thoát
          </button>
        </div>
      </div>

      <div className="mt-3">
        <h3 className="text-sm sm:text-base font-semibold text-white">{current.title}</h3>
        <p className="mt-1 text-xs sm:text-sm text-stone-300 leading-relaxed">{current.description}</p>
        <p className="mt-1 text-xs text-amber-300/90">Gợi ý thao tác: {current.actionHint}</p>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setTourStep(Math.max(0, tourStep - 1))}
          disabled={tourStep === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 px-3 py-1.5 text-xs font-medium disabled:opacity-40 hover:bg-stone-800 transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Quay lại
        </button>

        <div className="hidden sm:flex items-center gap-1">
          {stops.map((s, idx) => (
            <button
              key={s.stepNumber}
              type="button"
              onClick={() => setTourStep(idx)}
              aria-label={`Đến bước ${s.stepNumber}`}
              className={`h-2 rounded-full transition-all ${
                idx === tourStep ? 'w-6 bg-[#D4AF37]' : 'w-2 bg-stone-600 hover:bg-stone-500'
              }`}
            />
          ))}
        </div>

        {tourStep < stops.length - 1 ? (
          <button
            type="button"
            onClick={() => setTourStep(tourStep + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#B91C1C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#991B1B] transition-colors"
          >
            Tiếp theo
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={stopTour}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#124734] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3325] transition-colors"
          >
            Hoàn thành trình diễn
          </button>
        )}
      </div>
    </div>
  );
};
