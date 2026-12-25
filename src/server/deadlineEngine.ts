import type { DeadlineRuleRecord, HolidayCalendarRecord } from './types.ts';

/**
 * Múi giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7) không có DST.
 */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export const TRANSITION_2027_DATE = '2027-03-01';

export const DEFAULT_HOLIDAYS_VN: readonly HolidayCalendarRecord[] = [
  { holidayDate: '2026-01-01', label: 'Tết Dương lịch 2026', year: 2026 },
  { holidayDate: '2026-02-16', label: 'Nghỉ Tết Nguyên đán Bính Ngọ', year: 2026 },
  { holidayDate: '2026-02-17', label: 'Mùng 1 Tết Bính Ngọ', year: 2026 },
  { holidayDate: '2026-02-18', label: 'Mùng 2 Tết Bính Ngọ', year: 2026 },
  { holidayDate: '2026-02-19', label: 'Mùng 3 Tết Bính Ngọ', year: 2026 },
  { holidayDate: '2026-02-20', label: 'Nghỉ Tết Bính Ngọ', year: 2026 },
  { holidayDate: '2026-04-26', label: 'Giỗ Tổ Hùng Vương 2026', year: 2026 },
  { holidayDate: '2026-04-30', label: 'Ngày Giải phóng miền Nam 30/4', year: 2026 },
  { holidayDate: '2026-05-01', label: 'Ngày Quốc tế Lao động 1/5', year: 2026 },
  { holidayDate: '2026-09-02', label: 'Quốc khánh 2/9', year: 2026 },
  { holidayDate: '2027-01-01', label: 'Tết Dương lịch 2027', year: 2027 },
  { holidayDate: '2027-02-05', label: 'Nghỉ Tết Nguyên đán Đinh Mùi', year: 2027 },
  { holidayDate: '2027-02-06', label: 'Mùng 1 Tết Đinh Mùi', year: 2027 },
  { holidayDate: '2027-02-07', label: 'Mùng 2 Tết Đinh Mùi', year: 2027 },
  { holidayDate: '2027-02-08', label: 'Mùng 3 Tết Đinh Mùi', year: 2027 },
  { holidayDate: '2027-02-09', label: 'Nghỉ Tết Đinh Mùi', year: 2027 },
  { holidayDate: '2027-04-16', label: 'Giỗ Tổ Hùng Vương 2027', year: 2027 },
  { holidayDate: '2027-04-30', label: 'Ngày Giải phóng miền Nam 30/4', year: 2027 },
  { holidayDate: '2027-05-01', label: 'Ngày Quốc tế Lao động 1/5', year: 2027 },
  { holidayDate: '2027-09-02', label: 'Quốc khánh 2/9', year: 2027 },
];

