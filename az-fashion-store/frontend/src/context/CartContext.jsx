import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api, effectivePrice } from '../services/api';
const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);
const keyOf = i => `${i.product_id}|${i.size || ''}|${i.color || ''}`;
export function CartProvider({ children }) {
  const [items, setItems] = useState(() => { try { return JSON.parse(localStorage.getItem('az_cart')) || []; } catch { return []; } });
  const [settings, setSettings] = useState({ delivery_fee: 250, free_delivery_threshold: 5000 });
  useEffect(() => { localStorage.setItem('az_cart', JSON.stringify(items)); }, [items]);
  useEffect(() => { api('/settings').then(s => s && setSettings(prev => ({ ...prev, ...s }))).catch(() => {}); }, []);
  const add = (product, { size = '', color = '', quantity = 1 } = {}) => {
    const item = { product_id: product.id, slug: product.slug, name: product.name, image: product.images?.[0] || '', price: Number(product.price), sale_price: product.sale_price ?? null, size, color, quantity, stock: product.stock };
    setItems(prev => {
      const k = keyOf(item); const ex = prev.find(i => keyOf(i) === k);
      if (ex) return prev.map(i => keyOf(i) === k ? { ...i, quantity: Math.min(i.quantity + quantity, i.stock || 99) } : i);
      return [...prev, item];
    });
  };
  const remove = item => setItems(prev => prev.filter(i => keyOf(i) !== keyOf(item)));
  const updateQty = (item, qty) => setItems(prev => qty < 1 ? prev.filter(i => keyOf(i) !== keyOf(item)) : prev.map(i => keyOf(i) === keyOf(item) ? { ...i, quantity: Math.min(qty, i.stock || 99) } : i));
  const clear = () => setItems([]);
  const totals = useMemo(() => {
    const count = items.reduce((s, i) => s + i.quantity, 0);
    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const payable = items.reduce((s, i) => s + effectivePrice(i) * i.quantity, 0);
    const discount = subtotal - payable;
    const delivery = items.length === 0 || payable >= Number(settings.free_delivery_threshold || 5000) ? 0 : Number(settings.delivery_fee ?? 250);
    return { count, subtotal, discount, delivery, total: payable + delivery, payable };
  }, [items, settings]);
  return <Ctx.Provider value={{ items, add, remove, updateQty, clear, settings, ...totals }}>{children}</Ctx.Provider>;
}
