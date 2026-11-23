import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { ROLE_LABEL } from '../utils.js';
import { useToast } from './ui.jsx';
import Icon, { BrandMark } from './Icon.jsx';

const NAV = {
  USER: [
    { section: 'Hằng ngày' },
    { to: '/', ico: 'home', label: 'Tổng quan', end: true },
    { to: '/diary', ico: 'book', label: 'Nhật ký ăn uống' },
    { to: '/activity', ico: 'activity', label: 'Vận động' },
    { section: 'Kế hoạch & phân tích' },
    { to: '/family', ico: 'tray', label: 'Mâm cơm gia đình', ownerOnly: true },
    { to: '/meal-plans', ico: 'plan', label: 'Thực đơn & đi chợ' },
    { to: '/progress', ico: 'trend', label: 'Tiến trình cơ thể' },
    { to: '/reports', ico: 'bars', label: 'Báo cáo' },
    { section: 'Dữ liệu & hỗ trợ' },
    { to: '/foods', ico: 'leaf', label: 'Thực phẩm & công thức' },
    { to: '/experts', ico: 'doctor', label: 'Chuyên gia', selfOnly: true },
    { to: '/consult', ico: 'chat', label: 'Tư vấn & lịch hẹn', selfOnly: true },
    { to: '/profile', ico: 'user', label: 'Hồ sơ & mục tiêu' },
  ],
  EXPERT: [
    { section: 'Cổng chuyên gia' },
    { to: '/expert', ico: 'users', label: 'Khách hàng', end: true },
    { to: '/consult', ico: 'chat', label: 'Tư vấn & lịch hẹn' },
    { to: '/foods', ico: 'leaf', label: 'Thực phẩm' },
    { to: '/expert/profile', ico: 'user', label: 'Hồ sơ chuyên gia' },
  ],
  ADMIN: [
    { section: 'Quản trị' },
    { to: '/admin', ico: 'settings', label: 'Bảng điều khiển', end: true },
    { to: '/foods', ico: 'leaf', label: 'CSDL thực phẩm' },
  ],
};

/** Nhắc uống nước định kỳ: thông báo trình duyệt (nếu được cho phép) + toast trong app. */
function useWaterReminder(user, acting) {
  const toast = useToast();
  const lastRef = useRef(Date.now());
  useEffect(() => {
    if (user?.role !== 'USER' || acting) return undefined;
    let settings = null;
    api.get('/profile').then((p) => (settings = p.settings)).catch(() => {});
    const id = setInterval(() => {
      if (!settings?.waterReminderEnabled) return;
      const now = new Date();
      const hm = now.toTimeString().slice(0, 5);
      if (hm < settings.reminderStart || hm > settings.reminderEnd) return;
      if (Date.now() - lastRef.current < settings.waterIntervalMin * 60000) return;
      lastRef.current = Date.now();
      const text = 'Đến giờ uống nước: một ly 250 ml nhé.';
      toast(text);
      if ('Notification' in window && Notification.permission === 'granted') new Notification('ViNutri', { body: text });
    }, 30000);
    return () => clearInterval(id);
  }, [user, acting, toast]);
}

const initialOf = (name) => name.trim().split(/\s+/).slice(-1)[0]?.[0] ?? '?';

/** Thanh chọn người: chính mình + các thành viên gia đình (ủy quyền giám hộ). */
function MemberSwitcher({ household, acting, setActing }) {
  if (!household || household.members.length < 2) return null;
  return (
    <div className="member-switch" role="tablist" aria-label="Xem hồ sơ của">
      {household.members.map((m) => {
        const on = m.isSelf ? !acting : acting?.id === m.id;
        return (
          <button key={m.id} role="tab" aria-selected={on} className={`member-chip ${on ? 'on' : ''}`} onClick={() => setActing(m.isSelf ? null : m.id)} title={`${m.relation} · ${m.fullName}`}>
            <span className="avatar sm">{initialOf(m.fullName)}</span>
            <span className="member-chip-label">{m.isSelf ? 'Tôi' : m.relation}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function Layout() {
  const { user, meta, logout, household, acting, setActing } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const nav = useNavigate();
  const loc = useLocation();
  useWaterReminder(user, acting);

  useEffect(() => {
    setOpen(false);
  }, [loc.pathname]);
  useEffect(() => {
    if (user.role !== 'USER') return;
    api.get('/alerts?unread=true&limit=1').then((d) => setUnread(d.unread)).catch(() => {});
  }, [user, loc.pathname, acting]);

  const initials = user.fullName.split(' ').slice(-1)[0]?.[0] ?? '?';
  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <BrandMark /> ViNutri
        </div>
        {NAV[user.role].filter((n) => !(acting && n.selfOnly)).map((n, i) =>
          n.section ? (
            <div className="nav-section" key={i}>
              {n.section}
            </div>
          ) : (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon name={n.ico} /> {n.label}
            </NavLink>
          ),
        )}
        <div className="sidebar-foot">
          <div className="who-name">{user.fullName}</div>
          <div className="muted">{ROLE_LABEL[user.role]}</div>
          <button className="btn ghost sm mt" onClick={() => { logout(); nav('/login'); }}>
            <Icon name="logout" size={16} /> Đăng xuất
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="btn ghost icon menu-toggle" onClick={() => setOpen((o) => !o)} aria-label="Menu">
            <Icon name="menu" />
          </button>
          <div className="muted today-label">
            {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
            {meta?.today?.lunar && <span>, ngày {meta.today.lunar.label} âm lịch</span>}
          </div>
          {user.role === 'USER' && <MemberSwitcher household={household} acting={acting} setActing={(id) => { setActing(id); if (loc.pathname === '/family') nav('/'); }} />}
          <div className="who">
            {user.role === 'USER' && (
              <button className="btn ghost sm" onClick={() => nav('/?alerts=1')} title="Cảnh báo dinh dưỡng">
                <Icon name="bell" size={18} /> {unread > 0 && <span className="badge red">{unread}</span>}
              </button>
            )}
            <div className="avatar">{initials}</div>
          </div>
        </header>
        {acting && (
          <div className="acting-banner">
            Đang xem và ghi thay hồ sơ của <b>{acting.relation} {acting.fullName}</b> ({acting.age} tuổi{acting.isChild ? ', trẻ em' : ''}).
            <button className="btn ghost sm" onClick={() => setActing(null)}>Quay về hồ sơ của tôi</button>
          </div>
        )}
        <div className="content">
          <Outlet key={acting?.id ?? 'self'} />
        </div>
      </div>
    </div>
  );
}
