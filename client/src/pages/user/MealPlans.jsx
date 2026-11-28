import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import PlanView from '../../components/PlanView.jsx';
import { Empty, ErrorBox, Field, Loading, Modal, Tabs, useAsync, useToast } from '../../components/ui.jsx';
import { fmtDate, fmtNum, fmtVnd, todayISO } from '../../utils.js';

function GenerateForm({ onDone, aiAvailable }) {
  const toast = useToast();
  const [f, setF] = useState({ startDate: todayISO(), days: 7, dailyBudgetVnd: '', withAdvice: true });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const plan = await api.post('/meal-plans/generate', { ...f, days: Number(f.days), dailyBudgetVnd: f.dailyBudgetVnd ? Number(f.dailyBudgetVnd) : undefined });
      toast('Đã tạo thực đơn mới');
      onDone(plan);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <div className="grid g3">
        <Field label="Bắt đầu từ"><input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
        <Field label="Số ngày">
          <select value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })}>
            {[1, 3, 5, 7, 14].map((d) => <option key={d} value={d}>{d} ngày</option>)}
          </select>
        </Field>
        <Field label="Ngân sách/ngày (đ)" hint="Bỏ trống = theo hồ sơ"><input type="number" step="1000" value={f.dailyBudgetVnd} onChange={(e) => setF({ ...f, dailyBudgetVnd: e.target.value })} /></Field>
      </div>
      <label className="check">
        <input type="checkbox" checked={f.withAdvice} onChange={(e) => setF({ ...f, withAdvice: e.target.checked })} /> Kèm lời khuyên {aiAvailable ? 'từ AI Gemini' : '(theo luật – chưa cấu hình AI)'}
      </label>
      <details className="more-detail">
        <summary>Thuật toán chọn món thế nào?</summary>
        <p className="muted">
          Lọc món theo chế độ ăn, bệnh lý và món kiêng, chia năng lượng theo bữa rồi chọn tổ hợp món có điểm phạt thấp nhất (lệch kcal và macro, vượt ngân sách, lặp món). Bữa sau tự bù phần thiếu hoặc thừa của bữa trước.
        </p>
      </details>
      <button className="btn" disabled={busy}>{busy ? 'Đang lập thực đơn...' : 'Lập thực đơn'}</button>
    </form>
  );
}

