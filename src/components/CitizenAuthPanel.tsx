import React, { useState } from 'react';
import { Lock, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient, ApiError } from '../utils/apiClient';

interface CitizenAuthPanelProps {
  title?: string;
  subtitle?: string;
  onSuccess?: () => void;
}

export const CitizenAuthPanel: React.FC<CitizenAuthPanelProps> = ({
  title = 'Đăng nhập / Đăng ký tài khoản Công dân',
  subtitle = 'Tài khoản công dân bảo mật hồ sơ riêng tư, theo dõi tiến độ trực tuyến và trao đổi hai chiều với cơ quan Thanh tra.',
  onSuccess,
}) => {
  const { setUserDirect, systemStatus } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [regUsername, setRegUsername] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiClient.loginCitizen(identifier, password);
      setUserDirect(res.user, res.sessionToken);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể đăng nhập.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiClient.registerCitizen({
        username: regUsername,
        fullName: regFullName,
        email: regEmail || undefined,
        phone: regPhone || undefined,
        password: regPassword,
        contactAddress: regAddress || undefined,
      });
      setUserDirect(res.user, res.sessionToken);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thể đăng ký tài khoản.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 sm:p-8 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#124734] dark:text-emerald-400 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4" />
            Cổng xác thực Công dân · Thanh tra số
          </p>
          <h2 className="mt-1 font-editorial text-xl font-bold text-stone-900 dark:text-white">
            {title}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400">{subtitle}</p>
        </div>

        <div className="inline-flex rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded-lg px-3.5 py-1.5 transition-colors ${
              mode === 'login' ? 'bg-[#124734] text-white' : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`rounded-lg px-3.5 py-1.5 transition-colors ${
              mode === 'register' ? 'bg-[#124734] text-white' : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            Đăng ký tài khoản
          </button>
        </div>
      </div>

      {(systemStatus?.appEnv ?? 'STAGING') === 'STAGING' && (
        <p role="note" className="mt-4 rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
          <strong>Bản trình diễn bài thi.</strong> Hãy dùng tên và thông tin liên hệ giả lập, ví dụ
          {' '}<strong>khach01@example.com</strong>. Không dùng mật khẩu của tài khoản khác.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm font-medium text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {mode === 'login' ? (
        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cit-login-id" className="block text-xs font-semibold mb-1">
                Tên đăng nhập hoặc Email
              </label>
              <input
                id="cit-login-id"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="VD: congdan_a hoặc email@example.vn"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cit-login-pw" className="block text-xs font-semibold mb-1">
                Mật khẩu
              </label>
              <input
                id="cit-login-pw"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-stone-500 flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[#124734]" />
              Phiên đăng nhập sử dụng cookie HttpOnly bảo mật, tách biệt với cổng Cán bộ.
            </p>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[#124734] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0d3527] disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {busy ? 'Đang xác thực...' : 'Đăng nhập Công dân'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleRegister} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cit-reg-user" className="block text-xs font-semibold mb-1">
                Tên đăng nhập (*)
              </label>
              <input
                id="cit-reg-user"
                type="text"
                required
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                placeholder="Tối thiểu 4 ký tự (không dấu)"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cit-reg-name" className="block text-xs font-semibold mb-1">
                Họ và tên (*)
              </label>
              <input
                id="cit-reg-name"
                type="text"
                required
                value={regFullName}
                onChange={(e) => setRegFullName(e.target.value)}
                placeholder="Nguyễn Văn A"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cit-reg-email" className="block text-xs font-semibold mb-1">
                Email liên hệ
              </label>
              <input
                id="cit-reg-email"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="congdan@example.vn"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cit-reg-phone" className="block text-xs font-semibold mb-1">
                Số điện thoại
              </label>
              <input
                id="cit-reg-phone"
                type="tel"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="09xxxxxxxx"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cit-reg-addr" className="block text-xs font-semibold mb-1">
                Địa chỉ liên hệ (Tùy chọn)
              </label>
              <input
                id="cit-reg-addr"
                type="text"
                value={regAddress}
                onChange={(e) => setRegAddress(e.target.value)}
                placeholder="Phường/Xã, Tỉnh/Thành phố"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cit-reg-pw" className="block text-xs font-semibold mb-1">
                Mật khẩu (*) — tối thiểu 8 ký tự gồm hoa, thường, số
              </label>
              <input
                id="cit-reg-pw"
                type="password"
                required
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="VD: CongDan2027"
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs text-stone-500">
              Cổng đăng ký công khai chỉ tạo tài khoản Công dân. Hệ thống không giả lập nút đăng nhập VNeID khi chưa tích hợp SSO chính thức.
            </p>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[#124734] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0d3527] disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {busy ? 'Đang tạo tài khoản...' : 'Tạo tài khoản Công dân'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
