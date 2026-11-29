import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import MamPlanView from '../../components/MamPlanView.jsx';
import MamLogDialog from '../../components/MamLogDialog.jsx';
import MemberForm from '../../components/MemberForm.jsx';
import { Empty, ErrorBox, Field, Loading, Modal, Tabs, useAsync, useToast } from '../../components/ui.jsx';
import { fmtDate, fmtNum, fmtVnd, MEALS, todayISO, VEGETARIAN_DAYS } from '../../utils.js';

const GOAL_SHORT = { LOSE_WEIGHT: 'Giảm cân', GAIN_MUSCLE: 'Tăng cơ', MAINTAIN: 'Duy trì', MANAGE_CONDITION: 'Quản lý bệnh' };

export default function Family() {
  const { household, refreshHousehold } = useAuth();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(['plan', 'grocery', 'members', 'settings'].includes(params.get('tab')) ? params.get('tab') : 'plan');
  const [logging, setLogging] = useState(false);
  const plans = useAsync(() => api.get('/household/plans'), []);
  const [planId, setPlanId] = useState(null);

  useEffect(() => {
    if (!planId && plans.data?.length) setPlanId(plans.data[0].id);
  }, [plans.data, planId]);

  if (!household) return <Loading />;
  const hasFamily = household.members.length > 1;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Mâm cơm gia đình</h1>
          <p>
            {household.household?.name ?? 'Gia đình của bạn'}, {household.members.length} người, ăn chung{' '}
            {(household.household?.sharedMeals ?? ['DINNER']).map((m) => MEALS.find((x) => x.code === m)?.label.toLowerCase()).join(', ')}
          </p>
        </div>
        {hasFamily && (
          <button className="btn" onClick={() => setLogging(true)}>
            Ghi cả mâm hôm nay
          </button>
        )}
      </div>

      {!hasFamily && (
        <div className="card mb">
          <h3>Một mâm cơm, mỗi người một khẩu phần</h3>
          <p className="muted" style={{ maxWidth: 720 }}>
            Thêm những người cùng ăn với bạn: ông bà, bố mẹ, con nhỏ… Mỗi người có hạn mức riêng theo tuổi, bệnh lý và lịch ăn chay. ViNutri lập một mâm chung cả nhà ăn được, rồi chia khẩu phần cho từng người. Thành viên không cần tài khoản – bạn xem và ghi thay.
          </p>
        </div>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'plan', label: 'Thực đơn mâm' },
          { value: 'grocery', label: 'Đi chợ chung' },
          { value: 'members', label: `Thành viên (${household.members.length})` },
          { value: 'settings', label: 'Cài đặt bữa chung' },
        ]}
      />

      {tab === 'plan' && <PlanTab plans={plans} planId={planId} setPlanId={setPlanId} hasFamily={hasFamily} />}
      {tab === 'grocery' && (planId ? <GroceryTab planId={planId} /> : <Empty>Chưa có thực đơn gia đình.</Empty>)}
      {tab === 'members' && <MembersTab household={household} refresh={refreshHousehold} autoAdd={params.get('add') === '1'} />}
      {tab === 'settings' && <SettingsTab household={household} refresh={refreshHousehold} />}
      {logging && <MamLogDialog onClose={() => setLogging(false)} />}
    </>
  );
}

