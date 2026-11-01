import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api.js';
import { ErrorBox, Field, Loading, Stat, useAsync, useToast } from '../../components/ui.jsx';
import { fmtDate, fmtDateTime, fmtNum, todayISO } from '../../utils.js';

const PROVIDER_ICON = { APPLE_HEALTH: '', GOOGLE_HEALTH_CONNECT: '🟢', FITBIT: '⌚', GARMIN: '🧭' };

export default function Activity() {
  const toast = useToast();
  const types = useAsync(() => api.get('/exercise/types'), []);
  const workouts = useAsync(() => api.get('/workouts'), []);
  const conns = useAsync(() => api.get('/health/connections'), []);
  const metrics = useAsync(() => api.get('/health/metrics'), []);
  const [f, setF] = useState({ date: todayISO(), exerciseTypeId: '', durationMin: 30, caloriesBurned: '', note: '' });
  const [busy, setBusy] = useState('');

  const selected = types.data?.find((t) => String(t.id) === String(f.exerciseTypeId));
  const save = async (e) => {
    e.preventDefault();
    try {
      const w = await api.post('/workouts', { ...f, caloriesBurned: f.caloriesBurned || null });
      toast(`Đã ghi ${w.exerciseType.name}: ${w.caloriesBurned} kcal`);
      workouts.reload();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const health = async (action, provider) => {
    setBusy(provider + action);
    try {
      const r = await api.post(`/health/${action}`, { provider });
      if (action !== 'disconnect') toast(`Đã đồng bộ ${r.metrics} ngày dữ liệu, ${r.workouts} buổi tập${r.simulated ? ' (giả lập)' : ''}`);
      conns.reload();
      metrics.reload();
      workouts.reload();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const remove = async (id) => {
    await api.del(`/workouts/${id}`);
    workouts.reload();
  };

  const totalKcal = workouts.data?.reduce((s, w) => s + w.caloriesBurned, 0) ?? 0;
  const avgSteps = metrics.data?.length ? metrics.data.reduce((s, m) => s + m.steps, 0) / metrics.data.length : 0;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>🏃 Vận động & thiết bị sức khỏe</h1>
          <p>Calo đốt cháy = MET × 3,5 × cân nặng (kg) ÷ 200 × số phút.</p>
        </div>
      </div>
      <div className="grid g4 mb">
        <Stat label="Buổi tập (14 ngày)" value={workouts.data?.length ?? '–'} />
        <Stat label="Calo đốt (14 ngày)" value={fmtNum(totalKcal)} sub="kcal" />
        <Stat label="Bước chân TB/ngày" value={fmtNum(avgSteps)} sub="7 ngày gần nhất" />
        <Stat label="Thiết bị đã kết nối" value={conns.data?.filter((c) => c.status === 'CONNECTED').length ?? '–'} />
      </div>
      <div className="grid g2">
        <form className="card stack" onSubmit={save}>
          <h2>Ghi buổi tập</h2>
          <div className="grid g2">
            <Field label="Loại vận động">
              <select value={f.exerciseTypeId} onChange={(e) => setF({ ...f, exerciseTypeId: e.target.value })} required>
                <option value="">-- Chọn --</option>
                {types.data?.map((t) => <option key={t.id} value={t.id}>{t.name} (MET {t.met})</option>)}
              </select>
            </Field>
            <Field label="Ngày"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            <Field label="Thời gian (phút)"><input type="number" min="1" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: e.target.value })} /></Field>
            <Field label="Calo đốt (bỏ trống = tự tính)"><input type="number" value={f.caloriesBurned} onChange={(e) => setF({ ...f, caloriesBurned: e.target.value })} placeholder={selected ? 'tự tính theo MET' : ''} /></Field>
          </div>
          <Field label="Ghi chú"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          <button className="btn" style={{ alignSelf: 'flex-start' }}>Lưu buổi tập</button>
        </form>

        <div className="card">
          <h2>Đồng bộ dữ liệu sức khỏe</h2>
          <div className="notice mb">Kết nối Apple Health, Google Health Connect, Fitbit, Garmin qua lớp Adapter. Bản demo dùng <b>dữ liệu giả lập</b>, vì API thật cần ứng dụng di động hoặc tài khoản đối tác.</div>
          {conns.loading ? <Loading /> : conns.data?.map((c) => (
            <div className="list-item" key={c.provider}>
              <span style={{ fontSize: 22 }}>{PROVIDER_ICON[c.provider]}</span>
              <div className="grow">
                <b>{c.name}</b> {c.simulated && <span className="badge orange">giả lập</span>}
                <div><small>{c.status === 'CONNECTED' ? `Đã kết nối · đồng bộ lúc ${fmtDateTime(c.lastSyncAt)}` : 'Chưa kết nối'}</small></div>
              </div>
              {c.status === 'CONNECTED' ? (
                <>
                  <button className="btn soft sm" disabled={!!busy} onClick={() => health('sync', c.provider)}>⟳ Đồng bộ</button>
                  <button className="btn ghost sm" disabled={!!busy} onClick={() => health('disconnect', c.provider)}>Ngắt</button>
                </>
              ) : (
                <button className="btn sm" disabled={!!busy} onClick={() => health('connect', c.provider)}>Kết nối</button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="card mt">
        <h2>Bước chân & nhịp tim 7 ngày</h2>
        {metrics.data?.length ? (
          <ResponsiveContainer width="100%" height={240}>
            <ComposedChart data={metrics.data.map((m) => ({ ...m, day: fmtDate(m.metricDate).slice(0, 5) }))}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" />
              <YAxis yAxisId="l" />
              <YAxis yAxisId="r" orientation="right" domain={[40, 120]} />
              <Tooltip />
              <Legend />
              <Bar isAnimationActive={false} yAxisId="l" dataKey="steps" name="Bước chân" fill="#1f7a4d" radius={[6, 6, 0, 0]} />
              <Line isAnimationActive={false} yAxisId="r" dataKey="avgHeartRate" name="Nhịp tim TB" stroke="#d64545" strokeWidth={2} />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <small className="muted">Kết nối một thiết bị để xem dữ liệu.</small>
        )}
      </div>

      <div className="card mt">
        <h2>Lịch sử tập luyện</h2>
        <ErrorBox error={workouts.error} />
        <table>
          <thead><tr><th>Ngày</th><th>Hoạt động</th><th className="num">Phút</th><th className="num">kcal</th><th>Nguồn</th><th /></tr></thead>
          <tbody>
            {workouts.data?.map((w) => (
              <tr key={w.id}>
                <td>{fmtDate(w.logDate)}</td>
                <td>{w.exerciseType.name}{w.note && <div><small>{w.note}</small></div>}</td>
                <td className="num">{fmtNum(w.durationMin)}</td>
                <td className="num">{fmtNum(w.caloriesBurned)}</td>
                <td><span className="badge">{w.source === 'HEALTH_SYNC' ? 'Đồng bộ' : 'Nhập tay'}</span></td>
                <td><button className="btn ghost icon sm" onClick={() => remove(w.id)}>🗑</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
