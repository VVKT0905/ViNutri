import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import GettingStarted from '../../components/GettingStarted.jsx';
import TodayTray from '../../components/TodayTray.jsx';
import { AlertItem, ErrorBox, LimitBar, Loading, MacroRow, Ring, useAsync, useToast } from '../../components/ui.jsx';
import { fmtNum, mealLabel, todayISO } from '../../utils.js';
import Icon from '../../components/Icon.jsx';

const SEVERITY_RANK = { DANGER: 0, WARNING: 1, INFO: 2, SUCCESS: 3 };
/** Chưa xem trước, nặng trước, mới trước. */
const byImportance = (a, b) => Number(a.isRead) - Number(b.isRead) || (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9) || b.alertDate.localeCompare(a.alertDate);

export default function Dashboard() {
  const { user, acting, household } = useAuth();
  const person = acting ? acting.fullName : user.fullName;
  const firstName = person.trim().split(/\s+/).slice(-1)[0];
  const isFamilyCook = !acting && (household?.members.length ?? 0) > 1;
  const toast = useToast();
  const [params] = useSearchParams();
  const [showAllAlerts, setShowAllAlerts] = useState(!!params.get('alerts'));
  const alertsRef = useRef(null);
  const today = todayISO();
  const day = useAsync(() => api.get(`/diary?date=${today}`), [today]);
  const alerts = useAsync(() => api.get('/alerts?limit=8'), []);
  const sugg = useAsync(() => (isFamilyCook ? Promise.resolve(null) : api.get('/suggestions/next-meal')), [isFamilyCook]);

  useEffect(() => {
    if (params.get('alerts')) {
      setShowAllAlerts(true);
      alertsRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [params, alerts.data]);

  if (day.loading && !day.data) return <Loading />;
  if (day.error) return <ErrorBox error={day.error} />;
  const d = day.data;
  // Tài khoản mới chưa có chỉ số cơ thể: đi thẳng vào phần thiết lập 3 bước.
  if (!d.target && !acting) return <Navigate to="/welcome" replace />;
  if (!d.target) {
    return (
      <div className="card">
        <h2>{acting ? `Hồ sơ của ${acting.relation.toLowerCase()} ${person}` : `Chào ${person}!`}</h2>
        <p>Nhập chiều cao, cân nặng, ngày sinh và mục tiêu để ViNutri tính hạn mức dinh dưỡng mỗi ngày.</p>
        <Link className="btn" to="/profile">Thiết lập hồ sơ</Link>
      </div>
    );
  }
  const t = d.target;

  const addWater = async () => {
    await api.post('/water', { date: today, amountMl: 250 });
    toast('Đã ghi 1 ly nước (250 ml)');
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
  // Giới hạn chỉ đáng nhắc khi đã gần chạm ngưỡng.
  const limits = [
    { label: 'Đường', value: d.totals.sugar, max: t.sugarMaxG, unit: 'g' },
    { label: 'Natri', value: d.totals.sodium, max: t.sodiumMaxMg, unit: 'mg' },
    { label: 'Béo bão hòa', value: d.totals.satFat, max: t.satFatMaxG, unit: 'g' },
  ].filter((l) => l.max > 0 && l.value / l.max >= 0.8);
  const sortedAlerts = [...(alerts.data?.items ?? [])].sort(byImportance);
  const shownAlerts = showAllAlerts ? sortedAlerts : sortedAlerts.slice(0, 2);

  return (
    <>
      <div className="page-head">
        <h1>{acting ? `${acting.relation} ${firstName}` : `Xin chào, ${firstName}`}</h1>
        <Link className="btn" to="/diary">+ Ghi bữa ăn</Link>
      </div>
      {!acting && <GettingStarted />}

      <div className="grid g3">
        <div className="card span2">
          <div className="row" style={{ gap: 28, alignItems: 'center' }}>
            <Ring value={d.totals.kcal} max={d.calorieBudget} />
            <div className="grow" style={{ minWidth: 240 }}>
              <div className="row between mb">
                <span>Đã ăn <b>{fmtNum(d.totals.kcal)}</b> / {fmtNum(d.calorieBudget)} kcal</span>
                {d.burnedKcal > 0 && <small className="muted">gồm +{fmtNum(d.burnedKcal)} kcal vận động</small>}
              </div>
              <MacroRow label="Đạm" value={d.totals.protein} max={t.proteinG} color="var(--protein)" />
              <MacroRow label="Tinh bột" value={d.totals.carbs} max={t.carbsG} color="var(--carbs)" />
              <MacroRow label="Chất béo" value={d.totals.fat} max={t.fatG} color="var(--fat)" />
            </div>
          </div>
          {limits.length > 0 ? (
            <div className="grid g3 mt">
              {limits.map((l) => <LimitBar key={l.label} label={`${l.label} (tối đa)`} value={l.value} max={l.max} unit={l.unit} />)}
            </div>
          ) : (
            <p className="muted mt mb0">Đường, natri, béo bão hòa đều còn xa giới hạn.</p>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Nước uống</h3>
            <small>{fmtNum(d.waterMl)} / {fmtNum(t.waterMl)} ml</small>
          </div>
          <div className="water-cups" aria-label={`${glasses} trên ${goalGlasses} ly`}>
            {Array.from({ length: Math.max(goalGlasses, glasses) }).map((_, i) => (
              <Icon key={i} name="drop" size={26} className={i < glasses ? '' : 'off'} />
            ))}
          </div>
          <button className="btn soft" onClick={addWater}>+ 1 ly nước</button>
        </div>
      </div>

      <div className="grid g2 mt">
        {isFamilyCook ? (
          <TodayTray onChanged={() => { day.reload(); alerts.reload(); }} />
        ) : (
          <div className="card">
            <div className="card-head">
              <h3>Gợi ý cho {sugg.data?.meal ? mealLabel(sugg.data.meal).toLowerCase() : 'bữa tới'}</h3>
            </div>
            {sugg.loading ? (
              <Loading />
            ) : sugg.data?.items.length ? (
              sugg.data.items.slice(0, 3).map((it) => (
                <div className="list-item" key={it.food.id}>
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>{it.food.name}</div>
                    <small className="muted">{fmtNum(it.grams)} g · {fmtNum(it.nutrients.kcal)} kcal{it.reasons[0] ? ` · ${it.reasons[0]}` : ''}</small>
                  </div>
                  <button className="btn soft sm" onClick={() => addSuggestion(it)}>+ Thêm</button>
                </div>
              ))
            ) : (
              <p className="muted">{sugg.data?.reason || 'Hôm nay đã đủ, không cần thêm món.'}</p>
            )}
          </div>
        )}

        <div className="card" ref={alertsRef}>
          <div className="card-head">
            <h3>Cảnh báo</h3>
            {alerts.data?.unread > 0 && (
              <button className="btn ghost sm" onClick={async () => { await api.post('/alerts/read-all'); alerts.reload(); }}>
                Đã xem hết
              </button>
            )}
          </div>
          {sortedAlerts.length ? (
            <>
              {shownAlerts.map((a) => <AlertItem key={a.id} alert={a} onRead={readAlert} />)}
              {sortedAlerts.length > 2 && (
                <button className="btn ghost sm" onClick={() => setShowAllAlerts((v) => !v)}>
                  {showAllAlerts ? 'Thu gọn' : `Xem thêm ${sortedAlerts.length - 2} cảnh báo`}
                </button>
              )}
            </>
          ) : (
            <p className="muted">Không có cảnh báo nào.</p>
          )}
        </div>
      </div>
    </>
  );
}