function PlanTab({ plans, planId, setPlanId, hasFamily }) {
  const toast = useToast();
  const [f, setF] = useState({ startDate: todayISO(), days: 7 });
  const [busy, setBusy] = useState(false);
  const [busyMeal, setBusyMeal] = useState(null);
  const [showGen, setShowGen] = useState(false);
  useEffect(() => {
    if (plans.data && plans.data.length === 0) setShowGen(true);
  }, [plans.data]);
  const plan = useAsync(() => (planId ? api.get(`/household/plans/${planId}`) : Promise.resolve(null)), [planId]);

  const generate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const p = await api.post('/household/plans/generate', { startDate: f.startDate, days: Number(f.days) });
      await plans.reload();
      setPlanId(p.id);
      setShowGen(false);
      toast('Đã lập thực đơn mâm cơm cho cả nhà');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const logMeal = async (date, mealType) => {
    setBusyMeal(`${date}:${mealType}`);
    try {
      const r = await api.post(`/household/plans/${planId}/log`, { date, mealType });
      toast(`Đã ghi mâm ${fmtDate(date)} vào nhật ký của ${r.perMember?.length ?? 0} người`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusyMeal(null);
    }
  };
  const remove = async () => {
    await api.del(`/household/plans/${planId}`);
    setPlanId(null);
    plans.reload();
  };

  return (
    <div className="stack">
      <div className="card row" style={{ alignItems: 'flex-end' }}>
        {plans.data?.length > 0 && (
          <Field label="Thực đơn đang xem">
            <select value={planId ?? ''} onChange={(e) => setPlanId(Number(e.target.value))}>
              {plans.data.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </Field>
        )}
        {planId && <button type="button" className="btn ghost sm" onClick={remove}>Xóa thực đơn này</button>}
        <span className="grow" />
        {!showGen && <button type="button" className="btn soft" disabled={!hasFamily} onClick={() => setShowGen(true)}>+ Lập thực đơn mới</button>}
        {showGen && (
          <form className="row" onSubmit={generate} style={{ alignItems: 'flex-end' }}>
            <Field label="Bắt đầu từ">
              <input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
            </Field>
            <Field label="Số ngày">
              <select value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })}>
                {[3, 7, 14].map((d) => <option key={d} value={d}>{d} ngày</option>)}
              </select>
            </Field>
            <button className="btn" disabled={busy || !hasFamily}>{busy ? 'Đang tính mâm cho cả nhà…' : 'Lập thực đơn'}</button>
            {plans.data?.length > 0 && <button type="button" className="btn ghost" onClick={() => setShowGen(false)}>Hủy</button>}
          </form>
        )}
      </div>
      {plan.loading && planId && <Loading text="Đang tải thực đơn…" />}
      <ErrorBox error={plan.error} />
      {!planId && <Empty>{hasFamily ? 'Chưa có thực đơn. Chọn ngày bắt đầu và bấm "Lập thực đơn".' : 'Thêm thành viên ở tab "Thành viên" để lập thực đơn chung.'}</Empty>}
      {plan.data && <MamPlanView key={plan.data.id} plan={plan.data} onLogMeal={logMeal} busyMeal={busyMeal} />}
    </div>
  );
}

