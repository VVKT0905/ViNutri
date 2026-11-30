import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, tokenStore } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Field, Modal, useToast } from './ui.jsx';

/** Trang công khai nằm trên máy chủ; trong app Android phải dùng địa chỉ đầy đủ. */
export const SITE = import.meta.env.VITE_API_BASE || '';

/** Tab "Tài khoản" trong Hồ sơ: đổi mật khẩu, đăng xuất mọi thiết bị, xóa tài khoản. */
export default function AccountPanel() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmPw, setConfirmPw] = useState('');

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const changePassword = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api.post('/auth/change-password', pw);
      if (r.token) tokenStore.set(r.token);
      setPw({ currentPassword: '', newPassword: '' });
      toast('Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.');
    });
  };
  const logoutAll = () =>
    run(async () => {
      await api.post('/auth/logout-all');
      logout();
      nav('/login');
    });
  const deleteAccount = (e) => {
    e.preventDefault();
    run(async () => {
      await api.del('/auth/me', { password: confirmPw });
      logout();
      nav('/login', { replace: true });
    });
  };

  return (
    <div className="stack">
      <form className="card stack" onSubmit={changePassword} style={{ maxWidth: 640 }}>
        <h2>Đổi mật khẩu</h2>
        <small className="muted">Đăng nhập: {user.email}</small>
        <div className="grid g2">
          <Field label="Mật khẩu hiện tại">
            <input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
          </Field>
          <Field label="Mật khẩu mới" hint="Tối thiểu 8 ký tự, gồm cả chữ và số">
            <input type="password" autoComplete="new-password" minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
          </Field>
        </div>
        <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={busy}>Đổi mật khẩu</button>
      </form>

      <div className="card stack" style={{ maxWidth: 640 }}>
        <h2>Thiết bị đang đăng nhập</h2>
        <p className="muted mb0">Mất điện thoại hoặc đăng nhập ở máy lạ? Đăng xuất khỏi mọi thiết bị, kể cả máy này.</p>
        <button className="btn ghost" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={logoutAll}>Đăng xuất khỏi mọi thiết bị</button>
      </div>

      <div className="card stack" style={{ maxWidth: 640 }}>
        <h2>Xóa tài khoản</h2>
        <p className="muted mb0">
          Xóa vĩnh viễn tài khoản cùng hồ sơ, nhật ký, thực đơn, thành viên gia đình và tin nhắn với chuyên gia. Không khôi phục được.
        </p>
        <button className="btn danger" style={{ alignSelf: 'flex-start' }} onClick={() => setDeleting(true)}>Xóa tài khoản</button>
        <small className="muted">
          <a href={`${SITE}/privacy`} target="_blank" rel="noreferrer">Chính sách quyền riêng tư</a> ·{' '}
          <a href={`${SITE}/account-deletion`} target="_blank" rel="noreferrer">Hướng dẫn xóa tài khoản</a>
        </small>
      </div>

      {deleting && (
        <Modal title="Xóa tài khoản vĩnh viễn?" onClose={() => setDeleting(false)} width={480}>
          <form className="stack" onSubmit={deleteAccount}>
            <p style={{ margin: 0 }}>Toàn bộ dữ liệu của bạn và các thành viên gia đình bạn đã thêm sẽ bị xóa ngay. Nhập mật khẩu để xác nhận.</p>
            <Field label="Mật khẩu">
              <input type="password" autoComplete="current-password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} required />
            </Field>
            <div className="row">
              <button className="btn danger" disabled={busy || !confirmPw}>Xóa vĩnh viễn</button>
              <button type="button" className="btn ghost" onClick={() => setDeleting(false)}>Giữ tài khoản</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
