import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { actingStore, api, setActingHeader, setUnauthorizedHandler, tokenStore } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [household, setHousehold] = useState(null);
  const [actingId, setActingId] = useState(() => Number(actingStore.get()) || null);

  /** Chuyển sang xem/ghi thay một thành viên gia đình (null = quay về chính mình). */
  const setActing = useCallback((id) => {
    actingStore.set(id || null);
    setActingId(id || null);
  }, []);

  const refreshHousehold = useCallback(async () => {
    const d = await api.get('/household');
    setHousehold(d);
    // thành viên đang xem đã bị xóa => quay về chính mình
    setActingId((cur) => {
      if (cur && !d.members.some((m) => m.id === cur && !m.isSelf)) {
        actingStore.set(null);
        return null;
      }
      return cur;
    });
    return d;
  }, []);

  const logout = useCallback(() => {
    tokenStore.set(null);
    actingStore.set(null);
    setActingHeader(null);
    setActingId(null);
    setHousehold(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      tokenStore.set(null);
      actingStore.set(null);
      setActingHeader(null);
      setUser(null);
    });
    api.get('/meta').then(setMeta).catch(() => {});
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => tokenStore.set(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => {
    actingStore.set(null);
    setActingHeader(null);
    setActingId(null);
    const d = await api.post('/auth/login', { email, password });
    tokenStore.set(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const register = useCallback(async (payload) => {
    const d = await api.post('/auth/register', payload);
    tokenStore.set(d.token);
    setUser(d.user);
    return d.user;
  }, []);

  const refreshUser = useCallback(async () => {
    const d = await api.get('/auth/me');
    setUser(d.user);
  }, []);

  useEffect(() => {
    if (user?.role === 'USER') refreshHousehold().catch(() => setHousehold(null));
    else setHousehold(null);
  }, [user, refreshHousehold]);

  // Chỉ coi là đang ủy quyền khi id có thật trong gia đình; header được đặt ĐỒNG BỘ ngay khi tính ra,
  // trước khi các trang con (đổi key) tải dữ liệu.
  const acting = useMemo(() => {
    const m = (actingId && household?.members.find((x) => x.id === actingId && !x.isSelf)) || null;
    setActingHeader(m?.id ?? null);
    return m;
  }, [actingId, household]);

  const value = useMemo(
    () => ({ user, meta, loading, login, register, logout, refreshUser, household, refreshHousehold, acting, setActing }),
    [user, meta, loading, login, register, logout, refreshUser, household, refreshHousehold, acting, setActing],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