function GroceryTab({ planId }) {
  const g = useAsync(() => api.get(`/household/plans/${planId}/grocery`), [planId]);
  const storeKey = `vinutri_family_grocery_${planId}`;
  const [checked, setChecked] = useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(storeKey) || '[]'));
    } catch {
      return new Set();
    }
  });
  const toggle = (id) => {
    const next = new Set(checked);
    next.has(id) ? next.delete(id) : next.add(id);
    setChecked(next);
    localStorage.setItem(storeKey, JSON.stringify([...next]));
  };
  if (g.loading) return <Loading />;
  if (g.error) return <ErrorBox error={g.error} />;
  const groups = g.data.items.reduce((acc, i) => ({ ...acc, [i.category]: [...(acc[i.category] || []), i] }), {});
  return (
    <div className="card">
      <div className="card-head">
        <h3>Đi chợ cho cả nhà · {fmtDate(g.data.from)} – {fmtDate(g.data.to)}</h3>
        <b>Khoảng {fmtVnd(g.data.totalPriceVnd)}</b>
      </div>
      <small className="muted">Món nấu đã được tách thành nguyên liệu và cộng dồn cho mọi thành viên.</small>
      <div className="grid g2 mt">
        {Object.entries(groups).map(([cat, items]) => (
          <div key={cat}>
            <div className="list-label">{cat}</div>
            {items.map((i) => (
              <label key={i.foodId} className="list-item check" style={{ opacity: checked.has(i.foodId) ? 0.5 : 1 }}>
                <input type="checkbox" checked={checked.has(i.foodId)} onChange={() => toggle(i.foodId)} />
                <span className="grow" style={{ textDecoration: checked.has(i.foodId) ? 'line-through' : 'none' }}>{i.name}</span>
                <span>{fmtNum(i.grams)} {i.unit}</span>
                <small style={{ width: 80, textAlign: 'right' }}>{fmtVnd(i.priceVnd)}</small>
              </label>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function MembersTab({ household, refresh, autoAdd = false }) {
  const toast = useToast();
  const [editing, setEditing] = useState(autoAdd ? 'new' : null); // null | 'new' | member
  const [deleting, setDeleting] = useState(null); // member chờ xác nhận xóa
  const [busy, setBusy] = useState(false);
  const submit = async (data) => {
    setBusy(true);
    try {
      if (editing === 'new') await api.post('/household/members', data);
      else await api.put(`/household/members/${editing.id}`, data);
      await refresh();
      toast(editing === 'new' ? `Đã thêm ${data.fullName} vào gia đình` : 'Đã lưu hồ sơ thành viên');
      setEditing(null);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (m) => {
    setBusy(true);
    try {
      await api.del(`/household/members/${m.id}`);
      await refresh();
      toast(`Đã xóa ${m.fullName} khỏi gia đình`);
      setDeleting(null);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card">
      <div className="card-head">
        <h3>Những người cùng ăn</h3>
        <button className="btn sm" onClick={() => setEditing('new')}>+ Thêm thành viên</button>
      </div>
      {household.members.map((m) => (
        <div key={m.id} className="member-card">
          <span className="avatar">{m.fullName.trim().split(/\s+/).slice(-1)[0][0]}</span>
          <div>
            <div>
              <b>{m.fullName}</b> <span className="tag">{m.isSelf ? 'Tôi' : m.relation}</span> {m.isChild && <span className="tag">trẻ em</span>}
            </div>
            <small className="muted">
              {m.age != null ? `${m.age} tuổi` : 'chưa có ngày sinh'} · {GOAL_SHORT[m.goalType]}
              {m.conditions.length > 0 && ` · ${m.conditions.map((c) => ({ DIABETES: 'tiểu đường', GOUT: 'gút', DYSLIPIDEMIA: 'mỡ máu' })[c]).join(', ')}`}
              {m.vegetarianDays !== 'NONE' && ` · chay ${VEGETARIAN_DAYS[m.vegetarianDays].toLowerCase()}`}
            </small>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <span style={{ fontWeight: 600 }}>{m.targetKcal ? `${fmtNum(m.targetKcal)} kcal/ngày` : '—'}</span>
            {!m.isSelf && (
              <>
                <button className="btn ghost sm" onClick={() => setEditing(m)}>Sửa</button>
                <button className="btn danger sm" onClick={() => setDeleting(m)}>Xóa</button>
              </>
            )}
          </div>
        </div>
      ))}
      <small className="muted">Hồ sơ của bạn sửa ở trang Hồ sơ (bấm vào avatar). Xóa thành viên sẽ xóa luôn nhật ký của người đó.</small>
      {deleting && (
        <Modal title="Xóa thành viên khỏi gia đình?" onClose={() => setDeleting(null)} width={480}>
          <div className="stack">
            <p style={{ margin: 0 }}>
              Xóa <b>{deleting.relation} {deleting.fullName}</b> sẽ xóa luôn hồ sơ, nhật ký ăn uống và cảnh báo của người này. Không khôi phục được.
            </p>
            <div className="row">
              <button className="btn danger" disabled={busy} onClick={() => remove(deleting)}>Xóa hẳn</button>
              <button className="btn ghost" onClick={() => setDeleting(null)}>Giữ lại</button>
            </div>
          </div>
        </Modal>
      )}
      {editing && (
        <Modal title={editing === 'new' ? 'Thêm thành viên gia đình' : `Sửa hồ sơ – ${editing.fullName}`} onClose={() => setEditing(null)} width={760}>
          <MemberForm member={editing === 'new' ? null : editing} onSubmit={submit} busy={busy} />
        </Modal>
      )}
    </div>
  );
}

function SettingsTab({ household, refresh }) {
  const toast = useToast();
  const h = household.household;
  const [f, setF] = useState({ name: h?.name ?? '', sharedMeals: h?.sharedMeals ?? ['DINNER'], dailyBudgetVnd: h?.dailyBudgetVnd ?? 300000 });
  const toggle = (m) => setF({ ...f, sharedMeals: f.sharedMeals.includes(m) ? f.sharedMeals.filter((x) => x !== m) : [...f.sharedMeals, m] });
  const save = async (e) => {
    e.preventDefault();
    try {
      await api.put('/household', { ...f, dailyBudgetVnd: Number(f.dailyBudgetVnd) });
      await refresh();
      toast('Đã lưu cài đặt gia đình');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  return (
    <form className="card stack" onSubmit={save} style={{ maxWidth: 640 }}>
      <Field label="Tên gia đình">
        <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="VD: Nhà chị Minh Anh" />
      </Field>
      <div>
        <div className="field"><span>Bữa nào cả nhà ăn chung mâm?</span></div>
        <div className="chips" style={{ marginTop: 6 }}>
          {MEALS.map((m) => (
            <button type="button" key={m.code} className={`chip ${f.sharedMeals.includes(m.code) ? 'on' : ''}`} onClick={() => toggle(m.code)}>{m.label}</button>
          ))}
        </div>
        <small className="muted">Bữa trưa/tối chung được lập thành mâm; bữa sáng và bữa phụ mỗi người ăn riêng.</small>
      </div>
      <Field label="Ngân sách đi chợ cả nhà mỗi ngày (đ)">
        <input type="number" step="1000" value={f.dailyBudgetVnd} onChange={(e) => setF({ ...f, dailyBudgetVnd: e.target.value })} />
      </Field>
      <button className="btn" style={{ alignSelf: 'flex-start' }}>Lưu cài đặt</button>
    </form>
  );
}
