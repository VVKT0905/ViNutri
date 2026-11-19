import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { Loading } from './components/ui.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/user/Dashboard.jsx';
import Profile from './pages/user/Profile.jsx';
import Foods from './pages/user/Foods.jsx';
import Diary from './pages/user/Diary.jsx';
import Activity from './pages/user/Activity.jsx';
import Progress from './pages/user/Progress.jsx';
import MealPlans from './pages/user/MealPlans.jsx';
import Reports from './pages/user/Reports.jsx';
import Experts from './pages/user/Experts.jsx';
import ExpertHome from './pages/expert/ExpertHome.jsx';
import ClientDetail from './pages/expert/ClientDetail.jsx';
import ExpertProfile from './pages/expert/ExpertProfile.jsx';
import AdminHome from './pages/admin/AdminHome.jsx';
import Consult from './pages/shared/Consult.jsx';
import Family from './pages/user/Family.jsx';

const HOME = { USER: '/', EXPERT: '/expert', ADMIN: '/admin' };

function Protected({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />;
  return children;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Loading text="Đang khởi động ViNutri..." />;
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={HOME[user.role]} replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to={HOME[user.role]} replace /> : <Register />} />
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route index element={<Protected roles={['USER']}><Dashboard /></Protected>} />
        <Route path="profile" element={<Protected roles={['USER']}><Profile /></Protected>} />
        <Route path="foods" element={<Foods />} />
        <Route path="diary" element={<Protected roles={['USER']}><Diary /></Protected>} />
        <Route path="activity" element={<Protected roles={['USER']}><Activity /></Protected>} />
        <Route path="progress" element={<Protected roles={['USER']}><Progress /></Protected>} />
        <Route path="family" element={<Protected roles={['USER']}><Family /></Protected>} />
        <Route path="meal-plans" element={<Protected roles={['USER']}><MealPlans /></Protected>} />
        <Route path="reports" element={<Protected roles={['USER']}><Reports /></Protected>} />
        <Route path="experts" element={<Protected roles={['USER']}><Experts /></Protected>} />
        <Route path="consult" element={<Protected roles={['USER', 'EXPERT']}><Consult /></Protected>} />
        <Route path="expert" element={<Protected roles={['EXPERT']}><ExpertHome /></Protected>} />
        <Route path="expert/profile" element={<Protected roles={['EXPERT']}><ExpertProfile /></Protected>} />
        <Route path="expert/clients/:id" element={<Protected roles={['EXPERT']}><ClientDetail /></Protected>} />
        <Route path="admin" element={<Protected roles={['ADMIN']}><AdminHome /></Protected>} />
      </Route>
      <Route path="*" element={<Navigate to={user ? HOME[user.role] : '/login'} replace />} />
    </Routes>
  );
}
