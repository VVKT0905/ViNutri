import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Field } from '../components/ui.jsx';
import Icon, { BrandMark } from '../components/Icon.jsx';
import MamTray from '../components/MamTray.jsx';

const DEMOS = [
  ['Người dùng, quản lý gia đình 4 người', 'demo@vinutri.vn', 'Demo@1234'],
  ['Người dùng (tiểu đường, gút)', 'hung@vinutri.vn', 'Demo@1234'],
  ['Bác sĩ', 'bs.lan@vinutri.vn', 'Expert@123'],
  ['Huấn luyện viên', 'hlv.minh@vinutri.vn', 'Expert@123'],
  ['Quản trị viên', 'admin@vinutri.vn', 'Admin@123'],
];

const DEMO_TRAY = {
  dishes: [
    { id: 'com', name: 'Cơm gạo lứt', role: 'STAPLE', totalGrams: 600, unit: 'chén', shares: { 1: 0.75, 2: 1.75, 3: 1, 4: 1.25 } },
    { id: 'thit', name: 'Thịt kho trứng', role: 'PROTEIN', totalGrams: 560, shares: { 1: 110, 2: 230, 4: 140 } },
    { id: 'tom', name: 'Tôm rang', role: 'PROTEIN', totalGrams: 300, shares: { 1: 80, 2: 150, 4: 70 } },
    { id: 'rau', name: 'Rau muống xào', role: 'VEG', totalGrams: 400, shares: { 1: 100, 2: 120, 3: 100, 4: 80 } },
    { id: 'canh', name: 'Canh chua', role: 'SOUP', totalGrams: 1000, shares: { 1: 250, 2: 300, 3: 250, 4: 200 } },
    { id: 'dau', name: 'Đậu hũ sốt cà', role: 'EXTRA', totalGrams: 200, shares: { 3: 200 } },
  ],
  members: [
    { id: 1, label: 'Mẹ', initial: 'M' },
    { id: 2, label: 'Bố', initial: 'B' },
    { id: 3, label: 'Ông', initial: 'Ô' },
    { id: 4, label: 'Con', initial: 'C' },
  ],
};
const demoFmt = (dish, v) => (dish.unit === 'chén' ? `${v} chén` : `${v} g`);

export function AuthHero() {
  const [seat, setSeat] = useState(3);
  return (
    <div className="auth-hero">
      <div className="brand" style={{ padding: 0 }}>
        <BrandMark /> ViNutri
      </div>
      <h1>Một mâm cơm, mỗi người một khẩu phần.</h1>
      <p>
        Cả nhà ăn chung mâm, nhưng ông bị gút, mẹ đang giảm cân, con đang lớn. ViNutri lập mâm cả nhà ăn được, chia phần cơm và thức ăn theo nhu cầu của từng người, và nhớ cả ngày rằm ông ăn chay.
      </p>
      <div style={{ maxWidth: 380 }}>
        <MamTray dishes={DEMO_TRAY.dishes} members={DEMO_TRAY.members} selected={seat} onSelect={setSeat} fmt={demoFmt} title="Ví dụ mâm cơm gia đình" />
      </div>
      <ul className="points">
        <li><Icon name="tray" /> Ghi cả mâm một lần, app chia vào nhật ký của từng người</li>
        <li><Icon name="moon" /> Lịch ăn chay theo âm lịch: mùng 1, rằm</li>
        <li><Icon name="camera" /> Ghi món bằng tìm kiếm không dấu, mã vạch hoặc ảnh chụp</li>
        <li><Icon name="doctor" /> Bác sĩ, huấn luyện viên theo dõi và kê thực đơn từ xa</li>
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
            <b>Tài khoản dùng thử</b>, bấm để điền:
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
