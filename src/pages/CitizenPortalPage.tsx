import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  FileCheck,
  FilePlus2,
  FolderOpen,
  KeyRound,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CitizenAuthPanel } from '../components/CitizenAuthPanel';
import { apiClient, ApiError } from '../utils/apiClient';
import { STATUS_LABELS } from '../server/workflow';
import type { CaseRecord } from '../server/types';

type CitizenTab = 'all' | 'in_progress' | 'supplement' | 'results' | 'notifications' | 'profile';

export const CitizenPortalPage: React.FC = () => {
  const {
    user,
    authStatus,
    authError,
    loadingAuth,
    notifications,
    unreadCount,
    markNotificationRead,
    setUserDirect,
    refreshAuth,
    lastWsEventAt,
  } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTab = (searchParams.get('tab') as CitizenTab) || 'all';
  const [activeTab, setActiveTab] = useState<CitizenTab>(initialTab);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [loadingCases, setLoadingCases] = useState(false);

  // Profile & password edit state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [contactAddress, setContactAddress] = useState('');
  const [wardProvince, setWardProvince] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const t = searchParams.get('tab') as CitizenTab | null;
    if (t) setActiveTab(t);
  }, [searchParams]);

  const loadMyCases = async () => {
    if (!user || user.roleCode !== 'CONG_DAN') return;
    setLoadingCases(true);
    try {
      const res = await apiClient.listCases();
      setCases(res.items);
    } catch (err) {
      setCases([]);
      if (err instanceof ApiError && err.errorKind !== 'unauthorized') {
        setErrorMsg(err.message);
      }
    } finally {
      setLoadingCases(false);
    }
  };

  useEffect(() => {
    if (user && user.roleCode === 'CONG_DAN') {
      setFullName(user.fullName || '');
      setPhone(user.phone || '');
      setContactAddress(user.contactAddress || '');
      setWardProvince(user.wardProvince || '');
      void loadMyCases();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, lastWsEventAt]);

  const filteredList = useMemo(() => {
    if (activeTab === 'in_progress') {
      return cases.filter((c) =>
        ['DA_GUI', 'DA_TIEP_NHAN', 'DANG_XU_LY', 'CHO_PHE_DUYET', 'YEU_CAU_CHINH_SUA'].includes(c.status)
      );
    }
    if (activeTab === 'supplement') {
      return cases.filter((c) => c.status === 'CHO_BO_SUNG');
    }
    if (activeTab === 'results') {
      return cases.filter((c) => ['DA_CO_KET_QUA', 'HOAN_THANH', 'CHUYEN_CO_QUAN_THAM_QUYEN'].includes(c.status));
    }
    return cases;
  }, [cases, activeTab]);

  const selectTab = (tab: CitizenTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
    setFeedbackMsg('');
    setErrorMsg('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMsg('');
    setErrorMsg('');
    try {
      const res = await apiClient.updateCitizenProfile({
        fullName,
        phone,
        contactAddress,
        wardProvince,
      });
      setUserDirect(res.user);
      setFeedbackMsg('Đã cập nhật thông tin hồ sơ công dân.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể cập nhật thông tin.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMsg('');
    setErrorMsg('');
    try {
      await apiClient.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setFeedbackMsg('Đã đổi mật khẩu thành công.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể đổi mật khẩu.');
    }
  };

  if (loadingAuth) {
    return (
      <div className="py-16 text-center text-sm text-stone-500">Đang xác thực tài khoản, vui lòng chờ...</div>
    );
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

  if (!user) {
    return (
      <div className="py-10 px-4 sm:px-6">
        <div className="mx-auto max-w-[900px] space-y-4">
          {authStatus === 'expired' && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
              {authError || 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'}
            </div>
          )}
          <CitizenAuthPanel onSuccess={() => void loadMyCases()} />
        </div>
      </div>
    );
  }

  if (user.roleCode !== 'CONG_DAN') {
    return (
      <div className="py-12 px-4 sm:px-6">
        <div className="mx-auto max-w-[780px] rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center space-y-4">
          <h1 className="font-editorial text-2xl font-bold">Cổng Công dân (Phân tách tài khoản)</h1>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Bạn đang đăng nhập bằng tài khoản <strong>{user.roleName}</strong>. Vui lòng sử dụng Cổng Cán bộ / Quản trị.
          </p>
          <Link
            to="/can-bo"
            className="inline-flex rounded-xl bg-[#124734] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Mở Cổng Cán bộ
          </Link>
        </div>
      </div>
    );
  }

  const supplementCount = cases.filter((c) => c.status === 'CHO_BO_SUNG').length;
  const resultCount = cases.filter((c) => c.status === 'DA_CO_KET_QUA' || c.status === 'HOAN_THANH').length;

  return (
    <div className="py-8 sm:py-10 px-4 sm:px-6">
      <div className="mx-auto max-w-[1250px] space-y-6">
        {/* Citizen Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#124734] dark:text-emerald-400">
              Trang cá nhân Công dân · Thanh tra số – Lắng nghe Nhân dân
            </p>
            <h1 className="mt-1 font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white">
              Xin chào, {user.fullName}
            </h1>
            <p className="text-xs text-stone-500 mt-0.5">
              Tài khoản: <span className="font-mono">{user.username}</span> · Tổng hồ sơ của bạn: <strong>{cases.length}</strong>
            </p>
          </div>
          <Link
            to="/tiep-nhan?type=Phản%20ánh"
            className="inline-flex items-center gap-2 rounded-xl bg-[#124734] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#0d3527]"
          >
            <FilePlus2 className="h-4 w-4 text-[#F6DE86]" />
            Gửi phản ánh, kiến nghị mới
          </Link>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all' as CitizenTab, label: `Đã gửi & Nháp (${cases.length})`, icon: FolderOpen },
            { id: 'in_progress' as CitizenTab, label: 'Đang xử lý', icon: Clock },
            { id: 'supplement' as CitizenTab, label: `Cần bổ sung (${supplementCount})`, icon: AlertCircle },
            { id: 'results' as CitizenTab, label: `Kết quả đã nhận (${resultCount})`, icon: FileCheck },
            { id: 'notifications' as CitizenTab, label: `Thông báo (${unreadCount} mới)`, icon: Bell },
            { id: 'profile' as CitizenTab, label: 'Hồ sơ cá nhân & Mật khẩu', icon: UserCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#800000] text-white'
                    : 'border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Notifications Tab */}
        {activeTab === 'notifications' && (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg font-bold">Thông báo của bạn ({notifications.length})</h2>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markNotificationRead('all')}
                  className="rounded-lg border border-[#124734] px-3 py-1.5 text-xs font-semibold text-[#124734] dark:text-emerald-300"
                >
                  Đánh dấu tất cả đã đọc
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-500">Chưa có thông báo nào.</p>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                      n.isRead
                        ? 'border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950'
                        : 'border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold">{n.title}</p>
                      <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 mt-0.5">{n.messagePreview}</p>
                      <p className="text-[11px] font-mono text-stone-400 mt-1">{n.createdAt.slice(0, 19).replace('T', ' ')}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => void markNotificationRead(n.id)}
                          className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs"
                        >
                          Đã đọc
                        </button>
                      )}
                      {n.caseCode && (
                        <Link
                          to={`/tra-cuu?code=${n.caseCode}`}
                          className="rounded-lg bg-[#124734] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Mở hồ sơ {n.caseCode}
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Profile & Change Password Tab */}
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4"
            >
              <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-[#124734]" />
                Thông tin cá nhân Công dân
              </h2>
              {feedbackMsg && (
                <p className="rounded-lg bg-emerald-50 border border-emerald-300 p-2.5 text-xs text-emerald-800 font-medium">
                  {feedbackMsg}
                </p>
              )}
              {errorMsg && (
                <p className="rounded-lg bg-red-50 border border-red-300 p-2.5 text-xs text-red-700 font-medium">
                  {errorMsg}
                </p>
              )}
              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold mb-1">Họ và tên</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Số điện thoại</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Địa chỉ liên hệ</label>
                  <input
                    type="text"
                    value={contactAddress}
                    onChange={(e) => setContactAddress(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tỉnh / Thành phố</label>
                  <input
                    type="text"
                    value={wardProvince}
                    onChange={(e) => setWardProvince(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#124734] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0d3527]"
              >
                Lưu thay đổi hồ sơ
              </button>
            </form>

            <form
              onSubmit={handleChangePassword}
              className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4"
            >
              <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-[#800000]" />
                Đổi mật khẩu tài khoản
              </h2>
              <div className="space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-semibold mb-1">Mật khẩu hiện tại</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Mật khẩu mới (tối thiểu 8 ký tự gồm chữ hoa, thường, số)
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3 py-2"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#800000] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#660000]"
              >
                Cập nhật mật khẩu
              </button>
            </form>
          </div>
        )}

        {/* Case Lists Tabs */}
        {activeTab !== 'notifications' && activeTab !== 'profile' && (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6">
            {loadingCases ? (
              <p className="py-8 text-center text-sm text-stone-500">Đang tải danh sách hồ sơ...</p>
            ) : filteredList.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-stone-500">Không có hồ sơ nào trong mục này.</p>
                <Link
                  to="/tiep-nhan?type=Phản%20ánh"
                  className="inline-flex rounded-xl bg-[#124734] px-4 py-2 text-xs font-semibold text-white"
                >
                  Gửi phản ánh, kiến nghị ngay
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredList.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-stone-200 dark:border-stone-800 p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-stone-50 dark:hover:bg-stone-950/60"
                  >
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#800000] dark:text-amber-300">
                          {c.caseCode}
                        </span>
                        <span className="rounded bg-stone-100 dark:bg-stone-800 px-2 py-0.5 font-semibold">
                          {c.petitionType}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 font-semibold ${
                            c.status === 'DA_CO_KET_QUA' || c.status === 'HOAN_THANH'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.status === 'CHO_BO_SUNG'
                              ? 'bg-red-100 text-red-800'
                              : c.status === 'NHAP'
                              ? 'bg-stone-200 text-stone-700'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {STATUS_LABELS[c.status]}
                        </span>
                      </div>
                      <h3 className="font-bold text-stone-900 dark:text-white">{c.title}</h3>
                      <p className="text-xs text-stone-500">
                        Đơn vị phụ trách: {c.currentDepartmentName || 'Chờ phân loại'} · Cập nhật:{' '}
                        {c.updatedAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {c.status === 'NHAP' ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/tiep-nhan?draft=${c.id}`)}
                          className="rounded-xl bg-[#800000] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Tiếp tục soạn &amp; gửi
                        </button>
                      ) : (
                        <Link
                          to={`/tra-cuu?code=${c.caseCode}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#124734] px-4 py-2 text-xs font-semibold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Xem tiến độ &amp; kết quả
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