function Grocery({ planId }) {
  const g = useAsync(() => api.get(`/meal-plans/${planId}/grocery`), [planId]);
  if (g.loading) return <Loading />;
  if (g.error) return <ErrorBox error={g.error} />;
  const toggle = async (item) => {
    await api.put(`/meal-plans/${planId}/grocery/${item.foodId}`, { checked: !item.checked });
    g.setData({ ...g.data, items: g.data.items.map((i) => (i.foodId === item.foodId ? { ...i, checked: !i.checked } : i)) });
  };
  const groups = g.data.items.reduce((acc, i) => ((acc[i.category] ||= []).push(i), acc), {});
  return (
    <>
      <div className="row between mb">
        <span>
          {g.data.items.length} nguyên liệu · {fmtDate(g.data.from)} – {fmtDate(g.data.to)}
        </span>
        <b>Ước tính: {fmtVnd(g.data.totalPriceVnd)}</b>
      </div>
      <div className="grid g3">
        {Object.entries(groups).map(([cat, items]) => (
          <div key={cat} className="card">
            <h3>{cat}</h3>
            {items.map((i) => (
              <label key={i.foodId} className="list-item check" style={{ textDecoration: i.checked ? 'line-through' : 'none', opacity: i.checked ? 0.55 : 1 }}>
                <input type="checkbox" checked={i.checked} onChange={() => toggle(i)} />
                <span className="grow">{i.name}</span>
                <b>{i.grams >= 1000 ? `${fmtNum(i.grams / 1000, 2)} ${i.unit === 'ml' ? 'l' : 'kg'}` : `${fmtNum(i.grams)} ${i.unit}`}</b>
              </label>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

export default function MealPlans() {
  const toast = useToast();
  const { meta, acting, household } = useAuth();
  const canStartFamily = !acting && household != null && household.members.length < 2;
  const list = useAsync(() => api.get('/meal-plans'), []);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState('menu');
  const [creating, setCreating] = useState(false);
  const [adviceBusy, setAdviceBusy] = useState(false);
  const plan = useAsync(() => (selected ? api.get(`/meal-plans/${selected}`) : Promise.resolve(null)), [selected]);

  useEffect(() => {
    if (!selected && list.data?.length) setSelected(list.data[0].id);
  }, [list.data, selected]);

  const applyDay = async (date) => {
    try {
      const r = await api.post(`/meal-plans/${selected}/apply`, { date });
      toast(`Đã ghi ${r.length} món của ngày ${fmtDate(date)} vào nhật ký`);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const refreshAdvice = async () => {
    setAdviceBusy(true);
    try {
      const r = await api.post(`/meal-plans/${selected}/advice`);
      plan.setData({ ...plan.data, aiAdvice: r.text });
      if (r.warning) toast(r.warning, 'error');
    } finally {
      setAdviceBusy(false);
    }
  };
  const remove = async () => {
    await api.del(`/meal-plans/${selected}`);
    setSelected(null);
    list.reload();
  };

  return (
    <>
      <div className="page-head">
        <h1>Thực đơn</h1>
        <button className="btn" onClick={() => setCreating(true)}>Lập thực đơn mới</button>
      </div>
      {canStartFamily && (
        <div className="notice row between mb">
          <span>Nấu cho cả nhà? Thêm người cùng ăn để lập một mâm chung, mỗi người một khẩu phần.</span>
          <Link className="btn soft sm" to="/family?tab=members">Thêm người cùng ăn</Link>
        </div>
      )}
      <ErrorBox error={list.error} />
      {list.data?.length === 0 && (
        <div className="card">
          <Empty>Chưa có thực đơn nào. Bấm “Lập thực đơn mới” để bắt đầu.</Empty>
        </div>
      )}
      {list.data?.length > 0 && (
        <div className="chips mb">
          {list.data.map((p) => (
            <button key={p.id} className={`chip ${selected === p.id ? 'on' : ''}`} onClick={() => setSelected(p.id)}>
              {p.source === 'EXPERT' ? 'Chuyên gia kê: ' : ''}
              {p.title}
            </button>
          ))}
        </div>
      )}
      {plan.loading && selected && <Loading />}
      {plan.data && (
        <>
          <div className="card mb">
            <div className="card-head">
              <div>
                <h2>{plan.data.title}</h2>
                <small>
                  {fmtDate(plan.data.startDate)} – {fmtDate(plan.data.endDate)} · trung bình {fmtNum(plan.data.avgKcal)} kcal/ngày (hạn mức {fmtNum(plan.data.targetKcal)}) ·{' '}
                  {plan.data.source === 'EXPERT' ? <span className="badge purple">Chuyên gia kê đơn</span> : <span className="badge green">Tự động</span>}
                </small>
              </div>
              <button className="btn danger sm" onClick={remove}>Xóa</button>
            </div>
            {plan.data.note && <div className="alert INFO"><div><b>Lời dặn của chuyên gia:</b> {plan.data.note}</div></div>}
            {(plan.data.aiAdvice || plan.data.source === 'AUTO') && (
              <div className="advice">
                <div className="row between" style={{ marginBottom: 6 }}>
                  <b>Nhận xét thực đơn</b>
                  <button className="btn ghost sm" disabled={adviceBusy} onClick={refreshAdvice}>{adviceBusy ? 'Đang viết...' : meta?.aiAvailable ? 'Viết lại bằng AI' : 'Cập nhật'}</button>
                </div>
                {adviceBusy ? <span className="muted">AI đang đọc thực đơn và viết nhận xét (thường mất 10–15 giây)…</span> : plan.data.aiAdvice || 'Chưa có nhận xét.'}
              </div>
            )}
          </div>
          <Tabs value={tab} onChange={setTab} tabs={[{ value: 'menu', label: 'Thực đơn theo ngày' }, { value: 'grocery', label: 'Danh sách đi chợ' }]} />
          {tab === 'menu' ? <PlanView days={plan.data.days} targetKcal={plan.data.targetKcal} onApplyDay={applyDay} /> : <Grocery planId={plan.data.id} />}
        </>
      )}
      {creating && (
        <Modal title="Lập thực đơn tự động" onClose={() => setCreating(false)}>
          <GenerateForm
            aiAvailable={meta?.aiAvailable}
            onDone={(p) => {
              setCreating(false);
              list.reload();
              setSelected(p.id);
              setTab('menu');
            }}
          />
        </Modal>
      )}
    </>
  );
}
