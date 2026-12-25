import { jsPDF } from 'jspdf';
import type {
  AppEnvMode,
  ApprovalRecord,
  AuditLogRecord,
  CaseAssignmentRecord,
  CaseAttachmentRecord,
  CaseCategoryRecord,
  CaseHistoryRecord,
  CaseMessageRecord,
  CaseRecord,
  CaseResponseRecord,
  DepartmentRecord,
  InternalNoteRecord,
  NotificationRecord,
  RoleCode,
  SatisfactionRatingRecord,
  SiteMediaOverrideRecord,
  StaffAssignmentAuditItem,
  StaffTransferRecord,
  SystemSettingRecord,
  TeamOrgCard,
  TeamStatsRow,
  UserPublicRecord,
} from '../server/types';

export interface SystemStatusPayload {
  contestPreview?: boolean;
  appEnv: AppEnvMode;
  hasAdmin: boolean;
  requiresBootstrapPasscode: boolean;
  stagingOtpEnabled: boolean;
  settings: {
    maxFileSizeMb: number;
    maxFilesPerCase: number;
    allowedExtensions: string[];
    unitDisplayName: string;
  };
  categories: CaseCategoryRecord[];
  departments: DepartmentRecord[];
}

export interface CaseDetailPayload {
  caseRecord: CaseRecord;
  history: CaseHistoryRecord[];
  attachments: CaseAttachmentRecord[];
  messages: CaseMessageRecord[];
  responses: CaseResponseRecord[];
  rating: SatisfactionRatingRecord | null;
  assignments?: CaseAssignmentRecord[];
  internalNotes?: InternalNoteRecord[];
  approvals?: ApprovalRecord[];
}

export interface OverviewAnalyticsPayload {
  kpis: {
    totalReceived: number;
    receivedToday: number;
    awaitingReceive: number;
    awaitingSupplement: number;
    inProgress: number;
    awaitingApproval: number;
    nearDeadline: number;
    overdue: number;
    completed: number;
    satisfactionRate: number;
    avgRating: number;
    ratedCount: number;
  };
  charts: {
    byType: { name: string; value: number }[];
    byStatus: { status: string; count: number }[];
    byDepartment: { department: string; count: number }[];
    monthlyTrend: { month: string; received: number; completed: number; completionRate: number }[];
    ratingBreakdown: { stars: string; count: number }[];
  };
  filteredCases: CaseRecord[];
}

export interface TeamStatsAnalyticsPayload {
  period: string;
  fromDate: string | null;
  toDate: string | null;
  teams: TeamStatsRow[];
  totals: {
    totalCases: number;
    receivedCount: number;
    inProgressCount: number;
    completedCount: number;
    overdueCount: number;
    onTimeRate: number;
    avgProcessingDays: number;
    avgRating: number;
    satisfactionRate: number;
    ratedCount: number;
    unassignedTeamCases: number;
  };
}

export interface OrgOverviewPayload {
  teams: TeamOrgCard[];
  legacyUnassignedCount: number;
  totalStaffCount: number;
  activeStaffCount: number;
}

export interface StaffHistoryPayload {
  user: UserPublicRecord;
  transfers: StaffTransferRecord[];
  assignments: StaffAssignmentAuditItem[];
}

export type ApiErrorKind = 'unauthorized' | 'forbidden' | 'validation' | 'not_found' | 'server' | 'network';

export class ApiError extends Error {
  public readonly status: number;
  public readonly errorKind: ApiErrorKind;
  public readonly payload: Record<string, unknown>;
  constructor(status: number, message: string, payload: Record<string, unknown> = {}, errorKind?: ApiErrorKind) {
    super(message);
    this.status = status;
    this.payload = payload;
    this.errorKind = errorKind || classifyStatusToErrorKind(status);
  }
}

function classifyStatusToErrorKind(status: number): ApiErrorKind {
  if (status === 0) return 'network';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 400 || status === 422 || status === 413 || status === 423 || status === 409) return 'validation';
  return 'server';
}

function defaultMessageForStatus(status: number): string {
  switch (status) {
    case 0:
      return 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.';
    case 401:
      return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.';
    case 403:
      return 'Tài khoản không có quyền thực hiện chức năng này.';
    case 404:
      return 'Không tìm thấy dữ liệu hoặc tài nguyên yêu cầu.';
    case 400:
    case 422:
      return 'Thông tin chưa đầy đủ hoặc không hợp lệ.';
    default:
      return status >= 500
        ? `Lỗi máy chủ (${status}). Vui lòng thử lại sau.`
        : `Yêu cầu không thành công (${status}).`;
  }
}

