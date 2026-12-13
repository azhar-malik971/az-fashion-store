import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { useAuth } from './AuthContext';
const Ctx = createContext(null);
export const useWishlist = () => useContext(Ctx);
export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState(() => { try { return JSON.parse(localStorage.getItem('az_wishlist')) || []; } catch { return []; } });
  useEffect(() => { localStorage.setItem('az_wishlist', JSON.stringify(items)); }, [items]);
  useEffect(() => {
    if (!user) return;
    api('/wishlist').then(list => { if (Array.isArray(list)) setItems(list); }).catch(() => {});
  }, [user?.id]);
  const has = id => items.some(p => p.id === id);
  const toggle = async product => {
    if (has(product.id)) {
      setItems(prev => prev.filter(p => p.id !== product.id));
      if (user) api(`/wishlist/${product.id}`, { method: 'DELETE' }).catch(() => {});
      return false;
    }
    setItems(prev => [...prev, product]);
    if (user) api('/wishlist', { method: 'POST', body: { product_id: product.id } }).catch(() => {});
    return true;
  };
  const remove = id => { setItems(prev => prev.filter(p => p.id !== id)); if (user) api(`/wishlist/${id}`, { method: 'DELETE' }).catch(() => {}); };
  return <Ctx.Provider value={{ items, has, toggle, remove, count: items.length }}>{children}</Ctx.Provider>;
}
