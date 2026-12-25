import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  History,
  KeyRound,
  Lock,
  Pencil,
  Search,
  Shield,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  apiClient,
  ApiError,
  type OrgOverviewPayload,
  type StaffHistoryPayload,
} from '../../utils/apiClient';
import {
  COMMUNE_POLICE_DEPT_ID,
  COMMUNE_WORK_TEAMS,
  formatStaffUnitHierarchy,
  isCommandPosition,
  STAFF_POSITION_OPTIONS,
  STAFF_RANK_OPTIONS,
} from '../../server/organization';
import { ROLE_LABELS, STATUS_LABELS } from '../../server/workflow';
import type { CaseLifecycleStatus, DepartmentRecord, RoleCode, UserPublicRecord } from '../../server/types';
import { VIETNAM_PROVINCES_34 } from '../../utils/vietnamProvinces';
import { Decree273OrgSection } from './Decree273OrgSection';

interface OrgAndStaffPanelProps {
  currentUser: UserPublicRecord;
  departments: DepartmentRecord[];
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onRequestResetPassword?: (target: UserPublicRecord) => void;
  onChanged?: () => void;
}

const EMPTY_FORM = {
  username: '',
  fullName: '',
  password: '',
  rankTitle: 'Đại úy',
  positionTitle: 'Cán bộ',
  badgeNumber: '',
  provinceName: '',
  communeUnitName: '',
  departmentId: COMMUNE_POLICE_DEPT_ID,
  workTeamCode: '',
  workPhone: '',
  workEmail: '',
  roleCode: 'CAN_BO_XU_LY' as RoleCode,
  transferReason: '',
};

