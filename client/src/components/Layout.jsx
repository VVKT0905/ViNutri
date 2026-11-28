import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { ROLE_LABEL } from '../utils.js';
import { useToast } from './ui.jsx';
import Icon, { BrandMark } from './Icon.jsx';

/**
 * Điều hướng theo việc hằng ngày: vài mục chính luôn trong tầm một chạm,
 * mục phụ nằm dưới vạch ngăn (máy tính) hoặc trong "Thêm" (điện thoại).
 */
export function navFor(role, { hasFamily = false, acting = null } = {}) {
  if (role === 'USER') {
    return {
      primary: [
        { to: '/', ico: 'home', label: 'Hôm nay', end: true },
        { to: '/diary', ico: 'book', label: 'Nhật ký' },
        hasFamily && !acting ? { to: '/family', ico: 'tray', label: 'Mâm cơm' } : { to: '/meal-plans', ico: 'plan', label: 'Thực đơn' },
        { to: '/progress', ico: 'trend', label: 'Tiến trình' },
      ],
      secondary: [
        ...(hasFamily && !acting ? [{ to: '/meal-plans', ico: 'plan', label: 'Thực đơn cá nhân' }] : []),
        { to: '/foods', ico: 'leaf', label: 'Thực phẩm' },
        ...(acting ? [] : [{ to: '/experts', ico: 'doctor', label: 'Chuyên gia' }]),
      ],
      profile: '/profile',
    };
  }
  if (role === 'EXPERT') {
    return {
      primary: [
        { to: '/expert', ico: 'users', label: 'Khách hàng', end: true },
        { to: '/consult', ico: 'chat', label: 'Tư vấn' },
        { to: '/foods', ico: 'leaf', label: 'Thực phẩm' },
      ],
      secondary: [],
      profile: '/expert/profile',
    };
  }
  return {
    primary: [
      { to: '/admin', ico: 'settings', label: 'Quản trị', end: true },
      { to: '/foods', ico: 'leaf', label: 'Thực phẩm' },
    ],
    secondary: [],
    profile: null,
  };
}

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

const navClass = ({ isActive }) => `nav-link ${isActive ? 'active' : ''}`;

export default function Layout() {
  const { user, meta, logout, household, acting, setActing } = useAuth();
  const [unread, setUnread] = useState(0);
  const nav = useNavigate();
  const loc = useLocation();
  useWaterReminder(user, acting);

  useEffect(() => {
    if (user.role !== 'USER') return;
    api.get('/alerts?unread=true&limit=1').then((d) => setUnread(d.unread)).catch(() => {});
  }, [user, loc.pathname, acting]);

  const hasFamily = (household?.members.length ?? 0) > 1;
  const { primary, secondary, profile } = navFor(user.role, { hasFamily, acting });
  const initials = initialOf(acting ? acting.fullName : user.fullName);
  const profileLabel = acting ? `Hồ sơ của ${acting.relation.toLowerCase()} ${acting.fullName}` : 'Hồ sơ của tôi';
  const switchPerson = (id) => {
    setActing(id);
    // Trang chỉ dành cho người quản lý gia đình thì quay về Hôm nay khi chuyển sang xem thay.
    if (id && ['/family', '/experts'].includes(loc.pathname)) nav('/');
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <BrandMark /> ViNutri
        </div>
        {primary.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={navClass}>
            <Icon name={n.ico} /> {n.label}
          </NavLink>
        ))}
        {secondary.length > 0 && <div className="nav-divider" />}
        {secondary.map((n) => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-link minor ${isActive ? 'active' : ''}`}>
            <Icon name={n.ico} /> {n.label}
          </NavLink>
        ))}
        <div className="sidebar-foot">
          {profile ? (
            <NavLink to={profile} className="who-name">{user.fullName}</NavLink>
          ) : (
            <div className="who-name">{user.fullName}</div>
          )}
          <div className="muted">{ROLE_LABEL[user.role]}</div>
          <button className="btn ghost sm mt" onClick={() => { logout(); nav('/login'); }}>
            <Icon name="logout" size={16} /> Đăng xuất
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="muted today-label">
            {new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}
            {meta?.today?.lunar && <span>, ngày {meta.today.lunar.label} âm lịch</span>}
          </div>
          {user.role === 'USER' && <MemberSwitcher household={household} acting={acting} setActing={switchPerson} />}
          <div className="who">
            {user.role === 'USER' && (
              <button className="btn ghost sm" onClick={() => nav('/?alerts=1')} title="Cảnh báo dinh dưỡng" aria-label={`Cảnh báo dinh dưỡng${unread ? `, ${unread} chưa xem` : ''}`}>
                <Icon name="bell" size={18} /> {unread > 0 && <span className="badge red">{unread}</span>}
              </button>
            )}
            {profile ? (
              <NavLink to={profile} className="avatar" title={profileLabel} aria-label={profileLabel}>{initials}</NavLink>
            ) : (
              <div className="avatar">{initials}</div>
            )}
          </div>
        </header>
        {acting && (
          <div className="acting-banner">
            <span>
              Đang xem và ghi thay hồ sơ của <b>{acting.relation} {acting.fullName}</b> ({acting.age} tuổi{acting.isChild ? ', trẻ em' : ''}).
            </span>
            <button className="btn ghost sm" onClick={() => setActing(null)}>Quay về hồ sơ của tôi</button>
          </div>
        )}
        <div className="content">
          <Outlet key={acting?.id ?? 'self'} />
        </div>
      </div>
      <nav className="tabbar" aria-label="Điều hướng chính">
        {primary.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={navClass}>
            <Icon name={n.ico} /> <span>{n.label}</span>
          </NavLink>
        ))}
        <NavLink to="/more" className={navClass}>
          <Icon name="more" /> <span>Thêm</span>
        </NavLink>
      </nav>
    </div>
  );
}
