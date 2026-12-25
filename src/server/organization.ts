export type WorkTeamCode =
  | 'BAN_CHI_HUY'
  | 'TO_THAM_MUU'
  | 'TO_AN_NINH'
  | 'TO_PHONG_CHONG_TOI_PHAM'
  | 'TO_TRAT_TU'
  | 'TO_CANH_SAT_KHU_VUC';

export interface WorkTeamDefinition {
  code: WorkTeamCode;
  order: number;
  name: string;
  shortName: string;
  isCommand: boolean;
}

export const COMMUNE_POLICE_DEPT_ID = 'dept-ca-cap-xa';

export const COMMUNE_COMMAND_TEAM: WorkTeamDefinition = {
  code: 'BAN_CHI_HUY',
  order: 0,
  name: 'Ban Chỉ huy Công an cấp xã',
  shortName: 'Ban Chỉ huy',
  isCommand: true,
};

export const COMMUNE_WORK_TEAMS: readonly WorkTeamDefinition[] = [
  {
    code: 'TO_THAM_MUU',
    order: 1,
    name: 'Tổ Tham mưu, tổng hợp',
    shortName: 'Tham mưu, tổng hợp',
    isCommand: false,
  },
  {
    code: 'TO_AN_NINH',
    order: 2,
    name: 'Tổ An ninh',
    shortName: 'An ninh',
    isCommand: false,
  },
  {
    code: 'TO_PHONG_CHONG_TOI_PHAM',
    order: 3,
    name: 'Tổ Phòng, chống tội phạm',
    shortName: 'Phòng, chống tội phạm',
    isCommand: false,
  },
  {
    code: 'TO_TRAT_TU',
    order: 4,
    name: 'Tổ Trật tự',
    shortName: 'Trật tự',
    isCommand: false,
  },
  {
    code: 'TO_CANH_SAT_KHU_VUC',
    order: 5,
    name: 'Tổ Cảnh sát khu vực',
    shortName: 'Cảnh sát khu vực',
    isCommand: false,
  },
] as const;

export const ALL_WORK_TEAM_OPTIONS: readonly WorkTeamDefinition[] = [
  COMMUNE_COMMAND_TEAM,
  ...COMMUNE_WORK_TEAMS,
];

export const STAFF_POSITION_OPTIONS = [
  'Trưởng Công an cấp xã',
  'Phó Trưởng Công an cấp xã',
  'Tổ trưởng',
  'Phó Tổ trưởng',
  'Cán bộ',
] as const;

export type StaffPositionTitle = (typeof STAFF_POSITION_OPTIONS)[number];

export const STAFF_RANK_OPTIONS = [
  'Thiếu úy',
  'Trung úy',
  'Thượng úy',
  'Đại úy',
  'Thiếu tá',
  'Trung tá',
  'Thượng tá',
  'Đại tá',
  'Thiếu tướng',
  'Trung tướng',
  'Thượng tướng',
  'Đại tướng',
] as const;

export function isCommandPosition(positionTitle?: string | null): boolean {
  if (!positionTitle) return false;
  const norm = positionTitle.trim().toLowerCase();
  return norm === 'trưởng công an cấp xã' || norm === 'phó trưởng công an cấp xã';
}

export function isTeamLeaderPosition(positionTitle?: string | null): boolean {
  if (!positionTitle) return false;
  const norm = positionTitle.trim().toLowerCase();
  return norm === 'tổ trưởng' || norm === 'phó tổ trưởng';
}

export function getWorkTeamDefinition(code?: string | null): WorkTeamDefinition | null {
  if (!code) return null;
  return ALL_WORK_TEAM_OPTIONS.find((t) => t.code === code) ?? null;
}

export function getWorkTeamName(code?: string | null): string | null {
  return getWorkTeamDefinition(code)?.name ?? null;
}

export function isValidWorkTeamCode(code?: string | null): code is WorkTeamCode {
  if (!code) return false;
  return ALL_WORK_TEAM_OPTIONS.some((t) => t.code === code);
}

export function isFiveOperationalTeamCode(code?: string | null): boolean {
  if (!code) return false;
  return COMMUNE_WORK_TEAMS.some((t) => t.code === code);
}

