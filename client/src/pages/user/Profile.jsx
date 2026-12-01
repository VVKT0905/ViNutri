import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { ErrorBox, Field, Loading, Stat, TabbedPage, useAsync, useToast } from '../../components/ui.jsx';
import { fmtNum, VEGETARIAN_DAYS } from '../../utils.js';
import AccountPanel from '../../components/AccountPanel.jsx';

function BodyForm({ body, meta, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ gender: 'FEMALE', birthDate: '', heightCm: '', weightKg: '', bodyFatPct: '', activityLevel: 'LIGHT' });
  useEffect(() => {
    setF({ gender: body.gender || 'FEMALE', birthDate: body.birthDate || '', heightCm: body.heightCm ?? '', weightKg: body.weightKg ?? '', bodyFatPct: body.bodyFatPct ?? '', activityLevel: body.activityLevel || 'LIGHT' });
  }, [body]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    try {
      onSaved(await api.put('/profile/body', { ...f, bodyFatPct: f.bodyFatPct === '' ? null : f.bodyFatPct }));
      toast('Đã cập nhật chỉ số cơ thể');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  return (
    <form className="card stack" onSubmit={save}>
      <h2>Chỉ số cơ thể</h2>
      <div className="grid g3">
        <Field label="Giới tính">
          <select value={f.gender} onChange={set('gender')}>
            <option value="FEMALE">Nữ</option>
            <option value="MALE">Nam</option>
          </select>
        </Field>
        <Field label="Ngày sinh">
          <input type="date" value={f.birthDate} onChange={set('birthDate')} required />
        </Field>
        <Field label="Mức độ vận động">
          <select value={f.activityLevel} onChange={set('activityLevel')}>
            {Object.entries(meta.activityLevels).map(([k, v]) => (
              <option key={k} value={k}>{v.label} – ×{v.factor}</option>
            ))}
          </select>
        </Field>
        <Field label="Chiều cao (cm)">
          <input type="number" step="0.1" value={f.heightCm} onChange={set('heightCm')} required />
        </Field>
        <Field label="Cân nặng (kg)">
          <input type="number" step="0.1" value={f.weightKg} onChange={set('weightKg')} required />
        </Field>
        <Field label="Tỷ lệ mỡ % (nếu có)" hint="Có % mỡ ⇒ dùng công thức Katch-McArdle">
          <input type="number" step="0.1" value={f.bodyFatPct} onChange={set('bodyFatPct')} />
        </Field>
      </div>
      <button className="btn" style={{ alignSelf: 'flex-start' }}>Lưu & tính lại</button>
    </form>
  );
}

function GoalForm({ goal, meta, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(goal);
  const [excluded, setExcluded] = useState(goal.excludedKeywords.join(', '));
  useEffect(() => {
    setF(goal);
    setExcluded(goal.excludedKeywords.join(', '));
  }, [goal]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggleCond = (c) => setF({ ...f, conditions: f.conditions.includes(c) ? f.conditions.filter((x) => x !== c) : [...f.conditions, c] });
  const save = async (e) => {
    e.preventDefault();
    try {
      onSaved(await api.put('/profile/goal', { ...f, targetWeightKg: f.targetWeightKg || null, excludedKeywords: excluded.split(',').map((s) => s.trim()).filter(Boolean) }));
      toast('Đã cập nhật mục tiêu');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  return (
    <form className="card stack" onSubmit={save}>
      <h2>Mục tiêu & chế độ ăn</h2>
      <div className="grid g3">
        <Field label="Mục tiêu">
          <select value={f.goalType} onChange={set('goalType')}>
            {Object.entries(meta.goalTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Cân nặng mục tiêu (kg)">
          <input type="number" step="0.1" value={f.targetWeightKg ?? ''} onChange={set('targetWeightKg')} />
        </Field>
        <Field label="Tốc độ (kg/tuần)">
          <select value={f.weeklyRateKg} onChange={set('weeklyRateKg')}>
            {[0.25, 0.5, 0.75, 1].map((v) => <option key={v} value={v}>{v} kg/tuần</option>)}
          </select>
        </Field>
        <Field label="Chế độ ăn đặc thù">
          <select value={f.dietType} onChange={set('dietType')}>
            {Object.entries(meta.dietTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {f.dietType === 'INTERMITTENT_FASTING' && (
          <>
            <Field label="Khung giờ ăn – bắt đầu"><input type="time" value={f.eatingStart} onChange={set('eatingStart')} /></Field>
            <Field label="Khung giờ ăn – kết thúc"><input type="time" value={f.eatingEnd} onChange={set('eatingEnd')} /></Field>
          </>
        )}
        <Field label="Ngân sách ăn uống/ngày (đ)">
          <input type="number" step="1000" value={f.dailyBudgetVnd} onChange={set('dailyBudgetVnd')} />
        </Field>
        <Field label="Ăn chay theo lịch âm" hint="Ngày chay chỉ gợi ý món chay (không thịt cá, không trứng)">
          <select value={f.vegetarianDays ?? 'NONE'} onChange={set('vegetarianDays')}>
            {Object.entries(VEGETARIAN_DAYS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
      </div>
      <div>
        <div className="field"><span>Bệnh lý cần quản lý</span></div>
        <div className="chips mt" style={{ marginTop: 6 }}>
          {Object.entries(meta.conditions).map(([k, v]) => (
            <button type="button" key={k} className={`chip ${f.conditions.includes(k) ? 'on' : ''}`} onClick={() => toggleCond(k)}>{v}</button>
          ))}
        </div>
      </div>
      <Field label="Món / nguyên liệu không ăn hoặc dị ứng (phân tách bằng dấu phẩy)">
        <input value={excluded} onChange={(e) => setExcluded(e.target.value)} placeholder="VD: tôm, đậu phộng, sầu riêng" />
      </Field>
      <button className="btn" style={{ alignSelf: 'flex-start' }}>Lưu mục tiêu</button>
    </form>
  );
}

function TargetForm({ target, recommended, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(target);
  useEffect(() => {
    setF(target);
  }, [target]);
  const fields = [
    ['calories', 'Năng lượng (kcal)'],
    ['proteinG', 'Đạm (g)'],
    ['carbsG', 'Tinh bột (g)'],
    ['fatG', 'Chất béo (g)'],
    ['fiberG', 'Chất xơ (g)'],
    ['sugarMaxG', 'Đường tối đa (g)'],
    ['sodiumMaxMg', 'Natri tối đa (mg)'],
    ['satFatMaxG', 'Béo bão hòa tối đa (g)'],
    ['waterMl', 'Nước (ml)'],
  ];
  const save = async (e) => {
    e.preventDefault();
    try {
      onSaved(await api.put('/profile/targets', f));
      toast('Đã lưu hạn mức tùy chỉnh');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const reset = async () => {
    onSaved(await api.post('/profile/targets/reset'));
    toast('Đã khôi phục hạn mức đề xuất tự động');
  };
  return (
    <form className="card stack" onSubmit={save}>
      <div className="card-head">
        <h2>Hạn mức mỗi ngày</h2>
        <span className={`badge ${target.isCustom ? 'orange' : 'green'}`}>{target.isCustom ? 'Tùy chỉnh' : 'Đề xuất tự động'}</span>
      </div>
      <div className="row">
        <span className="badge blue">Đạm {target.macroPercents.protein}%</span>
        <span className="badge orange">Tinh bột {target.macroPercents.carbs}%</span>
        <span className="badge red">Béo {target.macroPercents.fat}%</span>
        {recommended && target.isCustom && <small>Đề xuất: {recommended.calories} kcal · Đ {recommended.proteinG} g · TB {recommended.carbsG} g · B {recommended.fatG} g</small>}
      </div>
      <div className="grid g3">
        {fields.map(([k, label]) => (
          <Field key={k} label={label}>
            <input type="number" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </Field>
        ))}
      </div>
      <div className="row">
        <button className="btn">Lưu tùy chỉnh</button>
        {target.isCustom && <button type="button" className="btn ghost" onClick={reset}>Dùng lại đề xuất tự động</button>}
      </div>
    </form>
  );
}

function SettingsForm({ settings, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(settings);
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const save = async (e) => {
    e.preventDefault();
    onSaved(await api.put('/profile/settings', { ...f, waterIntervalMin: Number(f.waterIntervalMin) }));
    toast('Đã lưu cài đặt');
  };
  return (
    <form className="card stack" onSubmit={save}>
      <h2>Nhắc nhở & cài đặt</h2>
      <label className="check"><input type="checkbox" checked={f.waterReminderEnabled} onChange={(e) => setF({ ...f, waterReminderEnabled: e.target.checked })} /> Nhắc uống nước định kỳ</label>
      <div className="grid g3">
        <Field label="Mỗi (phút)"><input type="number" min="15" max="240" value={f.waterIntervalMin} onChange={(e) => setF({ ...f, waterIntervalMin: e.target.value })} /></Field>
        <Field label="Từ"><input type="time" value={f.reminderStart} onChange={(e) => setF({ ...f, reminderStart: e.target.value })} /></Field>
        <Field label="Đến"><input type="time" value={f.reminderEnd} onChange={(e) => setF({ ...f, reminderEnd: e.target.value })} /></Field>
      </div>
      {perm !== 'granted' && perm !== 'unsupported' && (
        <button type="button" className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => Notification.requestPermission().then(setPerm)}>
          Cho phép thông báo trên trình duyệt
        </button>
      )}
      <label className="check"><input type="checkbox" checked={f.countExerciseKcal} onChange={(e) => setF({ ...f, countExerciseKcal: e.target.checked })} /> Cộng calo đốt khi tập vào ngân sách năng lượng</label>
      <label className="check"><input type="checkbox" checked={f.aiAdviceEnabled} onChange={(e) => setF({ ...f, aiAdviceEnabled: e.target.checked })} /> Dùng AI (Gemini) viết lời khuyên cho thực đơn</label>
      <button className="btn" style={{ alignSelf: 'flex-start' }}>Lưu cài đặt</button>
    </form>
  );
}

export default function Profile() {
  const { meta, acting } = useAuth();
  const p = useAsync(() => api.get('/profile'), []);
  if (p.loading || !meta) return <Loading />;
  if (p.error) return <ErrorBox error={p.error} />;
  const { body, goal, target, settings, recommended } = p.data;
  const m = body.metrics;
  const basics = () => (
    <>
      {body.isComplete && (
        <div className="grid g4 mb">
          <Stat label="BMI" value={fmtNum(m.bmi, 1)} sub={`${m.bmiCategory?.label} · lý tưởng ${m.idealWeight?.min}–${m.idealWeight?.max} kg`} />
          <Stat label={`BMR (${m.bmrFormula})`} value={fmtNum(m.bmr)} sub="kcal/ngày khi nghỉ ngơi" />
          <Stat label="TDEE" value={fmtNum(m.tdee)} sub={`BMR × ${m.activityFactor} (vận động)`} />
          <Stat label="Mục tiêu năng lượng" value={fmtNum(target?.calories)} sub={`kcal/ngày (${target ? (target.calories - m.tdee >= 0 ? '+' : '') + fmtNum(target.calories - m.tdee) : ''} so với TDEE)`} color="var(--green)" />
        </div>
      )}
      <div className="stack">
        <BodyForm body={body} meta={meta} onSaved={p.setData} />
        <GoalForm goal={goal} meta={meta} onSaved={p.setData} />
      </div>
    </>
  );
  return (
    <TabbedPage
      title={acting ? `Hồ sơ của ${acting.relation.toLowerCase()} ${acting.fullName}` : 'Hồ sơ'}
      keepMounted
      tabs={[
        { value: 'body', label: <><span className="hide-sm">Cơ thể & mục tiêu</span><span className="show-sm">Cơ thể</span></>, render: basics },
        ...(target ? [{ value: 'targets', label: 'Hạn mức', render: () => <TargetForm target={target} recommended={recommended} onSaved={p.setData} /> }] : []),
        { value: 'settings', label: 'Cài đặt', render: () => <SettingsForm settings={settings} onSaved={(s) => p.setData({ ...p.data, settings: s })} /> },
        ...(acting ? [] : [{ value: 'account', label: 'Tài khoản', render: () => <AccountPanel /> }]),
      ]}
    />
  );
}
