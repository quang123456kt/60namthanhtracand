import type {
  CaseLifecycleStatus,
  CaseRecord,
  RoleCode,
  SlaBadge,
} from './types.ts';
import { isFiveOperationalTeamCode, isTeamLeaderPosition } from './organization.ts';
import { isExcludedByConflictOfInterest } from './authorityEngine.ts';

export const ROLE_LABELS: Record<RoleCode, string> = {
  CONG_DAN: 'Công dân',
  CAN_BO_TIEP_NHAN: 'Cán bộ tiếp nhận',
  CAN_BO_XU_LY: 'Cán bộ xử lý',
  LANH_DAO: 'Lãnh đạo phụ trách',
  QUAN_TRI_VIEN: 'Quản trị hệ thống',
};

export const STATUS_LABELS: Record<CaseLifecycleStatus, string> = {
  NHAP: 'Nháp',
  DA_GUI: 'Đã gửi',
  CHO_BO_SUNG: 'Chờ bổ sung thông tin',
  DA_TIEP_NHAN: 'Đã tiếp nhận',
  DANG_XU_LY: 'Đang xem xét, giải quyết',
  CHO_PHE_DUYET: 'Chờ lãnh đạo phê duyệt',
  YEU_CAU_CHINH_SUA: 'Yêu cầu chỉnh sửa dự thảo',
  DA_CO_KET_QUA: 'Đã có kết quả',
  HOAN_THANH: 'Hoàn thành',
  CHUYEN_CO_QUAN_THAM_QUYEN: 'Chuyển cơ quan có thẩm quyền',
};

export const ROLE_PERMISSIONS: Record<RoleCode, readonly string[]> = {
  CONG_DAN: [
    'case:create',
    'case:view_own',
    'case:supplement_own',
    'case:rate_own',
  ],
  CAN_BO_TIEP_NHAN: [
    'case:view_scoped',
    'case:receive',
    'case:classify',
    'case:request_supplement',
    'case:escalate_leader',
    'case:transfer_authority',
    'reports:view_scoped',
  ],
  CAN_BO_XU_LY: [
    'case:view_assigned',
    'case:process',
    'case:request_supplement',
    'case:draft_response',
    'case:submit_approval',
    'reports:view_scoped',
  ],
  LANH_DAO: [
    'case:view_scoped',
    'case:assign',
    'case:remind',
    'case:review_approval',
    'case:publish_result',
    'case:transfer_authority',
    'reports:view_all',
    'reports:export',
  ],
  QUAN_TRI_VIEN: [
    'admin:users',
    'admin:departments',
    'admin:categories',
    'admin:settings',
    'admin:backup',
    'admin:audit_logs',
  ],
};

export function roleHasPermission(role: RoleCode, permission: string): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/**
 * Kiểm tra quyền đọc nội dung nghiệp vụ hồ sơ.
 * - QUAN_TRI_VIEN: KHÔNG được xem nội dung vụ việc hoặc tệp đính kèm của công dân.
 * - CONG_DAN: CHỈ được xem hồ sơ do chính mình gửi.
 * - CAN_BO_XU_LY:
 *   + Cán bộ thường: CHỈ xem hồ sơ được phân công chính hoặc phối hợp.
 *   + Tổ trưởng / Phó Tổ trưởng (thuộc 01 trong 05 tổ công tác): Xem hồ sơ được giao trực tiếp
 *     HOẶC thuộc phạm vi tổ công tác của mình (chủ trì/phối hợp); KHÔNG truy cập hồ sơ của tổ khác.
 * - CAN_BO_TIEP_NHAN & LANH_DAO: Xem hồ sơ thuộc phạm vi đơn vị quản lý.
 */