const RAW_API_BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
    ? String(import.meta.env.VITE_API_BASE_URL).trim().replace(/\/+$/, '')
    : '';

export function getApiBaseUrl(): string {
  return RAW_API_BASE_URL;
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return RAW_API_BASE_URL ? `${RAW_API_BASE_URL}${normalized}` : normalized;
}

export function resolveWebSocketUrl(token: string | null): string | null {
  if (typeof window === 'undefined') return null;
  const query = token ? `?token=${encodeURIComponent(token)}` : '';
  if (RAW_API_BASE_URL) {
    try {
      const parsed = new URL(RAW_API_BASE_URL);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}/ws${query}`;
    } catch {
      return null;
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws${query}`;
}

const SESSION_TOKEN_STORAGE_KEY = 'tts_client_session_token_v1';
let inMemorySessionToken: string | null = null;
const unauthorizedListeners = new Set<() => void>();

export function getClientSessionToken(): string | null {
  if (inMemorySessionToken) return inMemorySessionToken;
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
    if (stored) {
      inMemorySessionToken = stored;
      return stored;
    }
  } catch {
    // ignore storage errors in restricted iframes
  }
  return null;
}

export function setClientSessionToken(token: string | null): void {
  inMemorySessionToken = token && token.trim() ? token.trim() : null;
  if (typeof window === 'undefined') return;
  try {
    if (inMemorySessionToken) {
      window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, inMemorySessionToken);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in restricted iframes
  }
}

export function subscribeUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  setClientSessionToken(null);
  unauthorizedListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener error
    }
  });
}

