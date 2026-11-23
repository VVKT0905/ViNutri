import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { AlertItem, Empty, ErrorBox, LimitBar, Loading, MacroRow, Ring, Stat, useAsync, useToast } from '../../components/ui.jsx';
import { fmtNum, mealLabel, todayISO } from '../../utils.js';
import Icon from '../../components/Icon.jsx';

export default function Dashboard() {
  const { user, acting } = useAuth();
  const person = acting ? acting.fullName : user.fullName;
  const firstName = person.trim().split(/\s+/).slice(-1)[0];
  const toast = useToast();
  const [params] = useSearchParams();
  const alertsRef = useRef(null);
  const today = todayISO();
  const day = useAsync(() => api.get(`/diary?date=${today}`), [today]);
  const alerts = useAsync(() => api.get('/alerts?limit=8'), []);
  const sugg = useAsync(() => api.get('/suggestions/next-meal'), []);
  const week = useAsync(() => api.get('/reports'), []);

  useEffect(() => {
    if (params.get('alerts') && alertsRef.current) alertsRef.current.scrollIntoView({ behavior: 'smooth' });
  }, [params, alerts.data]);

  if (day.loading && !day.data) return <Loading />;
  if (day.error) return <ErrorBox error={day.error} />;
  const d = day.data;
  if (!d.target) {
    return (
      <div className="card">
        <h2>{acting ? `Hồ sơ của ${acting.relation.toLowerCase()} ${person}` : `Chào ${person}!`}</h2>
        <p>Hãy nhập chiều cao, cân nặng, tuổi và mục tiêu để ViNutri tính BMI, BMR, TDEE và hạn mức dinh dưỡng mỗi ngày cho bạn.</p>
        <Link className="btn" to="/profile">Thiết lập hồ sơ ngay</Link>
      </div>
    );
  }
  const t = d.target;

  const addWater = async (ml) => {
    await api.post('/water', { date: today, amountMl: ml });
    toast(`Đã ghi ${ml} ml nước`);
    day.reload();
  };
  const readAlert = async (id) => {
    await api.post(`/alerts/${id}/read`);
    alerts.reload();
  };
  const addSuggestion = async (item) => {
    await api.post('/diary/batch', { date: today, mealType: sugg.data.meal, source: 'SUGGESTION', items: [{ foodId: item.food.id, grams: item.grams }] });
    toast(`Đã thêm ${item.food.name} vào ${mealLabel(sugg.data.meal).toLowerCase()}`);
    day.reload();
    sugg.reload();
    alerts.reload();
  };

  const glasses = Math.round(d.waterMl / 250);
  const goalGlasses = Math.round(t.waterMl / 250);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{acting ? `${acting.relation} ${firstName}` : `Xin chào, ${firstName}`}</h1>
          <p>Tình hình dinh dưỡng hôm nay ({today.split('-').reverse().join('/')})</p>
        </div>
        <div className="row">
          <Link className="btn" to="/diary">+ Ghi bữa ăn</Link>
          <Link className="btn ghost" to="/meal-plans">Thực đơn tuần</Link>
        </div>
      </div>

      <div className="grid g3">
        <div className="card span2">
          <div className="row" style={{ gap: 28, alignItems: 'center' }}>
            <Ring value={d.totals.kcal} max={d.calorieBudget} />
            <div className="grow" style={{ minWidth: 260 }}>
              <div className="row between mb">
                <span>Đã nạp <b>{fmtNum(d.totals.kcal)}</b> kcal</span>
                <span>Ngân sách <b>{fmtNum(d.calorieBudget)}</b> kcal{d.burnedKcal > 0 && <small> (gồm +{d.burnedKcal} vận động)</small>}</span>
              </div>
              <MacroRow label="Đạm" value={d.totals.protein} max={t.proteinG} color="var(--protein)" />
              <MacroRow label="Tinh bột" value={d.totals.carbs} max={t.carbsG} color="var(--carbs)" />
              <MacroRow label="Chất béo" value={d.totals.fat} max={t.fatG} color="var(--fat)" />
              <MacroRow label="Chất xơ" value={d.totals.fiber} max={t.fiberG} color="var(--green)" />
            </div>
          </div>
          <div className="grid g3 mt">
            <LimitBar label="Đường (tối đa)" value={d.totals.sugar} max={t.sugarMaxG} />
            <LimitBar label="Natri (tối đa)" value={d.totals.sodium} max={t.sodiumMaxMg} unit="mg" />
            <LimitBar label="Béo bão hòa (tối đa)" value={d.totals.satFat} max={t.satFatMaxG} />
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Nước uống</h3>
            <small>{fmtNum(d.waterMl)} / {fmtNum(t.waterMl)} ml</small>
          </div>
          <div className="water-cups" aria-label={`${glasses} trên ${goalGlasses} ly`}>
            {Array.from({ length: Math.max(goalGlasses, glasses) }).map((_, i) => (
              <Icon key={i} name="drop" size={22} className={i < glasses ? '' : 'empty'} />
            ))}
          </div>
          <div className="row">
            <button className="btn soft" onClick={() => addWater(250)}>+ 1 ly (250 ml)</button>
            <button className="btn ghost" onClick={() => addWater(500)}>+ 500 ml</button>
          </div>
          <div className="grid g2 mt">
            <Stat label="Calo đốt (tập)" value={fmtNum(d.burnedKcal)} sub="kcal" />
            <Stat label="Còn lại" value={fmtNum(d.remaining.kcal)} sub="kcal" color={d.remaining.kcal < 0 ? 'var(--red)' : 'var(--green)'} />
          </div>
        </div>
      </div>

      <div className="grid g2 mt">
        <div className="card">
          <div className="card-head">
            <h3>Gợi ý bù dinh dưỡng {sugg.data?.meal && `cho ${mealLabel(sugg.data.meal).toLowerCase()}`}</h3>
            {sugg.data?.mealKcal > 0 && <span className="badge green">~{sugg.data.mealKcal} kcal</span>}
          </div>
          {sugg.loading ? (
            <Loading />
          ) : (
            <>
              <p className="muted">{sugg.data?.reason}</p>
              {sugg.data?.items.map((it) => (
                <div className="list-item" key={it.food.id}>
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>{it.food.name}</div>
                    <small>
                      {fmtNum(it.grams)} g · {fmtNum(it.nutrients.kcal)} kcal · Đ {fmtNum(it.nutrients.protein)} / TB {fmtNum(it.nutrients.carbs)} / B {fmtNum(it.nutrients.fat)} g
                    </small>
                    <div className="chips" style={{ marginTop: 3 }}>
                      {it.reasons.map((r) => (
                        <span key={r} className="badge green">{r}</span>
                      ))}
                    </div>
                  </div>
                  <button className="btn soft sm" onClick={() => addSuggestion(it)}>+ Thêm</button>
                </div>
              ))}
            </>
          )}
        </div>

        <div className="card" ref={alertsRef}>
          <div className="card-head">
            <h3>Cảnh báo dinh dưỡng</h3>
            {alerts.data?.unread > 0 && (
              <button className="btn ghost sm" onClick={async () => { await api.post('/alerts/read-all'); alerts.reload(); }}>
                Đánh dấu đã xem ({alerts.data.unread})
              </button>
            )}
          </div>
          {alerts.data?.items.length ? alerts.data.items.map((a) => <AlertItem key={a.id} alert={a} onRead={readAlert} />) : <div className="alert SUCCESS">Không có cảnh báo nào. Tuyệt vời! </div>}
        </div>
      </div>

      <div className="card mt">
        <div className="card-head">
          <h3>Năng lượng 7 ngày qua</h3>
          <Link to="/reports">Xem báo cáo chi tiết</Link>
        </div>
        {week.data && !week.data.daily.some((x) => x.kcal > 0) && <Empty>Chưa có nhật ký trong 7 ngày qua. Ghi bữa ăn đầu tiên để bắt đầu theo dõi.</Empty>}
        {week.data && week.data.daily.some((x) => x.kcal > 0) && (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={week.data.daily.map((x) => ({ ...x, day: x.date.slice(8, 10) + '/' + x.date.slice(5, 7) }))}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip formatter={(v) => `${fmtNum(v)} kcal`} />
              <ReferenceLine y={t.calories} stroke="#a8322d" strokeDasharray="4 3" label={{ value: 'Hạn mức', position: 'insideTopRight', fill: '#a8322d', fontSize: 12 }} />
              <Bar isAnimationActive={false} dataKey="kcal" name="Năng lượng" fill="#233f8c" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </>
  );
}
