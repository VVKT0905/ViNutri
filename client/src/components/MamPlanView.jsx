import { useMemo, useState } from 'react';
import MamTray from './MamTray.jsx';
import { api } from '../api.js';
import { useAsync, useToast } from './ui.jsx';
import { fmtNum, fmtVnd, mealLabel, todayISO } from '../utils.js';

const QUARTERS = ['', '¼', '½', '¾'];
/** 1.25 -> "1¼"; 0.5 -> "½" */
export function fmtQuarter(x) {
  const q = Math.round(x * 4) / 4;
  const whole = Math.floor(q);
  const frac = QUARTERS[Math.round((q - whole) * 4)];
  return `${whole > 0 ? whole : ''}${frac}` || '0';
}

/** Cơm đo bằng chén (khẩu phần chuẩn của thực phẩm), còn lại đo bằng gram. */
export function portionLabel(food, grams) {
  if (/^Cơm\s/i.test(food.name) && food.servingG && /chén/.test(food.servingLabel)) return `${fmtQuarter(grams / food.servingG)} chén`;
  return `${fmtNum(grams)} g`;
}

const shortName = (m) => `${m.relation === 'Tôi' ? 'Tôi' : m.relation}`;
const weekday = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'short' });
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const mealKcalOf = (meal, memberId) =>
  meal.dishes.reduce((s, d) => s + (d.shares.find((x) => x.memberId === memberId)?.kcal ?? 0), 0) + meal.extras.filter((e) => e.memberId === memberId).reduce((s, e) => s + e.kcal, 0);

