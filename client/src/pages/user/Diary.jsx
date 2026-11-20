import { useState } from 'react';
import { api } from '../../api.js';
import { AddFoodPanel, QuantityForm } from '../../components/FoodPicker.jsx';
import MamLogDialog from '../../components/MamLogDialog.jsx';
import { useAuth } from '../../auth.jsx';
import { ErrorBox, Loading, MacroRow, Modal, useAsync, useToast } from '../../components/ui.jsx';
import { addDays, ENTRY_SOURCE_LABEL, fmtDay, fmtNum, MEALS, todayISO } from '../../utils.js';

export default function Diary() {
  const toast = useToast();
  const [date, setDate] = useState(todayISO());
  const [adding, setAdding] = useState(null); // mealType
  const [editing, setEditing] = useState(null); // entry
  const [mamMeal, setMamMeal] = useState(null); // mealType khi ghi cả mâm
  const { household, acting } = useAuth();
  const canLogMam = !acting && household?.members.length > 1;
  const day = useAsync(() => api.get(`/diary?date=${date}`), [date]);

  const add = async (food, { quantity, unit, source }) => {
    try {
      await api.post('/diary', { date, mealType: adding, foodId: food.id, quantity, unit, source });
      toast(`Đã thêm ${food.name}`);
      setAdding(null);
      day.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const addMany = async (items) => {
    try {
      await api.post('/diary/batch', { date, mealType: adding, items, source: 'AI_PHOTO' });
      toast(`Đã thêm ${items.length} món từ ảnh`);
      setAdding(null);
      day.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const remove = async (id) => {
    await api.del(`/diary/${id}`);
    day.reload();
  };
  const update = async (q) => {
    await api.put(`/diary/${editing.id}`, q);
    setEditing(null);
    day.reload();
  };

  const d = day.data;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>📒 Nhật ký ăn uống</h1>
          <p>Ghi lại món ăn theo từng bữa – theo gram, ml hoặc khẩu phần.</p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={() => setDate(addDays(date, -1))}>←</button>
          <input type="date" value={date} max={addDays(todayISO(), 14)} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <button className="btn ghost" onClick={() => setDate(addDays(date, 1))}>→</button>
          {date !== todayISO() && <button className="btn soft" onClick={() => setDate(todayISO())}>Hôm nay</button>}
        </div>
      </div>
      <ErrorBox error={day.error} />
      {!d ? (
        <Loading />
      ) : (
        <div className="grid g3">
          <div className="span2 stack">
            {MEALS.map((m) => {
              const meal = d.meals[m.code];
              return (
                <div className="card" key={m.code}>
                  <div className="card-head">
                    <h3>
                      {m.icon} {m.label} <small>· {fmtNum(meal.totals.kcal)} kcal</small>
                    </h3>
                    <span className="row" style={{ gap: 6 }}>
                      {canLogMam && household.household?.sharedMeals.includes(m.code) && (
                        <button className="btn ghost sm" onClick={() => setMamMeal(m.code)} title="Ghi món cả nhà ăn chung, app chia phần cho từng người">Ghi cả mâm</button>
                      )}
                      <button className="btn soft sm" onClick={() => setAdding(m.code)}>+ Thêm món</button>
                    </span>
                  </div>
                  {meal.entries.length === 0 ? (
                    <small className="muted">Chưa có món nào.</small>
                  ) : (
                    meal.entries.map((e) => (
                      <div className="list-item" key={e.id}>
                        <div className="grow">
                          <div style={{ fontWeight: 600 }}>{e.food.name}</div>
                          <small>
                            {e.unit === 'SERVING' ? `${fmtNum(e.quantity, 2)} × ${e.food.servingLabel}` : `${fmtNum(e.quantity)} ${e.unit === 'ML' ? 'ml' : 'g'}`} · {fmtNum(e.grams)} {e.food.unit} ·{' '}
                            <span className="badge">{ENTRY_SOURCE_LABEL[e.source]}</span>
                          </small>
                        </div>
                        <small style={{ width: 150, textAlign: 'right' }}>
                          Đ {fmtNum(e.nutrients.protein)} · TB {fmtNum(e.nutrients.carbs)} · B {fmtNum(e.nutrients.fat)}
                        </small>
                        <b style={{ width: 80, textAlign: 'right' }}>{fmtNum(e.nutrients.kcal)} kcal</b>
                        <button className="btn ghost icon sm" title="Sửa" onClick={() => setEditing(e)}>✎</button>
                        <button className="btn ghost icon sm" title="Xóa" onClick={() => remove(e.id)}>🗑</button>
                      </div>
                    ))
                  )}
                </div>
              );
            })}
          </div>
          <div className="stack">
            <div className="card">
              <h3>Tổng ngày {fmtDay(d.date)}</h3>
              {d.target ? (
                <>
                  <MacroRow label="Năng lượng" value={d.totals.kcal} max={d.calorieBudget} unit="kcal" color="var(--green)" />
                  <MacroRow label="Đạm" value={d.totals.protein} max={d.target.proteinG} color="var(--protein)" />
                  <MacroRow label="Tinh bột" value={d.totals.carbs} max={d.target.carbsG} color="var(--carbs)" />
                  <MacroRow label="Chất béo" value={d.totals.fat} max={d.target.fatG} color="var(--fat)" />
                  <MacroRow label="Chất xơ" value={d.totals.fiber} max={d.target.fiberG} />
                  <MacroRow label="Đường" value={d.totals.sugar} max={d.target.sugarMaxG} limit />
                  <MacroRow label="Natri" value={d.totals.sodium} max={d.target.sodiumMaxMg} unit="mg" limit />
                  <MacroRow label="Béo bão hòa" value={d.totals.satFat} max={d.target.satFatMaxG} limit />
                  <MacroRow label="Nước" value={d.waterMl} max={d.target.waterMl} unit="ml" color="var(--blue)" />
                </>
              ) : (
                <small>Nhập hồ sơ để xem hạn mức.</small>
              )}
            </div>
            <div className="card">
              <h3>Vi chất trong ngày</h3>
              <table>
                <tbody>
                  <tr><td>Canxi</td><td className="num">{fmtNum(d.totals.calcium)} mg</td></tr>
                  <tr><td>Sắt</td><td className="num">{fmtNum(d.totals.iron, 1)} mg</td></tr>
                  <tr><td>Vitamin C</td><td className="num">{fmtNum(d.totals.vitaminC)} mg</td></tr>
                  <tr><td>Vitamin D</td><td className="num">{fmtNum(d.totals.vitaminD, 1)} µg</td></tr>
                  <tr><td>Cholesterol</td><td className="num">{fmtNum(d.totals.cholesterol)} mg</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {mamMeal && <MamLogDialog defaultDate={date} defaultMeal={mamMeal} onClose={() => setMamMeal(null)} onSaved={() => day.reload()} />}
      {adding && (
        <Modal title={`Thêm món – ${MEALS.find((m) => m.code === adding).label}`} onClose={() => setAdding(null)}>
          <AddFoodPanel mealType={adding} onAdd={add} onAddMany={addMany} />
        </Modal>
      )}
      {editing && (
        <Modal title="Sửa khẩu phần" onClose={() => setEditing(null)}>
          <QuantityForm food={editing.food.nutrients ? editing.food : { ...editing.food, nutrients: Object.fromEntries(Object.entries(editing.nutrients).map(([k, v]) => [k, (v * 100) / editing.grams])) }} initial={{ unit: editing.unit, quantity: editing.quantity }} submitLabel="Lưu thay đổi" onSubmit={update} />
        </Modal>
      )}
    </>
  );
}
