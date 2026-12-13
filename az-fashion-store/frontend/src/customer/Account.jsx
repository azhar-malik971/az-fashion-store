import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { api, fmt, imgUrl } from '../services/api';
import { EmptyState, Spinner, ErrorState, StatusBadge, useTitle } from '../components/Common';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import { useToast } from '../context/ToastContext';

function AccountShell({ title, children }) {
  useTitle(title);
  const { user, logout } = useAuth(); const nav = useNavigate();
  const links = [['/account', 'My Profile'], ['/account/orders', 'My Orders'], ['/account/wishlist', 'Wishlist']];
  return <div className="container section-sm"><div className="row g-5">
    <div className="col-lg-3"><div className="filter-box">
      <div className="avatar mb-3" style={{ width: 64, height: 64, fontSize: '1.5rem' }}>{(user?.full_name || 'A')[0]}</div>
      <b>{user?.full_name || 'Guest'}</b><br /><small className="text-muted">{user?.email || 'Wishlist saved on this device'}</small>
      <hr />
      {links.map(([to, l]) => <NavLink key={to} end={to === '/account'} to={to}
        className={({ isActive }) => `d-block py-2 ${isActive ? 'fw-bold' : ''}`} style={({ isActive }) => isActive ? { color: 'var(--gold-d)' } : {}}>{l}</NavLink>)}
      {user?.role === 'admin' && <Link className="d-block py-2" to="/admin">Admin Dashboard</Link>}
      {user ? <button className="btn btn-link text-danger p-0 mt-2" onClick={() => { logout(); nav('/'); }}>Logout</button>
        : <Link className="d-block py-2" to="/login">Login / Register</Link>}
    </div></div>
    <div className="col-lg-9"><h1 className="h2 mb-4">{title}</h1>{children}</div>
  </div></div>;
}
export function Profile() {
  const { user, updateUser } = useAuth(); const { toast } = useToast();
  const [form, setForm] = useState({}); const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' });
  const [addresses, setAddresses] = useState(null); const [addr, setAddr] = useState({ label: 'Home', full_name: '', phone: '', address: '', city: '', postal_code: '' });
  const [editId, setEditId] = useState(null); const [addrError, setAddrError] = useState('');
  useEffect(() => { if (user) setForm({ full_name: user.full_name || '', phone: user.phone || '', address: user.address || '', city: user.city || '', postal_code: user.postal_code || '' }); }, [user?.id]);
  const loadAddresses = () => api('/addresses').then(setAddresses).catch(e => { setAddresses([]); setAddrError(e.message); });
  useEffect(loadAddresses, []);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const saveProfile = async e => { e.preventDefault(); setBusy(true);
    try { updateUser(await api('/auth/me', { method: 'PUT', body: form })); toast('Profile updated.'); }
    catch (err) { toast(err.message, 'error'); } finally { setBusy(false); } };
  const changePw = async e => { e.preventDefault();
    if (pw.new_password.length < 8) return toast('New password must be at least 8 characters.', 'error');
    if (pw.new_password !== pw.confirm) return toast('New passwords do not match.', 'error');
    try { await api('/auth/change-password', { method: 'POST', body: { current_password: pw.current_password, new_password: pw.new_password } });
      setPw({ current_password: '', new_password: '', confirm: '' }); toast('Password changed successfully.'); }
    catch (err) { toast(err.message, 'error'); } };
  const saveAddress = async e => { e.preventDefault(); setAddrError('');
    try {
      if (editId) await api(`/addresses/${editId}`, { method: 'PUT', body: addr });
      else await api('/addresses', { method: 'POST', body: addr });
      setAddr({ label: 'Home', full_name: '', phone: '', address: '', city: '', postal_code: '' }); setEditId(null);
      toast(editId ? 'Address updated.' : 'Address saved.'); loadAddresses();
    } catch (err) { setAddrError(err.message); } };
  const field = (obj, setObj, k, label, props = {}) => <div className={props.half ? 'col-md-6' : 'col-12'}>
    <label className="form-label">{label}</label>
    <input className="form-control" value={obj[k] || ''} onChange={e => setObj({ ...obj, [k]: e.target.value })} {...props} half={undefined} /></div>;
  return <AccountShell title="My Profile">
    <form onSubmit={saveProfile} className="summary-box mb-4" style={{ position: 'static' }}>
      <h3 className="h5 mb-3">Profile Information</h3>
      <div className="row g-3">
        {field(form, setForm, 'full_name', 'Full Name', { required: true, half: true })}
        <div className="col-md-6"><label className="form-label">Email</label><input className="form-control" value={user?.email || ''} disabled /></div>
        {field(form, setForm, 'phone', 'Phone Number', { half: true, type: 'tel' })}
        {field(form, setForm, 'city', 'City', { half: true })}
        {field(form, setForm, 'address', 'Address')}
        {field(form, setForm, 'postal_code', 'Postal Code', { half: true })}
      </div>
      <button className="btn-az mt-4" disabled={busy}>{busy ? 'Saving…' : 'Save Profile'}</button>
    </form>
    <form onSubmit={changePw} className="summary-box mb-4" style={{ position: 'static' }}>
      <h3 className="h5 mb-3">Change Password</h3>
      <div className="row g-3">
        <div className="col-md-4"><label className="form-label">Current Password</label>
          <input className="form-control" type="password" required value={pw.current_password} onChange={e => setPw({ ...pw, current_password: e.target.value })} /></div>
        <div className="col-md-4"><label className="form-label">New Password</label>
          <input className="form-control" type="password" required minLength={8} value={pw.new_password} onChange={e => setPw({ ...pw, new_password: e.target.value })} /></div>
        <div className="col-md-4"><label className="form-label">Confirm New Password</label>
          <input className="form-control" type="password" required value={pw.confirm} onChange={e => setPw({ ...pw, confirm: e.target.value })} /></div>
      </div>
      <button className="btn-az btn-outline-az mt-4">Change Password</button>
    </form>
    <div className="summary-box" style={{ position: 'static' }}>
      <h3 className="h5 mb-3">Saved Addresses</h3>
      {addrError && <div className="alert alert-warning">{addrError}</div>}
      {!addresses ? <Spinner /> : addresses.length ? addresses.map(a => <div key={a.id} className="border p-3 mb-2 d-flex justify-content-between flex-wrap gap-2 bg-white">
        <div><b>{a.label || 'Address'}</b> — {a.full_name}, {a.phone}<br /><small className="text-muted">{a.address}, {a.city} {a.postal_code || ''}</small></div>
        <div><button className="btn btn-sm btn-outline-dark me-2" onClick={() => { setAddr(a); setEditId(a.id); }}>Edit</button>
        <button className="btn btn-sm btn-outline-danger" onClick={async () => { try { await api(`/addresses/${a.id}`, { method: 'DELETE' }); toast('Address deleted.'); loadAddresses(); } catch (e) { toast(e.message, 'error'); } }}>Delete</button></div>
      </div>) : <p className="text-muted">No saved addresses yet.</p>}
      <form onSubmit={saveAddress} className="mt-4"><h4 className="h6">{editId ? 'Edit Address' : 'Add New Address'}</h4>
        <div className="row g-3">
          {field(addr, setAddr, 'label', 'Label', { half: true, placeholder: 'Home / Office' })}
          {field(addr, setAddr, 'full_name', 'Full Name', { half: true, required: true })}
          {field(addr, setAddr, 'phone', 'Phone', { half: true, required: true, type: 'tel' })}
          {field(addr, setAddr, 'city', 'City', { half: true, required: true })}
          {field(addr, setAddr, 'address', 'Address', { required: true })}
          {field(addr, setAddr, 'postal_code', 'Postal Code', { half: true })}
        </div>
        <button className="btn-az mt-3">{editId ? 'Update Address' : 'Save Address'}</button>
        {editId && <button type="button" className="btn-az btn-outline-az ms-2" onClick={() => { setEditId(null); setAddr({ label: 'Home', full_name: '', phone: '', address: '', city: '', postal_code: '' }); }}>Cancel</button>}
      </form>
    </div>
  </AccountShell>;
}
const STEPS = ['pending', 'confirmed', 'shipped', 'delivered'];
export function MyOrders() {
  const [orders, setOrders] = useState(null); const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null); const { toast } = useToast();
  const load = () => { setOrders(null); setError(''); api('/orders/mine').then(setOrders).catch(e => setError(e.message)); };
  useEffect(load, []);
  const cancel = async o => {
    if (!confirm(`Cancel order ${o.order_number}?`)) return;
    try { await api(`/orders/mine/${o.id}/cancel`, { method: 'POST' }); toast('Order cancelled.'); load(); }
    catch (e) { toast(e.message, 'error'); }
  };
  return <AccountShell title="My Orders">
    {error ? <ErrorState message={error} onRetry={load} /> : !orders ? <Spinner />
    : !orders.length ? <EmptyState icon="📦" title="No orders yet" text="Your orders will appear here after checkout." action={<Link className="btn-az" to="/shop">Start Shopping</Link>} />
    : orders.map(o => <div key={o.id} className="border p-4 mb-3 bg-white">
        <div className="d-flex justify-content-between flex-wrap gap-2">
          <div><b>{o.order_number}</b><br /><small className="text-muted">{o.created_at ? new Date(o.created_at).toLocaleString('en-PK') : ''} · {o.items?.length || 0} item(s)</small></div>
          <div className="text-end"><StatusBadge status={o.status} /><div className="fw-bold mt-1">{fmt(o.total)}</div></div>
        </div>
        {o.status !== 'cancelled' ? <div className="timeline">
          {STEPS.map((s, i) => <div key={s} className={`t-step ${STEPS.indexOf(o.status) >= i ? 'done' : ''}`}>{s}</div>)}
        </div> : <p className="text-danger mt-3 mb-0">This order was cancelled.</p>}
        <div className="d-flex gap-2 flex-wrap mt-2">
          <button className="btn btn-sm btn-outline-dark" onClick={() => setOpenId(openId === o.id ? null : o.id)}>{openId === o.id ? 'Hide Details' : 'View Details'}</button>
          {['pending', 'confirmed'].includes(o.status) && <button className="btn btn-sm btn-outline-danger" onClick={() => cancel(o)}>Cancel Order</button>}
        </div>
        {openId === o.id && <div className="mt-3 border-top pt-3">
          <p className="small text-muted">{o.customer_name} · {o.phone}<br />{o.address}, {o.city} {o.postal_code || ''}<br />
          Payment: {o.payment_method === 'cod' ? 'Cash on Delivery' : o.payment_method}</p>
          {o.items?.map((i, x) => <div key={x} className="d-flex gap-3 py-2 border-top">
            <img src={imgUrl(i.image)} alt={i.name} style={{ width: 48, height: 60, objectFit: 'cover' }} loading="lazy" />
            <div className="flex-grow-1"><b>{i.name}</b><br /><small className="text-muted">{[i.size && `Size ${i.size}`, i.color, `× ${i.quantity}`].filter(Boolean).join(' · ')}</small></div>
            <b>{fmt(i.line_total ?? i.unit_price * i.quantity)}</b></div>)}
          <div className="summary-row"><span>Subtotal</span><span>{fmt(o.subtotal)}</span></div>
          {o.discount > 0 && <div className="summary-row text-danger"><span>Discount</span><span>− {fmt(o.discount)}</span></div>}
          <div className="summary-row"><span>Delivery</span><span>{o.delivery_fee ? fmt(o.delivery_fee) : 'FREE'}</span></div>
          <div className="summary-row fw-bold"><span>Total</span><span>{fmt(o.total)}</span></div>
        </div>}
      </div>)}
  </AccountShell>;
}
export function WishlistPage() {
  const { items, remove } = useWishlist(); const { toast } = useToast();
  return <AccountShell title="My Wishlist">
    {!items.length ? <EmptyState icon="♡" title="Your wishlist is empty" text="Tap the heart on any product to save it here." action={<Link className="btn-az" to="/shop">Browse Products</Link>} />
    : items.map(p => <div key={p.id} className="d-flex gap-3 border p-3 mb-3 bg-white flex-wrap align-items-center">
        <Link to={`/product/${p.slug}`}><img src={imgUrl(p.images?.[0])} alt={p.name} style={{ width: 72, height: 92, objectFit: 'cover' }} loading="lazy" /></Link>
        <div className="flex-grow-1"><Link to={`/product/${p.slug}`}><b>{p.name}</b></Link>
          <div className="text-muted small">{p.category} · {p.stock ? 'In stock' : 'Out of stock'}</div>
          <b>{fmt(p.sale_price ?? p.price)}</b></div>
        <Link className="btn-az" to={`/product/${p.slug}`}>View Product</Link>
        <button className="btn btn-outline-danger" onClick={() => { remove(p.id); toast('Removed from wishlist.'); }}>Remove</button>
      </div>)}
  </AccountShell>;
}
