import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fmtNum } from '../utils.js';
import Icon from './Icon.jsx';

// ===== Toast =====
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((text, type = 'info') => {
    const id = Math.random();
    setItems((x) => [...x, { id, text, type }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-zone">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ===== Tải dữ liệu =====
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    return fn()
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => setState({ data: null, error, loading: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    run();
  }, [run]);
  return { ...state, reload: run, setData: (d) => setState((s) => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })) };
}

export function Loading({ text = 'Đang tải...' }) {
  return (
    <div className="empty">
      <span className="spinner" /> <div>{text}</div>
    </div>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div className="alert DANGER">
      <Icon name="alert" size={18} /> {error.message || String(error)}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

// ===== Thành phần hiển thị =====
export function Stat({ label, value, sub, color }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value" style={color ? { color } : undefined}>
        {value}
      </div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export function ProgressBar({ value, max, color, overIsBad = true }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  const over = overIsBad && pct > 100;
  return (
    <div className={`bar ${over ? 'over' : ''}`}>
      <span style={{ width: `${Math.min(100, pct)}%`, background: over ? undefined : color }} />
    </div>
  );
}

export function MacroRow({ label, value, max, unit = 'g', color, limit = false }) {
  return (
    <div className="macro-row">
      <span>{label}</span>
      <ProgressBar value={value} max={max} color={color} overIsBad={limit || label === 'Năng lượng'} />
      <span className="num" style={{ textAlign: 'right' }}>
        <b>{fmtNum(value)}</b> / {fmtNum(max)} {unit}
      </span>
    </div>
  );
}

/** Thanh giới hạn tối đa (đường, natri, béo bão hòa): nhãn + giá trị trên, thanh dưới. */
export function LimitBar({ label, value, max, unit = 'g' }) {
  const over = value > max;
  return (
    <div>
      <div className="row between" style={{ fontSize: '0.86rem' }}>
        <span className="muted">{label}</span>
        <span style={{ color: over ? 'var(--red)' : undefined }}>
          <b>{fmtNum(value)}</b> / {fmtNum(max)} {unit}
        </span>
      </div>
      <ProgressBar value={value} max={max} color={value / max > 0.85 ? 'var(--yellow)' : 'var(--green)'} />
    </div>
  );
}

export function Ring({ value, max, size = 168, stroke = 14, label = 'kcal' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const over = max > 0 && value > max;
  const left = Math.round(max - value);
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e9ede8" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={over ? 'var(--red)' : 'var(--primary)'}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .5s' }}
        />
      </svg>
      <div className="center">
        <div>
          <b style={{ color: over ? 'var(--red)' : undefined }}>{fmtNum(Math.abs(left))}</b>
          <small>{over ? `${label} vượt` : `${label} còn lại`}</small>
        </div>
      </div>
    </div>
  );
}

export function Modal({ title, onClose, children, width }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={width ? { width: `min(${width}px, 100%)` } : undefined}>
        <div className="modal-head">
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button className="btn ghost icon" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** Trang có nhiều tab, tab đang mở nằm trên URL (?tab=) để bấm Back và chia sẻ link đúng tab. */
export function TabbedPage({ title, tabs, keepMounted = false }) {
  const [params, setParams] = useSearchParams();
  const current = tabs.find((t) => t.value === params.get('tab')) ?? tabs[0];
  return (
    <>
      <div className="page-head">
        <h1>{title}</h1>
      </div>
      <Tabs tabs={tabs} value={current.value} onChange={(v) => setParams(v === tabs[0].value ? {} : { tab: v }, { replace: true })} />
      {keepMounted
        ? tabs.map((t) => (
            <div key={t.value} hidden={t.value !== current.value}>
              {t.render()}
            </div>
          ))
        : current.render()}
    </>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.value} className={`tab ${value === t.value ? 'on' : ''}`} onClick={() => onChange(t.value)} type="button">
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function AlertItem({ alert, onRead }) {
  const icon = { EXCESS: 'alert', DEFICIENCY: 'info', CONDITION: 'alert', FASTING: 'moon' }[alert.type] || 'info';
  return (
    <div className={`alert ${alert.severity}`} style={{ opacity: alert.isRead ? 0.65 : 1 }}>
      <Icon name={icon} size={18} />
      <div className="grow">
        <div>{alert.message}</div>
        <small>{alert.alertDate.split('-').reverse().join('/')}</small>
      </div>
      {!alert.isRead && onRead && (
        <button className="btn ghost sm" onClick={() => onRead(alert.id)}>
          Đã xem
        </button>
      )}
    </div>
  );
}

export function NutrientTable({ nutrients, meta }) {
  if (!nutrients || !meta) return null;
  return (
    <table>
      <tbody>
        {Object.entries(meta).map(([k, m]) => (
          <tr key={k}>
            <td>{m.label}</td>
            <td className="num">
              {fmtNum(nutrients[k], 1)} {m.unit}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
