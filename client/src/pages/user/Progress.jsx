import { useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../../api.js';
import { ErrorBox, Field, Loading, Stat, Tabs, useAsync, useToast } from '../../components/ui.jsx';
import { fmtDate, fmtNum, todayISO } from '../../utils.js';

export function ProgressCharts({ items }) {
  const data = items.map((m) => ({ ...m, day: fmtDate(m.measuredOn).slice(0, 5) }));
  return (
    <div className="grid g2">
      <div>
        <h3>Cân nặng & % mỡ</h3>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="day" />
            <YAxis yAxisId="w" domain={['dataMin - 1', 'dataMax + 1']} />
            <YAxis yAxisId="f" orientation="right" domain={['dataMin - 2', 'dataMax + 2']} />
            <Tooltip />
            <Legend />
            <Line isAnimationActive={false} yAxisId="w" dataKey="weightKg" name="Cân nặng (kg)" stroke="#233f8c" strokeWidth={2.5} connectNulls dot />
            <Line isAnimationActive={false} yAxisId="f" dataKey="bodyFatPct" name="% mỡ" stroke="#8c5a2e" strokeWidth={2} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div>
        <h3>Số đo vòng cơ thể (cm)</h3>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="day" />
            <YAxis domain={['dataMin - 3', 'dataMax + 3']} />
            <Tooltip />
            <Legend />
            <Line isAnimationActive={false} dataKey="waistCm" name="Eo" stroke="#233f8c" connectNulls strokeWidth={2} />
            <Line isAnimationActive={false} dataKey="hipCm" name="Hông" stroke="#7a4fd6" connectNulls strokeWidth={2} />
            <Line isAnimationActive={false} dataKey="chestCm" name="Ngực" stroke="#d64545" connectNulls />
            <Line isAnimationActive={false} dataKey="armCm" name="Bắp tay" stroke="#c98e16" connectNulls />
            <Line isAnimationActive={false} dataKey="thighCm" name="Đùi" stroke="#3e7b3e" connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function Progress() {
  const toast = useToast();
  const [range, setRange] = useState('quarter');
  const p = useAsync(() => api.get(`/progress?range=${range}`), [range]);
  const [f, setF] = useState({ measuredOn: todayISO(), weightKg: '', bodyFatPct: '', waistCm: '', hipCm: '', chestCm: '', armCm: '', thighCm: '' });
  const save = async (e) => {
    e.preventDefault();
    try {
      await api.post('/measurements', Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === '' ? null : v])));
      toast('Đã lưu số đo');
      setF({ ...f, weightKg: '', bodyFatPct: '', waistCm: '', hipCm: '', chestCm: '', armCm: '', thighCm: '' });
      p.reload();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const remove = async (id) => {
    await api.del(`/measurements/${id}`);
    p.reload();
  };
  const last = p.data?.items.filter((i) => i.weightKg != null).at(-1);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tiến trình cơ thể</h1>
          <p>Biến động cân nặng, số đo vòng và % mỡ theo thời gian.</p>
        </div>
      </div>
      <Tabs value={range} onChange={setRange} tabs={[{ value: 'week', label: 'Tuần' }, { value: 'month', label: 'Tháng' }, { value: 'quarter', label: '3 tháng' }, { value: 'year', label: 'Năm' }]} />
      <ErrorBox error={p.error} />
      {!p.data ? <Loading /> : (
        <>
          <div className="grid g4 mb">
            <Stat label="Cân nặng hiện tại" value={last ? `${fmtNum(last.weightKg, 1)} kg` : '–'} sub={last && fmtDate(last.measuredOn)} />
            <Stat label="Thay đổi trong kỳ" value={p.data.change ? `${p.data.change.weightKg > 0 ? '+' : ''}${fmtNum(p.data.change.weightKg, 1)} kg` : '–'} color={p.data.change?.weightKg < 0 ? 'var(--green)' : undefined} sub={p.data.change && `${fmtDate(p.data.change.from)} → ${fmtDate(p.data.change.to)}`} />
            <Stat label="% mỡ gần nhất" value={fmtNum(p.data.items.filter((i) => i.bodyFatPct).at(-1)?.bodyFatPct, 1)} sub="%" />
            <Stat label="Tỷ lệ eo/hông" value={fmtNum(p.data.items.filter((i) => i.waistToHipRatio).at(-1)?.waistToHipRatio, 2)} sub="nguy cơ khi > 0,85 (nữ) / 0,9 (nam)" />
          </div>
          <div className="card">
            <ProgressCharts items={p.data.items} />
          </div>
        </>
      )}
      <div className="grid g2 mt">
        <form className="card stack" onSubmit={save}>
          <h2>Thêm số đo</h2>
          <div className="grid g3">
            <Field label="Ngày đo"><input type="date" value={f.measuredOn} onChange={(e) => setF({ ...f, measuredOn: e.target.value })} /></Field>
            {[['weightKg', 'Cân nặng (kg)'], ['bodyFatPct', '% mỡ'], ['waistCm', 'Eo (cm)'], ['hipCm', 'Hông (cm)'], ['chestCm', 'Ngực (cm)'], ['armCm', 'Bắp tay (cm)'], ['thighCm', 'Đùi (cm)']].map(([k, l]) => (
              <Field key={k} label={l}><input type="number" step="0.1" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
            ))}
          </div>
          <button className="btn" style={{ alignSelf: 'flex-start' }}>Lưu số đo</button>
        </form>
        <div className="card">
          <h2>Lịch sử đo</h2>
          <div style={{ maxHeight: 330, overflowY: 'auto' }}>
            <table>
              <thead><tr><th>Ngày</th><th className="num">Kg</th><th className="num">% mỡ</th><th className="num">Eo</th><th className="num">Hông</th><th /></tr></thead>
              <tbody>
                {p.data?.items.slice().reverse().map((m) => (
                  <tr key={m.id}>
                    <td>{fmtDate(m.measuredOn)}</td>
                    <td className="num">{fmtNum(m.weightKg, 1)}</td>
                    <td className="num">{fmtNum(m.bodyFatPct, 1)}</td>
                    <td className="num">{fmtNum(m.waistCm, 1)}</td>
                    <td className="num">{fmtNum(m.hipCm, 1)}</td>
                    <td><button className="btn ghost icon sm" onClick={() => remove(m.id)}>Xóa</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
