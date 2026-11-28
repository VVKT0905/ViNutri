import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { fmtVnd, mealLabel, todayISO } from '../utils.js';
import MamLogDialog from './MamLogDialog.jsx';
import { portionLabel } from './MamPlanView.jsx';
import { Loading, useAsync, useToast } from './ui.jsx';

/** Lấy mâm ăn chung hôm nay từ thực đơn mâm đang có (nếu có) và các mâm đã ghi hôm nay. */
async function loadToday(today) {
  const [plans, logged] = await Promise.all([api.get('/household/plans'), api.get(`/household/meals?date=${today}`)]);
  const current = plans.find((p) => p.startDate <= today && today <= p.endDate);
  if (!current) return { plan: null, meals: [], logged };
  const plan = await api.get(`/household/plans/${current.id}`);
  const day = plan.days.find((d) => d.date === today);
  return { plan, day, meals: day ? day.meals.filter((m) => m.shared) : [], logged };
}

/**
 * Thẻ "Mâm hôm nay" trên trang Hôm nay của người quản lý gia đình:
 * thấy ngay hôm nay nấu gì và ghi cả mâm vào nhật ký của mọi người bằng một chạm.
 * onChanged: báo cho trang cha nạp lại số liệu sau khi ghi / hoàn tác (người quản lý cũng ăn mâm này).
 */
export default function TodayTray({ onChanged = () => {} }) {
  const today = todayISO();
  const toast = useToast();
  const data = useAsync(() => loadToday(today), [today]);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const [selected, setSelected] = useState(null); // mealType đang xem; giữ nguyên sau khi ghi để còn nút hoàn tác

  if (data.loading && !data.data) return <div className="card"><Loading /></div>;
  if (data.error) return null;
  const { plan, day, meals, logged } = data.data;
  const fromPlan = (mealType) => logged.find((m) => m.mealType === mealType && plan && m.familyPlanId === plan.id);
  const byHand = (mealType) => logged.find((m) => m.mealType === mealType && !m.familyPlanId);
  const meal = meals.find((m) => m.mealType === selected) ?? meals.find((m) => !fromPlan(m.mealType) && !byHand(m.mealType)) ?? meals[meals.length - 1];
  const changed = () => {
    data.reload();
    onChanged();
  };

  const log = async () => {
    setBusy(true);
    try {
      const r = await api.post(`/household/plans/${plan.id}/log`, { date: today, mealType: meal.mealType });
      setSelected(meal.mealType);
      toast(`Đã ghi mâm vào nhật ký của ${r.perMember?.length ?? 0} người`);
      changed();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const undo = async (id) => {
    try {
      await api.del(`/household/meals/${id}`);
      toast('Đã hoàn tác: mâm này không còn trong nhật ký của cả nhà');
    } catch (err) {
      toast(err.message, 'error');
    }
    changed();
  };

  if (!meal) {
    return (
      <div className="card today-tray">
        <h3>Mâm cơm hôm nay</h3>
        <p className="muted">Chưa có thực đơn mâm cho hôm nay.</p>
        <div className="row">
          <button className="btn" onClick={() => setManual(true)}>Ghi cả mâm</button>
          <Link className="btn ghost" to="/family">Lập thực đơn mâm</Link>
        </div>
        {manual && <MamLogDialog onClose={() => setManual(false)} onSaved={changed} />}
      </div>
    );
  }

  const done = fromPlan(meal.mealType);
  const handDone = !done && byHand(meal.mealType);
  const vegetarians = day.vegetarianMemberIds.map((id) => plan.members.find((m) => m.id === id)?.relation).filter(Boolean);
  return (
    <div className="card today-tray">
      <div className="card-head">
        <h3>{mealLabel(meal.mealType).replace('Bữa', 'Mâm')} hôm nay</h3>
        {meals.length > 1 ? (
          <div className="chips">
            {meals.map((m) => (
              <button key={m.mealType} type="button" className={`chip ${m.mealType === meal.mealType ? 'on' : ''}`} onClick={() => setSelected(m.mealType)}>
                {mealLabel(m.mealType).replace('Bữa ', '')}
              </button>
            ))}
          </div>
        ) : (
          <small className="muted">khoảng {fmtVnd(meal.dishes.reduce((s, d) => s + d.priceVnd, 0) + meal.extras.reduce((s, e) => s + e.priceVnd, 0))}</small>
        )}
      </div>
      <ul className="tray-dishes">
        {meal.dishes.map((d) => (
          <li key={d.food.id}>
            <span>{d.food.name}</span>
            <small>{portionLabel(d.food, d.totalGrams)}</small>
          </li>
        ))}
        {meal.extras.map((e, i) => (
          <li key={`x${i}`} className="extra">
            <span>{e.food.name}</span>
            <small>riêng cho {plan.members.find((m) => m.id === e.memberId)?.relation.toLowerCase()}</small>
          </li>
        ))}
      </ul>
      {vegetarians.length > 0 && <p className="muted tray-note">Ngày {day.lunar.label} âm lịch: {vegetarians.join(', ').toLowerCase()} ăn chay, món của người ăn chay đều là món chay.</p>}
      <div className="row">
        {done && (
          <>
            <span className="badge green">Đã ghi vào nhật ký cả nhà</span>
            <button className="btn ghost sm" onClick={() => undo(done.id)}>Hoàn tác</button>
          </>
        )}
        {handDone && <span className="badge green">Bữa này đã ghi bằng “Ghi cả mâm”</span>}
        {!done && !handDone && (
          <button className="btn" disabled={busy} onClick={log}>{busy ? 'Đang ghi…' : 'Ghi mâm này cho cả nhà'}</button>
        )}
        <Link className="btn ghost" to="/family">Xem phần từng người</Link>
      </div>
    </div>
  );
}