export const OrgAndStaffPanel: React.FC<OrgAndStaffPanelProps> = ({
  currentUser,
  departments,
  onNotify,
  onError,
  onRequestResetPassword,
  onChanged,
}) => {
  const canManage = currentUser.roleCode === 'QUAN_TRI_VIEN';

  const [overview, setOverview] = useState<OrgOverviewPayload | null>(null);
  const [users, setUsers] = useState<UserPublicRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit / Transfer modal state
  const [formMode, setFormMode] = useState<'none' | 'create' | 'edit'>('none');
  const [editingUser, setEditingUser] = useState<UserPublicRecord | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);

  // History modal
  const [historyData, setHistoryData] = useState<StaffHistoryPayload | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ovRes, uRes] = await Promise.all([apiClient.getOrgOverview(), apiClient.adminListUsers()]);
      setOverview(ovRes);
      setUsers(uRes.users.filter((u) => u.roleCode !== 'CONG_DAN'));
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu cơ cấu đơn vị và cán bộ.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (selectedTeamFilter === 'UNASSIGNED') {
        if (u.workTeamCode) return false;
      } else if (selectedTeamFilter !== 'ALL') {
        if (u.workTeamCode !== selectedTeamFilter) return false;
      }
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (q) {
        const hay = [
          u.fullName,
          u.username,
          u.badgeNumber || '',
          u.positionTitle || '',
          u.rankTitle || '',
          u.communeUnitName || '',
          u.provinceName || '',
          u.workTeamName || '',
          u.workPhone || '',
          u.workEmail || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, selectedTeamFilter, statusFilter, searchQuery]);

  const openCreateForm = () => {
    setFormMode('create');
    setEditingUser(null);
    setForm({
      ...EMPTY_FORM,
      departmentId: departments.some((d) => d.id === COMMUNE_POLICE_DEPT_ID)
        ? COMMUNE_POLICE_DEPT_ID
        : departments[0]?.id || 'dept-tiep-cong-dan',
    });
  };

  const openEditForm = (target: UserPublicRecord) => {
    setFormMode('edit');
    setEditingUser(target);
    setForm({
      username: target.username,
      fullName: target.fullName,
      password: '',
      rankTitle: target.rankTitle || 'Đại úy',
      positionTitle: target.positionTitle || 'Cán bộ',
      badgeNumber: target.badgeNumber || '',
      provinceName: target.provinceName || '',
      communeUnitName: target.communeUnitName || '',
      departmentId: target.departmentId || COMMUNE_POLICE_DEPT_ID,
      workTeamCode: target.workTeamCode || '',
      workPhone: target.workPhone || target.phone || '',
      workEmail: target.workEmail || target.email || '',
      roleCode: target.roleCode,
      transferReason: '',
    });
  };

  const handlePositionChange = (nextPos: string) => {
    setForm((prev) => {
      let nextTeam = prev.workTeamCode;
      if (isCommandPosition(nextPos) && !prev.workTeamCode) {
        nextTeam = 'BAN_CHI_HUY';
      } else if (!isCommandPosition(nextPos) && prev.workTeamCode === 'BAN_CHI_HUY') {
        nextTeam = '';
      }
      return { ...prev, positionTitle: nextPos, workTeamCode: nextTeam };
    });
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    try {
      if (formMode === 'create') {
        const res = await apiClient.adminCreateUser({
          username: form.username.trim(),
          fullName: form.fullName.trim(),
          password: form.password,
          roleCode: form.roleCode,
          departmentId: form.departmentId,
          badgeNumber: form.badgeNumber.trim() || undefined,
          rankTitle: form.rankTitle,
          positionTitle: form.positionTitle,
          provinceName: form.provinceName || null,
          communeUnitName: form.communeUnitName.trim() || null,
          workTeamCode: form.workTeamCode || null,
          workPhone: form.workPhone.trim() || null,
          workEmail: form.workEmail.trim() || null,
          email: form.workEmail.trim() || undefined,
        });
        onNotify(`Đã tạo tài khoản cán bộ "${res.user.username}" (${res.user.fullName}).`);
      } else if (formMode === 'edit' && editingUser) {
        const isTransfer =
          (form.workTeamCode || null) !== (editingUser.workTeamCode || null) ||
          form.departmentId !== editingUser.departmentId;
        await apiClient.adminUpdateUser(editingUser.id, {
          fullName: form.fullName.trim(),
          roleCode: form.roleCode,
          departmentId: form.departmentId,
          badgeNumber: form.badgeNumber.trim() || undefined,
          rankTitle: form.rankTitle,
          positionTitle: form.positionTitle,
          provinceName: form.provinceName || null,
          communeUnitName: form.communeUnitName.trim() || null,
          workTeamCode: form.workTeamCode || null,
          workPhone: form.workPhone.trim() || null,
          workEmail: form.workEmail.trim() || null,
          email: form.workEmail.trim() || null,
          phone: form.workPhone.trim() || null,
          transferReason: form.transferReason.trim() || undefined,
        });
        onNotify(
          isTransfer
            ? `Đã điều chuyển và cập nhật hồ sơ cán bộ "${editingUser.fullName}". Lịch sử xử lý hồ sơ cũ được giữ nguyên.`
            : `Đã cập nhật thông tin tài khoản cán bộ "${editingUser.fullName}".`
        );
      }
      setFormMode('none');
      setEditingUser(null);
      await loadData();
      onChanged?.();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể lưu thông tin tài khoản cán bộ.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLock = async (target: UserPublicRecord) => {
    if (!canManage) return;
    const isLocked = target.status === 'LOCKED' || target.isTemporarilyLocked;
    try {
      await apiClient.adminUpdateUser(
        target.id,
        isLocked ? { status: 'ACTIVE', unlockAccount: true } : { status: 'LOCKED' }
      );
      onNotify(
        isLocked ? `Đã mở khóa tài khoản "${target.username}".` : `Đã khóa tài khoản "${target.username}".`
      );
      await loadData();
      onChanged?.();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể thay đổi trạng thái tài khoản.');
    }
  };

  const handleOpenHistory = async (target: UserPublicRecord) => {
    setLoadingHistory(true);
    try {
      const data = await apiClient.getStaffHistory(target.id);
      setHistoryData(data);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Không thể tải lịch sử điều chuyển và phân công.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const canSelectCommandTeam = isCommandPosition(form.positionTitle);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-editorial text-xl sm:text-2xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Building2 className="h-6 w-6 text-[#800000] dark:text-amber-300" />
            QUẢN LÝ ĐƠN VỊ VÀ CÁN BỘ
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Cấu trúc phân cấp: Công an tỉnh, thành phố → Công an xã, phường, đặc khu → Tổ công tác → Cán bộ, chiến sĩ.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-xl border border-stone-300 dark:border-stone-700 px-3.5 py-2 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            Làm mới
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#124734] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d3527]"
            >
              <UserPlus className="h-4 w-4" />
              Thêm cán bộ mới
            </button>
          )}
        </div>
      </div>

      {/* Role Notice */}
      <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-stone-800 dark:text-stone-200 flex items-start gap-2">
        <Shield className="h-4 w-4 text-[#800000] dark:text-amber-300 shrink-0 mt-0.5" />
        <div>
          <strong>Nguyên tắc phân quyền:</strong> Chỉ <strong>Quản trị hệ thống</strong> được thay đổi đơn vị công tác,
          điều chuyển tổ công tác và vai trò hệ thống. Chức vụ thực tế (Trưởng CA xã, Tổ trưởng, Cán bộ...) được quản
          lý tách biệt với vai trò phân quyền hệ thống. Tài khoản cũ chưa gán tổ sẽ giữ nguyên trạng thái{' '}
          <em>“Chưa xếp tổ”</em> cho đến khi quản trị viên cập nhật thủ công.
        </div>
      </div>

      {/* Organization Cards: Ban Chỉ huy + 05 Operational Teams */}
      {overview && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {overview.teams.map((t) => {
            const isSelected = selectedTeamFilter === t.teamCode;
            return (
              <button
                key={t.teamCode}
                type="button"
                onClick={() =>
                  setSelectedTeamFilter((prev) => (prev === t.teamCode ? 'ALL' : t.teamCode))
                }
                className={`text-left rounded-2xl border p-4 transition-colors space-y-3 ${
                  isSelected
                    ? 'border-[#800000] bg-red-50/40 dark:bg-red-950/20 ring-1 ring-[#800000]'
                    : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-[#D4AF37]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#800000] dark:text-amber-300">
                      {t.isCommand ? 'Ban Chỉ huy' : `Tổ 0${t.order}`}
                    </p>
                    <h2 className="font-bold text-sm text-stone-900 dark:text-white mt-0.5">
                      {t.teamName}
                    </h2>
                  </div>
                  <span className="rounded-lg bg-[#124734]/10 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-mono font-bold text-[#124734] dark:text-emerald-300 whitespace-nowrap">
                    {t.activeStaff}/{t.totalStaff} hoạt động
                  </span>
                </div>

                <div className="text-xs text-stone-600 dark:text-stone-400 space-y-1 border-t border-stone-100 dark:border-stone-800 pt-2">
                  <p>
                    <span className="text-stone-500">
                      {t.isCommand ? 'Trưởng CA xã:' : 'Tổ trưởng:'}
                    </span>{' '}
                    <span className="font-semibold text-stone-900 dark:text-stone-200">
                      {t.leaderName ? `${t.leaderRank ? `${t.leaderRank} ` : ''}${t.leaderName}` : 'Chưa bổ nhiệm'}
                    </span>
                  </p>
                  <p>
                    <span className="text-stone-500">
                      {t.isCommand ? 'Phó Trưởng CA xã:' : 'Phó Tổ trưởng:'}
                    </span>{' '}
                    <span className="font-semibold text-stone-900 dark:text-stone-200">
                      {t.deputyName ? `${t.deputyRank ? `${t.deputyRank} ` : ''}${t.deputyName}` : 'Chưa bổ nhiệm'}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-center">
                  <div>
                    <p className="text-[10px] text-stone-500">Tổng hồ sơ</p>
                    <p className="font-mono text-sm font-bold text-stone-900 dark:text-white tabular-nums">
                      {t.totalCases}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-stone-500">Đang xử lý</p>
                    <p className="font-mono text-sm font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                      {t.inProgressCases}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-stone-500">Hoàn thành</p>
                    <p className="font-mono text-sm font-bold text-[#124734] dark:text-emerald-300 tabular-nums">
                      {t.completedCases}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-stone-500">Quá hạn</p>
                    <p className="font-mono text-sm font-bold text-red-700 dark:text-red-400 tabular-nums">
                      {t.overdueCases}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm họ tên, tài khoản, số hiệu, đơn vị xã/phường, email, SĐT..."
            className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedTeamFilter}
            onChange={(e) => setSelectedTeamFilter(e.target.value)}
            className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
          >
            <option value="ALL">Tất cả tổ công tác ({users.length})</option>
            <option value="BAN_CHI_HUY">Ban Chỉ huy Công an cấp xã</option>
            {COMMUNE_WORK_TEAMS.map((t) => (
              <option key={t.code} value={t.code}>
                0{t.order}. {t.name}
              </option>
            ))}
            <option value="UNASSIGNED">
              Chưa xếp tổ ({overview?.legacyUnassignedCount ?? 0})
            </option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="LOCKED">Đang tạm khóa</option>
          </select>
        </div>
      </div>

      {/* Create / Edit / Transfer Form Panel */}
      {canManage && formMode !== 'none' && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-2xl border-2 border-[#124734]/40 bg-white dark:bg-stone-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
            <h2 className="font-editorial text-lg font-bold text-[#124734] dark:text-emerald-300 flex items-center gap-2">
              {formMode === 'create' ? (
                <>
                  <UserPlus className="h-5 w-5" /> Thêm tài khoản cán bộ mới
                </>
              ) : (
                <>
                  <ArrowRightLeft className="h-5 w-5" /> Chỉnh sửa / Điều chuyển cán bộ: {editingUser?.fullName}
                </>
              )}
            </h2>
            <button
              type="button"
              onClick={() => {
                setFormMode('none');
                setEditingUser(null);
              }}
              className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              aria-label="Đóng biểu mẫu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs sm:text-sm">
            <div>
              <label className="block text-xs font-semibold mb-1">Tên đăng nhập (*)</label>
              <input
                type="text"
                required
                disabled={formMode === 'edit'}
                value={form.username}
                onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                placeholder="VD: cb_tandinh_01"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Họ và tên (*)</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="VD: Nguyễn Văn A"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
            </div>
            {formMode === 'create' ? (
              <div>
                <label className="block text-xs font-semibold mb-1">Mật khẩu ban đầu (*)</label>
                <input
                  type="password"
                  required
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Tối thiểu 8 ký tự"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold mb-1">Số hiệu CAND</label>
                <input
                  type="text"
                  value={form.badgeNumber}
                  onChange={(e) => setForm((p) => ({ ...p, badgeNumber: e.target.value }))}
                  placeholder="VD: CA-123-456"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1">Cấp bậc</label>
              <select
                value={form.rankTitle}
                onChange={(e) => setForm((p) => ({ ...p, rankTitle: e.target.value }))}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              >
                {STAFF_RANK_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Chức vụ thực tế</label>
              <select
                value={form.positionTitle}
                onChange={(e) => handlePositionChange(e.target.value)}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              >
                {STAFF_POSITION_OPTIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Vai trò hệ thống (Tách biệt chức vụ)
              </label>
              <select
                value={form.roleCode}
                onChange={(e) => setForm((p) => ({ ...p, roleCode: e.target.value as RoleCode }))}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              >
                <option value="CAN_BO_TIEP_NHAN">Cán bộ tiếp nhận</option>
                <option value="CAN_BO_XU_LY">Cán bộ xử lý</option>
                <option value="LANH_DAO">Lãnh đạo phụ trách</option>
                <option value="QUAN_TRI_VIEN">Quản trị hệ thống</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Công an tỉnh, thành phố</label>
              <select
                value={form.provinceName}
                onChange={(e) => setForm((p) => ({ ...p, provinceName: e.target.value }))}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              >
                <option value="">-- Chọn tỉnh, thành phố --</option>
                {VIETNAM_PROVINCES_34.map((prov) => (
                  <option key={prov.code} value={prov.name}>
                    {prov.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Công an xã, phường, đặc khu</label>
              <input
                type="text"
                value={form.communeUnitName}
                onChange={(e) => setForm((p) => ({ ...p, communeUnitName: e.target.value }))}
                placeholder="VD: Công an phường Tân Định"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tổ công tác (Danh sách chuẩn)</label>
              <select
                value={form.workTeamCode}
                onChange={(e) => setForm((p) => ({ ...p, workTeamCode: e.target.value }))}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              >
                <option value="">-- Chưa xếp tổ --</option>
                <option value="BAN_CHI_HUY" disabled={!canSelectCommandTeam}>
                  Ban Chỉ huy Công an cấp xã{!canSelectCommandTeam ? ' (chỉ Trưởng/Phó CA xã)' : ''}
                </option>
                {COMMUNE_WORK_TEAMS.map((t) => (
                  <option key={t.code} value={t.code}>
                    0{t.order}. {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Đơn vị trực thuộc (hệ thống)</label>
              <select
                value={form.departmentId}
                onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Số điện thoại công tác</label>
              <input
                type="tel"
                value={form.workPhone}
                onChange={(e) => setForm((p) => ({ ...p, workPhone: e.target.value }))}
                placeholder="VD: 02838xxxxxx"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email công tác</label>
              <input
                type="email"
                value={form.workEmail}
                onChange={(e) => setForm((p) => ({ ...p, workEmail: e.target.value }))}
                placeholder="VD: canbo@congan.gov.vn"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
              />
            </div>

            {formMode === 'edit' && (
              <div className="md:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold mb-1">
                  Lý do điều chuyển / ghi chú cập nhật (lưu vào lịch sử điều chuyển)
                </label>
                <input
                  type="text"
                  value={form.transferReason}
                  onChange={(e) => setForm((p) => ({ ...p, transferReason: e.target.value }))}
                  placeholder="VD: Điều chuyển sang Tổ An ninh theo quyết định phân công công tác tháng 12/2026"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#124734] px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0d3527] disabled:opacity-60"
            >
              {saving
                ? 'Đang lưu...'
                : formMode === 'create'
                ? 'Tạo tài khoản cán bộ'
                : 'Lưu cập nhật / Điều chuyển'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormMode('none');
                setEditingUser(null);
              }}
              className="rounded-xl border border-stone-300 dark:border-stone-700 px-4 py-2 text-xs sm:text-sm font-semibold"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {/* Staff Directory Table (Internal only — Admin & Leader) */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-sm flex items-center gap-2">
            <Users className="h-4 w-4 text-[#800000] dark:text-amber-300" />
            Danh sách cán bộ, chiến sĩ ({filteredUsers.length})
          </h2>
          {selectedTeamFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedTeamFilter('ALL')}
              className="text-xs font-semibold text-[#800000] hover:underline"
            >
              Bỏ lọc tổ
            </button>
          )}
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-stone-500">Đang tải danh sách cán bộ...</p>
        ) : filteredUsers.length === 0 ? (
          <p className="py-8 text-center text-xs text-stone-500">
            Không có cán bộ nào phù hợp bộ lọc hiện tại.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 uppercase text-stone-500">
                <tr>
                  <th className="px-3 py-2.5">Cán bộ / Tài khoản</th>
                  <th className="px-3 py-2.5">Cấp bậc &amp; Chức vụ</th>
                  <th className="px-3 py-2.5">Đơn vị công tác phân cấp</th>
                  <th className="px-3 py-2.5">Liên hệ công tác</th>
                  <th className="px-3 py-2.5">Vai trò hệ thống</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                  <th className="px-3 py-2.5">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                {filteredUsers.map((u) => {
                  const isLockedAny = u.status === 'LOCKED' || u.isTemporarilyLocked;
                  return (
                    <tr key={u.id} className="hover:bg-stone-50 dark:hover:bg-stone-950/60 align-top">
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-stone-900 dark:text-white">{u.fullName}</p>
                        <p className="font-mono text-[11px] text-stone-500">
                          {u.username}
                          {u.badgeNumber ? ` · ${u.badgeNumber}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold">{u.rankTitle || '-'}</p>
                        <p className="text-[11px] text-stone-500">{u.positionTitle || '-'}</p>
                      </td>
                      <td className="px-3 py-2.5 max-w-xs">
                        <p className="text-stone-800 dark:text-stone-200">
                          {formatStaffUnitHierarchy(u)}
                        </p>
                        {!u.workTeamCode && (
                          <span className="inline-block mt-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            Chưa xếp tổ
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-stone-600 dark:text-stone-400">
                        <p>{u.workPhone || u.phone || '-'}</p>
                        <p>{u.workEmail || u.email || '-'}</p>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-[#124734] dark:text-emerald-300 whitespace-nowrap">
                        {ROLE_LABELS[u.roleCode]}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-semibold">
                        <span
                          className={
                            isLockedAny
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {u.status === 'LOCKED'
                            ? 'Đã khóa'
                            : u.isTemporarilyLocked
                            ? 'Tạm khóa 15p'
                            : 'Hoạt động'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => openEditForm(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2 py-1 text-[11px] font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
                            >
                              <Pencil className="h-3 w-3" />
                              Sửa / Chuyển tổ
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleOpenHistory(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2 py-1 text-[11px] font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
                          >
                            <History className="h-3 w-3" />
                            Lịch sử
                          </button>
                          {canManage && u.id !== currentUser.id && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleLock(u)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2 py-1 text-[11px] font-semibold hover:bg-stone-100 dark:hover:bg-stone-800"
                              >
                                {isLockedAny ? (
                                  <>
                                    <Unlock className="h-3 w-3" /> Mở
                                  </>
                                ) : (
                                  <>
                                    <Lock className="h-3 w-3" /> Khóa
                                  </>
                                )}
                              </button>
                              {onRequestResetPassword && (
                                <button
                                  type="button"
                                  onClick={() => onRequestResetPassword(u)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#800000]/40 text-[#800000] dark:text-amber-300 px-2 py-1 text-[11px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/30"
                                >
                                  <KeyRound className="h-3 w-3" /> MK
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Staff Transfer & Assignment History Drawer/Modal */}
      {(loadingHistory || historyData) && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Lịch sử điều chuyển và phân công cán bộ"
        >
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div>
                <h3 className="font-editorial text-lg font-bold text-stone-900 dark:text-white">
                  Lịch sử công tác &amp; phân công hồ sơ
                </h3>
                {historyData && (
                  <p className="text-xs text-stone-500 mt-0.5">
                    {historyData.user.fullName} ({historyData.user.username}) ·{' '}
                    {formatStaffUnitHierarchy(historyData.user)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setHistoryData(null)}
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loadingHistory ? (
              <p className="py-8 text-center text-xs text-stone-500">Đang tải lịch sử...</p>
            ) : (
              historyData && (
                <>
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#800000] dark:text-amber-300">
                      Lịch sử điều chuyển tổ / đơn vị ({historyData.transfers.length})
                    </h4>
                    {historyData.transfers.length === 0 ? (
                      <p className="text-xs text-stone-500 italic">Chưa ghi nhận điều chuyển đơn vị hoặc tổ công tác.</p>
                    ) : (
                      <div className="space-y-2">
                        {historyData.transfers.map((tr) => (
                          <div
                            key={tr.id}
                            className="rounded-xl border border-stone-200 dark:border-stone-800 p-3 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                              <span>
                                {tr.fromTeamName || tr.fromDepartmentName || 'Chưa xếp tổ'} →{' '}
                                <span className="text-[#124734] dark:text-emerald-300">
                                  {tr.toTeamName || tr.toDepartmentName || 'Chưa xếp tổ'}
                                </span>
                              </span>
                              <span className="font-mono text-[11px] text-stone-500">
                                {tr.createdAt.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                            <p className="text-stone-600 dark:text-stone-400">
                              Chức vụ: {tr.fromPosition || '-'} → {tr.toPosition || '-'}
                              {tr.transferredByName ? ` · Thực hiện: ${tr.transferredByName}` : ''}
                            </p>
                            {tr.reason && <p className="italic text-stone-500">Lý do: {tr.reason}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#124734] dark:text-emerald-300">
                      Lịch sử phân công hồ sơ ({historyData.assignments.length})
                    </h4>
                    <p className="text-[11px] text-stone-500">
                      Chỉ hiển thị thông tin quản lý phân công (mã hồ sơ, vai trò, tổ, thời điểm), không hiển thị nội dung đơn thư của công dân.
                    </p>
                    {historyData.assignments.length === 0 ? (
                      <p className="text-xs text-stone-500 italic">Chưa có lượt phân công hồ sơ nào.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-stone-50 dark:bg-stone-950 border-b border-stone-200 dark:border-stone-800 text-stone-500">
                            <tr>
                              <th className="px-2.5 py-2">Mã hồ sơ</th>
                              <th className="px-2.5 py-2">Vai trò</th>
                              <th className="px-2.5 py-2">Tổ chủ trì</th>
                              <th className="px-2.5 py-2">Người giao</th>
                              <th className="px-2.5 py-2">Trạng thái</th>
                              <th className="px-2.5 py-2">Thời điểm</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                            {historyData.assignments.map((a) => (
                              <tr key={a.id}>
                                <td className="px-2.5 py-2 font-mono font-bold text-[#800000] dark:text-amber-300">
                                  {a.caseCode}
                                </td>
                                <td className="px-2.5 py-2">
                                  {a.roleInCase === 'PRIMARY' ? 'Xử lý chính' : 'Phối hợp'}
                                </td>
                                <td className="px-2.5 py-2">{a.leadTeamName || '-'}</td>
                                <td className="px-2.5 py-2">{a.assignedByName || '-'}</td>
                                <td className="px-2.5 py-2">
                                  {STATUS_LABELS[a.caseStatus as CaseLifecycleStatus] || a.caseStatus}
                                </td>
                                <td className="px-2.5 py-2 font-mono text-[11px]">
                                  {a.createdAt.slice(0, 16).replace('T', ' ')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* Independent Inspection Agencies, Staffing Config (<200/>=200), Inspectors & Delegations */}
      <Decree273OrgSection
        currentUser={currentUser}
        staffUsers={users}
        onNotify={onNotify}
        onError={onError}
      />
    </div>
  );
};