export function isCommunePoliceDepartment(dept?: { id?: string; level?: string; code?: string } | null): boolean {
  if (!dept) return false;
  if (dept.id === COMMUNE_POLICE_DEPT_ID || dept.code === 'CA-XA') return true;
  return (dept.level || '').toLowerCase().includes('cấp xã');
}

export function formatStaffUnitHierarchy(staff: {
  provinceName?: string | null;
  communeUnitName?: string | null;
  workTeamName?: string | null;
  workTeamCode?: string | null;
  departmentName?: string | null;
}): string {
  const parts: string[] = [];
  if (staff.provinceName?.trim()) {
    const p = staff.provinceName.trim();
    parts.push(p.toLowerCase().startsWith('công an') ? p : `Công an ${p}`);
  }
  if (staff.communeUnitName?.trim()) {
    parts.push(staff.communeUnitName.trim());
  } else if (staff.departmentName?.trim() && parts.length === 0) {
    parts.push(staff.departmentName.trim());
  }
  const teamLabel = staff.workTeamName?.trim() || getWorkTeamName(staff.workTeamCode);
  if (teamLabel) {
    parts.push(teamLabel);
  }
  return parts.length > 0 ? parts.join(' → ') : staff.departmentName?.trim() || 'Chưa cập nhật đơn vị';
}

function normalizeVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export interface ConflictCheckResult {
  hasConflict: boolean;
  reason: string | null;
  matchedKind: 'PRIMARY_OFFICER' | 'CO_OFFICER' | 'LEAD_TEAM' | null;
}

/**
 * Kiểm tra xung đột lợi ích khi phân công hồ sơ phản ánh/khiếu nại/tố cáo:
 * Không cho phép giao hồ sơ cho chính cán bộ hoặc tổ công tác bị phản ánh trực tiếp.
 */
export function detectAssignmentConflict(input: {
  relatedParty: string;
  title?: string;
  primaryStaff: { fullName: string; username: string };
  coHandlerStaff?: { fullName: string; username: string } | null;
  leadTeamCode?: string | null;
}): ConflictCheckResult {
  const haystack = normalizeVietnamese(`${input.relatedParty || ''} ${input.title || ''}`);
  if (!haystack) {
    return { hasConflict: false, reason: null, matchedKind: null };
  }

  const relatedNorm = normalizeVietnamese(input.relatedParty || '');
  const primaryName = normalizeVietnamese(input.primaryStaff.fullName);
  const primaryUser = normalizeVietnamese(input.primaryStaff.username);

  if (
    (primaryName.length >= 5 && relatedNorm.includes(primaryName)) ||
    (primaryUser.length >= 4 && relatedNorm.includes(primaryUser))
  ) {
    return {
      hasConflict: true,
      matchedKind: 'PRIMARY_OFFICER',
      reason: `Không thể phân công cán bộ ${input.primaryStaff.fullName} xử lý hồ sơ có nội dung liên quan trực tiếp đến chính cán bộ này. Vui lòng chọn cán bộ khác.`,
    };
  }

  if (input.coHandlerStaff) {
    const coName = normalizeVietnamese(input.coHandlerStaff.fullName);
    const coUser = normalizeVietnamese(input.coHandlerStaff.username);
    if (
      (coName.length >= 5 && relatedNorm.includes(coName)) ||
      (coUser.length >= 4 && relatedNorm.includes(coUser))
    ) {
      return {
        hasConflict: true,
        matchedKind: 'CO_OFFICER',
        reason: `Không thể phân công cán bộ phối hợp ${input.coHandlerStaff.fullName} vì hồ sơ có nội dung liên quan trực tiếp đến cán bộ này.`,
      };
    }
  }

  if (input.leadTeamCode && isFiveOperationalTeamCode(input.leadTeamCode)) {
    const teamDef = getWorkTeamDefinition(input.leadTeamCode);
    if (teamDef) {
      const fullTeamNorm = normalizeVietnamese(teamDef.name);
      const shortTeamNorm = normalizeVietnamese(`to ${teamDef.shortName}`);
      if (relatedNorm.includes(fullTeamNorm) || relatedNorm.includes(shortTeamNorm)) {
        return {
          hasConflict: true,
          matchedKind: 'LEAD_TEAM',
          reason: `Hồ sơ có nội dung liên quan trực tiếp đến ${teamDef.name}. Theo nguyên tắc khách quan, không phân công chính tổ bị phản ánh chủ trì giải quyết.`,
        };
      }
    }
  }

  return { hasConflict: false, reason: null, matchedKind: null };
}

