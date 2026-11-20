import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { FoodSearch } from './FoodPicker.jsx';
import { Modal, useToast } from './ui.jsx';
import { portionLabel } from './MamPlanView.jsx';
import { fmtNum, MEALS, todayISO } from '../utils.js';

const APPETITE = [
  [0.75, 'Ăn ít'],
  [1, 'Vừa'],
  [1.25, 'Ăn nhiều'],
];

/**
 * GHI CẢ MÂM: nhập các món trên mâm + tổng lượng nấu, chọn ai cùng ăn.
 * App chia phần theo nhu cầu năng lượng của từng người, tự loại người không hợp món (gút, ngày chay...),
 * cho chỉnh tay từng ô rồi ghi vào nhật ký của mọi người cùng lúc.
 */
export default function MamLogDialog({ onClose, onSaved, defaultDate = todayISO(), defaultMeal }) {
  const { household } = useAuth();
  const toast = useToast();
  const members = household?.members ?? [];
  const [date, setDate] = useState(defaultDate);
  const [mealType, setMealType] = useState(defaultMeal || household?.household?.sharedMeals?.[0] || 'DINNER');
  const [dishes, setDishes] = useState([]); // [{food, totalGrams}]
  const [eaters, setEaters] = useState(() => members.map((m) => m.id));
  const [appetite, setAppetite] = useState({});
  const [pins, setPins] = useState({}); // "memberId:foodId" -> grams
  const [picking, setPicking] = useState(true);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const body = useMemo(
    () => ({
      date,
      mealType,
      memberIds: eaters,
      appetite,
      dishes: dishes.map((d) => ({ foodId: d.food.id, totalGrams: Number(d.totalGrams) || 0 })),
      pins: Object.entries(pins)
        .filter(([key, g]) => g !== '' && eaters.includes(Number(key.split(':')[0])) && dishes.some((d) => d.food.id === Number(key.split(':')[1])))
        .map(([key, g]) => ({ memberId: Number(key.split(':')[0]), foodId: Number(key.split(':')[1]), grams: Number(g) })),
    }),
    [date, mealType, eaters, appetite, dishes, pins],
  );

  useEffect(() => {
    if (!dishes.length || !eaters.length || dishes.some((d) => !(Number(d.totalGrams) >= 5))) {
      setPreview(null);
      return undefined;
    }
    const t = setTimeout(() => {
      api
        .post('/household/meals/preview', body)
        .then((d) => {
          setPreview(d);
          setError('');
        })
        .catch((e) => setError(e.message));
    }, 300);
    return () => clearTimeout(t);
  }, [body, dishes, eaters]);

  const addDish = (food) => {
    if (dishes.some((d) => d.food.id === food.id)) return;
    setDishes([...dishes, { food, totalGrams: Math.round(food.servingG * Math.max(eaters.length, 1)) }]);
    setPicking(false);
  };
  const shareOf = (memberId, foodId) => preview?.shares.find((s) => s.memberId === memberId && s.foodId === foodId)?.grams;
  const shownMembers = members.filter((m) => eaters.includes(m.id));

  const save = async () => {
    setSaving(true);
    try {
      const r = await api.post('/household/meals', body);
      toast(`Đã ghi mâm vào nhật ký của ${new Set(r.perMember.map((p) => p.memberId)).size} người`);
      onSaved?.(r);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Ghi cả mâm cơm" onClose={onClose} width={920}>
      <div className="stack">
        <div className="grid g3">
          <label className="field">
            <span>Ngày</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span>Bữa</span>
            <select value={mealType} onChange={(e) => setMealType(e.target.value)}>
              {MEALS.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
            </select>
          </label>
          <div className="field">
            <span>Ai cùng ăn</span>
            <div className="chips">
              {members.map((m) => (
                <button type="button" key={m.id} className={`chip ${eaters.includes(m.id) ? 'on' : ''}`} onClick={() => setEaters(eaters.includes(m.id) ? eaters.filter((x) => x !== m.id) : [...eaters, m.id])}>
                  {m.isSelf ? 'Tôi' : m.relation}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="row between">
            <b>Các món trên mâm (tổng lượng đã nấu)</b>
            {!picking && <button className="btn ghost sm" onClick={() => setPicking(true)}>+ Thêm món</button>}
          </div>
          {dishes.map((d, i) => (
            <div key={d.food.id} className="list-item">
              <div className="grow">
                <b>{d.food.name}</b> <small>· {d.food.servingLabel} ≈ {fmtNum(d.food.servingG)} g</small>
              </div>
              <input type="number" min="5" step="any" style={{ width: 100 }} value={d.totalGrams} onChange={(e) => setDishes(dishes.map((x, j) => (j === i ? { ...x, totalGrams: e.target.value } : x)))} />
              <small>g</small>
              <button className="btn ghost sm" onClick={() => setDishes(dishes.filter((_, j) => j !== i))}>Bỏ</button>
            </div>
          ))}
          {picking && (
            <div className="card" style={{ marginTop: 8 }}>
              <FoodSearch autoFocus onSelect={addDish} />
            </div>
          )}
        </div>

        {preview && (
          <div className="stack">
            <b>Chia phần theo nhu cầu (sửa ô nào thì ô đó giữ nguyên, phần còn lại chia lại)</b>
            <div className="table-wrap">
              <table className="mam-table split-grid">
                <thead>
                  <tr>
                    <th>Món</th>
                    {shownMembers.map((m) => (
                      <th key={m.id} className="num">
                        {m.isSelf ? 'Tôi' : m.relation}
                        <div>
                          <select value={appetite[m.id] ?? 1} onChange={(e) => setAppetite({ ...appetite, [m.id]: Number(e.target.value) })} style={{ padding: '2px 4px', fontSize: '0.75rem' }}>
                            {APPETITE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </select>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dishes.map((d) => (
                    <tr key={d.food.id}>
                      <td className="dish">{d.food.name}</td>
                      {shownMembers.map((m) => {
                        const key = `${m.id}:${d.food.id}`;
                        const g = shareOf(m.id, d.food.id);
                        return (
                          <td key={m.id} className="portion">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={pins[key] ?? g ?? 0}
                              onChange={(e) => setPins({ ...pins, [key]: e.target.value })}
                              className={pins[key] !== undefined ? 'pinned' : ''}
                              title={g ? portionLabel(d.food, g) : 'Không ăn món này'}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr className="total">
                    <td>So với nhu cầu bữa này</td>
                    {shownMembers.map((m) => {
                      const p = preview.perMember.find((x) => x.memberId === m.id);
                      return (
                        <td key={m.id} className="portion">
                          {fmtNum(p?.kcal)} kcal <small className={p && p.pct >= 80 && p.pct <= 120 ? 'pct-ok' : 'pct-warn'}>{p?.pct}%</small>
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
            {preview.notes.length > 0 && (
              <ul className="note-list">
                {preview.notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            )}
            {Object.keys(pins).length > 0 && (
              <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setPins({})}>Bỏ các ô đã chỉnh tay</button>
            )}
          </div>
        )}
        {error && <div className="alert DANGER">{error}</div>}
        <div className="row">
          <button className="btn" disabled={!preview || saving} onClick={save}>
            Ghi vào nhật ký của {eaters.length} người
          </button>
          <small className="muted">Mỗi người nhận phần của mình trong nhật ký, cảnh báo dinh dưỡng được tính riêng.</small>
        </div>
      </div>
    </Modal>
  );
}
