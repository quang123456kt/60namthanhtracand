import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HelpCircle, KeyRound, Lock, ShieldCheck, UserCog } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient, ApiError } from '../utils/apiClient';

export const StaffLoginPage: React.FC = () => {
  const { user, systemStatus, setUserDirect, refreshSystemStatus } = useAuth();
  const navigate = useNavigate();

  const [initialized, setInitialized] = useState<boolean | null>(null);
  const [webSetupEnabled, setWebSetupEnabled] = useState(false);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [apiStatusError, setApiStatusError] = useState('');

  // First-run admin bootstrap state
  const [adminUsername, setAdminUsername] = useState('');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminDepartmentId, setAdminDepartmentId] = useState('dept-hv-csnd');
  const [bootstrapPasscode, setBootstrapPasscode] = useState('');

  // Staff login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Recovery panel state
  const [showRecoveryHelp, setShowRecoveryHelp] = useState(false);
  const [recoverIdentifier, setRecoverIdentifier] = useState('');
  const [recoverPasscode, setRecoverPasscode] = useState('');
  const [recoverNewPassword, setRecoverNewPassword] = useState('');
  const [recoverError, setRecoverError] = useState('');
  const [recoverResult, setRecoverResult] = useState<{
    username: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .getBootstrapStatus()
      .then((res) => {
        if (!active) return;
        if (typeof res?.initialized !== 'boolean') throw new Error('invalid-status');
        setInitialized(res.initialized);
        setRequiresPasscode(Boolean(res.requiresBootstrapPasscode));
        setWebSetupEnabled(res.webSetupEnabled === true && res.requiresBootstrapPasscode === true);
        setApiStatusError('');
      })
      .catch((err) => {
        if (!active) return;
        setApiStatusError(
          err instanceof ApiError && err.status === 404
            ? 'Trang chưa kết nối đúng địa chỉ máy chủ đăng nhập. Vui lòng kiểm tra kết nối API trước khi nhập mật khẩu.'
            : 'Chưa kiểm tra được tài khoản. Hãy thử kết nối lại sau ít phút.'
        );
      });
    return () => { active = false; };
  }, []);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await apiClient.bootstrapAdmin({
        username: adminUsername,
        fullName: adminFullName,
        email: adminEmail || undefined,
        password: adminPassword,
        departmentId: adminDepartmentId || undefined,
        bootstrapPasscode: bootstrapPasscode || undefined,
      });
      setUserDirect(res.user, res.sessionToken);
      await refreshSystemStatus();
      navigate('/can-bo');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể khởi tạo Quản trị viên.');
    } finally {
      setBusy(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await apiClient.loginStaff(identifier, password);
      setUserDirect(res.user, res.sessionToken);
      navigate('/can-bo');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Đăng nhập cán bộ thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleOperatorRecoverAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoverError('');
    setRecoverResult(null);
    setBusy(true);
    try {
      const res = await apiClient.operatorRecoverAdmin({
        identifier: recoverIdentifier,
        bootstrapPasscode: recoverPasscode,
        newPassword: recoverNewPassword,
      });
      setRecoverResult({
        username: res.user.username,
      });
      setIdentifier(res.user.username);
      setPassword(recoverNewPassword);
      setRecoverNewPassword('');
      setRecoverPasscode('');
    } catch (err) {
      setRecoverError(err instanceof ApiError ? err.message : 'Không thể khôi phục tài khoản Quản trị viên.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="py-10 sm:py-14 px-4 sm:px-6">
      <div className="mx-auto max-w-[720px] space-y-6">
        <div className="rounded-2xl border border-[#800000]/30 bg-gradient-to-br from-[#800000] to-[#520000] text-white p-6 sm:p-7">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#F6DE86]">
            Cổng nghiệp vụ nội bộ · {systemStatus?.appEnv || 'STAGING'}
          </p>
          <h1 className="mt-1 font-editorial text-2xl sm:text-3xl font-bold">
            Đăng nhập Cán bộ / Lãnh đạo / Quản trị viên
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-amber-100/90">
            Đăng nhập bảo mật bằng tài khoản, mật khẩu và phân quyền tối thiểu theo chức danh.
          </p>
        </div>

        {user && user.roleCode !== 'CONG_DAN' && (
          <div className="rounded-2xl border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#124734] dark:text-emerald-300">
                Bạn đang đăng nhập: {user.fullName} ({user.roleName})
              </p>
            </div>
            <Link
              to="/can-bo"
              className="rounded-xl bg-[#124734] px-4 py-2 text-xs sm:text-sm font-semibold text-white"
            >
              Mở Dashboard nghiệp vụ →
            </Link>
          </div>
        )}

        {systemStatus?.contestPreview && new URLSearchParams(window.location.search).get('changed') === '1' && (
          <p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-900">
            Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.
          </p>
        )}
        {apiStatusError && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-1"
          >
            <p className="font-bold">Chưa kết nối được máy chủ nghiệp vụ</p>
            <p>{apiStatusError}</p>
            <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>
              Thử kết nối lại
            </button>
          </div>
        )}

        {apiStatusError ? null : initialized === null ? (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 text-sm text-stone-500">
            Đang kiểm tra trạng thái khởi tạo hệ thống...
          </div>
        ) : initialized === false && !webSetupEnabled ? (
          <div role="status" className="rounded-2xl border border-amber-400 bg-amber-50 p-5 text-sm text-amber-900">
            <p className="font-bold">Máy chủ chưa có tài khoản quản trị.</p>
            <p>Người vận hành cần hoàn tất thiết lập trên máy chủ. Bạn chưa cần nhập mật khẩu ở đây.</p>
            <button type="button" className="mt-3 font-semibold underline" onClick={() => window.location.reload()}>
              Kiểm tra lại
            </button>
          </div>
        ) : initialized === false ? (
          <form
            onSubmit={handleBootstrapAdmin}
            className="rounded-2xl border-2 border-[#D4AF37] bg-white dark:bg-stone-900 p-6 sm:p-8 space-y-4 shadow-sm"
          >
            <div className="flex items-center gap-2 text-[#800000] dark:text-amber-300">
              <UserCog className="h-5 w-5" />
              <h2 className="font-editorial text-xl font-bold">
                Thiết lập Quản trị viên hệ thống lần đầu
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
              Hệ thống chưa có tài khoản Quản trị viên và không dùng mật khẩu mặc định. Vui lòng tự thiết lập tài khoản Quản trị viên đầu tiên (chức năng này sẽ tự khóa sau khi hoàn tất).
            </p>

            {errorMsg && (
              <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs sm:text-sm text-red-700 font-medium">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label htmlFor="boot-user" className="block text-xs font-semibold mb-1">
                  Tên đăng nhập Quản trị (*)
                </label>
                <input
                  id="boot-user"
                  type="text"
                  required
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="VD: quantri_tts"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5"
                />
              </div>
              <div>
                <label htmlFor="boot-name" className="block text-xs font-semibold mb-1">
                  Họ và tên (*)
                </label>
                <input
                  id="boot-name"
                  type="text"
                  required
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  placeholder="Quản trị viên Hệ thống"
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5"
                />
              </div>
              <div>
                <label htmlFor="boot-email" className="block text-xs font-semibold mb-1">
                  Email công vụ (Tùy chọn)
                </label>
                <input
                  id="boot-email"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5"
                />
              </div>
              <div>
                <label htmlFor="boot-pw" className="block text-xs font-semibold mb-1">
                  Mật khẩu mạnh (*) — từ 8 ký tự trở lên, gồm chữ hoa, thường và số
                </label>
                <input
                  id="boot-pw"
                  type="password"
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="boot-dept" className="block text-xs font-semibold mb-1">
                  Đơn vị công tác / đào tạo (*)
                </label>
                <select
                  id="boot-dept"
                  value={adminDepartmentId}
                  onChange={(e) => setAdminDepartmentId(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5"
                >
                  {(systemStatus?.departments?.length
                    ? systemStatus.departments
                    : [{ id: 'dept-hv-csnd', code: 'HV-CSND', name: 'Học viện Cảnh sát nhân dân' }]
                  ).map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code})
                    </option>
                  ))}
                </select>
              </div>
              {requiresPasscode && (
                <div className="sm:col-span-2">
                  <label htmlFor="boot-passcode" className="block text-xs font-semibold mb-1">
                    Mã kích hoạt khởi tạo (ADMIN_BOOTSTRAP_PASSCODE)
                  </label>
                  <input
                    id="boot-passcode"
                    type="password"
                    required
                    value={bootstrapPasscode}
                    onChange={(e) => setBootstrapPasscode(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[#800000] px-6 py-3 text-sm font-bold text-white hover:bg-[#660000] disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-[#F6DE86]" />
              {busy ? 'Đang khởi tạo...' : 'Khởi tạo Quản trị viên'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleStaffLogin}
            className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-8 space-y-4 shadow-sm"
          >
            <h2 className="font-editorial text-xl font-bold flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#800000]" />
              Xác thực tài khoản nghiệp vụ
            </h2>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 p-3 text-xs sm:text-sm text-red-700 dark:text-red-300 font-medium"
              >
                {errorMsg}
              </div>
            )}

            <div className="space-y-4 text-sm">
              <div>
                <label htmlFor="staff-id" className="block text-xs font-semibold mb-1">
                  Tên đăng nhập hoặc Email cán bộ
                </label>
                <input
                  id="staff-id"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5"
                />
              </div>
              <div>
                <label htmlFor="staff-pw" className="block text-xs font-semibold mb-1">
                  Mật khẩu
                </label>
                <input
                  id="staff-pw"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 px-3.5 py-2.5"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-stone-500 flex items-center gap-1">
                <Lock className="h-3.5 w-3.5" />
                Khóa tài khoản tự động 15 phút nếu sai quá 5 lần.
              </span>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-xl bg-[#800000] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#660000] disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4 text-[#F6DE86]" />
                {busy ? 'Đang đăng nhập...' : 'Đăng nhập Cán bộ'}
              </button>
            </div>
          </form>
        )}

        {initialized === true && (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-5 space-y-3">
            <button
              type="button"
              aria-expanded={showRecoveryHelp}
              onClick={() => setShowRecoveryHelp((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 text-left text-xs sm:text-sm font-semibold text-[#800000] dark:text-amber-300"
            >
              <span className="inline-flex items-center gap-2">
                <HelpCircle className="h-4 w-4 shrink-0" />
                Quên tài khoản hoặc mật khẩu cán bộ?
              </span>
              <span className="text-xs text-stone-500">{showRecoveryHelp ? 'Thu gọn' : 'Xem hướng dẫn'}</span>
            </button>

            {showRecoveryHelp && (
              <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-3 text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                <p>
                  Vì lý do an toàn thông tin, mật khẩu cán bộ được băm một chiều (scrypt) nên hệ thống không gửi lại mật khẩu cũ qua biểu mẫu công khai.
                </p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    <strong>Cán bộ Tiếp nhận / Xử lý / Lãnh đạo:</strong> Liên hệ Quản trị viên hệ thống (
                    <span className="font-mono">QUAN_TRI_VIEN</span>) đăng nhập vào{' '}
                    <span className="font-mono">/can-bo</span> → mục{' '}
                    <strong>Tài khoản &amp; Phân quyền</strong> → chọn{' '}
                    <strong>Đặt lại MK</strong> trên dòng tài khoản của bạn để cấp mật khẩu mới.
                  </li>
                  <li>
                    <strong>Quản trị viên hệ thống duy nhất quên mật khẩu:</strong> Người vận hành máy chủ dùng lệnh khôi phục nội bộ{' '}
                    <code className="rounded bg-stone-100 dark:bg-stone-800 px-1.5 py-0.5 font-mono text-[11px]">
                      npm run reset-staff -- &lt;ten_dang_nhap&gt; &quot;&lt;MatKhauMoi&gt;&quot;
                    </code>{' '}
                    hoặc cấu hình biến môi trường <span className="font-mono">ADMIN_BOOTSTRAP_PASSCODE</span> để mở khôi phục trực tuyến bên dưới.
                  </li>
                </ul>

                {requiresPasscode && (
                  <form
                    onSubmit={handleOperatorRecoverAdmin}
                    className="rounded-xl border border-amber-300 bg-amber-50/60 dark:bg-amber-950/30 p-4 space-y-3"
                  >
                    <p className="font-bold text-[#800000] dark:text-amber-300">
                      Khôi phục Quản trị viên bằng mã kích hoạt máy chủ (ADMIN_BOOTSTRAP_PASSCODE)
                    </p>
                    {recoverError && (
                      <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-2.5 text-xs text-red-700">
                        {recoverError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label htmlFor="recover-id" className="block font-semibold mb-1">
                          Tên đăng nhập hoặc Email Quản trị viên
                        </label>
                        <input
                          id="recover-id"
                          type="text"
                          required
                          value={recoverIdentifier}
                          onChange={(e) => setRecoverIdentifier(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2"
                        />
                      </div>
                      <div>
                        <label htmlFor="recover-passcode" className="block font-semibold mb-1">
                          Mã kích hoạt máy chủ
                        </label>
                        <input
                          id="recover-passcode"
                          type="password"
                          required
                          value={recoverPasscode}
                          onChange={(e) => setRecoverPasscode(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="recover-pw" className="block font-semibold mb-1">
                          Mật khẩu mới (&gt;=8 ký tự, gồm chữ hoa, thường và số)
                        </label>
                        <input
                          id="recover-pw"
                          type="password"
                          required
                          value={recoverNewPassword}
                          onChange={(e) => setRecoverNewPassword(e.target.value)}
                          className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-[#124734] px-4 py-2 text-xs font-bold text-white hover:bg-[#0d3527] disabled:opacity-50"
                    >
                      Đặt lại mật khẩu
                    </button>
                  </form>
                )}

                {recoverResult && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-xs">
                    <p className="font-bold text-[#124734] dark:text-emerald-300">
                      Đã đặt lại mật khẩu mới cho Quản trị viên {recoverResult.username}. Vui lòng đăng nhập lại bằng mật khẩu mới ở biểu mẫu trên.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
