import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SITE } from '../components/AccountPanel.jsx';
import { useAuth } from '../auth.jsx';
import { Field } from '../components/ui.jsx';
import { AuthHero } from './Login.jsx';

export default function Register() {
  const { register } = useAuth();
  const [f, setF] = useState({ fullName: '', email: '', password: '', role: 'USER', expertType: 'NUTRITIONIST', specialty: '', licenseNo: '', yearsExperience: 0, bio: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await register({
        fullName: f.fullName,
        email: f.email,
        password: f.password,
        role: f.role,
        expert: f.role === 'EXPERT' ? { expertType: f.expertType, specialty: f.specialty, licenseNo: f.licenseNo, yearsExperience: Number(f.yearsExperience), bio: f.bio } : null,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <AuthHero />
      <div className="auth-form">
        <form className="card stack" onSubmit={submit}>
          <h2>Tạo tài khoản</h2>
          {error && <div className="alert DANGER">{error}</div>}
          <div className="chips">
            <button type="button" className={`chip ${f.role === 'USER' ? 'on' : ''}`} onClick={() => setF({ ...f, role: 'USER' })}>
              Tôi là người dùng
            </button>
            <button type="button" className={`chip ${f.role === 'EXPERT' ? 'on' : ''}`} onClick={() => setF({ ...f, role: 'EXPERT' })}>
              Tôi là bác sĩ / chuyên gia / HLV
            </button>
          </div>
          <Field label="Họ và tên">
            <input value={f.fullName} onChange={set('fullName')} required />
          </Field>
          <Field label="Email">
            <input type="email" value={f.email} onChange={set('email')} required />
          </Field>
          <Field label="Mật khẩu" hint="Tối thiểu 8 ký tự, gồm chữ và số">
            <input type="password" value={f.password} onChange={set('password')} required minLength={8} />
          </Field>
          {f.role === 'EXPERT' && (
            <>
              <div className="grid g2">
                <Field label="Loại chuyên gia">
                  <select value={f.expertType} onChange={set('expertType')}>
                    <option value="NUTRITIONIST">Chuyên gia dinh dưỡng</option>
                    <option value="DOCTOR">Bác sĩ</option>
                    <option value="COACH">Huấn luyện viên</option>
                  </select>
                </Field>
                <Field label="Số năm kinh nghiệm">
                  <input type="number" min="0" max="60" value={f.yearsExperience} onChange={set('yearsExperience')} />
                </Field>
              </div>
              <Field label="Chuyên môn">
                <input value={f.specialty} onChange={set('specialty')} required placeholder="VD: Dinh dưỡng lâm sàng" />
              </Field>
              <Field label="Số chứng chỉ hành nghề">
                <input value={f.licenseNo} onChange={set('licenseNo')} required />
              </Field>
              <div className="notice">Hồ sơ chuyên gia cần quản trị viên duyệt trước khi nhận khách hàng.</div>
            </>
          )}
          <label className="check consent">
            <input type="checkbox" required />
            <span>
              Tôi đồng ý để ViNutri lưu và xử lý thông tin sức khỏe tôi nhập theo{' '}
              <a href={`${SITE}/privacy`} target="_blank" rel="noreferrer">chính sách quyền riêng tư</a>.
            </span>
          </label>
          <button className="btn" disabled={busy}>
            {busy ? 'Đang tạo...' : 'Đăng ký'}
          </button>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