export function computeDateRangeForPeriod(
  period: string | undefined,
  customFrom?: string,
  customTo?: string,
  nowDate: Date = new Date()
): { fromDate?: string; toDate?: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

  if (!period || period === 'all') {
    return {
      ...(customFrom ? { fromDate: customFrom } : {}),
      ...(customTo ? { toDate: customTo } : {}),
    };
  }

  const end = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()));
  const start = new Date(end.getTime());

  switch (period) {
    case 'day':
      return { fromDate: fmt(end), toDate: fmt(end) };
    case 'week': {
      const dayOfWeek = end.getUTCDay() || 7; // Mon=1..Sun=7
      start.setUTCDate(end.getUTCDate() - (dayOfWeek - 1));
      return { fromDate: fmt(start), toDate: fmt(end) };
    }
    case 'month': {
      start.setUTCDate(1);
      return { fromDate: fmt(start), toDate: fmt(end) };
    }
    case 'quarter': {
      const qStartMonth = Math.floor(end.getUTCMonth() / 3) * 3;
      start.setUTCMonth(qStartMonth, 1);
      return { fromDate: fmt(start), toDate: fmt(end) };
    }
    case 'year': {
      start.setUTCMonth(0, 1);
      return { fromDate: fmt(start), toDate: fmt(end) };
    }
    case 'custom':
    default:
      return {
        ...(customFrom ? { fromDate: customFrom } : {}),
        ...(customTo ? { toDate: customTo } : {}),
      };
  }
}

// ---------------------------------------------------------------------------
// Nghị định 273/2025/NĐ-CP (hiệu lực 20/10/2025) — Cơ cấu cơ quan thanh tra
// ---------------------------------------------------------------------------

export type InspectionAgencyGroup = 'THANH_TRA_BO' | 'THANH_TRA_TINH' | 'THANH_TRA_CUC';

export type InspectionAgencyCode =
  | 'TT_BO'
  | 'TT_TINH_HCM'
  | 'TT_CUC_C10'
  | 'TT_CUC_C07';

export interface InspectionAgencyDefinition {
  code: InspectionAgencyCode;
  group: InspectionAgencyGroup;
  name: string;
  shortName: string;
  advisesTitle: string;
  legalBasis: string;
  scopeSummary: string;
  isInternalOnly: boolean;
  hasDelegatedStateInspection: boolean;
  isParallelGroup: true;
  provinceName?: string | null;
}

/**
 * Đúng 3 nhóm song song theo Điều 6–10 NĐ 273/2025/NĐ-CP (KHÔNG phải 3 bậc nối tiếp).
 * Thanh tra Cục chỉ khởi tạo đúng 2 cơ quan theo điểm c khoản 1 Điều 6.
 * Tuyệt đối KHÔNG khởi tạo Thanh tra huyện, Thanh tra xã/phường hay Chánh Thanh tra phường.
 */
