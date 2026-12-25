import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  Download,
  FileCheck,
  FileText,
  FolderKanban,
  ImagePlus,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Paperclip,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Upload,
  UserCheck,
  UserCircle2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  apiClient,
  ApiError,
  type CaseDetailPayload,
  type OverviewAnalyticsPayload,
} from '../utils/apiClient';
import { ROLE_LABELS, STATUS_LABELS } from '../server/workflow';
import { COMMUNE_WORK_TEAMS, formatStaffUnitHierarchy } from '../server/organization';
import { OrgAndStaffPanel } from '../components/dashboard/OrgAndStaffPanel';
import { ChangeStaffPassword } from '../components/dashboard/ChangeStaffPassword';
import { TeamStatsPanel } from '../components/dashboard/TeamStatsPanel';
import { MissingMediaPanel } from '../components/dashboard/MissingMediaPanel';
import { GovernanceTraysPanel } from '../components/dashboard/GovernanceTraysPanel';
import { CrimeSourcesPanel } from '../components/dashboard/CrimeSourcesPanel';
import type {
  AuditLogRecord,
  CaseCategoryRecord,
  CaseRecord,
  DepartmentRecord,
  RoleCode,
  SystemSettingRecord,
  UserPublicRecord,
} from '../server/types';

type DashboardViewId =
  | 'overview'
  | 'unreceived'
  | 'need_supplement'
  | 'awaiting_assign'
  | 'assigned_mine'
  | 'in_progress'
  | 'awaiting_approval'
  | 'overdue_sla'
  | 'completed'
  | 'case_workspace'
  | 'reports'
  | 'team_stats'
  | 'org_staff'
  | 'nd273_trays'
  | 'crime_sources'
  | 'missing_media'
  | 'my_profile'
  | 'users_admin'
  | 'categories_admin'
  | 'settings_backup'
  | 'audit_logs';

interface SidebarItem {
  id: DashboardViewId;
  order: number;
  label: string;
  roles: RoleCode[];
  icon: React.ComponentType<{ className?: string }>;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { id: 'overview', order: 1, label: 'Tổng quan', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: LayoutDashboard },
  { id: 'nd273_trays', order: 2, label: 'Khay NĐ 273 & Trình ký', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: ClipboardCheck },
  { id: 'crime_sources', order: 3, label: 'Sổ nguồn tin tội phạm', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: ShieldAlert },
  { id: 'unreceived', order: 4, label: 'Đơn mới tiếp nhận', roles: ['CAN_BO_TIEP_NHAN', 'LANH_DAO'], icon: Inbox },
  { id: 'need_supplement', order: 5, label: 'Đơn chờ bổ sung', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: AlertTriangle },
  { id: 'awaiting_assign', order: 6, label: 'Đơn chờ phân công', roles: ['CAN_BO_TIEP_NHAN', 'LANH_DAO'], icon: ClipboardCheck },
  { id: 'assigned_mine', order: 7, label: 'Hồ sơ được giao', roles: ['CAN_BO_XU_LY', 'LANH_DAO'], icon: UserCheck },
  { id: 'in_progress', order: 8, label: 'Đơn đang xử lý', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: Clock },
  { id: 'awaiting_approval', order: 9, label: 'Đơn chờ phê duyệt', roles: ['LANH_DAO', 'CAN_BO_XU_LY'], icon: ShieldCheck },
  { id: 'overdue_sla', order: 10, label: 'Đơn sắp đến / quá hạn', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: ShieldAlert },
  { id: 'completed', order: 11, label: 'Đơn đã hoàn thành', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: FileCheck },
  { id: 'case_workspace', order: 12, label: 'Kho hồ sơ & Xử lý', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: FolderKanban },
  { id: 'reports', order: 13, label: 'Báo cáo & Thống kê', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO'], icon: BarChart3 },
  { id: 'team_stats', order: 14, label: 'Thống kê theo 05 tổ', roles: ['LANH_DAO', 'CAN_BO_TIEP_NHAN'], icon: BarChart3 },
  { id: 'org_staff', order: 15, label: 'Quản lý đơn vị & cán bộ', roles: ['QUAN_TRI_VIEN', 'LANH_DAO'], icon: Building2 },
  { id: 'missing_media', order: 16, label: 'Bổ sung ảnh tư liệu', roles: ['QUAN_TRI_VIEN', 'LANH_DAO'], icon: ImagePlus },
  { id: 'users_admin', order: 17, label: 'Tài khoản & Phân quyền', roles: ['QUAN_TRI_VIEN'], icon: Users },
  { id: 'categories_admin', order: 18, label: 'Danh mục & Thời hạn', roles: ['QUAN_TRI_VIEN'], icon: Sliders },
  { id: 'settings_backup', order: 19, label: 'Cấu hình & Sao lưu DB', roles: ['QUAN_TRI_VIEN'], icon: Database },
  { id: 'audit_logs', order: 20, label: 'Nhật ký hệ thống', roles: ['QUAN_TRI_VIEN', 'LANH_DAO'], icon: Archive },
  { id: 'my_profile', order: 21, label: 'Hồ sơ cá nhân cán bộ', roles: ['CAN_BO_TIEP_NHAN', 'CAN_BO_XU_LY', 'LANH_DAO', 'QUAN_TRI_VIEN'], icon: UserCircle2 },
];

const PIE_COLORS = ['#B91C1C', '#800000', '#124734', '#2563EB'];

export const OfficerDashboardPage: React.FC = () => {
  const { user, authStatus, authError, systemStatus, loadingAuth, lastWsEventAt, refreshAuth, refreshSystemStatus } =
    useAuth();
  const [searchParams] = useSearchParams();

  const [activeView, setActiveView] = useState<DashboardViewId>('overview');
  const [analytics, setAnalytics] = useState<OverviewAnalyticsPayload | null>(null);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CaseDetailPayload | null>(null);

  const [staffList, setStaffList] = useState<UserPublicRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);

  // Report filters
  const [filterType, setFilterType] = useState<string>('');
  const [filterDept, setFilterDept] = useState<string>('');
  const [filterFrom, setFilterFrom] = useState<string>('');
  const [filterTo, setFilterTo] = useState<string>('');
  const [searchText, setSearchText] = useState<string>('');

