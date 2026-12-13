import { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../services/api';
const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('az_user')); } catch { return null; } });
  const [loading, setLoading] = useState(!!getToken());
  const save = (token, u) => { setToken(token); setUser(u); localStorage.setItem('az_user', JSON.stringify(u)); };
  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me').then(u => { setUser(u); localStorage.setItem('az_user', JSON.stringify(u)); })
      .catch(() => { setToken(null); setUser(null); localStorage.removeItem('az_user'); })
      .finally(() => setLoading(false));
  }, []);
  const login = async (email, password) => { const d = await api('/auth/login', { method: 'POST', body: { email, password } }); save(d.token, d.user); return d.user; };
  const register = async payload => { const d = await api('/auth/register', { method: 'POST', body: payload }); save(d.token, d.user); return d.user; };
  const logout = () => { setToken(null); setUser(null); localStorage.removeItem('az_user'); };
  const updateUser = u => { setUser(u); localStorage.setItem('az_user', JSON.stringify(u)); };
  return <Ctx.Provider value={{ user, loading, login, register, logout, updateUser, isAdmin: user?.role === 'admin' }}>{children}</Ctx.Provider>;
}
