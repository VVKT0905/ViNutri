import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Icon from './Icon.jsx';
import { useAsync } from './ui.jsx';

/** Ba việc đầu tiên của tài khoản mới; tự đánh dấu khi làm xong, ẩn khi xong hết hoặc khi người dùng bấm Ẩn. */
async function loadProgress(hasFamily) {
  const [report, plans, familyPlans] = await Promise.all([
    api.get('/reports'),
    api.get('/meal-plans'),
    hasFamily ? api.get('/household/plans') : Promise.resolve([]),
  ]);
  return {
    logged: report.daily.some((d) => d.kcal > 0),
    planned: plans.length > 0 || familyPlans.length > 0,
  };
}

export default function GettingStarted() {
  const { user, household } = useAuth();
  const hideKey = `vinutri_start_hidden_${user.id}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(hideKey) === '1');
  const hasFamily = (household?.members.length ?? 0) > 1;
  const progress = useAsync(() => (hidden ? Promise.resolve(null) : loadProgress(hasFamily)), [hidden, hasFamily]);

  if (hidden || !progress.data) return null;
  const tasks = [
    { done: progress.data.logged, label: 'Ghi bữa ăn đầu tiên', hint: 'Tìm món Việt không cần gõ dấu, hoặc quét mã vạch', to: '/diary' },
    { done: hasFamily, label: 'Thêm người cùng ăn', hint: 'Ông bà, con nhỏ… không cần tài khoản', to: '/family?tab=members&add=1' },
    { done: progress.data.planned, label: 'Lập thực đơn tuần', hint: hasFamily ? 'Một mâm chung, mỗi người một khẩu phần' : 'Theo hạn mức, bệnh lý và ngân sách của bạn', to: hasFamily ? '/family' : '/meal-plans' },
  ];
  const left = tasks.filter((t) => !t.done).length;
  if (left === 0) return null;
  const hide = () => {
    localStorage.setItem(hideKey, '1');
    setHidden(true);
  };

  return (
    <div className="card getting-started mb">
      <div className="card-head">
        <h3>Bắt đầu với ViNutri</h3>
        <span className="row" style={{ gap: 8 }}>
          <small className="muted">Còn {left} việc</small>
          <button className="btn ghost sm" onClick={hide}>Ẩn</button>
        </span>
      </div>
      <ol className="start-list">
        {tasks.map((t) => (
          <li key={t.label} className={t.done ? 'done' : ''}>
            <span className="tick" aria-hidden="true">{t.done && <Icon name="check" size={16} />}</span>
            {t.done ? (
              <span className="grow">{t.label}</span>
            ) : (
              <Link to={t.to} className="grow">
                <b>{t.label}</b>
                <small className="muted">{t.hint}</small>
              </Link>
            )}
            {!t.done && <Icon name="chevron" size={18} />}
            {t.done && <span className="visually-hidden">(đã xong)</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
