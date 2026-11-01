import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Field } from '../components/ui.jsx';

const DEMOS = [
  ['Người dùng', 'demo@vinutri.vn', 'Demo@1234'],
  ['Người dùng (tiểu đường, gút)', 'hung@vinutri.vn', 'Demo@1234'],
  ['Bác sĩ', 'bs.lan@vinutri.vn', 'Expert@123'],
  ['Huấn luyện viên', 'hlv.minh@vinutri.vn', 'Expert@123'],
  ['Quản trị viên', 'admin@vinutri.vn', 'Admin@123'],
];

export function AuthHero() {
  return (
    <div className="auth-hero">
      <div className="brand" style={{ padding: 0, marginBottom: 24 }}>
        <div className="brand-logo">🌿</div> ViNutri
      </div>
      <h1>Ăn đúng – sống khỏe theo cách của bạn</h1>
      <p style={{ color: '#d7e6dd', maxWidth: 460 }}>Ứng dụng quản lý dinh dưỡng cá nhân cho người Việt.</p>
      <ul>
        <li>Tính BMI, BMR, TDEE và hạn mức macro tự động</li>
        <li>Ghi nhật ký bằng tìm kiếm, quét mã vạch hoặc chụp ảnh AI</li>
        <li>Thực đơn tuần thông minh theo bệnh lý & ngân sách</li>
        <li>Kết nối bác sĩ, huấn luyện viên theo dõi từ xa</li>
      </ul>
    </div>
  );
}

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(email, password);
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
          <h2>Đăng nhập</h2>
          {error && <div className="alert DANGER">{error}</div>}
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </Field>
          <Field label="Mật khẩu">
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </Field>
          <button className="btn" disabled={busy}>
            {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
          <div className="muted" style={{ fontSize: '0.9rem' }}>
            Chưa có tài khoản? <Link to="/register">Đăng ký</Link>
          </div>
          <div className="demo-box">
            <b>Tài khoản demo</b> (bấm để điền):
            {DEMOS.map(([label, mail, pw]) => (
              <div key={mail}>
                {label}:{' '}
                <button type="button" onClick={() => { setEmail(mail); setPassword(pw); }}>
                  {mail}
                </button>
              </div>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}