export const INSPECTION_AGENCY_REGISTRY: readonly InspectionAgencyDefinition[] = [
  {
    code: 'TT_BO',
    group: 'THANH_TRA_BO',
    name: 'Thanh tra Bộ Công an',
    shortName: 'Thanh tra Bộ',
    advisesTitle: 'Bộ trưởng Bộ Công an',
    legalBasis: 'Điều 6 khoản 1 điểm a, Điều 7 Nghị định 273/2025/NĐ-CP',
    scopeSummary: 'Tham mưu, giúp Bộ trưởng quản lý nhà nước và thanh tra trong phạm vi quản lý của Bộ Công an.',
    isInternalOnly: false,
    hasDelegatedStateInspection: true,
    isParallelGroup: true,
    provinceName: null,
  },
  {
    code: 'TT_TINH_HCM',
    group: 'THANH_TRA_TINH',
    name: 'Thanh tra Công an Thành phố Hồ Chí Minh',
    shortName: 'Thanh tra CA TP.HCM',
    advisesTitle: 'Giám đốc Công an Thành phố Hồ Chí Minh',
    legalBasis: 'Điều 6 khoản 1 điểm b, Điều 8 Nghị định 273/2025/NĐ-CP',
    scopeSummary: 'Tham mưu, giúp Giám đốc Công an TP.HCM trong phạm vi quản lý và phân cấp (đại diện nhóm Thanh tra Công an tỉnh/TP).',
    isInternalOnly: false,
    hasDelegatedStateInspection: true,
    isParallelGroup: true,
    provinceName: 'Thành phố Hồ Chí Minh',
  },
  {
    code: 'TT_CUC_C10',
    group: 'THANH_TRA_CUC',
    name: 'Thanh tra Cục Cảnh sát quản lý trại giam, cơ sở giáo dục bắt buộc, trường giáo dưỡng',
    shortName: 'Thanh tra Cục C10',
    advisesTitle: 'Cục trưởng Cục Cảnh sát quản lý trại giam, cơ sở giáo dục bắt buộc, trường giáo dưỡng',
    legalBasis: 'Điều 6 khoản 1 điểm c, Điều 9 Nghị định 273/2025/NĐ-CP',
    scopeSummary: 'Xử lý công việc thanh tra trong nội bộ Cục. Không gán mọi vụ việc liên quan trại giam cho Thanh tra Cục.',
    isInternalOnly: true,
    hasDelegatedStateInspection: false,
    isParallelGroup: true,
    provinceName: null,
  },
  {
    code: 'TT_CUC_C07',
    group: 'THANH_TRA_CUC',
    name: 'Thanh tra Cục Cảnh sát phòng cháy, chữa cháy và cứu nạn, cứu hộ',
    shortName: 'Thanh tra Cục C07',
    advisesTitle: 'Cục trưởng Cục Cảnh sát phòng cháy, chữa cháy và cứu nạn, cứu hộ',
    legalBasis: 'Điều 6 khoản 1 điểm c, Điều 10 Nghị định 273/2025/NĐ-CP',
    scopeSummary: 'Thanh tra nội bộ Cục và thanh tra chấp hành pháp luật PCCC&CNCH theo phân cấp của Bộ. Không gán mọi vụ cháy nổ cho Thanh tra Cục.',
    isInternalOnly: false,
    hasDelegatedStateInspection: true,
    isParallelGroup: true,
    provinceName: null,
  },
] as const;

export const INSPECTOR_POSITION_OPTIONS = [
  'Chánh Thanh tra',
  'Phó Chánh Thanh tra',
  'Thanh tra viên',
  'Sĩ quan/Hạ sĩ quan nghiệp vụ',
  'Chuyên môn kỹ thuật',
] as const;

export type InspectorPosition = (typeof INSPECTOR_POSITION_OPTIONS)[number];

export const INSPECTOR_GRADE_OPTIONS = [
  'Thanh tra viên',
  'Thanh tra viên chính',
  'Thanh tra viên cao cấp',
] as const;

export type InspectorGrade = (typeof INSPECTOR_GRADE_OPTIONS)[number];

export const INSPECTION_TEAM_ROLE_OPTIONS = ['Trưởng đoàn', 'Thành viên'] as const;
export type InspectionTeamRole = (typeof INSPECTION_TEAM_ROLE_OPTIONS)[number];

export const NON_INSPECTION_STAFFING_THRESHOLD = 200;

export type UnitStaffingMode = 'CHUYEN_TRACH' | 'KIEM_NHIEM' | 'CHUA_XAC_NHAN';

export interface StaffingEvaluationResult {
  mode: UnitStaffingMode;
  threshold: number;
  label: string;
  legalBasis: string;
  canAutoSignAsInspector: false;
  advisoryOnlyNote: string;
}

/**
 * Đánh giá chế độ bố trí cán bộ thanh tra tại đơn vị không có tổ chức thanh tra
 * theo khoản 2 Điều 6 và Điều 11 Nghị định 273/2025/NĐ-CP:
 * - Quân số >= 200 CBCS: bố trí cán bộ thanh tra chuyên trách
 * - Quân số < 200 CBCS: bố trí cán bộ thanh tra kiêm nhiệm
 * - Chưa xác nhận quân số: giữ trạng thái CHUA_XAC_NHAN (không suy đoán quân số thực tế)
 */
