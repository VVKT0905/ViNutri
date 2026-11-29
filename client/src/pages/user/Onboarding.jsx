import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { BrandMark } from '../../components/Icon.jsx';
import { ErrorBox, Field, Loading, useAsync } from '../../components/ui.jsx';
import { fmtNum, VEGETARIAN_DAYS } from '../../utils.js';

const STEPS = ['Cơ thể', 'Mục tiêu', 'Gia đình'];

/**
 * Thiết lập lần đầu cho tài khoản mới: chỉ hỏi những gì cần để tính hạn mức,
 * phần còn lại (món kiêng, ngân sách, hạn mức tùy chỉnh...) để ở trang Hồ sơ.
 */
export default function Onboarding() {
  const { user, meta } = useAuth();
  const nav = useNavigate();
  const profile = useAsync(() => api.get('/profile'), []);
  const [step, setStep] = useState(0);

  if (profile.loading || !meta) return <Loading />;
  if (profile.error) return <ErrorBox error={profile.error} />;
  const firstName = user.fullName.trim().split(/\s+/).slice(-1)[0];

  return (
    <div className="onboard">
      <div className="onboard-head">
        <BrandMark size={36} />
        <div>
          <h1>Chào {firstName}, mình bắt đầu nhé</h1>
          <p className="muted">Ba bước ngắn để ViNutri tính hạn mức dinh dưỡng cho bạn.</p>
        </div>
      </div>
      <ol className="onboard-steps" aria-label="Các bước thiết lập">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
            <span className="num">{i + 1}</span> {s}
          </li>
        ))}
      </ol>
      {step === 0 && <BodyStep profile={profile.data} meta={meta} onDone={(p) => { profile.setData(p); setStep(1); }} />}
      {step === 1 && <GoalStep profile={profile.data} meta={meta} onDone={(p) => { profile.setData(p); setStep(2); }} />}
      {step === 2 && <FamilyStep target={profile.data.target} onFinish={(to) => nav(to, { replace: true })} />}
    </div>
  );
}

function BodyStep({ profile, meta, onDone }) {
  const b = profile.body;
  const [f, setF] = useState({ gender: b.gender || 'FEMALE', birthDate: b.birthDate || '', heightCm: b.heightCm ?? '', weightKg: b.weightKg ?? '', activityLevel: b.activityLevel || 'LIGHT' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await api.put('/profile/body', { ...f, bodyFatPct: b.bodyFatPct ?? null }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card stack onboard-card" onSubmit={save}>
      <h2>Bạn cao, nặng bao nhiêu?</h2>
      <div className="grid g2">
        <Field label="Giới tính">
          <select value={f.gender} onChange={set('gender')}>
            <option value="FEMALE">Nữ</option>
            <option value="MALE">Nam</option>
          </select>
        </Field>
        <Field label="Ngày sinh">
          <input type="date" value={f.birthDate} onChange={set('birthDate')} required />
        </Field>
        <Field label="Chiều cao (cm)">
          <input type="number" step="0.1" inputMode="decimal" value={f.heightCm} onChange={set('heightCm')} required />
        </Field>
        <Field label="Cân nặng (kg)">
          <input type="number" step="0.1" inputMode="decimal" value={f.weightKg} onChange={set('weightKg')} required />
        </Field>
      </div>
      <Field label="Bạn vận động thế nào?">
        <select value={f.activityLevel} onChange={set('activityLevel')}>
          {Object.entries(meta.activityLevels).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </Field>
      <ErrorBox error={error} />
      <button className="btn" disabled={busy}>{busy ? 'Đang tính…' : 'Tiếp tục'}</button>
    </form>
  );
}

function GoalStep({ profile, meta, onDone }) {
  const g = profile.goal;
  const t = profile.target;
  const [f, setF] = useState({ goalType: g.goalType, conditions: g.conditions, vegetarianDays: g.vegetarianDays ?? 'NONE' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const toggle = (c) => setF({ ...f, conditions: f.conditions.includes(c) ? f.conditions.filter((x) => x !== c) : [...f.conditions, c] });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await api.put('/profile/goal', { ...g, ...f, targetWeightKg: g.targetWeightKg ?? null }));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card stack onboard-card" onSubmit={save}>
      {t && (
        <div className="onboard-result">
          Mỗi ngày bạn cần khoảng <b>{fmtNum(t.calories)} kcal</b>. Chọn mục tiêu để ViNutri chỉnh lại cho đúng.
        </div>
      )}
      <h2>Bạn muốn gì?</h2>
      <div className="chips">
        {Object.entries(meta.goalTypes).map(([k, v]) => (
          <button type="button" key={k} className={`chip ${f.goalType === k ? 'on' : ''}`} onClick={() => setF({ ...f, goalType: k })}>{v}</button>
        ))}
      </div>
      <div>
        <div className="field"><span>Có bệnh cần kiêng không?</span></div>
        <div className="chips" style={{ marginTop: 6 }}>
          {Object.entries(meta.conditions).map(([k, v]) => (
            <button type="button" key={k} className={`chip ${f.conditions.includes(k) ? 'on' : ''}`} onClick={() => toggle(k)}>{v}</button>
          ))}
        </div>
      </div>
      <Field label="Ăn chay theo lịch âm">
        <select value={f.vegetarianDays} onChange={(e) => setF({ ...f, vegetarianDays: e.target.value })}>
          {Object.entries(VEGETARIAN_DAYS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Field>
      <ErrorBox error={error} />
      <div className="row">
        <button className="btn" disabled={busy}>{busy ? 'Đang lưu…' : 'Tiếp tục'}</button>
        <button type="button" className="btn ghost" onClick={() => onDone(profile)}>Bỏ qua</button>
      </div>
    </form>
  );
}

function FamilyStep({ target, onFinish }) {
  return (
    <div className="card stack onboard-card">
      {target && (
        <div className="onboard-result">
          Xong! Hạn mức của bạn: <b>{fmtNum(target.calories)} kcal</b>, đạm {fmtNum(target.proteinG)} g, tinh bột {fmtNum(target.carbsG)} g, béo {fmtNum(target.fatG)} g mỗi ngày.
        </div>
      )}
      <h2>Bạn có nấu cho cả nhà không?</h2>
      <p className="muted mb0">
        Thêm những người cùng ăn (ông bà, con nhỏ…). ViNutri lập một mâm chung cả nhà ăn được và chia khẩu phần riêng cho từng người. Họ không cần tài khoản.
      </p>
      <div className="row">
        <button className="btn" onClick={() => onFinish('/family?tab=members&add=1')}>Thêm người cùng ăn</button>
        <button className="btn ghost" onClick={() => onFinish('/')}>Để sau, vào trang Hôm nay</button>
      </div>
      <small className="muted">Mọi thông tin đều sửa được ở trang <Link to="/profile">Hồ sơ</Link>.</small>
    </div>
  );
}
