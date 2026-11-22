import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, qs } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { FoodSearch } from '../../components/FoodPicker.jsx';
import PlanView from '../../components/PlanView.jsx';
import { AlertItem, ErrorBox, Field, Loading, MacroRow, Modal, Stat, Tabs, useAsync, useToast } from '../../components/ui.jsx';
import { addDays, fmtDate, fmtNum, MEALS, todayISO } from '../../utils.js';
import { ReportBody } from '../user/Reports.jsx';
import { ProgressCharts } from '../user/Progress.jsx';

/** Chuyên gia kê thực đơn trị liệu: sinh bản nháp bằng thuật toán rồi chỉnh sửa. */
function Prescribe({ clientId, onSaved }) {
  const toast = useToast();
  const [cfg, setCfg] = useState({ startDate: todayISO(), days: 7 });
  const [draft, setDraft] = useState(null);
  const [title, setTitle] = useState('Thực đơn trị liệu');
  const [note, setNote] = useState('');
  const [adding, setAdding] = useState(null); // {date, mealType}
  const [grams, setGrams] = useState(150);

  const generate = async () => {
    try {
      const d = await api.post(`/expert/clients/${clientId}/meal-plans/draft`, { ...cfg, days: Number(cfg.days) });
      setDraft({ ...d, items: d.items.map((i, k) => ({ ...i, key: k })) });
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const days = draft
    ? Array.from({ length: Number(cfg.days) }, (_, i) => addDays(draft.startDate, i)).map((date) => ({ date, items: draft.items.filter((x) => x.planDate === date) }))
    : [];
  const save = async () => {
    try {
      await api.post(`/expert/clients/${clientId}/meal-plans`, {
        title,
        note,
        startDate: draft.startDate,
        endDate: draft.endDate,
        items: draft.items.map((i) => ({ planDate: i.planDate, mealType: i.mealType, foodId: i.food.id, grams: i.grams })),
      });
      toast('Đã gửi thực đơn trị liệu cho khách hàng');
      setDraft(null);
      onSaved();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <div className="stack">
      <div className="card row" style={{ alignItems: 'end' }}>
        <Field label="Bắt đầu"><input type="date" value={cfg.startDate} onChange={(e) => setCfg({ ...cfg, startDate: e.target.value })} /></Field>
        <Field label="Số ngày"><select value={cfg.days} onChange={(e) => setCfg({ ...cfg, days: e.target.value })}>{[3, 5, 7, 14].map((d) => <option key={d}>{d}</option>)}</select></Field>
        <button className="btn" onClick={generate}>Tạo bản nháp theo hồ sơ khách hàng</button>
        <small className="grow">Bản nháp được lập theo bệnh lý, chế độ ăn và hạn mức của khách hàng. Bạn có thể bỏ món hoặc thêm món trước khi gửi.</small>
      </div>
      {draft && (
        <>
          <div className="card stack">
            <div className="grid g2">
              <Field label="Tên thực đơn"><input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
              <Field label="Lời dặn cho khách hàng"><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: ăn rau trước, hạn chế nước dùng, tái khám sau 2 tuần" /></Field>
            </div>
            <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={save}>Gửi thực đơn cho khách hàng</button>
          </div>
          <PlanView
            days={days}
            targetKcal={draft.targetKcal}
            onRemoveItem={(it) => setDraft({ ...draft, items: draft.items.filter((x) => x.key !== it.key) })}
            renderDayExtra={(d) => (
              <div className="chips mt">
                {MEALS.map((m) => (
                  <button key={m.code} className="chip" onClick={() => setAdding({ date: d.date, mealType: m.code })}>+ {m.label}</button>
                ))}
              </div>
            )}
          />
        </>
      )}
      {adding && (
        <Modal title={`Thêm món – ${fmtDate(adding.date)} · ${MEALS.find((m) => m.code === adding.mealType).label}`} onClose={() => setAdding(null)}>
          <Field label="Khối lượng (g)"><input type="number" value={grams} onChange={(e) => setGrams(Number(e.target.value))} /></Field>
          <div className="mt">
            <FoodSearch
              onSelect={(food) => {
                const n = Object.fromEntries(Object.entries(food.nutrients).map(([k, v]) => [k, (v * grams) / 100]));
                setDraft({ ...draft, items: [...draft.items, { key: Date.now(), planDate: adding.date, mealType: adding.mealType, food, grams, nutrients: n, portion: `${grams} g` }] });
                setAdding(null);
              }}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function ClientDetail() {
  const { id } = useParams();
  const { meta } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [date, setDate] = useState(todayISO());
  const o = useAsync(() => api.get(`/expert/clients/${id}${qs({ date })}`), [id, date]);
  if (o.loading && !o.data) return <Loading />;
  if (o.error) return <ErrorBox error={o.error} />;
  const { user, profile, day, report, progress, alerts, plans } = o.data;
  const m = profile.body.metrics;
  const t = day.target;
  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/expert">← Danh sách khách hàng</Link>
          <h1>{user.fullName}</h1>
          <p>
            {profile.body.gender === 'MALE' ? 'Nam' : 'Nữ'}, {m.age} tuổi · {profile.body.heightCm} cm · {profile.body.weightKg} kg · {meta?.goalTypes[profile.goal.goalType]} · {meta?.dietTypes[profile.goal.dietType]}{' '}
            {profile.goal.conditions.map((c) => <span key={c} className="badge red" style={{ marginLeft: 4 }}>{meta?.conditions[c]}</span>)}
          </p>
        </div>
        <button className="btn ghost" onClick={() => api.download(`/expert/clients/${id}/report.pdf`, 'BaoCao.pdf').catch((e) => toast(e.message, 'error'))}>Báo cáo PDF</button>
      </div>
      <div className="grid g4 mb">
        <Stat label="BMI" value={fmtNum(m.bmi, 1)} sub={m.bmiCategory?.label} />
        <Stat label="TDEE" value={fmtNum(m.tdee)} sub={`BMR ${fmtNum(m.bmr)} kcal`} />
        <Stat label="Hạn mức" value={fmtNum(t?.calories)} sub={`Đ ${t?.proteinG} · TB ${t?.carbsG} · B ${t?.fatG} g`} />
        <Stat label="Ghi nhật ký 7 ngày" value={`${report.period.loggedDays}/7`} />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'overview', label: 'Nhật ký & cảnh báo' },
          { value: 'report', label: 'Báo cáo 7 ngày' },
          { value: 'progress', label: 'Tiến trình' },
          { value: 'prescribe', label: 'Kê thực đơn' },
        ]}
      />
      {tab === 'overview' && (
        <div className="grid g3">
          <div className="card span2">
            <div className="card-head">
              <h3>Nhật ký ngày</h3>
              <div className="row">
                <button className="btn ghost sm" onClick={() => setDate(addDays(date, -1))}>←</button>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                <button className="btn ghost sm" onClick={() => setDate(addDays(date, 1))}>→</button>
              </div>
            </div>
            {MEALS.map((meal) => (
              <div key={meal.code} className="plan-meal">
                <b>{meal.label}</b> <small>· {fmtNum(day.meals[meal.code].totals.kcal)} kcal</small>
                {day.meals[meal.code].entries.map((e) => (
                  <div className="row between" key={e.id}><span>{e.food.name} <small>· {fmtNum(e.grams)} {e.food.unit}</small></span><small>{fmtNum(e.nutrients.kcal)} kcal · Na {fmtNum(e.nutrients.sodium)} mg</small></div>
                ))}
              </div>
            ))}
            {t && (
              <div className="mt">
                <MacroRow label="Năng lượng" value={day.totals.kcal} max={day.calorieBudget} unit="kcal" />
                <MacroRow label="Đường" value={day.totals.sugar} max={t.sugarMaxG} limit />
                <MacroRow label="Natri" value={day.totals.sodium} max={t.sodiumMaxMg} unit="mg" limit />
              </div>
            )}
          </div>
          <div className="card">
            <h3>Cảnh báo gần đây</h3>
            {alerts.length ? alerts.slice(0, 10).map((a) => <AlertItem key={a.id} alert={a} />) : <small>Không có cảnh báo.</small>}
            <h3 className="mt">Thực đơn</h3>
            {plans.map((p) => (
              <div key={p.id} className="row between"><span>{p.title} <small>{p.source === 'EXPERT' ? '(chuyên gia kê)' : '(tự động)'}</small></span><small>{fmtDate(p.startDate)}</small></div>
            ))}
          </div>
        </div>
      )}
      {tab === 'report' && <ReportBody r={report} />}
      {tab === 'progress' && <div className="card"><ProgressCharts items={progress.items} /></div>}
      {tab === 'prescribe' && <Prescribe clientId={id} onSaved={() => { o.reload(); setTab('overview'); }} />}
    </>
  );
}