export const DEFAULT_DEADLINE_RULES: readonly DeadlineRuleRecord[] = [
  {
    id: 'rule-kn-thu-ly-7lv',
    ruleCode: 'KN_THU_LY_7LV',
    title: 'Thụ lý khiếu nại hành chính, kỷ luật đủ điều kiện',
    caseType: 'KHIẾU_NẠI',
    stage: 'THU_LY',
    responsibleSubject: 'Thủ trưởng có thẩm quyền giải quyết khiếu nại',
    legalBasis: 'Khoản 1 Điều 7 Thông tư 172/2026/TT-BCA',
    effectiveFrom: '2026-12-14',
    effectiveTo: null,
    startEvent: 'ACTUAL_RECEIVED_AT',
    durationValue: 7,
    durationUnit: 'NGAY_LAM_VIEC',
    maxExtensionNote: 'Tách riêng mốc thụ lý (07 ngày làm việc) khỏi thời hạn giải quyết khiếu nại.',
    isActive: true,
  },
  {
    id: 'rule-tc-chuyen-5lv',
    ruleCode: 'TC_CHUYEN_5LV',
    title: 'Chuyển đơn tố cáo công vụ trong CAND sai thẩm quyền',
    caseType: 'TỐ_CÁO',
    stage: 'CHUYEN_DON',
    responsibleSubject: 'Đơn vị tiếp nhận',
    legalBasis: 'Điểm b khoản 1 Điều 12 Thông tư 176/2026/TT-BCA',
    effectiveFrom: '2026-12-14',
    effectiveTo: null,
    startEvent: 'ACTUAL_RECEIVED_AT',
    durationValue: 5,
    durationUnit: 'NGAY_LAM_VIEC',
    maxExtensionNote: 'Đồng thời thông báo bằng văn bản cho người tố cáo và Thanh tra Công an cùng cấp với đơn vị có thẩm quyền. Có dấu hiệu tội phạm phải chuyển ngay.',
    isActive: true,
  },
  {
    id: 'rule-nhieu-noi-dung-5lv',
    ruleCode: 'NHIEU_NOI_DUNG_5LV',
    title: 'Xử lý, hướng dẫn tách đơn nhiều nội dung',
    caseType: 'ĐƠN_NHIỀU_NỘI_DUNG',
    stage: 'XU_LY_BAN_DAU',
    responsibleSubject: 'Đơn vị tiếp nhận',
    legalBasis: 'Điều 20 Thông tư 176/2026/TT-BCA',
    effectiveFrom: '2026-12-14',
    effectiveTo: null,
    startEvent: 'ACTUAL_RECEIVED_AT',
    durationValue: 5,
    durationUnit: 'NGAY_LAM_VIEC',
    maxExtensionNote: 'Nếu có phần tố giác kèm tài liệu, chứng cứ phải trích sao và chuyển ngay CQĐT, không chờ viết lại đơn.',
    isActive: true,
  },
  {
    id: 'rule-pa-kn-30lv',
    ruleCode: 'PA_KN_30LV',
    title: 'Giải quyết phản ánh, kiến nghị thông thường thuộc thẩm quyền',
    caseType: 'PHẢN_ÁNH_KIẾN_NGHỊ',
    stage: 'GIAI_QUYET',
    responsibleSubject: 'Thủ trưởng đơn vị có thẩm quyền',
    legalBasis: 'Khoản 2 Điều 21 Thông tư 176/2026/TT-BCA',
    effectiveFrom: '2026-12-14',
    effectiveTo: null,
    startEvent: 'ACTUAL_RECEIVED_AT',
    durationValue: 30,
    durationUnit: 'NGAY_LAM_VIEC',
    maxExtensionNote: 'Không tự gia hạn. Nếu vì lý do khách quan không hoàn thành, phải lập báo cáo bằng văn bản lên cấp trên trực tiếp.',
    isActive: true,
  },
  {
    id: 'rule-phuc-dap-15n',
    ruleCode: 'PHUC_DAP_NOI_CHUYEN_15N',
    title: 'Trả lời nơi đã chuyển đơn (mốc thông thường)',
    caseType: 'PHÚC_ĐÁP',
    stage: 'PHUC_DAP_NOI_CHUYEN',
    responsibleSubject: 'Đơn vị giải quyết',
    legalBasis: 'Khoản 1 Điều 21 Thông tư 176/2026/TT-BCA',
    effectiveFrom: '2026-12-14',
    effectiveTo: null,
    startEvent: 'RESULT_DATE',
    durationValue: 15,
    durationUnit: 'NGAY_LICH',
    maxExtensionNote: 'Áp dụng chung khi đơn do cơ quan khác chuyển đến.',
    isActive: true,
  },
  {
    id: 'rule-phuc-dap-qh-7lv',
    ruleCode: 'PHUC_DAP_QH_7LV',
    title: 'Trả lời cơ quan Quốc hội, ĐBQH, ĐB HĐND, Ban Tiếp công dân',
    caseType: 'PHÚC_ĐÁP_ĐẶC_BIỆT',
    stage: 'PHUC_DAP_NOI_CHUYEN',
    responsibleSubject: 'Đơn vị giải quyết',
    legalBasis: 'Khoản 1 Điều 21 Thông tư 176/2026/TT-BCA',
    effectiveFrom: '2026-12-14',
    effectiveTo: null,
    startEvent: 'RESULT_DATE',
    durationValue: 7,
    durationUnit: 'NGAY_LAM_VIEC',
    maxExtensionNote: 'Thông báo ngay nếu vụ việc đã được xử lý, giải quyết trước đó. Không dùng mốc này để lùi nghĩa vụ chuyển ngay nguồn tin tội phạm.',
    isActive: true,
  },
  {
    id: 'rule-tt-kl-gui-30n',
    ruleCode: 'TT_KL_GUI_30N',
    title: 'Thời hạn gửi kiến nghị nội dung kết luận thanh tra',
    caseType: 'KIẾN_NGHỊ_KẾT_LUẬN_TT',
    stage: 'NOP_KIEN_NGHI',
    responsibleSubject: 'Đối tượng thanh tra / người có quyền lợi liên quan',
    legalBasis: 'Điều 42 Nghị định 273/2025/NĐ-CP; Điều 72–76 Nghị định 216/2025/NĐ-CP',
    effectiveFrom: '2025-10-20',
    effectiveTo: null,
    startEvent: 'CONCLUSION_ANNOUNCED_AT',
    durationValue: 30,
    durationUnit: 'NGAY_LICH',
    maxExtensionNote: 'Tính 30 ngày kể từ ngày công bố kết luận thanh tra.',
    isActive: true,
  },
  {
    id: 'rule-tt-kl-gq-30n',
    ruleCode: 'TT_KL_GQ_30N',
    title: 'Giải quyết và thông báo kiến nghị về kết luận thanh tra',
    caseType: 'KIẾN_NGHỊ_KẾT_LUẬN_TT',
    stage: 'GIAI_QUYET',
    responsibleSubject: 'Thủ trưởng cơ quan thanh tra đã ban hành kết luận',
    legalBasis: 'Điều 42 Nghị định 273/2025/NĐ-CP; Điều 72–76 Nghị định 216/2025/NĐ-CP',
    effectiveFrom: '2025-10-20',
    effectiveTo: null,
    startEvent: 'COMPETENT_RECEIVED_AT',
    durationValue: 30,
    durationUnit: 'NGAY_LICH',
    maxExtensionNote: 'Tách riêng khỏi hạn 30 ngày gửi kiến nghị từ ngày công bố kết luận.',
    isActive: true,
  },
  {
    id: 'rule-tt-doan-pp-5lv',
    ruleCode: 'TT_DOAN_PP_5LV',
    title: 'Phản ánh thời gian, nội dung, phương pháp làm việc của Đoàn thanh tra',
    caseType: 'PHẢN_ÁNH_ĐOÀN_TT',
    stage: 'GIAI_QUYET',
    responsibleSubject: 'Trưởng đoàn thanh tra',
    legalBasis: 'Điều 42 Nghị định 273/2025/NĐ-CP; Điều 72–76 Nghị định 216/2025/NĐ-CP',
    effectiveFrom: '2025-10-20',
    effectiveTo: null,
    startEvent: 'COMPETENT_RECEIVED_AT',
    durationValue: 5,
    durationUnit: 'NGAY_LAM_VIEC',
    maxExtensionNote: 'Vượt thẩm quyền phải báo cáo người ra quyết định thanh tra và thông báo cho người gửi.',
    isActive: true,
  },
  {
    id: 'rule-tt-vi-pham-15n',
    ruleCode: 'TT_VI_PHAM_15N',
    title: 'Phản ánh hành vi bị cấm, vi phạm của Trưởng đoàn/thành viên Đoàn thanh tra',
    caseType: 'PHẢN_ÁNH_VI_PHAM_TT',
    stage: 'GIAI_QUYET',
    responsibleSubject: 'Người ra quyết định thanh tra',
    legalBasis: 'Điều 42 Nghị định 273/2025/NĐ-CP; Điều 72–76 Nghị định 216/2025/NĐ-CP',
    effectiveFrom: '2025-10-20',
    effectiveTo: null,
    startEvent: 'COMPETENT_RECEIVED_AT',
    durationValue: 15,
    durationUnit: 'NGAY_LICH',
    maxExtensionNote: 'Nếu bản chất là tố cáo thì phải áp dụng pháp luật về tố cáo.',
    isActive: true,
  },
  {
    id: 'rule-crime-ngay',
    ruleCode: 'NGUON_TIN_CHUYEN_NGAY',
    title: 'Báo và chuyển ngay nguồn tin tội phạm / kiến nghị khởi tố đến CQĐT',
    caseType: 'NGUỒN_TIN_TỘI_PHẠM',
    stage: 'CHUYEN_NGAY',
    responsibleSubject: 'Trực ban / Công an cấp xã / Người ra quyết định thanh tra',
    legalBasis: 'Khoản 3 Điều 146 BLTTHS (VBHN 172/2026); Khoản 2 Điều 29 Luật Thanh tra 84/2025/QH15',
    effectiveFrom: '2025-07-01',
    effectiveTo: '2027-02-28',
    startEvent: 'ACTUAL_RECEIVED_AT',
    durationValue: 0,
    durationUnit: 'NGAY_TUC_THOI',
    maxExtensionNote: 'Cảnh báo tức thời "NGAY" — KHÔNG quy đổi thành 24 giờ hay 01 ngày làm việc. Rà soát chuyển tiếp qua 01/03/2027 theo BLTTHS 50/2026/QH16.',
    isActive: true,
  },
  {
    id: 'rule-crime-vks-3n',
    ruleCode: 'NGUON_TIN_BAO_VKS_3N',
    title: 'Thông báo bằng văn bản cho VKS có thẩm quyền về việc tiếp nhận nguồn tin',
    caseType: 'NGUỒN_TIN_TỘI_PHẠM',
    stage: 'THONG_BAO_VKS',
    responsibleSubject: 'Cơ quan có trách nhiệm tiếp nhận, giải quyết theo tố tụng',
    legalBasis: 'Khoản 5 Điều 146 BLTTHS (VBHN 172/2026)',
    effectiveFrom: '2025-07-01',
    effectiveTo: '2027-02-28',
    startEvent: 'COMPETENT_RECEIVED_AT',
    durationValue: 3,
    durationUnit: 'NGAY_LICH',
    maxExtensionNote: 'Không gán thành thời hạn giữ tin tại Công an cấp xã chưa được phân công tố tụng.',
    isActive: true,
  },
  {
    id: 'rule-crime-cqdt-20n',
    ruleCode: 'NGUON_TIN_CQDT_20N',
    title: 'Giải quyết nguồn tin tội phạm của cơ quan có trách nhiệm',
    caseType: 'NGUỒN_TIN_TỘI_PHẠM',
    stage: 'GIAI_QUYET_TO_TUNG',
    responsibleSubject: 'CQĐT / Cơ quan được giao nhiệm vụ tiến hành một số hoạt động điều tra',
    legalBasis: 'Điều 147 BLTTHS (VBHN 172/2026)',
    effectiveFrom: '2025-07-01',
    effectiveTo: '2027-02-28',
    startEvent: 'COMPETENT_RECEIVED_AT',
    durationValue: 20,
    durationUnit: 'NGAY_LICH',
    maxExtensionNote: 'Trường hợp luật định có thể kéo dài tổng không quá 02 tháng; đề nghị gia hạn chậm nhất 05 ngày trước khi hết hạn; chỉ ghi nhận gia hạn 1 lần tối đa 02 tháng khi có QĐ hợp lệ của Viện trưởng VKS. Không phải hạn giữ tin ở phường.',
    isActive: true,
  },
  {
    id: 'rule-bltths-2027-transition',
    ruleCode: 'BLTTHS_2027_TRANSITION',
    title: 'Mốc rà soát chuyển tiếp tố tụng hình sự qua 01/03/2027',
    caseType: 'NGUỒN_TIN_TỘI_PHẠM',
    stage: 'RA_SOAT_CHUYEN_TIEP',
    responsibleSubject: 'Pháp chế / Lãnh đạo CQĐT / Đơn vị quản lý',
    legalBasis: 'BLTTHS 50/2026/QH16; Nghị quyết 60/2026/QH16 (chưa áp dụng trước 01/03/2027)',
    effectiveFrom: '2027-03-01',
    effectiveTo: null,
    startEvent: 'EFFECTIVE_DATE',
    durationValue: 0,
    durationUnit: 'NGAY_TUC_THOI',
    maxExtensionNote: 'Chỉ gắn cờ rà soát cho hồ sơ đang mở đi qua 01/03/2027; giữ nguyên căn cứ cũ trong lịch sử.',
    isActive: false, // Không tự áp dụng trước ngày 01/03/2027
  },
];

