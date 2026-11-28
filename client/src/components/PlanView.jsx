import { fmtDay, fmtNum, fmtVnd, MEALS } from '../utils.js';

/** Hiển thị thực đơn theo ngày (dùng cho người dùng & chuyên gia). */
export default function PlanView({ days, targetKcal, onApplyDay, onRemoveItem, renderDayExtra }) {
  return (
    <div className="grid g3">
      {days.map((d) => {
        const kcal = d.nutrients?.kcal ?? d.items.reduce((s, i) => s + i.nutrients.kcal, 0);
        const ratio = targetKcal ? kcal / targetKcal : 1;
        return (
          <div className="card day-col" key={d.date}>
            <div className="card-head">
              <h3 style={{ textTransform: 'capitalize' }}>{fmtDay(d.date)}</h3>
              <span className={`badge ${ratio > 1.1 || ratio < 0.85 ? 'orange' : 'green'}`}>{fmtNum(kcal)} kcal</span>
            </div>
            {d.priceVnd > 0 && (
              <small className="muted" title={d.nutrients ? `Đạm ${fmtNum(d.nutrients.protein)} g · Tinh bột ${fmtNum(d.nutrients.carbs)} g · Béo ${fmtNum(d.nutrients.fat)} g · Xơ ${fmtNum(d.nutrients.fiber)} g` : undefined}>
                Khoảng {fmtVnd(d.priceVnd)}
              </small>
            )}
            {MEALS.map((m) => {
              const items = d.items.filter((i) => i.mealType === m.code);
              if (!items.length) return null;
              return (
                <div className="plan-meal" key={m.code}>
                  <small style={{ fontWeight: 600 }}>
                    {m.label}
                  </small>
                  {items.map((i, idx) => (
                    <div className="row between" key={i.id ?? idx} style={{ fontSize: '0.9rem' }}>
                      <span>
                        {i.food.name} <small>· {i.portion || `${fmtNum(i.grams)} g`}</small>
                      </span>
                      <span className="row" style={{ gap: 4 }}>
                        <small>{fmtNum(i.nutrients.kcal)}</small>
                        {onRemoveItem && (
                          <button className="btn ghost icon sm" onClick={() => onRemoveItem(i)} title="Bỏ món">
                            ✕
                          </button>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
            {renderDayExtra?.(d)}
            {onApplyDay && (
              <button className="btn soft sm mt" onClick={() => onApplyDay(d.date)}>
                Ghi ngày này vào nhật ký
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
