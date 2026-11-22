import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { ErrorBox, Field, Loading, Modal, useAsync, useToast } from '../../components/ui.jsx';
import { fmtDateTime, STATUS_LABEL } from '../../utils.js';

export default function Experts() {
  const toast = useToast();
  const { meta } = useAuth();
  const experts = useAsync(() => api.get('/experts'), []);
  const conns = useAsync(() => api.get('/connections'), []);
  const [asking, setAsking] = useState(null);
  const [message, setMessage] = useState('');

  const request = async () => {
    try {
      await api.post('/connections', { expertId: asking.id, message });
      toast(`Đã gửi yêu cầu tới ${asking.fullName}`);
      setAsking(null);
      setMessage('');
      experts.reload();
      conns.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const revoke = async (c) => {
    await api.post(`/connections/${c.id}/revoke`);
    toast('Đã hủy kết nối. Chuyên gia không còn xem được dữ liệu của bạn.');
    conns.reload();
    experts.reload();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Kết nối chuyên gia</h1>
          <p>Bác sĩ, chuyên gia dinh dưỡng, huấn luyện viên đã được xác minh. Họ chỉ xem được dữ liệu sau khi bạn kết nối, và bạn có thể hủy bất cứ lúc nào.</p>
        </div>
        <Link className="btn ghost" to="/consult">Tư vấn & lịch hẹn</Link>
      </div>
      <div className="card mb">
        <h2>Kết nối của tôi</h2>
        <ErrorBox error={conns.error} />
        {conns.data?.length === 0 && <small className="muted">Bạn chưa kết nối với chuyên gia nào.</small>}
        {conns.data?.map((c) => (
          <div className="list-item" key={c.id}>
            <div className="avatar">{c.other.fullName.split(' ').slice(-1)[0][0]}</div>
            <div className="grow">
              <b>{c.other.fullName}</b> <small>· {meta?.expertTypes[c.other.expertType]} · {c.other.specialty}</small>
              <div><small>Gửi lúc {fmtDateTime(c.requestedAt)}</small></div>
            </div>
            <span className={`badge ${c.status === 'ACCEPTED' ? 'green' : c.status === 'PENDING' ? 'orange' : ''}`}>{STATUS_LABEL[c.status]}</span>
            {['PENDING', 'ACCEPTED'].includes(c.status) && <button className="btn danger sm" onClick={() => revoke(c)}>Hủy kết nối</button>}
          </div>
        ))}
      </div>
      <h2>Danh sách chuyên gia</h2>
      {experts.loading ? <Loading /> : (
        <div className="grid g3">
          {experts.data?.map((e) => (
            <div className="card stack" key={e.id}>
              <div className="row">
                <div className="avatar" style={{ width: 44, height: 44 }}>{e.fullName.split(' ').slice(-1)[0][0]}</div>
                <div>
                  <b>{e.fullName}</b>
                  <div><span className="badge purple">{meta?.expertTypes[e.expert.expertType]}</span> <small>{e.expert.yearsExperience} năm KN</small></div>
                </div>
              </div>
              <div><b>Chuyên môn:</b> {e.expert.specialty}</div>
              <small className="muted">{e.expert.bio}</small>
              <small>Chứng chỉ hành nghề {e.expert.licenseNo}</small>
              {e.connection ? <span className="badge green" style={{ alignSelf: 'flex-start' }}>{STATUS_LABEL[e.connection]}</span> : <button className="btn" onClick={() => setAsking(e)}>Gửi yêu cầu kết nối</button>}
            </div>
          ))}
        </div>
      )}
      {asking && (
        <Modal title={`Kết nối với ${asking.fullName}`} onClose={() => setAsking(null)}>
          <div className="stack">
            <div className="notice">Khi chấp nhận, chuyên gia được xem nhật ký ăn uống, chỉ số cơ thể, báo cáo của bạn và có thể kê thực đơn trị liệu.</div>
            <Field label="Lời nhắn (tình trạng, mục tiêu)"><textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
            <button className="btn" onClick={request}>Gửi yêu cầu</button>
          </div>
        </Modal>
      )}
    </>
  );
}