/** Hình mâm + chú giải phần ăn của người đang chọn. */
function TrayFigure({ meal, members, byId, seat, setSeat }) {
  const dishes = [
    ...meal.dishes.map((d) => ({ id: d.food.id, name: d.food.name, role: d.slot === 'OTHER' ? 'PROTEIN' : d.slot, totalGrams: d.totalGrams, food: d.food, shares: Object.fromEntries(d.shares.map((x) => [x.memberId, x.grams])) })),
    ...meal.extras.map((e, i) => ({ id: `x${i}`, name: e.food.name, role: 'EXTRA', totalGrams: e.grams, food: e.food, shares: { [e.memberId]: e.grams } })),
  ];
  const seats = members.map((m) => ({ id: m.id, label: m.relation, initial: m.fullName.trim().split(/\s+/).slice(-1)[0][0] }));
  const who = seat != null ? byId[seat] : null;
  return (
    <div className="mam-figure">
      <MamTray dishes={dishes} members={seats} selected={seat} onSelect={setSeat} fmt={(dish, g) => portionLabel(dish.food, g)} title={`Mâm ${mealLabel(meal.mealType).toLowerCase()}`} />
      <div className="mam-legend">
        {who ? (
          <>
            <div className="who">
              Phần của {who.relation.toLowerCase()} {who.fullName}
            </div>
            <dl>
              {dishes
                .filter((d) => d.shares[who.id])
                .map((d) => (
                  <div key={d.id} style={{ display: 'contents' }}>
                    <dt>
                      {d.name} {d.role === 'EXTRA' && <span className="tag rieng">phần riêng</span>}
                    </dt>
                    <dd>{portionLabel(d.food, d.shares[who.id])}</dd>
                  </div>
                ))}
              <dt>
                <b>Năng lượng bữa này</b>
              </dt>
              <dd>{fmtNum(mealKcalOf(meal, who.id))} kcal</dd>
            </dl>
            {dishes.some((d) => !d.shares[who.id]) && (
              <small className="muted">Không ăn: {dishes.filter((d) => !d.shares[who.id]).map((d) => d.name).join(', ')}.</small>
            )}
          </>
        ) : (
          <>
            <div className="who">Cả nhà ăn chung một mâm</div>
            <p className="muted" style={{ margin: 0 }}>Bấm vào chỗ ngồi của từng người để xem phần ăn của họ trên từng đĩa.</p>
            <dl>
              {members.map((m) => (
                <div key={m.id} style={{ display: 'contents' }}>
                  <dt>{m.relation}</dt>
                  <dd>{fmtNum(mealKcalOf(meal, m.id))} kcal</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
    </div>
  );
}

/** Thực đơn gia đình: chọn ngày (kèm âm lịch) → mâm chung (món × thành viên) + bữa riêng của từng người. */
export default function MamPlanView({ plan, onLogMeal, busyMeal }) {
  const today = todayISO();
  const [date, setDate] = useState(() => (plan.days.some((d) => d.date === today) ? today : plan.days[0]?.date));
  const [seat, setSeat] = useState(null);
  const [ver, setVer] = useState(0);
  const toast = useToast();
  const shownDate = (plan.days.find((d) => d.date === date) ?? plan.days[0])?.date;
  const logged = useAsync(() => (shownDate ? api.get(`/household/meals?date=${shownDate}`) : Promise.resolve([])), [shownDate, ver]);
  const undo = async (id) => {
    try {
      await api.del(`/household/meals/${id}`);
      toast('Đã hoàn tác: mâm này không còn trong nhật ký của cả nhà');
    } catch (err) {
      toast(err.message, 'error');
    }
    setVer((v) => v + 1);
  };
  const day = plan.days.find((d) => d.date === date) ?? plan.days[0];
  const members = plan.members;
  const byId = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m])), [members]);
  if (!day) return null;
  const chayDay = day.vegetarianMemberIds.length > 0;

  return (
    <div className="stack">
      <div className="day-strip" role="tablist" aria-label="Chọn ngày">
        {plan.days.map((d) => (
          <button key={d.date} role="tab" aria-selected={d.date === day.date} className={`day-pill ${d.date === day.date ? 'on' : ''} ${d.date === today ? 'today' : ''}`} onClick={() => setDate(d.date)}>
            <span className="wd">{d.date === today ? 'Hôm nay' : weekday(d.date)}</span>
            <b>{ddmm(d.date)}</b>
            <span className="lunar">{d.lunar.label}</span>
            {d.vegetarianMemberIds.length > 0 && <span className="dot-chay" title="Có người ăn chay" />}
          </button>
        ))}
      </div>

      {day.vegetarianMemberIds.length > 0 && (
        <div className="notice">
          Ngày {day.lunar.label} âm lịch: {day.vegetarianMemberIds.map((id) => `${byId[id]?.relation} ${byId[id]?.fullName}`).join(', ')} ăn chay. Món của người ăn chay hôm nay đều là món chay (không thịt cá, không trứng).
        </div>
      )}

      {day.meals.filter((m) => m.shared).map((meal) => (
        <div className="mam" key={meal.mealType}>
          <div className="mam-head">
            <div>
              <h3 style={{ margin: 0 }}>Mâm {mealLabel(meal.mealType).toLowerCase().replace('bữa ', '')} – cả nhà ăn chung</h3>
              <small className="muted">
                {meal.dishes.length} món chung{meal.extras.length ? ` · ${meal.extras.length} phần riêng` : ''} · khoảng {fmtVnd(meal.dishes.reduce((s, d) => s + d.priceVnd, 0) + meal.extras.reduce((s, e) => s + e.priceVnd, 0))}
              </small>
            </div>
            {(() => {
              const done = logged.data?.find((m) => m.mealType === meal.mealType && m.familyPlanId === plan.id);
              if (done) {
                return (
                  <span className="row" style={{ gap: 8 }}>
                    <span className="badge green">Đã ghi vào nhật ký cả nhà</span>
                    <button className="btn ghost sm" onClick={() => undo(done.id)}>Hoàn tác</button>
                  </span>
                );
              }
              return (
                onLogMeal && (
                  <button
                    className="btn soft sm"
                    disabled={busyMeal === `${day.date}:${meal.mealType}` || logged.loading}
                    onClick={async () => {
                      await onLogMeal(day.date, meal.mealType);
                      setVer((v) => v + 1);
                    }}
                  >
                    Ghi mâm này vào nhật ký cả nhà
                  </button>
                )
              );
            })()}
          </div>
          <TrayFigure meal={meal} members={members} byId={byId} seat={seat} setSeat={setSeat} />
          <div className="table-wrap">
            <table className="mam-table">
              <thead>
                <tr>
                  <th>Món</th>
                  <th className="num">Cả mâm</th>
                  {members.map((m) => (
                    <th className="num" key={m.id} title={m.fullName}>
                      {shortName(m)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {meal.dishes.map((d) => (
                  <tr key={d.food.id}>
                    <td className="dish">
                      {d.food.name} {chayDay && d.food.isChay && <span className="tag chay">chay</span>}
                      {d.food.category !== 'Món ăn' && <small>{d.food.category}</small>}
                    </td>
                    <td className="portion">{fmtNum(d.totalGrams)} g</td>
                    {members.map((m) => {
                      const s = d.shares.find((x) => x.memberId === m.id);
                      return (
                        <td key={m.id} className={`portion ${s ? '' : 'none'}`} title={s ? `${fmtNum(s.kcal)} kcal` : 'Không ăn món này'}>
                          {s ? portionLabel(d.food, s.grams) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {meal.extras.map((e, i) => (
                  <tr key={`x${i}`}>
                    <td className="dish">
                      {e.food.name} <span className="tag rieng">phần riêng</span> {chayDay && e.food.isChay && <span className="tag chay">chay</span>}
                      <small>Nấu riêng cho {byId[e.memberId]?.relation.toLowerCase()}</small>
                    </td>
                    <td className="portion">{fmtNum(e.grams)} g</td>
                    {members.map((m) => (
                      <td key={m.id} className={`portion ${m.id === e.memberId ? '' : 'none'}`}>
                        {m.id === e.memberId ? portionLabel(e.food, e.grams) : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="total">
                  <td>Năng lượng bữa này</td>
                  <td />
                  {members.map((m) => {
                    const kcal = meal.dishes.reduce((s, d) => s + (d.shares.find((x) => x.memberId === m.id)?.kcal ?? 0), 0) + meal.extras.filter((e) => e.memberId === m.id).reduce((s, e) => s + e.kcal, 0);
                    return (
                      <td key={m.id} className="portion">
                        {fmtNum(kcal)} kcal
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <details className="card more-detail">
        <summary>Bữa riêng và tổng cả ngày của từng người</summary>
        <div className="grid g2 mt">
        <div>
          <h3>Bữa riêng của từng người</h3>
          {day.meals.filter((m) => !m.shared).length === 0 && <small className="muted">Hôm nay mọi bữa đều ăn chung.</small>}
          {day.meals
            .filter((m) => !m.shared)
            .map((meal) => (
              <div className="plan-meal" key={meal.mealType}>
                <small style={{ fontWeight: 600 }}>{mealLabel(meal.mealType)}</small>
                {meal.individual.map((ind) => (
                  <div key={ind.memberId} className="row between" style={{ fontSize: '0.88rem', alignItems: 'flex-start' }}>
                    <span className="muted" style={{ minWidth: 70 }}>{byId[ind.memberId]?.relation}</span>
                    <span className="grow">{ind.items.map((it) => `${it.food.name} (${portionLabel(it.food, it.grams)})`).join(', ')}</span>
                    <small>{fmtNum(ind.items.reduce((s, it) => s + it.kcal, 0))} kcal</small>
                  </div>
                ))}
              </div>
            ))}
        </div>
        <div>
          <h3>Cả ngày so với hạn mức</h3>
          {day.totals.map((t) => {
            const m = byId[t.memberId];
            const ok = t.pct >= 90 && t.pct <= 110;
            return (
              <div key={t.memberId} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid #eef1f3' }}>
                <span>
                  <b>{m?.relation}</b> <small>{m?.fullName}</small>
                </span>
                <span>
                  {fmtNum(t.kcal)} / {fmtNum(m?.targetKcal)} kcal <b className={ok ? 'pct-ok' : 'pct-warn'}>{t.pct}%</b>
                </span>
              </div>
            );
          })}
          <small className="muted">Chi phí cả ngày khoảng {fmtVnd(day.priceVnd)} (ngân sách {fmtVnd(plan.budgetVnd)}).</small>
        </div>
        </div>
      </details>
    </div>
  );
}
