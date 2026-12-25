import {
  CaseDomain,
  CaseStatus,
  MockCase,
  PetitionType,
} from '../types';

export interface CountdownParts {
  isCelebrationActive: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/**
 * Tính đồng hồ đếm ngược đến 00:00:00 ngày 28/05/2027 theo múi giờ Việt Nam (UTC+7).
 * Mốc UTC tương ứng: 2027-05-27T17:00:00Z.
 */
export function getVietnamCountdown(nowMs: number = Date.now()): CountdownParts {
  const targetUtcMs = Date.UTC(2027, 4, 27, 17, 0, 0); // 28/05/2027 00:00:00 UTC+7
  const diff = targetUtcMs - nowMs;

  if (diff <= 0) {
    return {
      isCelebrationActive: true,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    isCelebrationActive: false,
    days,
    hours,
    minutes,
    seconds,
  };
}

export interface AiSuggestionResult {
  summary: string;
  missingFields: string[];
  suggestedType: PetitionType;
  suggestedDomain: CaseDomain;
  suggestedDepartment: string;
  duplicateMatchCode: string | null;
  rationale: string;
  legalNote: string;
  workflowDistinctionNote: string;
  hasCriminalSign: boolean;
  recommendedInitialStatus: CaseStatus;
}

/**
 * Bộ phân tích gợi ý phân loại hồ sơ mẫu hoàn toàn cục bộ (không gọi AI bên ngoài).
 * Kết quả chỉ mang tính hỗ trợ tham khảo để cán bộ xem xét, quyết định.
 * Phân biệt rõ: Tiếp nhận đơn ≠ Thụ lý giải quyết; Tố cáo ≠ Tố giác, tin báo về tội phạm.
 * Không tự động từ chối đơn chưa đầy đủ thông tin (đề xuất trạng thái "Cần bổ sung thông tin").
 */
export function analyzeDraftPetition(
  input: {
    selectedType: PetitionType;
    title: string;
    content: string;
    request: string;
    location: string;
    relatedParty: string;
    occurredAt: string;
  },
  existingCases: MockCase[]
): AiSuggestionResult {
  const text = `${input.title} ${input.content} ${input.request} ${input.relatedParty}`.toLowerCase();

  const missingFields: string[] = [];
  if (!input.title.trim()) missingFields.push('Tiêu đề vụ việc mẫu');
  if (!input.occurredAt.trim() || input.occurredAt.toLowerCase().includes('chưa ghi')) {
    missingFields.push('Thời gian xảy ra giả định');
  }
  if (!input.location.trim() || input.location.toLowerCase().includes('chưa ghi')) {
    missingFields.push('Địa điểm giả định');
  }
  if (!input.relatedParty.trim() || input.relatedParty.toLowerCase().includes('chưa nêu')) {
    missingFields.push('Cơ quan, tổ chức hoặc cá nhân liên quan giả định');
  }
  if (input.content.trim().length < 20) missingFields.push('Mô tả chi tiết nội dung sự việc');
  if (!input.request.trim()) missingFields.push('Yêu cầu, đề nghị cụ thể');

  const hasCriminalSign =
    text.includes('dấu hiệu tội phạm') ||
    text.includes('tố giác') ||
    text.includes('lừa đảo') ||
    text.includes('chiếm đoạt') ||
    text.includes('giả mạo') ||
    text.includes('hình sự');

  let suggestedType: PetitionType = input.selectedType;
  let legalNote =
    'Tham chiếu Luật Tiếp công dân 42/2013/QH13 (sửa đổi bởi Luật 136/2025/QH15), Nghị định 154/2026/NĐ-CP, Thông tư 131/2026/TT-BCA và Thông tư 176/2026/TT-BCA.';

  if (hasCriminalSign) {
    suggestedType = 'Tố cáo';
    legalNote =
      'CẢNH BÁO PHÂN ĐỊNH: Nội dung có dấu hiệu tội phạm cần tách biệt TỐ CÁO (Luật Tố cáo 25/2018/QH14 sửa đổi 136/2025/QH15) với TỐ GIÁC, TIN BÁO VỀ TỘI PHẠM (Bộ luật Tố tụng hình sự 101/2015/QH13 sửa đổi – chờ đối chiếu điều khoản gốc) và Thông tư 176/2026/TT-BCA.';
  } else if (
    text.includes('quyết định xử phạt') ||
    text.includes('từ chối') ||
    text.includes('xem xét lại') ||
    text.includes('khiếu nại')
  ) {
    suggestedType = 'Khiếu nại';
    legalNote =
      'Viện dẫn tham khảo: Luật Khiếu nại 02/2011/QH13 (sửa đổi bởi Luật 136/2025/QH15), Nghị định 124/2020/NĐ-CP (sửa đổi NĐ 155/2026/NĐ-CP), Thông tư 172/2026/TT-BCA và Thông tư 176/2026/TT-BCA.';
  } else if (
    text.includes('tố cáo') ||
    text.includes('nhũng nhiễu') ||
    text.includes('phiền hà') ||
    text.includes('vi phạm kỷ luật')
  ) {
    suggestedType = 'Tố cáo';
    legalNote =
      'Viện dẫn tham khảo: Luật Tố cáo 25/2018/QH14 (sửa đổi bởi Luật 136/2025/QH15), Nghị định 22/2019/NĐ-CP (sửa đổi NĐ 224/2025/NĐ-CP), Nghị định 156/2026/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15.';
  } else if (
    text.includes('kiến nghị') ||
    text.includes('đề xuất') ||
    text.includes('bổ sung quy trình') ||
    text.includes('cải thiện')
  ) {
    suggestedType = 'Kiến nghị';
    legalNote =
      'Viện dẫn tham khảo: Luật Tiếp công dân 42/2013/QH13 (sửa đổi Luật 136/2025/QH15), Nghị định 154/2026/NĐ-CP, Thông tư 131/2026/TT-BCA và Thông tư 176/2026/TT-BCA.';
  } else if (
    text.includes('phản ánh') ||
    text.includes('lấn chiếm') ||
    text.includes('bất cập') ||
    text.includes('tiếng ồn')
  ) {
    suggestedType = 'Phản ánh';
    legalNote =
      'Viện dẫn tham khảo: Luật Tiếp công dân 42/2013/QH13 (sửa đổi Luật 136/2025/QH15), Thông tư 131/2026/TT-BCA và Thông tư 176/2026/TT-BCA.';
  }

  let suggestedDomain: CaseDomain = 'Quản lý hành chính về trật tự xã hội';
  let suggestedDepartment = 'Đội Nghiệp vụ Quản lý Hành chính (Giả lập)';

  if (hasCriminalSign) {
    suggestedDomain = 'Quản lý hành chính về trật tự xã hội';
    suggestedDepartment = 'Cơ quan Cảnh sát điều tra có thẩm quyền (Đề xuất chuyển tiếp giả lập)';
  } else if (text.includes('giao thông') || text.includes('xử phạt') || text.includes('camera') || text.includes('làn')) {
    suggestedDomain = 'Trật tự, an toàn giao thông';
    suggestedDepartment = 'Tổ Thanh tra chuyên ngành Giao thông (Giả lập)';
  } else if (text.includes('cư trú') || text.includes('căn cước') || text.includes('thường trú')) {
    suggestedDomain = 'Cư trú và căn cước';
    suggestedDepartment = 'Tổ Thanh tra Hành chính & Cư trú (Giả lập)';
  } else if (text.includes('phòng cháy') || text.includes('pccc') || text.includes('thoát hiểm') || text.includes('chữa cháy')) {
    suggestedDomain = 'Phòng cháy, chữa cháy';
    suggestedDepartment = 'Tổ Thanh tra An toàn PCCC (Giả lập)';
  } else if (text.includes('ứng xử') || text.includes('điều lệnh') || text.includes('phiền hà') || text.includes('kỷ luật')) {
    suggestedDomain = 'Điều lệnh và kỷ luật công vụ';
    suggestedDepartment = 'Tổ Giải quyết Khiếu tố & Kỷ luật (Giả lập)';
  } else if (text.includes('tiếp công dân') || text.includes('người cao tuổi') || text.includes('biểu mẫu')) {
    suggestedDomain = 'Thủ tục tiếp công dân';
    suggestedDepartment = 'Bộ phận Tiếp công dân Trung tâm (Giả lập)';
  }

  // Check duplicate similarity against existing mock cases by domain + shared keywords
  let duplicateMatchCode: string | null = null;
  const keywords = input.title
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 3);

  for (const existing of existingCases) {
    if (existing.domain === suggestedDomain) {
      const existingLower = existing.title.toLowerCase();
      const overlap = keywords.filter((kw) => existingLower.includes(kw));
      if (overlap.length >= 2) {
        duplicateMatchCode = existing.caseCode;
        break;
      }
    }
  }

  const trimmedTitle = input.title.trim() || 'Hồ sơ mẫu chưa đặt tiêu đề';
  const summary = `Hồ sơ đề cập nội dung "${trimmedTitle}" thuộc nhóm lĩnh vực "${suggestedDomain}", dự kiến hướng xử lý tham khảo tại ${suggestedDepartment}.`;

  const workflowDistinctionNote = hasCriminalSign
    ? 'Lưu ý nghiệp vụ: Cần tách riêng xử lý theo quy trình tiếp nhận tố giác, tin báo về tội phạm để chuyển Cơ quan điều tra; không giải quyết như tố cáo hành chính thông thường.'
    : missingFields.length > 0
    ? 'Lưu ý nghiệp vụ: Hồ sơ thiếu thông tin được đặt ở trạng thái "Cần bổ sung thông tin" để cán bộ hướng dẫn công dân bổ sung — KHÔNG tự động từ chối.'
    : 'Lưu ý nghiệp vụ: Tiếp nhận đơn ≠ Thụ lý giải quyết. Cán bộ có thẩm quyền sẽ kiểm tra điều kiện thụ lý theo Thông tư 172/2026/TT-BCA / 176/2026/TT-BCA trước khi quyết định.';

  const recommendedInitialStatus: CaseStatus =
    missingFields.length > 0 ? 'Cần bổ sung thông tin' : 'Đã tạo hồ sơ mẫu';

  const rationale = `Phân tích cụm từ khóa cho thấy hồ sơ khớp với đặc trưng của "${suggestedType}" và lĩnh vực "${suggestedDomain}". ${
    duplicateMatchCode
      ? `Phát hiện dấu hiệu tương đồng từ khóa với hồ sơ mẫu ${duplicateMatchCode} để cán bộ đối chiếu tránh trùng lặp.`
      : 'Chưa phát hiện hồ sơ mẫu trùng lặp trực tiếp trong danh sách hiện tại.'
  }`;

  return {
    summary,
    missingFields,
    suggestedType,
    suggestedDomain,
    suggestedDepartment,
    duplicateMatchCode,
    rationale,
    legalNote,
    workflowDistinctionNote,
    hasCriminalSign,
    recommendedInitialStatus,
  };
}

export function generateNextCaseCode(existingCases: MockCase[]): string {
  let maxSeq = 0;
  for (const item of existingCases) {
    const match = item.caseCode.match(/DEMO-TT-2027-(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxSeq) maxSeq = num;
    }
  }
  return `DEMO-TT-2027-${String(maxSeq + 1).padStart(6, '0')}`;
}

export interface DashboardMetrics {
  total: number;
  khieuNai: number;
  toCao: number;
  kienNghiPhanAnh: number;
  inProgress: number;
  completed: number;
  nearDeadline: number;
  overdue: number;
  satisfactionPercent: number;
  averageRating: number;
  ratedCount: number;
  byTypeData: { name: string; value: number }[];
  byStatusData: { status: string; count: number }[];
  monthlyData: { month: string; received: number; completed: number }[];
  progressTrendData: { month: string; completionRate: number }[];
  ratingBreakdownData: { stars: string; count: number }[];
}

const COMPLETED_STATUSES: CaseStatus[] = ['Đã có kết quả', 'Hoàn thành'];

/**
 * Tính toán toàn bộ KPI và dữ liệu biểu đồ thống nhất từ một mảng hồ sơ duy nhất.
 */
export function computeDashboardMetrics(cases: MockCase[]): DashboardMetrics {
  const total = cases.length;
  const khieuNai = cases.filter((c) => c.petitionType === 'Khiếu nại').length;
  const toCao = cases.filter((c) => c.petitionType === 'Tố cáo').length;
  const kienNghi = cases.filter((c) => c.petitionType === 'Kiến nghị').length;
  const phanAnh = cases.filter((c) => c.petitionType === 'Phản ánh').length;
  const kienNghiPhanAnh = kienNghi + phanAnh;

  const completed = cases.filter((c) => COMPLETED_STATUSES.includes(c.status)).length;
  const inProgress = total - completed;
  const nearDeadline = cases.filter((c) => c.isNearDeadline && !COMPLETED_STATUSES.includes(c.status)).length;
  const overdue = cases.filter((c) => c.isOverdue && !COMPLETED_STATUSES.includes(c.status)).length;

  const rated = cases.filter((c) => typeof c.satisfactionRating === 'number');
  const ratedCount = rated.length;
  const sumRating = rated.reduce((acc, c) => acc + (c.satisfactionRating || 0), 0);
  const averageRating = ratedCount > 0 ? Number((sumRating / ratedCount).toFixed(1)) : 0;
  const satisfiedCount = rated.filter((c) => (c.satisfactionRating || 0) >= 4).length;
  const satisfactionPercent = ratedCount > 0 ? Math.round((satisfiedCount / ratedCount) * 100) : 0;

  const byTypeData = [
    { name: 'Khiếu nại', value: khieuNai },
    { name: 'Tố cáo', value: toCao },
    { name: 'Kiến nghị', value: kienNghi },
    { name: 'Phản ánh', value: phanAnh },
  ];

  const statusOrder: CaseStatus[] = [
    'Đã tạo hồ sơ mẫu',
    'Chờ kiểm tra',
    'Đã phân loại',
    'Đã chuyển bộ phận phụ trách',
    'Đang xem xét',
    'Cần bổ sung thông tin',
    'Đã có kết quả',
    'Hoàn thành',
  ];

  const byStatusData = statusOrder.map((st) => ({
    status: st,
    count: cases.filter((c) => c.status === st).length,
  }));

  // Group by month from DD/MM/YYYY
  const monthMap = new Map<string, { received: number; completed: number; order: number }>();
  for (const c of cases) {
    const parts = c.createdAt.split('/');
    const month = parts.length >= 2 ? parts[1] : '12';
    const year = parts.length >= 3 ? parts[2] : '2026';
    const label = `T${parseInt(month, 10)}/${year}`;
    const order = parseInt(year, 10) * 100 + parseInt(month, 10);
    const current = monthMap.get(label) || { received: 0, completed: 0, order };
    current.received += 1;
    if (COMPLETED_STATUSES.includes(c.status)) {
      current.completed += 1;
    }
    monthMap.set(label, current);
  }

  const sortedMonths = Array.from(monthMap.entries()).sort((a, b) => a[1].order - b[1].order);
  const monthlyData = sortedMonths.map(([month, v]) => ({
    month,
    received: v.received,
    completed: v.completed,
  }));

  const progressTrendData = sortedMonths.map(([month, v]) => ({
    month,
    completionRate: v.received > 0 ? Math.round((v.completed / v.received) * 100) : 0,
  }));

  const ratingBreakdownData = [5, 4, 3, 2, 1].map((star) => ({
    stars: `${star} sao`,
    count: rated.filter((c) => c.satisfactionRating === star).length,
  }));

  return {
    total,
    khieuNai,
    toCao,
    kienNghiPhanAnh,
    inProgress,
    completed,
    nearDeadline,
    overdue,
    satisfactionPercent,
    averageRating,
    ratedCount,
    byTypeData,
    byStatusData,
    monthlyData,
    progressTrendData,
    ratingBreakdownData,
  };
}