export function toVnDateString(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const vnMs = d.getTime() + VN_OFFSET_MS;
  const vnDate = new Date(vnMs);
  const y = vnDate.getUTCFullYear();
  const m = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnDate.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseVnDateToUtcMidnight(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0, 0));
}

function formatUtcMidnightToDateStr(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Chuyển YYYY-MM-DD (giờ Việt Nam, cuối ngày 17:00 ICT) sang ISO UTC string.
 */
function vnEndOfWorkdayToIso(dateStr: string): string {
  const utcMid = parseVnDateToUtcMidnight(dateStr);
  // 17:00 ICT = 10:00 UTC
  return new Date(utcMid.getTime() + 10 * 60 * 60 * 1000).toISOString();
}

export function isVietnamWorkingDay(dateStr: string, holidays: ReadonlySet<string>): boolean {
  const d = parseVnDateToUtcMidnight(dateStr);
  const dow = d.getUTCDay(); // 0=Sun, 6=Sat
  if (dow === 0 || dow === 6) return false;
  if (holidays.has(dateStr)) return false;
  return true;
}

export function addWorkingDaysVn(
  startIso: string,
  workingDays: number,
  holidayDates: readonly string[] = DEFAULT_HOLIDAYS_VN.map((h) => h.holidayDate)
): string {
  const holidaySet = new Set(holidayDates);
  const startDateStr = toVnDateString(startIso);
  if (!startDateStr) return new Date(Date.now()).toISOString();
  if (workingDays <= 0) return startIso;

  const cursor = parseVnDateToUtcMidnight(startDateStr);
  let counted = 0;
  while (counted < workingDays) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const curStr = formatUtcMidnightToDateStr(cursor);
    if (isVietnamWorkingDay(curStr, holidaySet)) {
      counted += 1;
    }
  }
  return vnEndOfWorkdayToIso(formatUtcMidnightToDateStr(cursor));
}