  // Workspace Action Forms
  const [actionNote, setActionNote] = useState('');
  const [reclassCatId, setReclassCatId] = useState('');
  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignLeadTeam, setAssignLeadTeam] = useState('');
  const [assignCoTeam, setAssignCoTeam] = useState('');
  const [assignPrimaryId, setAssignPrimaryId] = useState('');
  const [assignCoId, setAssignCoId] = useState('');
  const [assignDirective, setAssignDirective] = useState('');
  const [assignDueAt, setAssignDueAt] = useState('');

  const [progressSummary, setProgressSummary] = useState('');
  const [progressInternal, setProgressInternal] = useState('');

  const [respTitle, setRespTitle] = useState('');
  const [respLegalBasis, setRespLegalBasis] = useState(
    'Luật Tiếp công dân 42/2013/QH13 (sửa đổi Luật 136/2025/QH15); Thông tư 176/2026/TT-BCA'
  );
  const [respBody, setRespBody] = useState('');
  const [respAttachmentId, setRespAttachmentId] = useState<string | null>(null);
  const [uploadingRespFile, setUploadingRespFile] = useState(false);

  const [reviewDecisionNote, setReviewDecisionNote] = useState('');
  const [signatureMode, setSignatureMode] = useState<'WEB_APPROVAL' | 'DIGITAL_SIGNATURE'>('WEB_APPROVAL');

  const [chatTab, setChatTab] = useState<'citizen' | 'internal'>('citizen');
  const [msgText, setMsgText] = useState('');
  const [internalNoteText, setInternalNoteText] = useState('');

  // Admin state
  const [adminUsers, setAdminUsers] = useState<UserPublicRecord[]>([]);
  const [newStaffUsername, setNewStaffUsername] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<RoleCode>('CAN_BO_TIEP_NHAN');
  const [newStaffDept, setNewStaffDept] = useState('dept-tiep-cong-dan');

  const [teamPassword, setTeamPassword] = useState('');
  const [provisionedTeam, setProvisionedTeam] = useState<
    Array<{ user: UserPublicRecord }>
  >([]);
  const [resetTargetUser, setResetTargetUser] = useState<UserPublicRecord | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resettingCreds, setResettingCreds] = useState(false);

  const [adminCategories, setAdminCategories] = useState<CaseCategoryRecord[]>([]);
  const [adminSettings, setAdminSettings] = useState<SystemSettingRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptLevel, setNewDeptLevel] = useState('Đơn vị trực thuộc');
  const [creatingDept, setCreatingDept] = useState(false);
  const [backupChecksum, setBackupChecksum] = useState('');
  const [restoreResult, setRestoreResult] = useState('');

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const visibleSidebar = useMemo(
    () => (user ? SIDEBAR_ITEMS.filter((item) => item.roles.includes(user.roleCode)) : []),
    [user]
  );

  useEffect(() => {
    if (!user || user.roleCode === 'CONG_DAN') return;
    const viewParam = searchParams.get('view');
    if (
      viewParam === 'missing_media' &&
      (user.roleCode === 'QUAN_TRI_VIEN' || user.roleCode === 'LANH_DAO')
    ) {
      setActiveView('missing_media');
      return;
    }
    if (user.roleCode === 'QUAN_TRI_VIEN') {
      setActiveView((prev) =>
        [
          'org_staff',
          'missing_media',
          'users_admin',
          'categories_admin',
          'settings_backup',
          'audit_logs',
          'my_profile',
        ].includes(prev)
          ? prev
          : 'org_staff'
      );
    } else if (searchParams.get('tab') === 'charts') {
      setActiveView('reports');
    } else if (searchParams.get('code')) {
      setActiveView('case_workspace');
    }
  }, [user, searchParams]);

  const loadOperationalData = async () => {
    if (!user || user.roleCode === 'CONG_DAN') return;
    setErrorMsg('');

    if (user.roleCode === 'QUAN_TRI_VIEN') {
      try {
        const [uRes, setRes, logRes] = await Promise.all([
          apiClient.adminListUsers(),
          apiClient.adminGetSettings(),
          apiClient.adminGetAuditLogs(100),
        ]);
        setAdminUsers(uRes.users);
        setDepartments(uRes.departments);
        setAdminSettings(setRes.settings);
        setAuditLogs(logRes.logs);
        setAdminCategories(systemStatus?.categories || []);
      } catch (err) {
        setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu quản trị.');
      }
      return;
    }

    try {
      const [anRes, listRes, staffRes, logRes] = await Promise.all([
        apiClient.getAnalyticsOverview({
          petitionType: filterType || undefined,
          departmentId: filterDept || undefined,
          fromDate: filterFrom || undefined,
          toDate: filterTo || undefined,
        }),
        apiClient.listCases({ search: searchText || undefined }),
        apiClient.listAssignableStaff(),
        user.roleCode === 'LANH_DAO' ? apiClient.adminGetAuditLogs(100) : Promise.resolve({ logs: [] }),
      ]);
      setAnalytics(anRes);
      setCases(listRes.items);
      setStaffList(staffRes.staff);
      setDepartments(staffRes.departments);
      if (user.roleCode === 'LANH_DAO') {
        setAuditLogs(logRes.logs);
      }

      const codeParam = searchParams.get('code');
      if (codeParam) {
        await openCaseWorkspace(codeParam);
      } else if (selectedCaseId) {
        await openCaseWorkspace(selectedCaseId);
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu bảng điều khiển.');
    }
  };

  useEffect(() => {
    if (user && user.roleCode !== 'CONG_DAN') {
      void loadOperationalData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, lastWsEventAt, filterType, filterDept, filterFrom, filterTo]);

  useEffect(() => {
    if (systemStatus?.categories) {
      setAdminCategories(systemStatus.categories);
    }
  }, [systemStatus]);

  const openCaseWorkspace = async (idOrCode: string) => {
    setErrorMsg('');
    setFeedback('');
    try {
      const d = await apiClient.getCaseDetail(idOrCode);
      setDetail(d);
      setSelectedCaseId(d.caseRecord.id);
      setActiveView('case_workspace');
      setReclassCatId(d.caseRecord.categoryId);
      setAssignDeptId(d.caseRecord.currentDepartmentId || 'dept-hanh-chinh');
      setAssignLeadTeam(d.caseRecord.assignedTeamCode || '');
      setAssignCoTeam(d.caseRecord.coTeamCode || '');
      setAssignPrimaryId(d.caseRecord.assignedStaffId || '');
      setAssignCoId(d.assignments?.[0]?.coHandlerStaffId || '');
      setAssignDueAt(d.caseRecord.dueAt ? d.caseRecord.dueAt.slice(0, 10) : '');
      if (d.responses[0]) {
        setRespTitle(d.responses[0].responseTitle);
        setRespBody(d.responses[0].responseBody);
        setRespLegalBasis(d.responses[0].legalBasisText);
        setRespAttachmentId(d.responses[0].attachmentId);
      } else {
        setRespTitle(`Văn bản trả lời hồ sơ ${d.caseRecord.caseCode}`);
        setRespBody('');
        setRespAttachmentId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể mở chi tiết hồ sơ.');
    }
  };

  const viewFilteredCases = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return cases.filter((c) => {
      if (q && !c.caseCode.toLowerCase().includes(q) && !c.title.toLowerCase().includes(q)) return false;
      switch (activeView) {
        case 'unreceived':
          return c.status === 'DA_GUI';
        case 'need_supplement':
          return c.status === 'CHO_BO_SUNG';
        case 'awaiting_assign':
          return c.status === 'DA_TIEP_NHAN';
        case 'assigned_mine':
          return (
            c.assignedStaffId === user?.id ||
            (Boolean(user?.workTeamCode) &&
              (c.assignedTeamCode === user?.workTeamCode || c.coTeamCode === user?.workTeamCode))
          );
        case 'in_progress':
          return ['DANG_XU_LY', 'YEU_CAU_CHINH_SUA'].includes(c.status);
        case 'awaiting_approval':
          return c.status === 'CHO_PHE_DUYET';
        case 'overdue_sla':
          return c.slaBadge === 'SAP_DEN_HAN' || c.slaBadge === 'QUA_HAN';
        case 'completed':
          return ['DA_CO_KET_QUA', 'HOAN_THANH', 'CHUYEN_CO_QUAN_THAM_QUYEN'].includes(c.status);
        default:
          return true;
      }
    });
  }, [cases, activeView, searchText, user]);

  // Action handlers
  const handleReceiveAction = async (action: 'RECEIVE' | 'REQUEST_SUPPLEMENT' | 'TRANSFER') => {
    if (!detail) return;
    setErrorMsg('');
    setFeedback('');
    try {
      await apiClient.receiveCase(detail.caseRecord.id, {
        action,
        note: actionNote,
        categoryId: reclassCatId || undefined,
      });
      setActionNote('');
      setFeedback('Đã cập nhật xử lý bước tiếp nhận và đồng bộ công dân.');
      await loadOperationalData();
      await openCaseWorkspace(detail.caseRecord.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Lỗi thao tác tiếp nhận.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !assignPrimaryId) return;
    setErrorMsg('');
    setFeedback('');
    try {
      await apiClient.assignCase(detail.caseRecord.id, {
        departmentId: assignDeptId,
        leadTeamCode: assignLeadTeam || null,
        coTeamCode: assignCoTeam || null,
        primaryStaffId: assignPrimaryId,
        coHandlerStaffId: assignCoId || null,
        directiveNote: assignDirective,
        dueAt: assignDueAt ? new Date(assignDueAt + 'T17:00:00Z').toISOString() : undefined,
      });
      setFeedback('Đã phân công tổ công tác, cán bộ trực tiếp xử lý & thiết lập thời hạn thành công.');
      await loadOperationalData();
      await openCaseWorkspace(detail.caseRecord.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Lỗi phân công hồ sơ.');
    }
  };

  const leadTeamCandidates = useMemo(() => {
    if (!assignLeadTeam) return staffList;
    return staffList.filter((s) => s.workTeamCode === assignLeadTeam);
  }, [staffList, assignLeadTeam]);

  const coTeamCandidates = useMemo(() => {
    const pool = assignCoTeam ? staffList.filter((s) => s.workTeamCode === assignCoTeam) : staffList;
    return pool.filter((s) => s.id !== assignPrimaryId);
  }, [staffList, assignCoTeam, assignPrimaryId]);

  const handleRemindOfficer = async () => {
    if (!detail) return;
    try {
      await apiClient.remindCase(detail.caseRecord.id);
      setFeedback('Đã gửi thông báo nhắc hạn xử lý tới cán bộ phụ trách.');
      await openCaseWorkspace(detail.caseRecord.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể gửi nhắc hạn.');
    }
  };

  const handleProgressUpdate = async (toStatus: 'DANG_XU_LY' | 'CHO_BO_SUNG') => {
    if (!detail || !progressSummary.trim()) return;
    setErrorMsg('');
    setFeedback('');
    try {
      await apiClient.updateProgress(detail.caseRecord.id, {
        toStatus,
        publicSummary: progressSummary.trim(),
        internalDetail: progressInternal.trim(),
      });
      setProgressSummary('');
      setProgressInternal('');
      setFeedback('Đã ghi nhận tiến độ xử lý mới.');
      await loadOperationalData();
      await openCaseWorkspace(detail.caseRecord.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Lỗi cập nhật tiến độ.');
    }
  };

  const handleUploadResponseFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !detail) return;
    setUploadingRespFile(true);
    try {
      const res = await apiClient.uploadAttachment(detail.caseRecord.id, file);
      setRespAttachmentId(res.attachment.id);
      setFeedback(`Đã đính kèm văn bản phản hồi "${res.attachment.originalFilename}" (Mã hóa AES-256).`);
      await openCaseWorkspace(detail.caseRecord.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Lỗi tải văn bản đính kèm.');
    } finally {
      setUploadingRespFile(false);
    }
  };

  const handleSaveOrSubmitResponse = async (submitForApproval: boolean) => {
    if (!detail) return;
    setErrorMsg('');
    setFeedback('');
    try {
      await apiClient.saveResponseDraft(detail.caseRecord.id, {
        responseTitle: respTitle,
        responseBody: respBody,
        legalBasisText: respLegalBasis,
        attachmentId: respAttachmentId,
        submitForApproval,
      });
      setFeedback(
        submitForApproval
          ? 'Đã trình dự thảo văn bản trả lời lên Lãnh đạo phê duyệt!'
          : 'Đã lưu bản nháp văn bản trả lời.'
      );
      await loadOperationalData();
      await openCaseWorkspace(detail.caseRecord.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Lỗi lưu/trình dự thảo phản hồi.');
    }
  };

  const handleLeaderReview = async (
    approvalId: string,
    decision: 'APPROVED' | 'REVISION_REQUESTED',
    publishToCitizen: boolean
  ) => {
    if (!detail) return;
    setErrorMsg('');
    setFeedback('');
    try {
      await apiClient.reviewApproval(detail.caseRecord.id, approvalId, {
        decision,
        decisionNote: reviewDecisionNote,
        publishToCitizen,
        signatureMode,
      });
      setReviewDecisionNote('');
      setFeedback(
        publishToCitizen && decision === 'APPROVED'
          ? 'Lãnh đạo đã phê duyệt và TRẢ KẾT QUẢ CHÍNH THỨC CHO CÔNG DÂN!'
          : 'Đã ghi nhận ý kiến thẩm định của Lãnh đạo.'
      );
      await loadOperationalData();
      await openCaseWorkspace(detail.caseRecord.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Lỗi phê duyệt hồ sơ.');
    }
  };

  const handleSendMessageOrNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setErrorMsg('');
    try {
      if (chatTab === 'citizen') {
        if (!msgText.trim()) return;
        await apiClient.postMessage(detail.caseRecord.id, msgText.trim(), 'MESSAGE');
        setMsgText('');
      } else {
        if (!internalNoteText.trim()) return;
        await apiClient.addInternalNote(detail.caseRecord.id, internalNoteText.trim());
        setInternalNoteText('');
      }
      await openCaseWorkspace(detail.caseRecord.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể gửi.');
    }
  };

  // Admin handlers
  const handleCreateStaffUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    try {
      const res = await apiClient.adminCreateUser({
        username: newStaffUsername,
        fullName: newStaffName,
        password: newStaffPassword,
        roleCode: newStaffRole,
        departmentId: newStaffDept,
      });
      setNewStaffUsername('');
      setNewStaffName('');
      setNewStaffPassword('');
      setFeedback(`Đã cấp tài khoản cán bộ "${res.user.username}" (${res.user.roleName}).`);
      await loadOperationalData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tạo tài khoản cán bộ.');
    }
  };

  const handleProvisionStagingTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    try {
      const res = await apiClient.adminProvisionStagingTeam(teamPassword);
      setProvisionedTeam(res.provisioned);
      setTeamPassword('');
      setFeedback(`Đã khởi tạo ${res.provisioned.length} tài khoản tổ nghiệp vụ STAGING.`);
      await loadOperationalData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể khởi tạo tổ thử nghiệm.');
    }
  };

  const handleResetUserCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTargetUser) return;
    setErrorMsg('');
    setFeedback('');
    setResettingCreds(true);
    try {
      const res = await apiClient.adminResetUserCredentials(resetTargetUser.id, {
        newPassword: resetNewPassword.trim(),
      });
      setResetNewPassword('');
      setFeedback(`Đã đặt lại mật khẩu cho tài khoản "${res.user.username}" và mở khóa phiên cũ.`);
      setResetTargetUser(null);
      await loadOperationalData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể đặt lại mật khẩu.');
    } finally {
      setResettingCreds(false);
    }
  };

  const handleBackupDownload = async () => {
    setErrorMsg('');
    try {
      const { blob, sha256, filename } = await apiClient.adminBackupDatabase();
      setBackupChecksum(`${filename} · SHA-256: ${sha256}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      await loadOperationalData();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setRestoreResult('');
    try {
      const res = await apiClient.adminRestoreDatabase(file);
      setRestoreResult(
        `Khôi phục thành công ${res.summary.tableCount} bảng · ${res.summary.restoredUsersCount} tài khoản · ${res.summary.restoredCasesCount} hồ sơ.`
      );
      await refreshSystemStatus();
      await loadOperationalData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Khôi phục cơ sở dữ liệu thất bại.');
    }
  };

  if (loadingAuth) {
    return <div className="py-16 text-center text-sm text-stone-500">Đang xác thực tài khoản, vui lòng chờ...</div>;
  }

  if (authStatus === 'network_error') {
    return (
      <div className="py-12 px-4 sm:px-6">
        <div className="mx-auto max-w-[680px] rounded-2xl border border-red-300 bg-red-50 dark:bg-red-950/30 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-red-700 dark:text-red-300">
            {authError || 'Không thể kết nối máy chủ. Vui lòng thử lại.'}
          </p>
          <button
            type="button"
            onClick={() => void refreshAuth()}
            className="rounded-xl bg-[#124734] px-4 py-2 text-xs font-semibold text-white"
          >
            Thử kết nối lại
          </button>
        </div>
      </div>
    );
  }

  if (!user || user.roleCode === 'CONG_DAN') {
    return (
      <div className="py-12 px-4 sm:px-6">
        <div className="mx-auto max-w-[760px] rounded-2xl border-2 border-[#800000] bg-white dark:bg-stone-900 p-8 text-center space-y-4">
          <Lock className="h-10 w-10 text-[#800000] mx-auto" />
          <h1 className="font-editorial text-2xl font-bold">
            Khu vực dành riêng cho Cán bộ, Lãnh đạo &amp; Quản trị hệ thống
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {authStatus === 'expired'
              ? authError || 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại qua cổng cán bộ.'
              : 'Vui lòng đăng nhập qua cổng cán bộ để truy cập Dashboard nghiệp vụ.'}
          </p>
          <Link
            to="/can-bo/dang-nhap"
            className="inline-flex items-center gap-2 rounded-xl bg-[#800000] px-6 py-3 text-sm font-bold text-white"
          >
            <ShieldCheck className="h-4 w-4 text-[#F6DE86]" />
            Đến trang Đăng nhập Cán bộ (/can-bo/dang-nhap)
          </Link>
        </div>
      </div>
    );
  }

  const pendingApproval = detail?.approvals?.find((a) => a.decision === 'PENDING');
  const exportQs = new URLSearchParams({
    ...(filterDept ? { departmentId: filterDept } : {}),
    ...(filterType ? { petitionType: filterType } : {}),
    ...(filterFrom ? { fromDate: filterFrom } : {}),
    ...(filterTo ? { toDate: filterTo } : {}),
  }).toString();

  return (
    <div className="min-h-[calc(100vh-140px)] bg-stone-50 dark:bg-stone-950">
      <div className="mx-auto max-w-[1460px] px-3 sm:px-5 py-6 flex flex-col lg:flex-row gap-6">
        {/* 15-View Role-Filtered Sidebar */}
        <aside className="lg:w-64 shrink-0 space-y-3">
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#800000] dark:text-amber-300">
              {user.roleName}
            </p>
            <p className="font-bold text-sm text-stone-900 dark:text-white">{user.fullName}</p>
            {(user.rankTitle || user.positionTitle) && (
              <p className="text-[11px] font-semibold text-[#124734] dark:text-emerald-300">
                {[user.rankTitle, user.positionTitle].filter(Boolean).join(' · ')}
              </p>
            )}
            <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-snug">
              {formatStaffUnitHierarchy(user)}
            </p>
            <p className="text-[10px] font-mono text-stone-400 pt-1">
              ENV: {systemStatus?.appEnv || 'STAGING'} · RBAC ACTIVE
            </p>
          </div>

          <nav
            aria-label="Menu chức năng cán bộ"
            className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-2 space-y-1"
          >
            {visibleSidebar.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setErrorMsg('');
                    setFeedback('');
                  }}
                  className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs sm:text-[13px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#124734] text-white'
                      : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace Content */}
        <div className="flex-1 min-w-0 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm font-medium text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}
          {feedback && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm font-medium text-[#124734] dark:text-emerald-300">
              {feedback}
            </div>
          )}

          {/* VIEW 1: OVERVIEW (10 SQL KPIs + Charts) */}
          {activeView === 'overview' && analytics && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-editorial text-2xl font-bold">
                    Tổng quan vận hành Thanh tra số ({systemStatus?.appEnv || 'STAGING'})
                  </h1>
                  <p className="text-xs text-stone-500">
                    Số liệu tổng hợp trực tiếp bằng truy vấn SQL từ cơ sở dữ liệu máy chủ.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void loadOperationalData()}
                    className="rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3.5 py-2 text-xs font-semibold"
                  >
                    Làm mới số liệu
                  </button>
                </div>
              </div>

              {/* 10 Live KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { label: '1. Tổng đơn đã nhận', val: analytics.kpis.totalReceived },
                  { label: '2. Tiếp nhận hôm nay', val: analytics.kpis.receivedToday },
                  { label: '3. Chờ kiểm tra/tiếp nhận', val: analytics.kpis.awaitingReceive },
                  { label: '4. Chờ công dân bổ sung', val: analytics.kpis.awaitingSupplement },
                  { label: '5. Đang giải quyết', val: analytics.kpis.inProgress },
                  { label: '6. Chờ lãnh đạo duyệt', val: analytics.kpis.awaitingApproval },
                  { label: '7. Sắp đến hạn (<=3 ngày)', val: analytics.kpis.nearDeadline },
                  { label: '8. Quá hạn xử lý', val: analytics.kpis.overdue },
                  { label: '9. Đã có KQ / Hoàn thành', val: analytics.kpis.completed },
                  {
                    label: '10. Hài lòng công dân',
                    val: `${analytics.kpis.satisfactionRate}% (${analytics.kpis.avgRating}/5)`,
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4"
                  >
                    <p className="text-[11px] font-medium text-stone-500">{k.label}</p>
                    <p className="mt-1.5 font-mono text-xl font-bold text-[#124734] dark:text-emerald-300 tabular-nums">
                      {k.val}
                    </p>
                  </div>
                ))}
              </div>

              {/* Charts Preview */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
                  <h2 className="text-sm font-bold mb-3">Phân bố theo loại thủ tục</h2>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={analytics.charts.byType}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={78}
                          label
                          isAnimationActive={false}
                        >
                          {analytics.charts.byType.map((_, idx) => (
                            <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
                  <h2 className="text-sm font-bold mb-3">Trạng thái xử lý thực tế</h2>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.charts.byStatus}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="status" fontSize={10} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip />
                        <Bar dataKey="count" name="Số hồ sơ" fill="#800000" isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEWS 2-9: SCOPED QUEUES */}
          {[
            'unreceived',
            'need_supplement',
            'awaiting_assign',
            'assigned_mine',
            'in_progress',
            'awaiting_approval',
            'overdue_sla',
            'completed',
          ].includes(activeView) && (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-editorial text-xl font-bold">
                  {SIDEBAR_ITEMS.find((i) => i.id === activeView)?.label} ({viewFilteredCases.length})
                </h1>
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Tìm mã hồ sơ hoặc tiêu đề..."
                  className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 text-xs sm:text-sm"
                />
              </div>

              {viewFilteredCases.length === 0 ? (
                <p className="py-10 text-center text-sm text-stone-500">
                  Không có hồ sơ nào trong hàng đợi này.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 uppercase text-stone-500">
                      <tr>
                        <th className="px-3 py-2.5">Mã hồ sơ</th>
                        <th className="px-3 py-2.5">Loại</th>
                        <th className="px-3 py-2.5">Tiêu đề</th>
                        <th className="px-3 py-2.5">Đơn vị / Cán bộ</th>
                        <th className="px-3 py-2.5">Hạn SLA</th>
                        <th className="px-3 py-2.5">Trạng thái</th>
                        <th className="px-3 py-2.5">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                      {viewFilteredCases.map((c) => (
                        <tr key={c.id} className="hover:bg-stone-50 dark:hover:bg-stone-950/60">
                          <td className="px-3 py-2.5 font-mono font-bold text-[#800000] dark:text-amber-300 whitespace-nowrap">
                            {c.caseCode}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap font-semibold">{c.petitionType}</td>
                          <td className="px-3 py-2.5 max-w-xs truncate">{c.title}</td>
                          <td className="px-3 py-2.5 text-stone-600 dark:text-stone-400">
                            <p>{c.currentDepartmentName || 'Chưa phân'}</p>
                            {c.assignedTeamName && (
                              <p className="text-[11px] font-semibold text-[#124734] dark:text-emerald-300">
                                {c.assignedTeamName}
                              </p>
                            )}
                            {c.assignedStaffName && (
                              <p className="text-[11px] text-stone-500">{c.assignedStaffName}</p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                            <span
                              className={
                                c.slaBadge === 'QUA_HAN'
                                  ? 'text-red-600 font-bold'
                                  : c.slaBadge === 'SAP_DEN_HAN'
                                  ? 'text-amber-600 font-bold'
                                  : ''
                              }
                            >
                              {c.dueAt ? c.dueAt.slice(0, 10) : '-'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-semibold whitespace-nowrap">
                            {STATUS_LABELS[c.status]}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void openCaseWorkspace(c.id)}
                              className="rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d3527]"
                            >
                              Mở xử lý 3 cột
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* VIEW 10: 3-PANEL CASE WORKSPACE */}
          {activeView === 'case_workspace' && (
            <div className="space-y-4">
              {/* Quick selector */}
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm">
                  <span className="font-bold">Chọn hồ sơ xử lý:</span>
                  <select
                    value={detail?.caseRecord.id || ''}
                    onChange={(e) => e.target.value && void openCaseWorkspace(e.target.value)}
                    className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-1.5 font-mono text-xs"
                  >
                    <option value="">-- Chọn từ {cases.length} hồ sơ thuộc phạm vi --</option>
                    {cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.caseCode} · {c.petitionType} · {STATUS_LABELS[c.status]}
                      </option>
                    ))}
                  </select>
                </div>
                {detail && (
                  <span className="rounded-lg bg-[#800000] px-3 py-1 text-xs font-bold text-white">
                    {STATUS_LABELS[detail.caseRecord.status]}
                  </span>
                )}
              </div>

              {!detail ? (
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-12 text-center text-sm text-stone-500">
                  Chọn một hồ sơ từ danh sách hoặc hàng đợi để mở không gian xử lý 3 cột.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                  {/* LEFT PANEL: Immutable Original Submission & Vault Files */}
                  <div className="xl:col-span-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
                    <div className="border-b border-stone-200 dark:border-stone-800 pb-3">
                      <p className="font-mono text-sm font-bold text-[#800000] dark:text-amber-300">
                        {detail.caseRecord.caseCode}
                      </p>
                      <h2 className="mt-1 font-editorial text-lg font-bold">{detail.caseRecord.title}</h2>
                      <p className="text-xs text-stone-500 mt-1">
                        Hồ sơ gốc của công dân (Không thể sửa nội dung gốc)
                      </p>
                    </div>

                    <dl className="space-y-2 text-xs">
                      <div>
                        <dt className="text-stone-500">Người gửi</dt>
                        <dd className="font-semibold">
                          {detail.caseRecord.senderNameSnapshot} · {detail.caseRecord.senderPhoneSnapshot}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-stone-500">Địa điểm / Thời gian xảy ra</dt>
                        <dd>
                          {detail.caseRecord.locationText} ({detail.caseRecord.occurredAtText || 'Không ghi'})
                        </dd>
                      </div>
                      <div>
                        <dt className="text-stone-500">Nội dung trình bày</dt>
                        <dd className="mt-1 rounded-xl bg-stone-50 dark:bg-stone-950 p-3 text-sm whitespace-pre-line">
                          {detail.caseRecord.content}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-stone-500">Yêu cầu xử lý</dt>
                        <dd className="mt-1 rounded-xl bg-stone-50 dark:bg-stone-950 p-3 text-sm">
                          {detail.caseRecord.requestText}
                        </dd>
                      </div>
                    </dl>

                    {detail.caseRecord.aiSummaryHint && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs">
                        <p className="font-bold">Gợi ý phân loại ban đầu:</p>
                        <p className="mt-0.5">{detail.caseRecord.aiSummaryHint}</p>
                        {detail.caseRecord.duplicateHintCode && (
                          <p className="mt-1 font-semibold text-amber-800">
                            Cảnh báo tương đồng: {detail.caseRecord.duplicateHintCode}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                      <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Tài liệu trong Kho mã hóa ({detail.attachments.length})
                      </p>
                      {detail.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 dark:border-stone-800 p-2.5 text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Paperclip className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{att.originalFilename}</span>
                          </div>
                          {att.scanStatus === 'CLEAN' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void apiClient
                                  .downloadFile(
                                    `/api/cases/${detail.caseRecord.id}/attachments/${att.id}/download`,
                                    att.originalFilename
                                  )
                                  .catch((err) =>
                                    setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tải tệp đính kèm.')
                                  )
                              }
                              className="inline-flex items-center gap-1 text-[#124734] font-semibold hover:underline"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Tải
                            </button>
                          ) : (
                            <span className="text-red-600 font-bold">QUARANTINED</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* CENTER PANEL: Role-Gated Actions, Assignment, Draft & Approval, Citizen vs Internal Notes */}
                  <div className="xl:col-span-5 space-y-5">
                    {/* Reception Officer Actions */}
                    {(user.roleCode === 'CAN_BO_TIEP_NHAN' || user.roleCode === 'LANH_DAO') &&
                      detail.caseRecord.status === 'DA_GUI' && (
                        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
                          <h3 className="font-bold text-sm text-[#124734] dark:text-emerald-400">
                            1. Xử lý Tiếp nhận &amp; Phân loại hồ sơ
                          </h3>
                          <select
                            value={reclassCatId}
                            onChange={(e) => setReclassCatId(e.target.value)}
                            className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                          >
                            {(systemStatus?.categories || []).map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.petitionType} – {cat.name} ({cat.defaultSlaDays} ngày)
                              </option>
                            ))}
                          </select>
                          <textarea
                            rows={2}
                            value={actionNote}
                            onChange={(e) => setActionNote(e.target.value)}
                            placeholder="Ghi chú kiểm tra điều kiện / nội dung yêu cầu bổ sung (nếu có)..."
                            className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void handleReceiveAction('RECEIVE')}
                              className="rounded-xl bg-[#124734] px-3.5 py-2 text-xs font-semibold text-white"
                            >
                              Tiếp nhận &amp; Chuyển Lãnh đạo
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReceiveAction('REQUEST_SUPPLEMENT')}
                              className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white"
                            >
                              Yêu cầu bổ sung
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReceiveAction('TRANSFER')}
                              className="rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-semibold"
                            >
                              Chuyển thẩm quyền khác
                            </button>
                          </div>
                        </div>
                      )}

                    {/* Leader 7-Field Team-Filtered Assignment Form */}
                    {user.roleCode === 'LANH_DAO' &&
                      !['DA_CO_KET_QUA', 'HOAN_THANH', 'CHUYEN_CO_QUAN_THAM_QUYEN'].includes(
                        detail.caseRecord.status
                      ) && (
                        <form
                          onSubmit={handleAssignSubmit}
                          className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-bold text-sm text-[#800000] dark:text-amber-300">
                              2. Lãnh đạo Phân công theo Tổ công tác &amp; Chỉ đạo xử lý
                            </h3>
                            {detail.caseRecord.assignedStaffId && (
                              <button
                                type="button"
                                onClick={handleRemindOfficer}
                                className="rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900"
                              >
                                Nhắc hạn xử lý
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div>
                              <label className="block font-semibold mb-1">1. Đơn vị chủ trì (*)</label>
                              <select
                                value={assignDeptId}
                                onChange={(e) => setAssignDeptId(e.target.value)}
                                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                              >
                                {departments.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">2. Tổ công tác chủ trì</label>
                              <select
                                value={assignLeadTeam}
                                onChange={(e) => {
                                  const nextTeam = e.target.value;
                                  setAssignLeadTeam(nextTeam);
                                  if (nextTeam) {
                                    const stillValid = staffList.some(
                                      (s) => s.id === assignPrimaryId && s.workTeamCode === nextTeam
                                    );
                                    if (!stillValid) setAssignPrimaryId('');
                                  }
                                }}
                                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                              >
                                <option value="">-- Tất cả tổ / Chưa chọn tổ --</option>
                                {COMMUNE_WORK_TEAMS.map((t) => (
                                  <option key={t.code} value={t.code}>
                                    0{t.order}. {t.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">3. Cán bộ trực tiếp xử lý (*)</label>
                              <select
                                required
                                value={assignPrimaryId}
                                onChange={(e) => setAssignPrimaryId(e.target.value)}
                                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                              >
                                <option value="">
                                  -- Chọn cán bộ ({leadTeamCandidates.length} đang hoạt động) --
                                </option>
                                {leadTeamCandidates.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.fullName}
                                    {s.workTeamName ? ` · ${s.workTeamName}` : ` (${s.roleName})`}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">4. Tổ công tác phối hợp</label>
                              <select
                                value={assignCoTeam}
                                onChange={(e) => {
                                  const nextCo = e.target.value;
                                  setAssignCoTeam(nextCo);
                                  if (nextCo) {
                                    const stillValid = staffList.some(
                                      (s) => s.id === assignCoId && s.workTeamCode === nextCo
                                    );
                                    if (!stillValid) setAssignCoId('');
                                  }
                                }}
                                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                              >
                                <option value="">-- Không phối hợp tổ khác --</option>
                                {COMMUNE_WORK_TEAMS.map((t) => (
                                  <option key={t.code} value={t.code}>
                                    0{t.order}. {t.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">5. Cán bộ phối hợp</label>
                              <select
                                value={assignCoId}
                                onChange={(e) => setAssignCoId(e.target.value)}
                                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                              >
                                <option value="">-- Không --</option>
                                {coTeamCandidates.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.fullName}
                                    {s.workTeamName ? ` · ${s.workTeamName}` : ''}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">7. Thời hạn hoàn thành</label>
                              <input
                                type="date"
                                value={assignDueAt}
                                onChange={(e) => setAssignDueAt(e.target.value)}
                                className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-2.5 py-2"
                              />
                            </div>
                          </div>
                          <div className="text-xs">
                            <label className="block font-semibold mb-1">6. Nội dung chỉ đạo</label>
                            <textarea
                              rows={2}
                              value={assignDirective}
                              onChange={(e) => setAssignDirective(e.target.value)}
                              placeholder="Nội dung chỉ đạo cụ thể của Lãnh đạo (hệ thống không tự động phân công khi chưa có phê duyệt)..."
                              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                            />
                          </div>
                          <button
                            type="submit"
                            className="rounded-xl bg-[#800000] px-4 py-2 text-xs font-semibold text-white"
                          >
                            Phân công xử lý &amp; Gửi thông báo
                          </button>
                        </form>
                      )}

                    {/* Processing Officer Progress & Draft Response */}
                    {(user.roleCode === 'CAN_BO_XU_LY' || user.roleCode === 'LANH_DAO') &&
                      ['DA_TIEP_NHAN', 'DANG_XU_LY', 'YEU_CAU_CHINH_SUA', 'CHO_BO_SUNG'].includes(
                        detail.caseRecord.status
                      ) && (
                        <>
                          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
                            <h3 className="font-bold text-sm">3. Cập nhật tiến độ xử lý / Yêu cầu bổ sung</h3>
                            <input
                              type="text"
                              value={progressSummary}
                              onChange={(e) => setProgressSummary(e.target.value)}
                              placeholder="Tóm tắt tiến độ công khai gửi công dân..."
                              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                            />
                            <input
                              type="text"
                              value={progressInternal}
                              onChange={(e) => setProgressInternal(e.target.value)}
                              placeholder="Chi tiết nghiệp vụ nội bộ (Công dân không thấy)..."
                              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => void handleProgressUpdate('DANG_XU_LY')}
                                className="rounded-xl bg-[#124734] px-3.5 py-2 text-xs font-semibold text-white"
                              >
                                Cập nhật tiến độ
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleProgressUpdate('CHO_BO_SUNG')}
                                className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white"
                              >
                                Yêu cầu công dân bổ sung
                              </button>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
                            <h3 className="font-bold text-sm text-[#124734] dark:text-emerald-400 flex items-center gap-1.5">
                              <FileText className="h-4 w-4" />
                              4. Dự thảo văn bản kết quả &amp; Trình Lãnh đạo duyệt
                            </h3>
                            <input
                              type="text"
                              value={respTitle}
                              onChange={(e) => setRespTitle(e.target.value)}
                              placeholder="Tiêu đề văn bản trả lời công dân"
                              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                            />
                            <input
                              type="text"
                              value={respLegalBasis}
                              onChange={(e) => setRespLegalBasis(e.target.value)}
                              placeholder="Căn cứ pháp lý áp dụng"
                              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs"
                            />
                            <textarea
                              rows={4}
                              value={respBody}
                              onChange={(e) => setRespBody(e.target.value)}
                              placeholder="Nội dung kết quả kiểm tra, xác minh và trả lời công dân..."
                              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold cursor-pointer">
                                <Upload className="h-3.5 w-3.5" />
                                {uploadingRespFile ? 'Đang mã hóa...' : 'Đính kèm văn bản KQ (PDF/DOCX)'}
                                <input
                                  type="file"
                                  accept=".pdf,.docx,.jpg,.png"
                                  onChange={handleUploadResponseFile}
                                  className="sr-only"
                                />
                              </label>
                              {respAttachmentId && (
                                <span className="text-[11px] font-semibold text-emerald-700">
                                  Đã gắn tệp kết quả
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => void handleSaveOrSubmitResponse(false)}
                                className="rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-semibold"
                              >
                                Lưu dự thảo
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveOrSubmitResponse(true)}
                                className="rounded-xl bg-[#800000] px-4 py-2 text-xs font-semibold text-white"
                              >
                                Trình Lãnh đạo phê duyệt
                              </button>
                            </div>
                          </div>
                        </>
                      )}

                    {/* Leader Approval & Publish Result */}
                    {user.roleCode === 'LANH_DAO' && pendingApproval && (
                      <div className="rounded-2xl border-2 border-[#D4AF37] bg-amber-50/40 dark:bg-amber-950/20 p-5 space-y-3">
                        <h3 className="font-bold text-sm text-[#800000] dark:text-amber-300 flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" />
                          Lãnh đạo thẩm định &amp; Phát hành kết quả
                        </h3>
                        {detail.responses[0] && (
                          <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3 text-xs space-y-1">
                            <p className="font-bold">{detail.responses[0].responseTitle}</p>
                            <p className="whitespace-pre-line text-stone-700 dark:text-stone-300">
                              {detail.responses[0].responseBody}
                            </p>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              checked={signatureMode === 'WEB_APPROVAL'}
                              onChange={() => setSignatureMode('WEB_APPROVAL')}
                            />
                            <span>Phê duyệt điện tử trên web (Không giả lập chữ ký số)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              checked={signatureMode === 'DIGITAL_SIGNATURE'}
                              onChange={() => setSignatureMode('DIGITAL_SIGNATURE')}
                            />
                            <span>Xác nhận đã gắn văn bản ký số hợp lệ</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          value={reviewDecisionNote}
                          onChange={(e) => setReviewDecisionNote(e.target.value)}
                          placeholder="Ý kiến phê duyệt hoặc yêu cầu chỉnh sửa..."
                          className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleLeaderReview(pendingApproval.id, 'REVISION_REQUESTED', false)}
                            className="rounded-xl border border-red-400 bg-white px-3.5 py-2 text-xs font-semibold text-red-700"
                          >
                            Yêu cầu cán bộ chỉnh sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleLeaderReview(pendingApproval.id, 'APPROVED', true)}
                            className="rounded-xl bg-[#124734] px-4 py-2 text-xs font-bold text-white"
                          >
                            Phê duyệt &amp; TRẢ KẾT QUẢ CHO CÔNG DÂN
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Citizen Messaging vs Internal Notes */}
                    <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
                      <div className="flex gap-2 border-b border-stone-200 dark:border-stone-800 pb-2 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setChatTab('citizen')}
                          className={`rounded-lg px-3 py-1.5 ${
                            chatTab === 'citizen' ? 'bg-[#124734] text-white' : 'text-stone-600'
                          }`}
                        >
                          <MessageSquare className="inline h-3.5 w-3.5 mr-1" />
                          Trao đổi Công dân ({detail.messages.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setChatTab('internal')}
                          className={`rounded-lg px-3 py-1.5 ${
                            chatTab === 'internal' ? 'bg-[#800000] text-white' : 'text-stone-600'
                          }`}
                        >
                          <Lock className="inline h-3.5 w-3.5 mr-1" />
                          Ghi chú nội bộ ({detail.internalNotes?.length || 0})
                        </button>
                      </div>

                      {chatTab === 'citizen' ? (
                        <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
                          {detail.messages.map((m) => (
                            <div key={m.id} className="rounded-lg bg-stone-50 dark:bg-stone-950 p-2.5">
                              <span className="font-bold">{m.senderDisplayLabel}: </span>
                              <span>{m.body}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
                          {(detail.internalNotes || []).map((n) => (
                            <div
                              key={n.id}
                              className="rounded-lg border border-amber-200 bg-amber-50/50 dark:bg-amber-950/30 p-2.5"
                            >
                              <span className="font-bold">{n.authorName || 'Cán bộ'}: </span>
                              <span>{n.noteText}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <form onSubmit={handleSendMessageOrNote} className="flex gap-2">
                        <input
                          type="text"
                          value={chatTab === 'citizen' ? msgText : internalNoteText}
                          onChange={(e) =>
                            chatTab === 'citizen'
                              ? setMsgText(e.target.value)
                              : setInternalNoteText(e.target.value)
                          }
                          placeholder={
                            chatTab === 'citizen'
                              ? 'Nhắn công dân (Hiển thị minh bạch tới công dân)...'
                              : 'Ghi chú nội bộ (Công dân tuyệt đối không thấy)...'
                          }
                          className="flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-[#124734] px-3.5 py-2 text-xs font-semibold text-white"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* RIGHT PANEL: Immutable Case History & Assignment Audit */}
                  <div className="xl:col-span-3 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
                    {(detail.assignments || []).length > 0 && (
                      <div className="space-y-2 border-b border-stone-200 dark:border-stone-800 pb-3">
                        <h3 className="font-bold text-sm">
                          Lịch sử phân công ({detail.assignments!.length})
                        </h3>
                        <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                          {detail.assignments!.map((a) => (
                            <div
                              key={a.id}
                              className={`rounded-xl border p-2.5 space-y-1 ${
                                a.isActive
                                  ? 'border-[#124734]/50 bg-emerald-50/40 dark:bg-emerald-950/20'
                                  : 'border-stone-200 dark:border-stone-800 opacity-80'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 font-semibold">
                                <span className="text-[#124734] dark:text-emerald-300">
                                  {a.leadTeamName || a.departmentName || 'Đơn vị xử lý'}
                                </span>
                                <span className="font-mono text-[10px] text-stone-400">
                                  {a.createdAt.slice(0, 16).replace('T', ' ')}
                                </span>
                              </div>
                              <p>Xử lý chính: <strong>{a.primaryStaffName || '-'}</strong></p>
                              {(a.coTeamName || a.coHandlerStaffName) && (
                                <p className="text-stone-600 dark:text-stone-400">
                                  Phối hợp: {[a.coTeamName, a.coHandlerStaffName].filter(Boolean).join(' · ')}
                                </p>
                              )}
                              <p className="text-[11px] text-stone-500">
                                Người giao: {a.assignedByName || '-'}
                                {a.dueAt ? ` · Hạn: ${a.dueAt.slice(0, 10)}` : ''}
                              </p>
                              {a.directiveNote && (
                                <p className="text-[11px] italic text-stone-600 dark:text-stone-400">
                                  Chỉ đạo: {a.directiveNote}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <h3 className="font-bold text-sm border-b border-stone-200 dark:border-stone-800 pb-2">
                      Lịch sử bất biến ({detail.history.length})
                    </h3>
                    <div className="space-y-3 max-h-[540px] overflow-y-auto text-xs">
                      {detail.history.map((h) => (
                        <div key={h.id} className="rounded-xl border border-stone-200 dark:border-stone-800 p-3 space-y-1">
                          <div className="flex items-center justify-between font-bold">
                            <span>{STATUS_LABELS[h.toStatus as CaseRecord['status']] || h.toStatus}</span>
                            <span className="font-mono text-[10px] text-stone-400">
                              {h.createdAt.slice(11, 16)}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#124734] dark:text-emerald-400 font-semibold">
                            {h.actorDisplay} · {h.departmentName}
                          </p>
                          <p className="text-stone-700 dark:text-stone-300">{h.publicSummary}</p>
                          {h.internalDetail && (
                            <p className="text-[11px] text-stone-500 italic">Nội bộ: {h.internalDetail}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 11: REPORTS & EXPORT */}
          {activeView === 'reports' && analytics && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="font-editorial text-xl font-bold">Báo cáo thống kê nghiệp vụ (Theo bộ lọc SQL)</h1>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void apiClient
                          .downloadFile(`/api/analytics/export?format=csv&${exportQs}`, 'bao-cao-thanh-tra.csv')
                          .catch((err) =>
                            setErrorMsg(err instanceof ApiError ? err.message : 'Không thể xuất báo cáo CSV.')
                          )
                      }
                      className="rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold hover:bg-stone-100"
                    >
                      Xuất CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void apiClient
                          .downloadFile(`/api/analytics/export?format=xls&${exportQs}`, 'bao-cao-thanh-tra.xls')
                          .catch((err) =>
                            setErrorMsg(err instanceof ApiError ? err.message : 'Không thể xuất báo cáo Excel.')
                          )
                      }
                      className="rounded-xl border border-emerald-700 text-[#124734] px-3 py-2 text-xs font-semibold hover:bg-emerald-50"
                    >
                      Xuất Excel
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void apiClient
                          .downloadFile(`/api/analytics/export?format=doc&${exportQs}`, 'bao-cao-thanh-tra.doc')
                          .catch((err) =>
                            setErrorMsg(err instanceof ApiError ? err.message : 'Không thể xuất báo cáo Word.')
                          )
                      }
                      className="rounded-xl bg-[#800000] text-white px-3 py-2 text-xs font-semibold"
                    >
                      Xuất Word
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  >
                    <option value="">Tất cả loại thủ tục</option>
                    <option value="Phản ánh">Phản ánh</option>
                    <option value="Kiến nghị">Kiến nghị</option>
                    <option value="Khiếu nại">Khiếu nại</option>
                    <option value="Tố cáo">Tố cáo</option>
                  </select>
                  <select
                    value={filterDept}
                    onChange={(e) => setFilterDept(e.target.value)}
                    className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  >
                    <option value="">Tất cả đơn vị</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={filterFrom}
                    onChange={(e) => setFilterFrom(e.target.value)}
                    className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                  <input
                    type="date"
                    value={filterTo}
                    onChange={(e) => setFilterTo(e.target.value)}
                    className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
                  <h2 className="text-sm font-bold mb-3">Xu hướng tiếp nhận &amp; hoàn thành</h2>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={analytics.charts.monthlyTrend}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="month" fontSize={11} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="received" name="Đã nhận" stroke="#800000" isAnimationActive={false} />
                        <Line type="monotone" dataKey="completed" name="Hoàn thành" stroke="#124734" isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5">
                  <h2 className="text-sm font-bold mb-3">Đánh giá mức độ hài lòng (1–5 sao)</h2>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.charts.ratingBreakdown} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis type="number" allowDecimals={false} fontSize={11} />
                        <YAxis type="category" dataKey="stars" fontSize={11} width={52} />
                        <Tooltip />
                        <Bar dataKey="count" name="Lượt đánh giá" fill="#124734" isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 11B: TEAM STATISTICS FOR 05 COMMUNE WORK TEAMS */}
          {activeView === 'team_stats' && (user.roleCode === 'LANH_DAO' || user.roleCode === 'CAN_BO_TIEP_NHAN') && (
            <TeamStatsPanel onError={(msg) => setErrorMsg(msg)} />
          )}

          {/* VIEW 11C: ORG STRUCTURE & STAFF MANAGEMENT */}
          {activeView === 'org_staff' && (user.roleCode === 'QUAN_TRI_VIEN' || user.roleCode === 'LANH_DAO') && (
            <OrgAndStaffPanel
              currentUser={user}
              departments={departments}
              onNotify={(msg) => {
                setErrorMsg('');
                setFeedback(msg);
              }}
              onError={(msg) => {
                setFeedback('');
                setErrorMsg(msg);
              }}
              onRequestResetPassword={(target) => {
                setResetTargetUser(target);
                setResetNewPassword('');
                setActiveView('users_admin');
              }}
              onChanged={() => void loadOperationalData()}
            />
          )}

          {/* VIEW 11D: PERSONAL OFFICER PROFILE (READ-ONLY FOR UNIT / TEAM / ROLE) */}
          {activeView === 'my_profile' && (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-5 max-w-3xl">
              <div className="border-b border-stone-200 dark:border-stone-800 pb-3">
                <h1 className="font-editorial text-xl font-bold flex items-center gap-2">
                  <UserCircle2 className="h-6 w-6 text-[#800000] dark:text-amber-300" />
                  Hồ sơ cá nhân cán bộ
                </h1>
                <p className="text-xs text-stone-500 mt-1">
                  Đơn vị công tác, tổ công tác và vai trò hệ thống chỉ được cập nhật bởi Quản trị hệ thống.
                </p>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Họ và tên</dt>
                  <dd className="mt-1 font-bold">{user.fullName}</dd>
                </div>
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Tên đăng nhập / Số hiệu</dt>
                  <dd className="mt-1 font-mono font-semibold">
                    {user.username}{user.badgeNumber ? ` · ${user.badgeNumber}` : ''}
                  </dd>
                </div>
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Cấp bậc</dt>
                  <dd className="mt-1 font-semibold">{user.rankTitle || 'Chưa cập nhật'}</dd>
                </div>
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Chức vụ thực tế</dt>
                  <dd className="mt-1 font-semibold">{user.positionTitle || 'Chưa cập nhật'}</dd>
                </div>
                <div className="sm:col-span-2 rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Cơ cấu đơn vị công tác</dt>
                  <dd className="mt-1 font-semibold text-[#124734] dark:text-emerald-300">
                    {formatStaffUnitHierarchy(user)}
                  </dd>
                </div>
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Số điện thoại công tác</dt>
                  <dd className="mt-1 font-mono">{user.workPhone || user.phone || 'Chưa cập nhật'}</dd>
                </div>
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Email công tác</dt>
                  <dd className="mt-1 font-mono">{user.workEmail || user.email || 'Chưa cập nhật'}</dd>
                </div>
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Vai trò hệ thống</dt>
                  <dd className="mt-1 font-bold text-[#800000] dark:text-amber-300">{ROLE_LABELS[user.roleCode]}</dd>
                </div>
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-3">
                  <dt className="text-[11px] font-semibold uppercase text-stone-500">Trạng thái tài khoản</dt>
                  <dd className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    {user.status === 'ACTIVE' ? 'Đang hoạt động' : user.status}
                  </dd>
                </div>
              </dl>
              {systemStatus?.contestPreview && user.roleCode === 'QUAN_TRI_VIEN' && <ChangeStaffPassword />}
            </div>
          )}

          {/* VIEW 12: ADMIN USERS & PERMISSIONS */}
          {activeView === 'users_admin' && user.roleCode === 'QUAN_TRI_VIEN' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs sm:text-sm">
                <strong>Phân quyền bảo mật Quản trị viên:</strong> Quản trị viên kỹ thuật quản lý tài khoản, vai trò, danh mục và sao lưu cơ sở dữ liệu; không có quyền xem nội dung đơn thư hoặc tệp đính kèm của công dân.
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form
                  onSubmit={handleCreateStaffUser}
                  className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3"
                >
                  <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
                    <UserPlus className="h-5 w-5 text-[#124734]" />
                    Cấp tài khoản Cán bộ / Lãnh đạo mới
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                    <input
                      type="text"
                      required
                      value={newStaffUsername}
                      onChange={(e) => setNewStaffUsername(e.target.value)}
                      placeholder="Tên đăng nhập (>=4 ký tự)"
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    />
                    <input
                      type="text"
                      required
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                      placeholder="Họ và tên cán bộ"
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    />
                    <select
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value as RoleCode)}
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    >
                      <option value="CAN_BO_TIEP_NHAN">Cán bộ tiếp nhận</option>
                      <option value="CAN_BO_XU_LY">Cán bộ xử lý</option>
                      <option value="LANH_DAO">Lãnh đạo phụ trách</option>
                      <option value="QUAN_TRI_VIEN">Quản trị hệ thống</option>
                    </select>
                    <select
                      value={newStaffDept}
                      onChange={(e) => setNewStaffDept(e.target.value)}
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="password"
                      required
                      value={newStaffPassword}
                      onChange={(e) => setNewStaffPassword(e.target.value)}
                      placeholder="Mật khẩu cấp ban đầu (>=8 ký tự)"
                      className="sm:col-span-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#124734] px-4 py-2 text-xs sm:text-sm font-semibold text-white"
                  >
                    Tạo tài khoản cán bộ
                  </button>
                </form>

                {systemStatus?.appEnv === 'STAGING' && (
                  <form
                    onSubmit={handleProvisionStagingTeam}
                    className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3"
                  >
                    <h2 className="font-editorial text-lg font-bold">
                      Khởi tạo nhanh 3 vai trò thử nghiệm (STAGING)
                    </h2>
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      Tạo 3 tài khoản (<span className="font-mono">cb_tiepnhan</span>,{' '}
                      <span className="font-mono">cb_xuly</span>,{' '}
                      <span className="font-mono">lanhdao_tt</span>) với mật khẩu do chính bạn đặt tại đây (không sử dụng mật khẩu mặc định).
                    </p>
                    <input
                      type="password"
                      required
                      value={teamPassword}
                      onChange={(e) => setTeamPassword(e.target.value)}
                      placeholder="Nhập mật khẩu tự chọn (>=8 ký tự, hoa + số)"
                      className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 text-xs sm:text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#800000] px-4 py-2 text-xs sm:text-sm font-semibold text-white"
                    >
                      Tạo tổ cán bộ thử nghiệm
                    </button>
                    {provisionedTeam.length > 0 && (
                      <div className="space-y-1.5 text-xs pt-2">
                        {provisionedTeam.map((p) => (
                          <div key={p.user.id} className="rounded-lg border border-stone-200 p-2 font-mono">
                            {p.user.username} ({p.user.roleCode})
                          </div>
                        ))}
                      </div>
                    )}
                  </form>
                )}
              </div>

              {resetTargetUser && (
                <form
                  onSubmit={handleResetUserCredentials}
                  className="rounded-2xl border-2 border-[#800000]/40 bg-white dark:bg-stone-900 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
                      <KeyRound className="h-5 w-5 text-[#800000]" />
                      Đặt lại mật khẩu cho tài khoản: {resetTargetUser.username} ({resetTargetUser.fullName})
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTargetUser(null);
                        setResetNewPassword('');
                      }}
                      className="text-xs font-semibold text-stone-500 hover:text-stone-800"
                    >
                      Đóng
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 text-xs sm:text-sm items-center">
                    <input
                      type="password"
                      required
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Mật khẩu mới (>=8 ký tự, chữ hoa, thường và số)"
                      className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={resettingCreds}
                    className="rounded-xl bg-[#800000] px-4 py-2 text-xs sm:text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {resettingCreds ? 'Đang đặt lại...' : 'Xác nhận đặt lại mật khẩu'}
                  </button>
                </form>
              )}

              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 overflow-x-auto">
                <h2 className="font-bold text-sm mb-3">Danh sách tài khoản hệ thống ({adminUsers.length})</h2>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 uppercase text-stone-500">
                    <tr>
                      <th className="px-3 py-2">Tài khoản</th>
                      <th className="px-3 py-2">Họ tên</th>
                      <th className="px-3 py-2">Vai trò</th>
                      <th className="px-3 py-2">Đơn vị</th>
                      <th className="px-3 py-2">Trạng thái</th>
                      <th className="px-3 py-2">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {adminUsers.map((u) => {
                      const isLockedAny = u.status === 'LOCKED' || u.isTemporarilyLocked;
                      return (
                        <tr key={u.id}>
                          <td className="px-3 py-2 font-mono font-bold">{u.username}</td>
                          <td className="px-3 py-2">{u.fullName}</td>
                          <td className="px-3 py-2">{ROLE_LABELS[u.roleCode]}</td>
                          <td className="px-3 py-2">{u.departmentName || '-'}</td>
                          <td className="px-3 py-2 font-semibold">
                            {u.status === 'LOCKED'
                              ? 'LOCKED (Admin)'
                              : u.isTemporarilyLocked
                              ? 'LOCKED_15M (Sai mật khẩu)'
                              : u.status}
                          </td>
                          <td className="px-3 py-2">
                            {u.id !== user.id && (
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void apiClient
                                      .adminUpdateUser(
                                        u.id,
                                        isLockedAny
                                          ? { status: 'ACTIVE', unlockAccount: true }
                                          : { status: 'LOCKED' }
                                      )
                                      .then(() => loadOperationalData())
                                  }
                                  className="rounded border border-stone-300 px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  {isLockedAny ? 'Mở khóa' : 'Khóa tài khoản'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTargetUser(u);
                                    setResetNewPassword('');
                                  }}
                                  className="rounded border border-[#800000]/40 text-[#800000] dark:text-amber-300 px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  Đặt lại MK
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW 13: CATEGORIES, DEPARTMENTS & SLA */}
          {activeView === 'categories_admin' && user.roleCode === 'QUAN_TRI_VIEN' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
                <h1 className="font-editorial text-xl font-bold">
                  Quản lý danh mục đơn vị
                </h1>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setErrorMsg('');
                    setFeedback('');
                    setCreatingDept(true);
                    try {
                      await apiClient.adminCreateDepartment({
                        code: newDeptCode,
                        name: newDeptName,
                        level: newDeptLevel,
                        parentId: 'dept-tt-bca',
                      });
                      setNewDeptCode('');
                      setNewDeptName('');
                      setFeedback('Đã thêm đơn vị mới vào danh mục.');
                      const refreshed = await apiClient.adminListDepartments();
                      setDepartments(refreshed.departments);
                      await refreshSystemStatus();
                    } catch (err) {
                      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể thêm đơn vị.');
                    } finally {
                      setCreatingDept(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs sm:text-sm"
                >
                  <input
                    type="text"
                    required
                    value={newDeptCode}
                    onChange={(e) => setNewDeptCode(e.target.value)}
                    placeholder="Mã đơn vị (VD: KHOA-TT)"
                    aria-label="Mã đơn vị"
                    className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="Tên đơn vị"
                    aria-label="Tên đơn vị"
                    className="sm:col-span-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={newDeptLevel}
                      onChange={(e) => setNewDeptLevel(e.target.value)}
                      placeholder="Cấp đơn vị"
                      aria-label="Cấp đơn vị"
                      className="min-w-0 flex-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                    />
                    <button
                      type="submit"
                      disabled={creatingDept}
                      className="shrink-0 rounded-xl bg-[#124734] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d3527] disabled:opacity-50"
                    >
                      {creatingDept ? '...' : 'Thêm'}
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  {departments.map((dept) => (
                    <div
                      key={dept.id}
                      className="rounded-xl border border-stone-200 dark:border-stone-800 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div>
                        <p className="font-bold">
                          [{dept.code}] {dept.name}
                        </p>
                        <p className="text-xs text-stone-500">{dept.level}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setErrorMsg('');
                          try {
                            await apiClient.adminUpdateDepartment(dept.id, { isActive: !dept.isActive });
                            const refreshed = await apiClient.adminListDepartments();
                            setDepartments(refreshed.departments);
                            await refreshSystemStatus();
                          } catch (err) {
                            setErrorMsg(err instanceof ApiError ? err.message : 'Không thể cập nhật trạng thái đơn vị.');
                          }
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          dept.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {dept.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
                <h2 className="font-editorial text-xl font-bold">
                  Quản lý danh mục thủ tục &amp; Thời hạn giải quyết (SLA theo căn cứ pháp lý)
                </h2>
                <div className="space-y-3">
                  {adminCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-xl border border-stone-200 dark:border-stone-800 p-4 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm"
                    >
                      <div className="max-w-2xl space-y-1">
                        <p className="font-bold">
                          [{cat.code}] {cat.petitionType} – {cat.name}
                        </p>
                        <p className="text-xs text-stone-500">{cat.legalBasis}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs">SLA: {cat.defaultSlaDays} ngày</span>
                        <button
                          type="button"
                          onClick={() =>
                            void apiClient
                              .adminUpdateCategory(cat.id, { onlineEnabled: !cat.onlineEnabled })
                              .then(() => refreshSystemStatus())
                          }
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                            cat.onlineEnabled
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          {cat.onlineEnabled ? 'Đang mở nộp trực tuyến' : 'Đang khóa (Chỉ hướng dẫn)'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 14: SYSTEM SETTINGS & DATABASE BACKUP / RESTORE */}
          {activeView === 'settings_backup' && user.roleCode === 'QUAN_TRI_VIEN' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
                <h1 className="font-editorial text-xl font-bold flex items-center gap-2">
                  <Settings className="h-5 w-5 text-[#124734]" />
                  Cấu hình môi trường &amp; Tham số hệ thống
                </h1>
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-4 text-xs sm:text-sm">
                  <strong>Chế độ vận hành (APP_ENV):</strong>{' '}
                  <span className="font-mono font-bold text-[#800000] dark:text-amber-300">
                    {systemStatus?.appEnv || 'STAGING'}
                  </span>{' '}
                  — Chỉ thay đổi ở cấu hình biến môi trường máy chủ kèm mã phê duyệt chính thức (không tự bật trên giao diện).
                </div>
                <div className="space-y-2">
                  {adminSettings.map((st) => (
                    <div
                      key={st.settingKey}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 px-4 py-3 text-xs sm:text-sm"
                    >
                      <div>
                        <p className="font-mono font-bold">{st.settingKey}</p>
                        <p className="text-xs text-stone-500">{st.description}</p>
                      </div>
                      <span className="font-mono font-semibold">{st.settingValue}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
                <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
                  <Database className="h-5 w-5 text-[#800000]" />
                  Sao lưu (Backup) &amp; Khôi phục (Restore) Cơ sở dữ liệu
                </h2>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleBackupDownload()}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#124734] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white"
                  >
                    <Download className="h-4 w-4" />
                    Tải bản sao lưu toàn vẹn (.sqlite)
                  </button>

                  <label className="inline-flex items-center gap-2 rounded-xl border border-[#800000] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#800000] dark:text-amber-300 cursor-pointer">
                    <Upload className="h-4 w-4" />
                    Phục hồi từ tệp .sqlite (Kiểm tra PRAGMA integrity_check)
                    <input type="file" accept=".sqlite,.db" onChange={handleRestoreFile} className="sr-only" />
                  </label>
                </div>
                {backupChecksum && (
                  <p className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                    Bản sao lưu vừa tạo: {backupChecksum}
                  </p>
                )}
                {restoreResult && (
                  <p className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    {restoreResult}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* VIEW 15: AUDIT LOGS */}
          {activeView === 'audit_logs' && (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-4">
              <h1 className="font-editorial text-xl font-bold">
                Nhật ký hệ thống &amp; Kiểm toán bảo mật ({auditLogs.length})
              </h1>
              <div className="overflow-x-auto max-h-[540px]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 uppercase text-stone-500">
                    <tr>
                      <th className="px-3 py-2">Thời gian</th>
                      <th className="px-3 py-2">Người thực hiện</th>
                      <th className="px-3 py-2">Vai trò</th>
                      <th className="px-3 py-2">Hành động</th>
                      <th className="px-3 py-2">Đối tượng</th>
                      <th className="px-3 py-2">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 font-mono whitespace-nowrap">
                          {log.createdAt.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="px-3 py-2 font-mono">{log.actorUsername || '-'}</td>
                        <td className="px-3 py-2">{log.actorRole}</td>
                        <td className="px-3 py-2 font-bold text-[#800000] dark:text-amber-300">{log.action}</td>
                        <td className="px-3 py-2 font-mono">
                          {log.targetType}:{log.targetId.slice(0, 12)}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-stone-500">{log.metadataJson}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW: NĐ 273 GOVERNANCE TRAYS & 3-COL WORKSPACE */}
          {activeView === 'nd273_trays' && user.roleCode !== 'QUAN_TRI_VIEN' && (
            <GovernanceTraysPanel
              currentUser={user}
              staffList={staffList}
              onNotify={(msg) => {
                setErrorMsg('');
                setFeedback(msg);
              }}
              onError={(msg) => {
                setFeedback('');
                setErrorMsg(msg);
              }}
            />
          )}

          {/* VIEW: SEPARATE CRIME SOURCE REGISTER & ART 29(2) INSPECTIONS */}
          {activeView === 'crime_sources' && user.roleCode !== 'QUAN_TRI_VIEN' && (
            <CrimeSourcesPanel
              onNotify={(msg) => {
                setErrorMsg('');
                setFeedback(msg);
              }}
              onError={(msg) => {
                setFeedback('');
                setErrorMsg(msg);
              }}
            />
          )}

          {/* VIEW: MISSING MEDIA / SUPPLEMENT IMAGES */}
          {activeView === 'missing_media' &&
            (user.roleCode === 'QUAN_TRI_VIEN' || user.roleCode === 'LANH_DAO') && (
              <MissingMediaPanel />
            )}
        </div>
      </div>
    </div>
  );
};
