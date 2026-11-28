import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth.jsx';
import Icon from '../../components/Icon.jsx';
import { navFor } from '../../components/Layout.jsx';
import { ROLE_LABEL } from '../../utils.js';

/** "Thêm" trên điện thoại: các mục phụ không nằm trên thanh tab, hồ sơ và đăng xuất. */
export default function More() {
  const { user, household, acting, logout } = useAuth();
  const nav = useNavigate();
  const hasFamily = (household?.members.length ?? 0) > 1;
  const { secondary, profile } = navFor(user.role, { hasFamily, acting });
  const items = [...secondary, ...(profile ? [{ to: profile, ico: 'user', label: acting ? `Hồ sơ của ${acting.relation.toLowerCase()}` : 'Hồ sơ & cài đặt' }] : [])];
  return (
    <>
      <div className="page-head">
        <h1>Thêm</h1>
      </div>
      <div className="card more-list">
        <div className="more-who">
          <b>{user.fullName}</b>
          <small className="muted">{ROLE_LABEL[user.role]}</small>
        </div>
        {items.map((n) => (
          <Link key={n.to} to={n.to} className="more-item">
            <Icon name={n.ico} /> <span className="grow">{n.label}</span> <Icon name="chevron" size={18} />
          </Link>
        ))}
        <button className="more-item" onClick={() => { logout(); nav('/login'); }}>
          <Icon name="logout" /> <span className="grow">Đăng xuất</span>
        </button>
      </div>
    </>
  );
}
