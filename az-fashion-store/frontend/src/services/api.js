const BASE = import.meta.env.VITE_API_URL || '/api';
export const getToken = () => localStorage.getItem('az_token');
export const setToken = t => t ? localStorage.setItem('az_token', t) : localStorage.removeItem('az_token');

export async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body = options.body;
  if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  let res;
  try { res = await fetch(`${BASE}${path}`, { ...options, headers, body }); }
  catch { throw new Error('Cannot reach the server. Please check your connection and try again.'); }
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}
export const qs = obj => {
  const p = new URLSearchParams();
  Object.entries(obj || {}).forEach(([k, v]) => { if (v !== '' && v != null && v !== false) p.set(k, v); });
  const s = p.toString(); return s ? `?${s}` : '';
};
export const fmt = n => 'Rs. ' + Number(n || 0).toLocaleString('en-PK');
export const effectivePrice = p => (p.sale_price != null && Number(p.sale_price) > 0 && Number(p.sale_price) < Number(p.price)) ? Number(p.sale_price) : Number(p.price);
export const imgUrl = u => !u ? 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=900&q=80' : u;
