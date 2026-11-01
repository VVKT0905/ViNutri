import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Empty, ErrorBox, Field, Loading, useAsync, useToast } from '../../components/ui.jsx';
import { addDays, fmtDateTime, STATUS_LABEL, todayISO } from '../../utils.js';

/** Khung chat: thăm dò tin nhắn mới mỗi 3 giây. */
export function ChatBox({ connection }) {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const endRef = useRef(null);
  const lastId = useRef(0);

  useEffect(() => {
    setMsgs([]);
    lastId.current = 0;
    let stop = false;
    const poll = async () => {
      try {
        const news = await api.get(`/connections/${connection.id}/messages?after=${lastId.current}`);
        if (!stop && news.length) {
          lastId.current = news.at(-1).id;
          setMsgs((m) => [...m, ...news]);
        }
      } catch {
        /* bỏ qua lỗi mạng tạm thời */
      }
    };
    poll();
    const id = setInterval(poll, 3000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [connection.id]);
  useEffect(() => {
    // scrollIntoView có thể trả về Promise trên trình duyệt mới -> không được return nó cho React
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [msgs]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const m = await api.post(`/connections/${connection.id}/messages`, { content: text });
    setText('');
    lastId.current = Math.max(lastId.current, m.id);
    setMsgs((x) => [...x, m]);
  };
  const active = connection.status === 'ACCEPTED';
  return (
    <div className="chat">
      <div className="chat-msgs">
        {msgs.length === 0 && <Empty>Chưa có tin nhắn.</Empty>}
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.senderId === user.id ? 'me' : ''}`}>
            {m.content}
            <time>{fmtDateTime(m.sentAt)}</time>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form className="row mt" onSubmit={send}>
        <input className="grow" value={text} disabled={!active} onChange={(e) => setText(e.target.value)} placeholder={active ? 'Nhập tin nhắn...' : 'Kết nối chưa hoạt động'} />
        <button className="btn" disabled={!active}>Gửi</button>
      </form>
    </div>
  );
}

function Appointments({ connection, items, reload }) {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ date: addDays(todayISO(), 1), time: '19:00', durationMin: 30, note: '' });
  const mine = items.filter((a) => a.connectionId === connection.id);
  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/connections/${connection.id}/appointments`, { scheduledAt: `${f.date}T${f.time}`, durationMin: Number(f.durationMin), note: f.note });
      toast(user.role === 'EXPERT' ? 'Đã tạo lịch hẹn và phòng họp video' : 'Đã gửi yêu cầu đặt lịch, chờ chuyên gia xác nhận');
      reload();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const act = async (a, action) => {
    try {
      await api.post(`/appointments/${a.id}/${action}`);
      reload();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  return (
    <div className="stack">
      {mine.length === 0 && <small className="muted">Chưa có lịch hẹn.</small>}
      {mine.map((a) => (
        <div className="list-item" key={a.id}>
          <div className="grow">
            <b>🎥 {fmtDateTime(a.scheduledAt)}</b> <small>· {a.durationMin} phút</small> <span className={`badge ${a.status === 'CONFIRMED' ? 'green' : a.status === 'REQUESTED' ? 'orange' : ''}`}>{STATUS_LABEL[a.status]}</span>
            {a.note && <div><small>{a.note}</small></div>}
          </div>
          {a.status === 'CONFIRMED' && a.meetingUrl && <a className="btn sm" href={a.meetingUrl} target="_blank" rel="noreferrer">Vào phòng họp</a>}
          {a.status === 'REQUESTED' && user.role === 'EXPERT' && <button className="btn soft sm" onClick={() => act(a, 'confirm')}>Xác nhận</button>}
          {a.status === 'CONFIRMED' && user.role === 'EXPERT' && <button className="btn ghost sm" onClick={() => act(a, 'complete')}>Hoàn thành</button>}
          {['REQUESTED', 'CONFIRMED'].includes(a.status) && <button className="btn danger sm" onClick={() => act(a, 'cancel')}>Hủy</button>}
        </div>
      ))}
      {connection.status === 'ACCEPTED' && (
        <form className="grid g4" onSubmit={create} style={{ alignItems: 'end' }}>
          <Field label="Ngày"><input type="date" value={f.date} min={todayISO()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Giờ"><input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
          <Field label="Thời lượng"><select value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: e.target.value })}><option value="15">15 phút</option><option value="30">30 phút</option><option value="45">45 phút</option><option value="60">60 phút</option></select></Field>
          <button className="btn">Đặt lịch video call</button>
          <div className="span2" style={{ gridColumn: '1 / -1' }}><Field label="Nội dung"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field></div>
        </form>
      )}
    </div>
  );
}

export default function Consult() {
  const { user } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const conns = useAsync(() => api.get('/connections'), []);
  const appts = useAsync(() => api.get('/appointments'), []);
  const [sel, setSel] = useState(Number(params.get('c')) || null);
  useEffect(() => {
    if (!sel && conns.data?.length) setSel((conns.data.find((c) => c.status === 'ACCEPTED') || conns.data[0]).id);
  }, [conns.data, sel]);
  const current = conns.data?.find((c) => c.id === sel);

  const respond = async (c, accept) => {
    try {
      await api.post(`/connections/${c.id}/${accept ? 'accept' : 'reject'}`);
      toast(accept ? `Đã nhận ${c.other.fullName} làm khách hàng` : 'Đã từ chối yêu cầu');
      conns.reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>💬 Tư vấn & lịch hẹn</h1>
          <p>Nhắn tin trực tiếp và đặt lịch tư vấn video call (Jitsi Meet) giữa người dùng và chuyên gia.</p>
        </div>
      </div>
      <ErrorBox error={conns.error} />
      {conns.loading ? <Loading /> : conns.data.length === 0 ? (
        <div className="card"><Empty>Chưa có kết nối nào. {user.role === 'USER' && <Link to="/experts">Tìm chuyên gia →</Link>}</Empty></div>
      ) : (
        <div className="grid g3">
          <div className="card">
            <h3>{user.role === 'EXPERT' ? 'Khách hàng & yêu cầu' : 'Chuyên gia của tôi'}</h3>
            {conns.data.map((c) => (
              <div key={c.id} className="list-item" style={{ cursor: 'pointer', background: c.id === sel ? 'var(--green-50)' : undefined, borderRadius: 10, padding: '10px 8px' }} onClick={() => setSel(c.id)}>
                <div className="avatar">{c.other.fullName.split(' ').slice(-1)[0][0]}</div>
                <div className="grow" style={{ minWidth: 0 }}>
                  <b>{c.other.fullName}</b> {c.unread > 0 && <span className="badge red">{c.unread}</span>}
                  <div><small style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>{c.lastMessage || c.message || STATUS_LABEL[c.status]}</small></div>
                </div>
                <span className={`badge ${c.status === 'ACCEPTED' ? 'green' : c.status === 'PENDING' ? 'orange' : ''}`}>{STATUS_LABEL[c.status]}</span>
              </div>
            ))}
          </div>
          <div className="span2 stack">
            {current && (
              <>
                {current.status === 'PENDING' && user.role === 'EXPERT' && (
                  <div className="card">
                    <h3>Yêu cầu kết nối từ {current.other.fullName}</h3>
                    <p>“{current.message || 'Không có lời nhắn'}”</p>
                    <div className="row">
                      <button className="btn" onClick={() => respond(current, true)}>Chấp nhận</button>
                      <button className="btn danger" onClick={() => respond(current, false)}>Từ chối</button>
                    </div>
                  </div>
                )}
                <div className="card">
                  <div className="card-head">
                    <h3>Trò chuyện với {current.other.fullName}</h3>
                    {user.role === 'EXPERT' && current.status === 'ACCEPTED' && <Link className="btn ghost sm" to={`/expert/clients/${current.other.id}`}>Hồ sơ khách hàng →</Link>}
                  </div>
                  <ChatBox connection={current} />
                </div>
                <div className="card">
                  <h3>Lịch hẹn video call</h3>
                  {appts.data && <Appointments connection={current} items={appts.data} reload={appts.reload} />}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