export function addCalendarDaysVn(startIso: string, calendarDays: number): string {
  const startDateStr = toVnDateString(startIso);
  if (!startDateStr) return new Date(Date.now()).toISOString();
  if (calendarDays <= 0) return startIso;
  const cursor = parseVnDateToUtcMidnight(startDateStr);
  cursor.setUTCDate(cursor.getUTCDate() + Math.floor(calendarDays));
  return vnEndOfWorkdayToIso(formatUtcMidnightToDateStr(cursor));
}

export function addCalendarMonthsVn(startIso: string, months: number): string {
  const startDateStr = toVnDateString(startIso);
  if (!startDateStr) return new Date(Date.now()).toISOString();
  const cursor = parseVnDateToUtcMidnight(startDateStr);
  cursor.setUTCMonth(cursor.getUTCMonth() + Math.floor(months));
  return vnEndOfWorkdayToIso(formatUtcMidnightToDateStr(cursor));
}

export interface ComputedDeadline {
  dueAtIso: string | null;
  isImmediateAlert: boolean;
  displayLabel: string;
  ruleCode: string;
  legalBasis: string;
  crosses2027Transition: boolean;
  transitionWarning: string | null;
}

export function computeDeadlineFromRule(
  rule: DeadlineRuleRecord,
  startIso: string,
  holidayDates: readonly string[] = DEFAULT_HOLIDAYS_VN.map((h) => h.holidayDate)
): ComputedDeadline {
  let dueAtIso: string | null = null;
  let isImmediateAlert = false;
  let displayLabel = '';

  if (rule.durationUnit === 'NGAY_TUC_THOI' || rule.durationValue === 0) {
    dueAtIso = null;
    isImmediateAlert = true;
    displayLabel = 'NGAY (Cảnh báo tức thời — không đổi thành 24h hay 01 ngày làm việc)';
  } else if (rule.durationUnit === 'NGAY_LAM_VIEC') {
    dueAtIso = addWorkingDaysVn(startIso, rule.durationValue, holidayDates);
    displayLabel = `${rule.durationValue} ngày làm việc (Hạn: ${toVnDateString(dueAtIso)})`;
  } else if (rule.durationUnit === 'NGAY_LICH') {
    dueAtIso = addCalendarDaysVn(startIso, rule.durationValue);
    displayLabel = `${rule.durationValue} ngày (Hạn: ${toVnDateString(dueAtIso)})`;
  } else if (rule.durationUnit === 'THANG') {
    dueAtIso = addCalendarMonthsVn(startIso, rule.durationValue);
    displayLabel = `${rule.durationValue} tháng (Hạn: ${toVnDateString(dueAtIso)})`;
  }

  const transition = checkTransition2027Flag(startIso, dueAtIso, false);

  return {
    dueAtIso,
    isImmediateAlert,
    displayLabel,
    ruleCode: rule.ruleCode,
    legalBasis: rule.legalBasis,
    crosses2027Transition: transition.needsReview,
    transitionWarning: transition.message,
  };
}

