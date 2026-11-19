import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { Field } from './ui.jsx';
import { RELATIONS, VEGETARIAN_DAYS } from '../utils.js';

const EMPTY = {
  fullName: '',
  relation: '',
  gender: 'MALE',
  birthDate: '',
  heightCm: '',
  weightKg: '',
  activityLevel: 'LIGHT',
  goalType: 'MAINTAIN',
  conditions: [],
  dietType: 'NORMAL',
  vegetarianDays: 'NONE',
  excludedKeywords: [],
};

/** Thêm / sửa hồ sơ một thành viên gia đình (không cần tài khoản). */
export default function MemberForm({ member, onSubmit, busy }) {
  const { meta } = useAuth();
  const [f, setF] = useState(() => ({ ...EMPTY, ...(member || {}) }));
  const [excluded, setExcluded] = useState((member?.excludedKeywords || []).join(', '));
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggleCond = (c) => setF({ ...f, conditions: f.conditions.includes(c) ? f.conditions.filter((x) => x !== c) : [...f.conditions, c] });
  if (!meta) return null;
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ ...f, heightCm: Number(f.heightCm), weightKg: Number(f.weightKg), excludedKeywords: excluded.split(',').map((s) => s.trim()).filter(Boolean) });
      }}
    >
      <div className="grid g2">
        <Field label="Họ tên">
          <input value={f.fullName} onChange={set('fullName')} required minLength={2} placeholder="VD: Lê Văn Phúc" />
        </Field>
        <Field label="Quan hệ với bạn">
          <input value={f.relation} onChange={set('relation')} required list="relations" placeholder="VD: Bố chồng, Con" />
          <datalist id="relations">
            {RELATIONS.map((r) => <option key={r} value={r} />)}
          </datalist>
        </Field>
        <Field label="Giới tính">
          <select value={f.gender} onChange={set('gender')}>
            <option value="MALE">Nam</option>
            <option value="FEMALE">Nữ</option>
          </select>
        </Field>
        <Field label="Ngày sinh" hint="Từ 2 tuổi; trẻ dưới 18 tuổi dùng công thức năng lượng cho trẻ (Schofield)">
          <input type="date" value={f.birthDate || ''} onChange={set('birthDate')} required />
        </Field>
        <Field label="Chiều cao (cm)">
          <input type="number" step="any" value={f.heightCm} onChange={set('heightCm')} required />
        </Field>
        <Field label="Cân nặng (kg)">
          <input type="number" step="any" value={f.weightKg} onChange={set('weightKg')} required />
        </Field>
        <Field label="Mức độ vận động">
          <select value={f.activityLevel} onChange={set('activityLevel')}>
            {Object.entries(meta.activityLevels).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Field>
        <Field label="Mục tiêu">
          <select value={f.goalType} onChange={set('goalType')}>
            {Object.entries(meta.goalTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Chế độ ăn">
          <select value={f.dietType} onChange={set('dietType')}>
            {Object.entries(meta.dietTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Ăn chay theo lịch âm">
          <select value={f.vegetarianDays} onChange={set('vegetarianDays')}>
            {Object.entries(VEGETARIAN_DAYS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
      </div>
      <div>
        <div className="field"><span>Bệnh lý cần kiêng khem</span></div>
        <div className="chips" style={{ marginTop: 6 }}>
          {Object.entries(meta.conditions).map(([k, v]) => (
            <button type="button" key={k} className={`chip ${f.conditions.includes(k) ? 'on' : ''}`} onClick={() => toggleCond(k)}>{v}</button>
          ))}
        </div>
      </div>
      <Field label="Không ăn / dị ứng (phân tách bằng dấu phẩy)">
        <input value={excluded} onChange={(e) => setExcluded(e.target.value)} placeholder="VD: tôm, hành sống" />
      </Field>
      <button className="btn" disabled={busy} style={{ alignSelf: 'flex-start' }}>{member ? 'Lưu thay đổi' : 'Thêm vào gia đình'}</button>
    </form>
  );
}
