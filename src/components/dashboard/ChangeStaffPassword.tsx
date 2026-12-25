import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiError } from '../../utils/apiClient';

export function ChangeStaffPassword() {
  const { logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const current = String(data.get('current') || '');
    const next = String(data.get('new') || '');
    if (next !== data.get('confirm')) return setMessage('Hai lần nhập mật khẩu mới chưa khớp.');
    if (next === current) return setMessage('Vui lòng chọn mật khẩu khác mật khẩu hiện tại.');
    setBusy(true);
    setMessage('');
    try {
      await apiClient.changePassword(current, next);
      form.reset();
      await logout().catch(() => {});
      window.location.replace('/can-bo/dang-nhap?changed=1');
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : 'Chưa đổi được mật khẩu. Vui lòng thử lại.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={change} className="space-y-3 border-t border-stone-200 pt-5 text-sm">
      <h2 className="font-editorial text-lg font-bold">Đổi mật khẩu</h2>
      <p>Mật khẩu mới cần ít nhất 8 ký tự, có chữ hoa, chữ thường và số. Bạn sẽ đăng nhập lại sau khi đổi.</p>
      {[['current','Mật khẩu hiện tại'],['new','Mật khẩu mới'],['confirm','Nhập lại mật khẩu mới']].map(([name,label]) => (
        <label className="block font-medium" key={name}>
          {label}
          <input name={name} required type="password" minLength={8}
            autoComplete={name === 'current' ? 'current-password' : 'new-password'}
            className="block w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-transparent mt-1 p-2.5" />
        </label>
      ))}
      {message && <p role="alert" className="text-red-700 dark:text-red-300">{message}</p>}
      <button disabled={busy} className="rounded-xl bg-[#124734] px-5 py-3 font-bold text-white disabled:opacity-60">
        {busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
      </button>
    </form>
  );
}