export function getRuleByCode(
  ruleCode: string,
  rules: readonly DeadlineRuleRecord[] = DEFAULT_DEADLINE_RULES
): DeadlineRuleRecord | null {
  return rules.find((r) => r.ruleCode === ruleCode) ?? null;
}

export function checkTransition2027Flag(
  openDateIso: string | null | undefined,
  dueDateIso: string | null | undefined,
  isClosed: boolean
): { needsReview: boolean; message: string | null } {
  if (isClosed) return { needsReview: false, message: null };
  const openVn = openDateIso ? toVnDateString(openDateIso) : '';
  const dueVn = dueDateIso ? toVnDateString(dueDateIso) : '';
  const touchesTransition =
    (dueVn && dueVn >= TRANSITION_2027_DATE) ||
    (openVn && openVn < TRANSITION_2027_DATE && dueVn && dueVn >= TRANSITION_2027_DATE);

  if (!touchesTransition) {
    return { needsReview: false, message: null };
  }

  return {
    needsReview: true,
    message:
      'Hồ sơ đang mở có mốc thời hạn đi qua 01/03/2027 — cần rà soát chuyển tiếp theo BLTTHS 50/2026/QH16, Nghị quyết 60/2026/QH16 và hướng dẫn có hiệu lực (chưa tự áp dụng điều khoản chưa có hiệu lực; giữ nguyên lịch sử căn cứ cũ).',
  };
}

/**
 * Nguyên tắc bất biến: đổi người xử lý, chuyển đơn, xin bổ sung hoặc trả chỉnh sửa dự thảo
 * KHÔNG được tự đặt lại đồng hồ thời hạn luật định gốc.
 */
export function preserveStatutoryClock(
  existingDueAtIso: string | null | undefined,
  newlyComputedDueAtIso: string | null | undefined
): string | null {
  if (existingDueAtIso && Number.isFinite(Date.parse(existingDueAtIso))) {
    return existingDueAtIso;
  }
  return newlyComputedDueAtIso ?? null;
}
