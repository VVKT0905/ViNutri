import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, qs } from '../../api.js';
import { Empty, ErrorBox, Field, Loading, Stat, useAsync, useToast } from '../../components/ui.jsx';
import { addDays, fmtDate, fmtNum, MEALS, todayISO } from '../../utils.js';

export function ReportBody({ r }) {
  const t = r.target;
  const daily = r.daily.map((d) => ({ ...d, day: fmtDate(d.date).slice(0, 5) }));
  const hasData = daily.some((d) => d.kcal > 0);
  const macro = [
    { name: 'Đạm', value: r.macroBalance.actual.protein, color: '#2f6fd6' },
    { name: 'Tinh bột', value: r.macroBalance.actual.carbs, color: '#d9a02b' },
    { name: 'Béo', value: r.macroBalance.actual.fat, color: '#d9822b' },
  ];
  return (
    <>
      <div className="grid g4 mb">
        <Stat label="Năng lượng TB/ngày" value={`${fmtNum(r.averages.kcal)}`} sub={t ? `hạn mức ${fmtNum(t.calories)} kcal` : 'kcal'} />
        <Stat label="Ngày đạt hạn mức (±10%)" value={r.adherence ? `${r.adherence.withinKcal}/${r.period.loggedDays}` : '–'} sub="ngày có nhật ký" />
        <Stat label="Ngày vượt natri" value={r.excessDays?.sodium ?? '–'} sub={`vượt đường: ${r.excessDays?.sugar ?? '–'} ngày`} color={r.excessDays?.sodium ? 'var(--orange)' : undefined} />
        <Stat label="Cân nặng" value={r.weight ? `${r.weight.change > 0 ? '+' : ''}${fmtNum(r.weight.change, 1)} kg` : '–'} sub={r.weight ? `${r.weight.first} → ${r.weight.last} kg` : 'chưa có số đo'} />
      </div>
      {r.deficiencies.length > 0 && (
        <div className="alert DANGER">
          🩺 <div><b>Cảnh báo thiếu hụt kéo dài:</b> {r.deficiencies.map((d) => `${d.label} (${d.pct}% nhu cầu)`).join(', ')}. Nên bổ sung thực phẩm giàu các chất này hoặc hỏi ý kiến chuyên gia.</div>
        </div>
      )}
      <div className="grid g3">
        <div className="card span2">
          <h3>Xu hướng năng lượng & macro theo ngày</h3>
          {!hasData ? (
            <Empty>Chưa có nhật ký trong khoảng ngày này. Hãy ghi bữa ăn để xem xu hướng.</Empty>
          ) : (
          <>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={daily}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Legend />
              {t && <ReferenceLine y={t.calories} stroke="#c0392b" strokeDasharray="4 3" />}
              <Bar isAnimationActive={false} dataKey="kcal" name="kcal" fill="#1f7a4d" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={daily}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line isAnimationActive={false} dataKey="protein" name="Đạm (g)" stroke="#2f6fd6" strokeWidth={2} />
              <Line isAnimationActive={false} dataKey="carbs" name="Tinh bột (g)" stroke="#d9a02b" strokeWidth={2} />
              <Line isAnimationActive={false} dataKey="fat" name="Béo (g)" stroke="#d9822b" strokeWidth={2} />
              <Line isAnimationActive={false} dataKey="fiber" name="Xơ (g)" stroke="#19663f" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
          </>
          )}
        </div>
        <div className="card">
          <h3>Cân bằng macro (% năng lượng)</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie isAnimationActive={false} data={macro} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} label={(e) => `${e.value}%`}>
                {macro.map((m) => <Cell key={m.name} fill={m.color} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          {r.macroBalance.target && (
            <small>Mục tiêu: đạm {r.macroBalance.target.protein}% · tinh bột {r.macroBalance.target.carbs}% · béo {r.macroBalance.target.fat}%</small>
          )}
          <h3 className="mt">Phân bổ theo bữa</h3>
          {MEALS.map((m) => (
            <div className="row between" key={m.code}>
              <span>{m.icon} {m.label}</span>
              <b>{r.mealDistribution[m.code]}%</b>
            </div>
          ))}
        </div>
      </div>
      <div className="grid g2 mt">
        <div className="card">
          <h3>Cân bằng vi chất (TB/ngày so với nhu cầu)</h3>
          {r.microBalance.map((m) => (
            <div className="macro-row" key={m.key}>
              <span>{m.label}</span>
              <div className="bar">
                <span style={{ width: `${Math.min(100, m.pct)}%`, background: m.pct < 70 ? 'var(--red)' : m.pct < 100 ? 'var(--yellow)' : 'var(--green)' }} />
              </div>
              <span style={{ textAlign: 'right' }}>
                <b>{m.pct}%</b> <small>({fmtNum(m.avg, 1)}/{m.rda} {m.unit})</small>
              </span>
            </div>
          ))}
          {!r.enoughData && <small className="muted">Cần ít nhất 5 ngày ghi nhật ký để đánh giá thiếu hụt.</small>}
        </div>
        <div className="card">
          <h3>Thực phẩm đóng góp nhiều năng lượng nhất</h3>
          <table>
            <thead><tr><th>Thực phẩm</th><th className="num">Lần</th><th className="num">kcal</th></tr></thead>
            <tbody>
              {r.topFoods.map((f) => (
                <tr key={f.name}><td>{f.name}</td><td className="num">{f.times}</td><td className="num">{fmtNum(f.kcal)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export default function Reports() {
  const toast = useToast();
  const [range, setRange] = useState({ from: addDays(todayISO(), -6), to: todayISO() });
  const r = useAsync(() => api.get(`/reports${qs(range)}`), [range.from, range.to]);
  const preset = (days) => setRange({ from: addDays(todayISO(), -(days - 1)), to: todayISO() });
  const download = async (ext) => {
    try {
      await api.download(`/reports/export.${ext}${qs(range)}`, `ViNutri.${ext}`);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>📊 Báo cáo & phân tích dinh dưỡng</h1>
          <p>Xu hướng tiêu thụ, cân bằng vi chất; xuất PDF/Excel để gửi bác sĩ hoặc huấn luyện viên.</p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={() => download('pdf')}>⬇ PDF</button>
          <button className="btn ghost" onClick={() => download('xlsx')}>⬇ Excel</button>
        </div>
      </div>
      <div className="card mb row">
        <button className="chip" onClick={() => preset(7)}>7 ngày</button>
        <button className="chip" onClick={() => preset(14)}>14 ngày</button>
        <button className="chip" onClick={() => preset(30)}>30 ngày</button>
        <Field label="Từ"><input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
        <Field label="Đến"><input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
      </div>
      <ErrorBox error={r.error} />
      {r.loading ? <Loading /> : r.data && <ReportBody r={r.data} />}
    </>
  );
}
