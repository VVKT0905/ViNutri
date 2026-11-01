import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, qs } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Empty, ErrorBox, Loading, Stat, Tabs, useAsync, useToast } from '../../components/ui.jsx';
import { fmtDateTime, ROLE_LABEL, STATUS_LABEL } from '../../utils.js';

function ExpertsTab() {
  const toast = useToast();
  const { meta } = useAuth();
  const [status, setStatus] = useState('PENDING');
  const list = useAsync(() => api.get(`/admin/experts?status=${status}`), [status]);
  const act = async (e, approve) => {
    await api.post(`/admin/experts/${e.id}/${approve ? 'approve' : 'reject'}`);
    toast(`${approve ? 'Đã duyệt' : 'Đã từ chối'} ${e.fullName}`);
    list.reload();
  };
  return (
    <div className="card">
      <div className="chips mb">
        {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((s) => (
          <button key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s === 'ALL' ? 'Tất cả' : STATUS_LABEL[s] || 'Bị từ chối'}</button>
        ))}
      </div>
      {list.loading ? <Loading /> : list.data.length === 0 ? <Empty>Không có hồ sơ.</Empty> : list.data.map((e) => (
        <div className="list-item" key={e.id}>
          <div className="grow">
            <b>{e.fullName}</b> <span className="badge purple">{meta?.expertTypes[e.expert.expertType]}</span>
            <div><small>{e.email} · Chứng chỉ <b>{e.expert.licenseNo}</b> · {e.expert.yearsExperience} năm · {e.expert.specialty}</small></div>
          </div>
          <span className={`badge ${e.expert.verificationStatus === 'APPROVED' ? 'green' : e.expert.verificationStatus === 'PENDING' ? 'orange' : 'red'}`}>{STATUS_LABEL[e.expert.verificationStatus] || 'Bị từ chối'}</span>
          {e.expert.verificationStatus !== 'APPROVED' && <button className="btn sm" onClick={() => act(e, true)}>Duyệt</button>}
          {e.expert.verificationStatus !== 'REJECTED' && <button className="btn danger sm" onClick={() => act(e, false)}>Từ chối</button>}
        </div>
      ))}
    </div>
  );
}

function UsersTab() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const list = useAsync(() => api.get(`/admin/users${qs({ q, role })}`), [q, role]);
  const toggle = async (u) => {
    try {
      await api.post(`/admin/users/${u.id}/${u.status === 'LOCKED' ? 'unlock' : 'lock'}`);
      toast(`${u.status === 'LOCKED' ? 'Đã mở khóa' : 'Đã khóa'} ${u.fullName}`);
      list.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  return (
    <div className="card">
      <div className="row mb">
        <input className="grow" placeholder="Tìm theo tên hoặc email" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Mọi vai trò</option><option value="USER">Người dùng</option><option value="EXPERT">Chuyên gia</option><option value="ADMIN">Quản trị</option>
        </select>
      </div>
      <ErrorBox error={list.error} />
      <table>
        <thead><tr><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>Ngày tạo</th><th>Trạng thái</th><th /></tr></thead>
        <tbody>
          {list.data?.map((u) => (
            <tr key={u.id}>
              <td><b>{u.fullName}</b></td>
              <td>{u.email}</td>
              <td>{ROLE_LABEL[u.role]}</td>
              <td><small>{fmtDateTime(u.createdAt)}</small></td>
              <td><span className={`badge ${u.status === 'ACTIVE' ? 'green' : 'red'}`}>{STATUS_LABEL[u.status]}</span></td>
              <td>{u.role !== 'ADMIN' && <button className={`btn sm ${u.status === 'LOCKED' ? 'soft' : 'danger'}`} onClick={() => toggle(u)}>{u.status === 'LOCKED' ? 'Mở khóa' : 'Khóa'}</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminHome() {
  const [tab, setTab] = useState('experts');
  const s = useAsync(() => api.get('/admin/stats'), [tab]);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>🛠️ Bảng điều khiển quản trị</h1>
          <p>Quản lý tài khoản, duyệt chuyên gia và cơ sở dữ liệu thực phẩm.</p>
        </div>
        <Link className="btn" to="/foods">🥦 Quản lý thực phẩm</Link>
      </div>
      {s.data && (
        <div className="grid g4 mb">
          <Stat label="Người dùng" value={s.data.users} sub={`${s.data.activeUsers7d} hoạt động 7 ngày qua`} />
          <Stat label="Chuyên gia" value={s.data.experts} sub={`${s.data.pendingExperts} chờ duyệt`} color={s.data.pendingExperts ? 'var(--orange)' : undefined} />
          <Stat label="Thực phẩm trong CSDL" value={s.data.foods} sub={`${s.data.userFoods} do người dùng/AI tạo`} />
          <Stat label="Lượt ghi nhật ký 7 ngày" value={s.data.diaryEntries7d} sub={`${s.data.connections} kết nối chuyên gia`} />
        </div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'experts', label: '🩺 Duyệt chuyên gia' }, { value: 'users', label: '👤 Tài khoản' }]} />
      {tab === 'experts' ? <ExpertsTab /> : <UsersTab />}
    </>
  );
}