export function canUserAccessCaseBusinessData(
  user: {
    id: string;
    roleCode: RoleCode;
    departmentId: string | null;
    workTeamCode?: string | null;
    positionTitle?: string | null;
    fullName?: string;
    username?: string;
  },
  caseRow: Pick<
    CaseRecord,
    'citizenUserId' | 'currentDepartmentId' | 'assignedStaffId' | 'status'
  > & {
    assignedTeamCode?: string | null;
    coTeamCode?: string | null;
    petitionType?: string | null;
    relatedParty?: string | null;
    title?: string | null;
    workflowBranch?: string | null;
    conflictExcludeTeamCode?: string | null;
    excludeWardChiefAndDeputy?: boolean;
  },
  coHandlerStaffIds: string[] = []
): boolean {
  if (user.roleCode === 'QUAN_TRI_VIEN') {
    return false;
  }
  if (user.roleCode === 'CONG_DAN') {
    return caseRow.citizenUserId === user.id;
  }
  if (caseRow.status === 'NHAP') {
    return false;
  }
  // Chặn nghiêm ngặt người bị tố cáo / tổ bị tố cáo (KHÔNG áp máy móc cho khiếu nại hành chính lần đầu)
  if (user.fullName && user.username && caseRow.petitionType) {
    const conflict = isExcludedByConflictOfInterest(
      {
        id: user.id,
        fullName: user.fullName,
        username: user.username,
        roleCode: user.roleCode,
        workTeamCode: user.workTeamCode,
        positionTitle: user.positionTitle,
      },
      {
        petitionType: caseRow.petitionType as CaseRecord['petitionType'],
        relatedParty: caseRow.relatedParty || '',
        title: caseRow.title || '',
        workflowBranch: caseRow.workflowBranch,
        conflictExcludeTeamCode: caseRow.conflictExcludeTeamCode,
        excludeWardChiefAndDeputy: caseRow.excludeWardChiefAndDeputy,
      }
    );
    if (conflict.excluded) {
      return false;
    }
  }
  if (user.roleCode === 'CAN_BO_XU_LY') {
    if (caseRow.assignedStaffId === user.id || coHandlerStaffIds.includes(user.id)) {
      return true;
    }
    if (
      isTeamLeaderPosition(user.positionTitle) &&
      user.workTeamCode &&
      isFiveOperationalTeamCode(user.workTeamCode)
    ) {
      return (
        caseRow.assignedTeamCode === user.workTeamCode ||
        caseRow.coTeamCode === user.workTeamCode
      );
    }
    return false;
  }
  if (user.roleCode === 'LANH_DAO') {
    return true;
  }
  if (user.roleCode === 'CAN_BO_TIEP_NHAN') {
    if (
      !user.departmentId ||
      user.departmentId === 'dept-tiep-cong-dan' ||
      user.departmentId === 'dept-tt-bca' ||
      user.departmentId === 'dept-ca-cap-xa' ||
      !caseRow.currentDepartmentId
    ) {
      return true;
    }
    return user.departmentId === caseRow.currentDepartmentId;
  }
  return false;
}

/**
 * Lọc thông tin trả về cho công dân: không lộ ghi chú nội bộ, nhật ký nội bộ hoặc số điện thoại cá nhân cán bộ.
 */
export function sanitizeCaseForRole(caseRow: CaseRecord, role: RoleCode): Partial<CaseRecord> {
  if (role === 'CONG_DAN') {
    return {
      id: caseRow.id,
      caseCode: caseRow.caseCode,
      petitionType: caseRow.petitionType,
      domainName: caseRow.domainName,
      categoryId: caseRow.categoryId,
      categoryName: caseRow.categoryName,
      title: caseRow.title,
      content: caseRow.content,
      requestText: caseRow.requestText,
      occurredAtText: caseRow.occurredAtText,
      locationText: caseRow.locationText,
      relatedParty: caseRow.relatedParty,
      senderNameSnapshot: caseRow.senderNameSnapshot,
      isAnonymousProtected: caseRow.isAnonymousProtected,
      status: caseRow.status,
      priority: caseRow.priority,
      currentDepartmentName: caseRow.currentDepartmentName ?? null,
      submittedAt: caseRow.submittedAt,
      receivedAt: caseRow.receivedAt,
      dueAt: caseRow.dueAt,
      completedAt: caseRow.completedAt,
      citizenViewedAt: caseRow.citizenViewedAt,
      createdAt: caseRow.createdAt,
      updatedAt: caseRow.updatedAt,
      slaBadge: caseRow.slaBadge,
    };
  }
  return caseRow;
}