export function evaluateUnitInspectionStaffing(
  staffCount: number | null | undefined,
  isConfirmed = true
): StaffingEvaluationResult {
  const legalBasis = 'Khoản 2 Điều 6, Điều 11 Nghị định 273/2025/NĐ-CP';
  const advisoryOnlyNote =
    'Cán bộ thanh tra chuyên trách/kiêm nhiệm thực hiện vai trò tham mưu cho Thủ trưởng đơn vị; không mặc nhiên là Thanh tra viên hoặc người có thẩm quyền ký ban hành.';

  if (staffCount === null || staffCount === undefined || !Number.isFinite(staffCount) || staffCount < 0 || !isConfirmed) {
    return {
      mode: 'CHUA_XAC_NHAN',
      threshold: NON_INSPECTION_STAFFING_THRESHOLD,
      label: 'Chưa xác nhận quân số (cần đơn vị cấu hình)',
      legalBasis,
      canAutoSignAsInspector: false,
      advisoryOnlyNote,
    };
  }

  if (staffCount >= NON_INSPECTION_STAFFING_THRESHOLD) {
    return {
      mode: 'CHUYEN_TRACH',
      threshold: NON_INSPECTION_STAFFING_THRESHOLD,
      label: 'Cán bộ thanh tra chuyên trách (quân số >= 200 CBCS)',
      legalBasis,
      canAutoSignAsInspector: false,
      advisoryOnlyNote,
    };
  }

  return {
    mode: 'KIEM_NHIEM',
    threshold: NON_INSPECTION_STAFFING_THRESHOLD,
    label: 'Cán bộ thanh tra kiêm nhiệm (quân số < 200 CBCS)',
    legalBasis,
    canAutoSignAsInspector: false,
    advisoryOnlyNote,
  };
}

const LEGACY_DEPRECATED_PATTERNS = [
  'thanh tra phuong',
  'thanh tra xa',
  'thanh tra huyen',
  'thanh tra quan',
  'chanh thanh tra phuong',
  'chanh thanh tra xa',
  'chanh thanh tra huyen',
];

export function isLegacyDeprecatedUnitName(name?: string | null): boolean {
  if (!name) return false;
  const norm = normalizeVietnamese(name);
  return LEGACY_DEPRECATED_PATTERNS.some((p) => norm.includes(p));
}

export function getInspectionAgencyByCode(code?: string | null): InspectionAgencyDefinition | null {
  if (!code) return null;
  return INSPECTION_AGENCY_REGISTRY.find((a) => a.code === code) ?? null;
}

export function isValidInspectionAgencyCode(code?: string | null): code is InspectionAgencyCode {
  return Boolean(getInspectionAgencyByCode(code));
}

/**
 * Kiểm tra tên cơ quan có bị cấm khởi tạo mới theo NĐ 273/2025/NĐ-CP hay không.
 */
export function isForbiddenNewInspectionAgencyName(name: string): boolean {
  return isLegacyDeprecatedUnitName(name);
}

export function detectAccusedTeamCode(relatedParty: string, title = ''): WorkTeamCode | null {
  const hay = normalizeVietnamese(`${relatedParty || ''} ${title || ''}`);
  if (!hay) return null;
  for (const team of COMMUNE_WORK_TEAMS) {
    const fullNorm = normalizeVietnamese(team.name);
    const shortNorm = normalizeVietnamese(`to ${team.shortName}`);
    if (hay.includes(fullNorm) || hay.includes(shortNorm)) {
      return team.code;
    }
  }
  return null;
}

export function mentionsWardCommander(relatedParty: string, title = ''): {
  isChief: boolean;
  isDeputy: boolean;
  isWardUnit: boolean;
} {
  const hay = normalizeVietnamese(`${relatedParty || ''} ${title || ''}`);
  const isDeputy =
    hay.includes('pho truong cong an phuong') ||
    hay.includes('pho truong cong an xa') ||
    hay.includes('pho truong ca phuong') ||
    hay.includes('pho truong cap xa') ||
    hay.includes('pho cong an phuong');
  const isChief =
    !isDeputy &&
    (hay.includes('truong cong an phuong') ||
      hay.includes('truong cong an xa') ||
      hay.includes('truong ca phuong') ||
      hay.includes('truong cong an cap xa'));
  const isWardUnit =
    hay.includes('don vi cong an phuong') ||
    hay.includes('cong an phuong tan dinh') ||
    hay.includes('ban chi huy cong an phuong');
  return { isChief, isDeputy, isWardUnit };
}