function isLoginOrPublicAuthEndpoint(url: string): boolean {
  return (
    url.startsWith('/api/auth/login') ||
    url.startsWith('/api/auth/staff-login') ||
    url.startsWith('/api/auth/register') ||
    url.startsWith('/api/auth/bootstrap-admin')
  );
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const token = getClientSessionToken();
  const headers: Record<string, string> = {
    'X-Requested-With': 'ThanhTraSo-Client',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (!isFormData && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  const resolvedUrl = resolveApiUrl(url);
  try {
    res = await fetch(resolvedUrl, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch {
    throw new ApiError(0, defaultMessageForStatus(0), {}, 'network');
  }

  const text = await res.text();
  let json: Record<string, unknown> = {};
  let parsedAsJson = false;
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
      parsedAsJson = true;
    } catch {
      json = res.status >= 500 ? {} : { error: text };
    }
  }

  if (!res.ok) {
    if (res.status === 401 && !isLoginOrPublicAuthEndpoint(url)) {
      notifyUnauthorized();
    }
    const isMissingApiDeployment =
      res.status === 404 &&
      (!parsedAsJson || /NOT_FOUND/i.test(String(json.error || ''))) &&
      url.startsWith('/api/');
    const serverMessage = isMissingApiDeployment
      ? 'Không tìm thấy máy chủ API (/api/* — lỗi 404 NOT_FOUND). Nếu website triển khai trên Vercel, vui lòng cấu hình biến môi trường VITE_API_BASE_URL trỏ tới máy chủ backend đang chạy (có cơ sở dữ liệu lưu trữ bền vững).'
      : typeof json.error === 'string' && json.error.trim()
      ? json.error
      : defaultMessageForStatus(res.status);
    throw new ApiError(res.status, serverMessage, json, classifyStatusToErrorKind(res.status));
  }
  return json as T;
}

export const apiClient = {
  getSystemStatus: () => apiRequest<SystemStatusPayload>('/api/system/status'),
  getBootstrapStatus: () =>
    apiRequest<{ initialized: boolean; webSetupEnabled?: boolean; appEnv: AppEnvMode; requiresBootstrapPasscode: boolean }>(
      '/api/auth/bootstrap-status'
    ),
  bootstrapAdmin: async (body: {
    username: string;
    fullName: string;
    email?: string;
    password: string;
    departmentId?: string;
    bootstrapPasscode?: string;
  }) => {
    const res = await apiRequest<{
      user: UserPublicRecord;
      sessionToken?: string;
    }>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (res.sessionToken) setClientSessionToken(res.sessionToken);
    return res;
  },

  operatorRecoverAdmin: (body: {
    identifier: string;
    newPassword: string;
    bootstrapPasscode: string;
  }) =>
    apiRequest<{
      user: UserPublicRecord;
    }>('/api/auth/operator-recover-admin', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  registerCitizen: async (body: {
    username: string;
    fullName: string;
    email?: string;
    phone?: string;
    password: string;
    contactAddress?: string;
    wardProvince?: string;
  }) => {
    const res = await apiRequest<{ user: UserPublicRecord; sessionToken?: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (res.sessionToken) setClientSessionToken(res.sessionToken);
    return res;
  },

  loginCitizen: async (identifier: string, password: string) => {
    const res = await apiRequest<{ user: UserPublicRecord; sessionToken?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    if (res.sessionToken) setClientSessionToken(res.sessionToken);
    return res;
  },

  loginStaff: async (identifier: string, password: string) => {
    const res = await apiRequest<{ user: UserPublicRecord; sessionToken?: string }>('/api/auth/staff-login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    if (res.sessionToken) setClientSessionToken(res.sessionToken);
    return res;
  },

  logout: async () => {
    try {
      return await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setClientSessionToken(null);
    }
  },

  me: async () => {
    const res = await apiRequest<{
      authenticated?: boolean;
      user: UserPublicRecord | null;
      unreadNotificationsCount: number;
    }>('/api/auth/me');
    if (!res.user) {
      setClientSessionToken(null);
    }
    return res;
  },

  requestCitizenOtp: () =>
    apiRequest<{ sent: boolean; expiresInMinutes: number; stagingOtpPreview?: string }>(
      '/api/auth/otp/request',
      { method: 'POST' }
    ),

  verifyCitizenOtp: (code: string) =>
    apiRequest<{ verified: boolean; user: UserPublicRecord }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  updateCitizenProfile: (body: {
    fullName?: string;
    phone?: string;
    contactAddress?: string;
    wardProvince?: string;
    maskedCccd?: string;
  }) =>
    apiRequest<{ user: UserPublicRecord }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  // Notifications
  listNotifications: () =>
    apiRequest<{ items: NotificationRecord[]; unreadCount: number }>('/api/notifications'),
  markNotificationRead: (id: string | 'all') =>
    apiRequest<{ items: NotificationRecord[]; unreadCount: number }>(
      `/api/notifications/${id}/read`,
      { method: 'POST' }
    ),

  // Cases
  listCases: (params: Record<string, string | boolean | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ items: CaseRecord[] }>(`/api/cases${suffix}`);
  },

  submitOrSaveCase: (
    body: {
      draftId?: string;
      categoryId: string;
      title: string;
      content: string;
      requestText: string;
      occurredAtText: string;
      locationText: string;
      relatedParty: string;
      senderName: string;
      senderPhone: string;
      senderEmail: string;
      senderAddress: string;
      isAnonymousProtected: boolean;
      submitImmediately: boolean;
      intakeChoice?: string;
      intakeChannel?: string;
      isUrgent?: boolean;
      protectionRequested?: boolean;
      inspectionDecisionNo?: string;
      inspectionConclusionNo?: string;
      inspectionConclusionDate?: string;
      senderStatus?: string;
      isComplaintRound2?: boolean;
      hasFirstInstanceDecision?: boolean;
      hasCriminalSigns?: boolean;
      hasSecondTopic?: boolean;
    },
    idempotencyKey?: string
  ) =>
    apiRequest<{ caseRecord: CaseRecord }>('/api/cases', {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(body),
    }),

  getCaseDetail: (idOrCode: string) =>
    apiRequest<CaseDetailPayload>(`/api/cases/${encodeURIComponent(idOrCode)}`),

  uploadAttachment: (caseId: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiRequest<{ attachment: CaseAttachmentRecord }>(`/api/cases/${caseId}/attachments`, {
      method: 'POST',
      body: fd,
    });
  },

  postMessage: (
    caseId: string,
    body: string,
    messageType: 'MESSAGE' | 'SUPPLEMENT_REQUEST' | 'SUPPLEMENT_REPLY' = 'MESSAGE'
  ) =>
    apiRequest<{ message: CaseMessageRecord }>(`/api/cases/${caseId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body, messageType }),
    }),

  addInternalNote: (caseId: string, noteText: string) =>
    apiRequest<{ note: InternalNoteRecord }>(`/api/cases/${caseId}/internal-notes`, {
      method: 'POST',
      body: JSON.stringify({ noteText }),
    }),

  receiveCase: (
    caseId: string,
    body: { action: 'RECEIVE' | 'REQUEST_SUPPLEMENT' | 'TRANSFER'; note?: string; categoryId?: string }
  ) =>
    apiRequest<{ caseRecord: CaseRecord }>(`/api/cases/${caseId}/receive`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  assignCase: (
    caseId: string,
    body: {
      departmentId: string;
      leadTeamCode?: string | null;
      coDepartmentId?: string | null;
      coTeamCode?: string | null;
      primaryStaffId: string;
      coHandlerStaffId?: string | null;
      directiveNote: string;
      dueAt?: string;
    }
  ) =>
    apiRequest<{ caseRecord: CaseRecord; assignment: CaseAssignmentRecord }>(
      `/api/cases/${caseId}/assign`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  remindCase: (caseId: string, note?: string) =>
    apiRequest<{ ok: boolean }>(`/api/cases/${caseId}/remind`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  updateProgress: (
    caseId: string,
    body: { toStatus: string; publicSummary: string; internalDetail?: string }
  ) =>
    apiRequest<{ caseRecord: CaseRecord }>(`/api/cases/${caseId}/progress`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  saveResponseDraft: (
    caseId: string,
    body: {
      responseTitle: string;
      responseBody: string;
      legalBasisText?: string;
      attachmentId?: string | null;
      submitForApproval: boolean;
    }
  ) =>
    apiRequest<{
      response: CaseResponseRecord;
      approval: ApprovalRecord | null;
      caseRecord: CaseRecord;
    }>(`/api/cases/${caseId}/responses`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  reviewApproval: (
    caseId: string,
    approvalId: string,
    body: {
      decision: 'APPROVED' | 'REVISION_REQUESTED' | 'REJECTED';
      decisionNote: string;
      publishToCitizen: boolean;
      signatureMode: 'WEB_APPROVAL' | 'DIGITAL_SIGNATURE';
    }
  ) =>
    apiRequest<{ approval: ApprovalRecord; caseRecord: CaseRecord }>(
      `/api/cases/${caseId}/approvals/${approvalId}/review`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  markCaseViewed: (caseId: string) =>
    apiRequest<{ caseRecord: CaseRecord }>(`/api/cases/${caseId}/mark-viewed`, {
      method: 'POST',
    }),

  rateCase: (caseId: string, rating: number, comment: string) =>
    apiRequest<{ rating: SatisfactionRatingRecord; caseRecord: CaseRecord }>(
      `/api/cases/${caseId}/rate`,
      {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      }
    ),

  // Staff / Analytics / Admin
  getAnalyticsOverview: (filters: Record<string, string | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<OverviewAnalyticsPayload>(`/api/analytics/overview${suffix}`);
  },

  getTeamStatsAnalytics: (filters: { period?: string; fromDate?: string; toDate?: string } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<TeamStatsAnalyticsPayload>(`/api/analytics/teams${suffix}`);
  },

  listAssignableStaff: (filters: { workTeamCode?: string; departmentId?: string } = {}) => {
    const qs = new URLSearchParams();
    if (filters.workTeamCode) qs.set('workTeamCode', filters.workTeamCode);
    if (filters.departmentId) qs.set('departmentId', filters.departmentId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ staff: UserPublicRecord[]; departments: DepartmentRecord[] }>(
      `/api/staff/assignable${suffix}`
    );
  },

  getOrgOverview: (filters: { provinceName?: string; communeUnitName?: string } = {}) => {
    const qs = new URLSearchParams();
    if (filters.provinceName && filters.provinceName !== 'ALL') qs.set('provinceName', filters.provinceName);
    if (filters.communeUnitName?.trim()) qs.set('communeUnitName', filters.communeUnitName.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<OrgOverviewPayload>(`/api/admin/org/overview${suffix}`);
  },

  getStaffHistory: (userId: string) =>
    apiRequest<StaffHistoryPayload>(`/api/admin/users/${encodeURIComponent(userId)}/history`),

  adminListUsers: () =>
    apiRequest<{ users: UserPublicRecord[]; departments: DepartmentRecord[] }>('/api/admin/users'),

  adminCreateUser: (body: {
    username: string;
    fullName: string;
    email?: string;
    password: string;
    roleCode: RoleCode;
    departmentId: string;
    badgeNumber?: string;
    rankTitle?: string;
    positionTitle?: string;
    provinceName?: string | null;
    communeUnitName?: string | null;
    workTeamCode?: string | null;
    workPhone?: string | null;
    workEmail?: string | null;
    mustChangePassword?: boolean;
  }) =>
    apiRequest<{
      user: UserPublicRecord;
    }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  adminProvisionStagingTeam: (teamPassword: string) =>
    apiRequest<{
      provisioned: Array<{
        user: UserPublicRecord;
      }>;
    }>('/api/admin/provision-staging-team', {
      method: 'POST',
      body: JSON.stringify({ teamPassword }),
    }),

  adminUpdateUser: (
    id: string,
    patch: {
      roleCode?: RoleCode;
      departmentId?: string | null;
      status?: 'ACTIVE' | 'LOCKED';
      fullName?: string;
      email?: string | null;
      phone?: string | null;
      rankTitle?: string | null;
      positionTitle?: string | null;
      badgeNumber?: string | null;
      provinceName?: string | null;
      communeUnitName?: string | null;
      workTeamCode?: string | null;
      workPhone?: string | null;
      workEmail?: string | null;
      transferReason?: string;
      unlockAccount?: boolean;
    }
  ) =>
    apiRequest<{ user: UserPublicRecord }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  adminResetUserCredentials: (
    id: string,
    body: { newPassword: string; mustChangePassword?: boolean }
  ) =>
    apiRequest<{
      user: UserPublicRecord;
    }>(`/api/admin/users/${id}/reset-credentials`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  adminListDepartments: () =>
    apiRequest<{ departments: DepartmentRecord[] }>('/api/admin/departments'),

  adminCreateDepartment: (body: {
    code: string;
    name: string;
    level: string;
    parentId?: string | null;
  }) =>
    apiRequest<{ department: DepartmentRecord }>('/api/admin/departments', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  adminUpdateDepartment: (
    id: string,
    patch: { name?: string; level?: string; isActive?: boolean; parentId?: string | null }
  ) =>
    apiRequest<{ department: DepartmentRecord }>(`/api/admin/departments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  adminUpdateCategory: (
    id: string,
    patch: { defaultSlaDays?: number; onlineEnabled?: boolean; legalBasis?: string }
  ) =>
    apiRequest<{ category: CaseCategoryRecord }>(`/api/admin/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  adminGetSettings: () =>
    apiRequest<{ appEnv: AppEnvMode; appEnvLocked: boolean; settings: SystemSettingRecord[] }>(
      '/api/admin/settings'
    ),

  adminUpdateSetting: (key: string, value: string) =>
    apiRequest<{ settings: SystemSettingRecord[] }>(`/api/admin/settings/${key}`, {
      method: 'PATCH',
      body: JSON.stringify({ value }),
    }),

  adminGetAuditLogs: (limit = 100) =>
    apiRequest<{ logs: AuditLogRecord[] }>(`/api/admin/audit-logs?limit=${limit}`),

  adminBackupDatabase: async () => {
    const token = getClientSessionToken();
    let res: Response;
    try {
      res = await fetch(resolveApiUrl('/api/admin/backup'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'ThanhTraSo-Client',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      throw new ApiError(0, defaultMessageForStatus(0), {}, 'network');
    }
    if (!res.ok) {
      if (res.status === 401) notifyUnauthorized();
      throw new ApiError(res.status, 'Không thể tạo bản sao lưu cơ sở dữ liệu.');
    }
    const sha256 = res.headers.get('X-Backup-Sha256') || '';
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : `thanhtraso-backup-${Date.now()}.sqlite`;
    const blob = await res.blob();
    return { blob, sha256, filename };
  },

  downloadFile: async (url: string, fallbackFilename: string) => {
    const token = getClientSessionToken();
    let res: Response;
    try {
      res = await fetch(resolveApiUrl(url), {
        method: 'GET',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'ThanhTraSo-Client',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
    } catch {
      throw new ApiError(0, defaultMessageForStatus(0), {}, 'network');
    }
    if (!res.ok) {
      if (res.status === 401) notifyUnauthorized();
      let msg = defaultMessageForStatus(res.status);
      try {
        const j = (await res.json()) as { error?: string };
        if (j?.error) msg = j.error;
      } catch {
        // ignore non-json error body
      }
      throw new ApiError(res.status, msg);
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const utfMatch = disposition.match(/filename\*=UTF-8''([^;\s]+)/i);
    const plainMatch = disposition.match(/filename="([^"]+)"/i);
    const filename = utfMatch
      ? decodeURIComponent(utfMatch[1])
      : plainMatch
      ? plainMatch[1]
      : fallbackFilename;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
  },

  adminRestoreDatabase: (file: File) => {
    const fd = new FormData();
    fd.append('backup', file);
    return apiRequest<{
      ok: boolean;
      summary: { tableCount: number; restoredCasesCount: number; restoredUsersCount: number };
    }>('/api/admin/restore', {
      method: 'POST',
      body: fd,
    });
  },

  listMediaOverrides: () =>
    apiRequest<{ items: SiteMediaOverrideRecord[]; map: Record<string, SiteMediaOverrideRecord> }>(
      '/api/media/overrides'
    ),

  uploadMediaImage: (file: File) => {
    const fd = new FormData();
    fd.append('image', file);
    return apiRequest<{ url: string; filename: string; mimeType: string; byteSize: number }>(
      '/api/media/upload',
      {
        method: 'POST',
        body: fd,
      }
    );
  },

  saveMediaOverride: (
    assetId: string,
    payload: {
      src: string;
      caption?: string;
      provider?: string;
      timePeriod?: string;
      sourceArticleUrl?: string;
      author?: string;
      verificationStatus?: string;
    }
  ) =>
    apiRequest<{ item: SiteMediaOverrideRecord }>(
      `/api/media/overrides/${encodeURIComponent(assetId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  resetMediaOverride: (assetId: string) =>
    apiRequest<{ ok: boolean; deleted: boolean }>(
      `/api/media/overrides/${encodeURIComponent(assetId)}`,
      {
        method: 'DELETE',
      }
    ),

  // -------------------------------------------------------------------------
  // Decree 273/2025/NĐ-CP Governance, Crime Sources, Delegations & Trays
  // -------------------------------------------------------------------------
  getGovernanceAgencies: () =>
    apiRequest<{
      agencies: import('../server/types').InspectionAgencyRecord[];
      parallelGroups: Array<{ code: string; label: string }>;
      communeTeamsConfiguredNote: string;
      inspectorPositions: string[];
      inspectorGrades: string[];
      inspectionTeamRoles: string[];
      templates: Record<string, { name: string; description: string }>;
      stagingBanner: string;
    }>('/api/governance/agencies'),

  getGovernanceOverview: () =>
    apiRequest<{
      agencies: import('../server/types').InspectionAgencyRecord[];
      staffingConfigs: import('../server/types').UnitStaffingConfigRecord[];
      deadlineRules: import('../server/types').DeadlineRuleRecord[];
      holidays: import('../server/types').HolidayCalendarRecord[];
      kpis: {
        originalCasesReceived: number;
        originalCasesTransferred: number;
        handoverConfirmedCount: number;
        originalCasesAccepted: number;
        originalCasesResolved: number;
        pendingSignatureCount: number;
        overdueOriginalCount: number;
        linkedTasksTotal: number;
        linkedTasksImmediate: number;
        crimeSourcesTotal: number;
        crimeSourcesPendingTransfer: number;
        crimeSourcesHandedOver: number;
        crimeSourcesResolved: number;
        legacyReviewCount: number;
        transition2027Count: number;
      } | null;
      stagingBanner: string;
    }>('/api/governance/overview'),

  evaluateAuthority: (body: Record<string, unknown>) =>
    apiRequest<{ decision: import('../server/authorityEngine').AuthorityRouteDecision }>(
      '/api/governance/authority/evaluate',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  upsertStaffingConfig: (body: {
    unitCode: string;
    unitName: string;
    provinceName?: string;
    staffCountSimulated: number | null;
    isConfirmedByUnit: boolean;
    assignedOfficerCount?: number | null;
    decisionNote?: string;
  }) =>
    apiRequest<{ config: import('../server/types').UnitStaffingConfigRecord }>(
      '/api/governance/staffing-configs',
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    ),

  listInspectorProfiles: (userId?: string) =>
    apiRequest<{ items: import('../server/types').InspectorProfileRecord[] }>(
      `/api/governance/inspector-profiles${userId ? `?userId=${encodeURIComponent(userId)}` : ''}`
    ),

  addInspectorProfile: (body: {
    userId: string;
    inspectionAgencyCode?: string | null;
    inspectorPosition: string;
    inspectorGrade?: string | null;
    teamRole?: string | null;
    inspectionDecisionNo?: string | null;
    effectiveFrom?: string;
    effectiveTo?: string | null;
  }) =>
    apiRequest<{ profile: import('../server/types').InspectorProfileRecord }>(
      '/api/governance/inspector-profiles',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  listDelegations: () =>
    apiRequest<{ items: import('../server/types').ProceduralDelegationRecord[] }>(
      '/api/governance/delegations'
    ),

  createDelegation: (body: Record<string, unknown>) =>
    apiRequest<{ delegation: import('../server/types').ProceduralDelegationRecord }>(
      '/api/governance/delegations',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  revokeDelegation: (id: string) =>
    apiRequest<{ delegation: import('../server/types').ProceduralDelegationRecord }>(
      `/api/governance/delegations/${encodeURIComponent(id)}/revoke`,
      { method: 'POST' }
    ),

  submitCrimeSourcePublic: (body: Record<string, unknown>) =>
    apiRequest<{
      crimeSource: {
        id: string;
        registerCode: string;
        sourceKind: string;
        status: string;
        submittedAt: string;
        actualReceivedAt: string;
        isUrgent: boolean;
        areaStatus: string;
      };
      urgentGuidance: string;
      disclaimer: string;
    }>('/api/crime-sources', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listCrimeSources: () =>
    apiRequest<{ items: import('../server/types').CrimeSourceRecord[] }>('/api/crime-sources'),

  logCrimeSourceProtocol: (id: string, incomingRegisterNo?: string) =>
    apiRequest<{ crimeSource: import('../server/types').CrimeSourceRecord }>(
      `/api/crime-sources/${encodeURIComponent(id)}/protocol`,
      {
        method: 'POST',
        body: JSON.stringify({ incomingRegisterNo }),
      }
    ),

  transferCrimeSourceImmediate: (
    id: string,
    body: {
      targetCqdtName: string;
      targetVksName?: string;
      handoverReceiverName?: string;
      handoverChannel?: string;
      confirmReceipt?: boolean;
      simulateFailure?: boolean;
    }
  ) =>
    apiRequest<{ transferred: boolean; crimeSource: import('../server/types').CrimeSourceRecord }>(
      `/api/crime-sources/${encodeURIComponent(id)}/transfer`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  listInspections: () =>
    apiRequest<{ items: import('../server/types').InspectionCaseRecord[] }>('/api/inspections'),

  createInspectionCase: (body: Record<string, unknown>) =>
    apiRequest<{ inspection: import('../server/types').InspectionCaseRecord }>('/api/inspections', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  reportInspectionCrime: (id: string, body: { summary: string; targetCqdtName?: string; targetVksName?: string; parentCaseId?: string }) =>
    apiRequest<{
      crimeSource: import('../server/types').CrimeSourceRecord;
      tasks: import('../server/types').CaseTaskRecord[];
      legalBasis: string;
    }>(`/api/inspections/${encodeURIComponent(id)}/report-crime`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getGovernanceTrays: (tray?: string) =>
    apiRequest<{
      counts: Record<string, number>;
      items: Array<
        CaseRecord & {
          governance: Record<string, unknown> | null;
          tasks: import('../server/types').CaseTaskRecord[];
          transition2027NeedsReview: boolean;
          transition2027Message: string | null;
        }
      >;
      kpis: Record<string, number>;
    }>(`/api/governance/trays${tray ? `?tray=${encodeURIComponent(tray)}` : ''}`),

  evaluateAndSaveCaseRoute: (caseId: string, body: Record<string, unknown>) =>
    apiRequest<{
      decision: import('../server/authorityEngine').AuthorityRouteDecision;
      createdTasks: import('../server/types').CaseTaskRecord[];
    }>(`/api/governance/cases/${encodeURIComponent(caseId)}/route-evaluate`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listSubmissionSheets: (caseId: string) =>
    apiRequest<{ items: import('../server/types').SubmissionSheetRecord[] }>(
      `/api/governance/cases/${encodeURIComponent(caseId)}/sheets`
    ),

  createSubmissionSheet: (caseId: string, body: Record<string, unknown>) =>
    apiRequest<{ sheet: import('../server/types').SubmissionSheetRecord }>(
      `/api/governance/cases/${encodeURIComponent(caseId)}/sheets`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  actOnSubmissionSheet: (
    sheetId: string,
    body: {
      action: 'DONG_Y' | 'CHO_Y_KIEN' | 'TRA_CHINH_SUA' | 'KY_THU_NGHIEM' | 'PHAT_HANH';
      note: string;
      expectedVersion: number;
    }
  ) =>
    apiRequest<{ sheet: import('../server/types').SubmissionSheetRecord }>(
      `/api/governance/sheets/${encodeURIComponent(sheetId)}/act`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  generateCaseTemplateDraft: (caseId: string, templateCode: string) =>
    apiRequest<{ draft: import('../server/templateGenerator').GeneratedDraftTemplate }>(
      `/api/governance/cases/${encodeURIComponent(caseId)}/template`,
      {
        method: 'POST',
        body: JSON.stringify({ templateCode }),
      }
    ),

  batchAssignAdminCases: (body: {
    caseIds: string[];
    primaryStaffId: string;
    leadTeamCode?: string;
    departmentId?: string;
    directiveNote?: string;
  }) =>
    apiRequest<{ succeeded: string[]; rejected: Array<{ caseId: string; caseCode: string; reason: string }> }>(
      '/api/governance/cases/batch-assign',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    ),

  createLegacyReviewCase: (body?: { title?: string; content?: string; legacyUnitName?: string }) =>
    apiRequest<{ caseRecord: { id: string; caseCode: string } }>('/api/governance/legacy-cases', {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),

  scanTransition2027: () =>
    apiRequest<{ flaggedCount: number; transitionDate: string }>(
      '/api/governance/scan-transition-2027',
      { method: 'POST' }
    ),
};

export function exportOperationalReceiptPdf(caseRecord: CaseRecord, appEnv: AppEnvMode) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let y = 110;
  const x = 90;
  ctx.fillStyle = '#800000';
  ctx.font = 'bold 22px "Be Vietnam Pro", Arial, sans-serif';
  ctx.fillText(
    `THỬ NGHIỆM – Không gửi thông tin vụ việc thật (${appEnv})`,
    x,
    y
  );
  y += 38;
  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 18px "Be Vietnam Pro", Arial, sans-serif';
  ctx.fillText('THANH TRA SỐ – LẮNG NGHE NHÂN DÂN · CÔNG AN PHƯỜNG TÂN ĐỊNH (MÔ PHỎNG)', x, y);
  y += 48;

  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 34px "Noto Serif", Georgia, serif';
  ctx.fillText('PHIẾU XÁC NHẬN TIẾP NHẬN HỒ SƠ TRỰC TUYẾN', x, y);
  y += 45;

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(1150, y);
  ctx.stroke();
  y += 55;

  const rows = [
    `Mã hồ sơ: ${caseRecord.caseCode}`,
    `Loại thủ tục: ${caseRecord.petitionType} (${caseRecord.domainName})`,
    `Tiêu đề: ${caseRecord.title}`,
    `Người gửi: ${caseRecord.isAnonymousProtected ? 'Công dân (Đã bật bảo vệ ẩn danh)' : caseRecord.senderNameSnapshot}`,
    `Thời điểm gửi: ${caseRecord.submittedAt || caseRecord.createdAt}`,
    `Hạn xử lý dự kiến: ${caseRecord.dueAt ? caseRecord.dueAt.slice(0, 10) : 'Theo quy định hiện hành'}`,
    `Trạng thái hiện tại: ${caseRecord.status}`,
  ];

  ctx.font = '22px "Be Vietnam Pro", Arial, sans-serif';
  for (const row of rows) {
    ctx.fillText(row, x, y);
    y += 44;
  }

  y += 24;
  ctx.fillStyle = '#44403C';
  ctx.font = 'italic 20px "Be Vietnam Pro", Arial, sans-serif';
  ctx.fillText(
    'Lưu ý bảo mật: QR và mã hồ sơ yêu cầu đăng nhập đúng chủ tài khoản khi tra cứu tiến độ.',
    x,
    y
  );

  doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
  doc.save(`Phieu_xac_nhan_${caseRecord.caseCode}.pdf`);
}