export function canTransitionStatus(
  fromStatus: CaseLifecycleStatus,
  toStatus: CaseLifecycleStatus,
  role: RoleCode
): boolean {
  if (fromStatus === toStatus) return true;

  const matrix: Record<CaseLifecycleStatus, Partial<Record<CaseLifecycleStatus, RoleCode[]>>> = {
    NHAP: {
      DA_GUI: ['CONG_DAN'],
    },
    DA_GUI: {
      DA_TIEP_NHAN: ['CAN_BO_TIEP_NHAN', 'LANH_DAO'],
      CHO_BO_SUNG: ['CAN_BO_TIEP_NHAN', 'LANH_DAO'],
      CHUYEN_CO_QUAN_THAM_QUYEN: ['CAN_BO_TIEP_NHAN', 'LANH_DAO'],
    },
    CHO_BO_SUNG: {
      DA_TIEP_NHAN: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'],
      DANG_XU_LY: ['CAN_BO_XU_LY', 'LANH_DAO'],
    },
    DA_TIEP_NHAN: {
      DANG_XU_LY: ['LANH_DAO', 'CAN_BO_XU_LY'],
      CHO_BO_SUNG: ['CAN_BO_TIEP_NHAN', 'LANH_DAO'],
      CHUYEN_CO_QUAN_THAM_QUYEN: ['LANH_DAO'],
    },
    DANG_XU_LY: {
      CHO_BO_SUNG: ['CAN_BO_XU_LY', 'LANH_DAO'],
      CHO_PHE_DUYET: ['CAN_BO_XU_LY', 'LANH_DAO'],
      CHUYEN_CO_QUAN_THAM_QUYEN: ['LANH_DAO'],
    },
    CHO_PHE_DUYET: {
      YEU_CAU_CHINH_SUA: ['LANH_DAO'],
      DA_CO_KET_QUA: ['LANH_DAO'],
    },
    YEU_CAU_CHINH_SUA: {
      CHO_PHE_DUYET: ['CAN_BO_XU_LY', 'LANH_DAO'],
      DANG_XU_LY: ['CAN_BO_XU_LY', 'LANH_DAO'],
    },
    DA_CO_KET_QUA: {
      HOAN_THANH: ['LANH_DAO', 'CAN_BO_XU_LY', 'CONG_DAN'],
    },
    HOAN_THANH: {},
    CHUYEN_CO_QUAN_THAM_QUYEN: {},
  };

  const allowedRoles = matrix[fromStatus]?.[toStatus];
  return Boolean(allowedRoles?.includes(role));
}

export function computeDueDateIso(receivedAtIso: string, slaDays: number): string {
  const baseMs = Date.parse(receivedAtIso);
  const safeMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  const clampedDays = Math.max(1, Math.min(180, Math.floor(slaDays)));
  return new Date(safeMs + clampedDays * 86_400_000).toISOString();
}

export function computeSlaBadge(
  dueAtIso: string | null,
  status: CaseLifecycleStatus,
  nowMs: number = Date.now()
): SlaBadge {
  if (status === 'NHAP') return 'NHAP';
  if (status === 'DA_CO_KET_QUA' || status === 'HOAN_THANH' || status === 'CHUYEN_CO_QUAN_THAM_QUYEN') {
    return 'HOAN_THANH';
  }
  if (!dueAtIso) return 'BINH_THUONG';
  const dueMs = Date.parse(dueAtIso);
  if (!Number.isFinite(dueMs)) return 'BINH_THUONG';
  const diffDays = (dueMs - nowMs) / 86_400_000;
  if (diffDays < 0) return 'QUA_HAN';
  if (diffDays <= 3) return 'SAP_DEN_HAN';
  return 'BINH_THUONG';
}

export function maskEmail(email: string | null): string {
  if (!email || !email.includes('@')) return 'Không khai báo';
  const [local, domain] = email.split('@');
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${domain}`;
}

export function maskPhone(phone: string | null): string {
  if (!phone) return 'Không khai báo';
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}
