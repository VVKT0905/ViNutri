import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Empty, ErrorBox, Loading, Stat, useAsync } from '../../components/ui.jsx';
import { fmtDate, fmtNum } from '../../utils.js';

export default function ExpertHome() {
  const { user, meta } = useAuth();
  const verified = user.expert?.verificationStatus === 'APPROVED';
  const clients = useAsync(() => (verified ? api.get('/expert/clients') : Promise.resolve([])), [verified]);
  const conns = useAsync(() => api.get('/connections'), []);
  const pending = conns.data?.filter((c) => c.status === 'PENDING') ?? [];

  if (!verified) {
    return (
      <div className="card">
        <h2>Hồ sơ chuyên gia đang chờ duyệt ⏳</h2>
        <p>Quản trị viên sẽ kiểm tra chứng chỉ hành nghề <b>{user.expert?.licenseNo}</b> trước khi bạn có thể nhận khách hàng. Trạng thái hiện tại: <b>{user.expert?.verificationStatus === 'REJECTED' ? 'Bị từ chối' : 'Đang chờ'}</b>.</p>
        <Link className="btn ghost" to="/expert/profile">Cập nhật hồ sơ</Link>
      </div>
    );
  }
  const list = clients.data || [];
  return (
    <>
      <div className="page-head">
        <div>
          <h1>👥 Khách hàng của tôi</h1>
          <p>Theo dõi nhật ký ăn uống và chỉ số của khách hàng/bệnh nhân từ xa.</p>
        </div>
      </div>
      <div className="grid g4 mb">
        <Stat label="Khách hàng đang theo dõi" value={list.length} />
        <Stat label="Yêu cầu chờ duyệt" value={pending.length} color={pending.length ? 'var(--orange)' : undefined} />
        <Stat label="Có cảnh báo 7 ngày" value={list.filter((c) => c.recentAlerts > 0).length} />
        <Stat label="Ghi nhật ký hôm nay" value={list.filter((c) => c.todayKcal > 0).length} sub={`/ ${list.length} khách hàng`} />
      </div>
      {pending.length > 0 && (
        <div className="card mb">
          <h3>📨 Yêu cầu kết nối mới</h3>
          {pending.map((c) => (
            <div className="list-item" key={c.id}>
              <div className="grow"><b>{c.other.fullName}</b><div><small>“{c.message}”</small></div></div>
              <Link className="btn soft sm" to={`/consult?c=${c.id}`}>Xem & phản hồi</Link>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <ErrorBox error={clients.error} />
        {clients.loading ? <Loading /> : list.length === 0 ? <Empty>Chưa có khách hàng nào kết nối.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Khách hàng</th><th>Mục tiêu / bệnh lý</th><th className="num">BMI</th><th className="num">Hôm nay</th><th>Ghi gần nhất</th><th className="num">Cảnh báo 7 ngày</th><th /></tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <td><b>{c.fullName}</b><div><small>{c.email}</small></div></td>
                    <td>{meta?.goalTypes[c.goalType]}<div>{c.conditions.map((x) => <span key={x} className="badge red" style={{ marginRight: 4 }}>{meta?.conditions[x]}</span>)}</div></td>
                    <td className="num">{fmtNum(c.bmi, 1)}<div><small>{c.bmiCategory}</small></div></td>
                    <td className="num">{fmtNum(c.todayKcal)} / {fmtNum(c.targetKcal)} kcal</td>
                    <td>{fmtDate(c.lastLogDate) || '–'}<div><small>{c.loggedDays30}/30 ngày</small></div></td>
                    <td className="num">{c.recentAlerts > 0 ? <span className="badge orange">{c.recentAlerts}</span> : '–'}</td>
                    <td><Link className="btn soft sm" to={`/expert/clients/${c.id}`}>Theo dõi →</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
