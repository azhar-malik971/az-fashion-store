import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { api, fmt, imgUrl, qs } from '../services/api';
import { Spinner, ErrorState, EmptyState, StatusBadge, RatingStars, useTitle } from '../components/Common';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const NAV = [['/admin', '📊 Overview'], ['/admin/products', '👗 Products'], ['/admin/orders', '📦 Orders'], ['/admin/customers', '👥 Customers'],
  ['/admin/inventory', '🏬 Inventory'], ['/admin/reports', '📈 Reports'], ['/admin/inquiries', '✉ Inquiries'], ['/admin/reviews', '★ Reviews'], ['/admin/settings', '⚙ Settings']];
export function AdminLayout() {
  const { user, logout } = useAuth(); const nav = useNavigate(); const [open, setOpen] = useState(false);
  return <div className="admin-wrap">
    <aside className={`admin-side ${open ? 'open' : ''}`}>
      <Link className="logo text-white d-block mb-1" to="/">AZ <span>FASHION</span><small>Admin Dashboard</small></Link>
      <p className="small mt-3" style={{ color: '#999' }}>{user?.full_name}<br />{user?.email}</p><hr style={{ borderColor: '#333' }} />
      {NAV.map(([to, l]) => <NavLink key={to} end={to === '/admin'} to={to} onClick={() => setOpen(false)} className={({ isActive }) => isActive ? 'active' : ''}>{l}</NavLink>)}
      <hr style={{ borderColor: '#333' }} />
      <Link to="/">← View Store</Link>
      <a href="#" onClick={e => { e.preventDefault(); logout(); nav('/'); }}>Logout</a>
    </aside>
    <main className="admin-main">
      <button className="btn btn-dark d-lg-none mb-3" onClick={() => setOpen(!open)}>☰ Admin Menu</button>
      <Outlet />
    </main>
  </div>;
}
function useFetch(path, deps = []) {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const load = () => { setData(null); setError(''); api(path).then(setData).catch(e => setError(e.message)); };
  useEffect(load, deps);
  return { data, error, load, setData };
}
const Head = ({ title, sub }) => { useTitle(`Admin · ${title}`); return <div className="mb-4"><div className="eyebrow">AZ Fashion Store Admin</div><h1 className="h2 mt-1">{title}</h1>{sub && <p className="text-muted mb-0">{sub}</p>}</div>; };

export function AdminDashboard() {
  const { data, error, load } = useFetch('/admin/stats');
  if (error) return <><Head title="Overview" /><ErrorState message={error} onRetry={load} /></>;
  if (!data) return <><Head title="Overview" /><Spinner /></>;
  const cards = [['Total Orders', data.total_orders], ['Total Products', data.total_products], ['Total Customers', data.total_customers],
    ['Total Revenue', fmt(data.total_revenue)], ['Pending Orders', data.pending_orders], ['Completed Orders', data.completed_orders]];
  return <><Head title="Overview" sub="Your store at a glance." />
    <div className="row g-3">{cards.map(([l, v]) => <div key={l} className="col-6 col-xl-2 col-md-4"><div className="stat-card">
      <div className="eyebrow" style={{ fontSize: '.62rem' }}>{l}</div><div className="num mt-2">{v ?? 0}</div></div></div>)}</div>
    <div className="row g-4 mt-2">
      <div className="col-lg-7"><div className="stat-card"><div className="d-flex justify-content-between"><h3 className="h5">Recent Orders</h3><Link to="/admin/orders">View all →</Link></div>
        <div className="table-responsive"><table className="table table-az align-middle mb-0"><thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>{(data.recent_orders || []).map(o => <tr key={o.id}><td><b>{o.order_number}</b></td><td>{o.customer_name}</td><td>{fmt(o.total)}</td><td><StatusBadge status={o.status} /></td></tr>)}
        {!data.recent_orders?.length && <tr><td colSpan="4" className="text-muted">No orders yet.</td></tr>}</tbody></table></div></div></div>
      <div className="col-lg-5"><div className="stat-card"><div className="d-flex justify-content-between"><h3 className="h5">⚠ Low Stock</h3><Link to="/admin/inventory">Inventory →</Link></div>
        {(data.low_stock || []).map(p => <div key={p.id} className="d-flex justify-content-between border-bottom py-2">
          <span>{p.name}</span><b className={p.stock === 0 ? 'text-danger' : 'text-warning'}>{p.stock} left</b></div>)}
        {!data.low_stock?.length && <p className="text-muted mb-0">All products are well stocked.</p>}</div></div>
    </div></>;
}

const emptyProduct = { name: '', slug: '', description: '', category: '', category_slug: '', gender: 'men', price: '', sale_price: '', sizes: 'S, M, L, XL', colors: 'Black, White', stock: 10, sku: '', status: 'active', is_new: false, is_best_seller: false, images: '' };
export function AdminProducts() {
  const { data, error, load } = useFetch('/admin/products');
  const [form, setForm] = useState(null); const [busy, setBusy] = useState(false); const [uploading, setUploading] = useState(false);
  const { toast } = useToast();
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const edit = p => setForm({ ...p, sizes: (p.sizes || []).join(', '), colors: (p.colors || []).join(', '), images: (p.images || []).join('\n'), sale_price: p.sale_price ?? '' });
  const upload = async e => {
    const file = e.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/')) return toast('Please choose an image file.', 'error');
    if (file.size > 5 * 1024 * 1024) return toast('Image must be under 5 MB.', 'error');
    setUploading(true);
    try { const fd = new FormData(); fd.append('image', file); const d = await api('/admin/upload', { method: 'POST', body: fd });
      setForm(f => ({ ...f, images: [f.images, d.url].filter(Boolean).join('\n') })); toast('Image uploaded.'); }
    catch (err) { toast(err.message, 'error'); } finally { setUploading(false); e.target.value = ''; }
  };
  const save = async e => { e.preventDefault(); setBusy(true);
    const payload = { ...form, price: Number(form.price), sale_price: form.sale_price === '' ? null : Number(form.sale_price), stock: Number(form.stock),
      sizes: String(form.sizes).split(',').map(s => s.trim()).filter(Boolean), colors: String(form.colors).split(',').map(s => s.trim()).filter(Boolean),
      images: String(form.images).split('\n').map(s => s.trim()).filter(Boolean) };
    try {
      if (form.id) await api(`/admin/products/${form.id}`, { method: 'PUT', body: payload });
      else await api('/admin/products', { method: 'POST', body: payload });
      toast(form.id ? 'Product updated.' : 'Product added.'); setForm(null); load();
    } catch (err) { toast(err.message, 'error'); } finally { setBusy(false); } };
  const act = async (fn, msg) => { try { await fn(); toast(msg); load(); } catch (e) { toast(e.message, 'error'); } };
  const f = (k, label, props = {}) => <div className={props.half ? 'col-md-6' : props.third ? 'col-md-4' : 'col-12'}>
    <label className="form-label">{label}</label>
    {props.textarea ? <textarea className="form-control" rows={props.rows || 3} value={form[k] ?? ''} onChange={e => set(k, e.target.value)} {...props} textarea={undefined} half={undefined} third={undefined} />
    : props.options ? <select className="form-select" value={form[k]} onChange={e => set(k, e.target.value)}>{props.options.map(o => <option key={o} value={o}>{o}</option>)}</select>
    : <input className="form-control" value={form[k] ?? ''} onChange={e => set(k, e.target.value)} {...props} half={undefined} third={undefined} />}</div>;
  return <><Head title="Products" sub="Add, edit, price and stock your catalogue." />
    <button className="btn-az mb-4" onClick={() => setForm({ ...emptyProduct })}>+ Add Product</button>
    {form && <form onSubmit={save} className="stat-card mb-4"><h3 className="h5 mb-3">{form.id ? `Edit: ${form.name}` : 'New Product'}</h3>
      <div className="row g-3">
        {f('name', 'Product Name *', { required: true, half: true })}
        {f('sku', 'SKU', { half: true, placeholder: 'AZ-MEN-001' })}
        {f('description', 'Description', { textarea: true, rows: 3 })}
        {f('gender', 'Collection', { options: ['men', 'women', 'kids'], third: true })}
        {f('category', 'Category Name', { third: true, placeholder: 'T-Shirts' })}
        {f('category_slug', 'Category Slug', { third: true, placeholder: 't-shirts' })}
        {f('price', 'Regular Price (Rs.) *', { required: true, type: 'number', min: 1, third: true })}
        {f('sale_price', 'Sale Price (Rs., optional)', { type: 'number', min: 0, third: true })}
        {f('stock', 'Stock Quantity', { type: 'number', min: 0, third: true })}
        {f('sizes', 'Sizes (comma separated)', { half: true })}
        {f('colors', 'Colors (comma separated)', { half: true })}
        {f('status', 'Status', { options: ['active', 'inactive'], third: true })}
        <div className="col-md-4 d-flex align-items-end gap-4 pb-2">
          <label className="form-check"><input className="form-check-input" type="checkbox" checked={!!form.is_new} onChange={e => set('is_new', e.target.checked)} /> New arrival</label>
          <label className="form-check"><input className="form-check-input" type="checkbox" checked={!!form.is_best_seller} onChange={e => set('is_best_seller', e.target.checked)} /> Best seller</label>
        </div>
        {f('images', 'Image URLs (one per line)', { textarea: true, rows: 3, placeholder: 'https://…' })}
        <div className="col-12">
          <label className="form-label">Or Upload an Image (max 5 MB)</label>
          <input className="form-control" type="file" accept="image/*" onChange={upload} disabled={uploading} />
          {uploading && <small className="text-muted">Uploading…</small>}
          <div className="d-flex gap-2 mt-3 flex-wrap">{String(form.images || '').split('\n').filter(Boolean).map((src, i) =>
            <img key={i} src={imgUrl(src.trim())} alt={`Product preview ${i + 1}`} style={{ width: 76, height: 96, objectFit: 'cover' }} />)}</div>
        </div>
      </div>
      <div className="mt-4 d-flex gap-2"><button className="btn-az" disabled={busy}>{busy ? 'Saving…' : 'Save Product'}</button>
        <button type="button" className="btn-az btn-outline-az" onClick={() => setForm(null)}>Cancel</button></div>
    </form>}
    {error ? <ErrorState message={error} onRetry={load} /> : !data ? <Spinner /> : !data.length ? <EmptyState title="No products yet" text="Add your first product above." />
    : <div className="table-responsive stat-card p-0"><table className="table table-az align-middle mb-0">
      <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{data.map(p => <tr key={p.id}>
        <td><div className="d-flex align-items-center gap-3"><img src={imgUrl(p.images?.[0])} alt={p.name} loading="lazy" style={{ width: 46, height: 58, objectFit: 'cover' }} />
          <div><b>{p.name}</b><br /><small className="text-muted">{p.sku} · {p.gender}</small></div></div></td>
        <td>{p.category}</td>
        <td>{p.sale_price ? <><span className="price-old">{fmt(p.price)}</span><span className="price-sale fw-bold">{fmt(p.sale_price)}</span></> : fmt(p.price)}</td>
        <td><b className={p.stock === 0 ? 'text-danger' : p.stock <= 5 ? 'text-warning' : ''}>{p.stock}</b></td>
        <td><StatusBadge status={p.status} /></td>
        <td><div className="d-flex gap-1 flex-wrap">
          <button className="btn btn-sm btn-outline-dark" onClick={() => { edit(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>
          <button className="btn btn-sm btn-outline-secondary" onClick={() => act(() => api(`/admin/products/${p.id}`, { method: 'PUT', body: { ...p, status: p.status === 'active' ? 'inactive' : 'active' } }), p.status === 'active' ? 'Product deactivated.' : 'Product activated.')}>{p.status === 'active' ? 'Deactivate' : 'Activate'}</button>
          <button className="btn btn-sm btn-outline-danger" onClick={() => confirm(`Delete "${p.name}"?`) && act(() => api(`/admin/products/${p.id}`, { method: 'DELETE' }), 'Product deleted.')}>Delete</button>
        </div></td></tr>)}</tbody></table></div>}
  </>;
}

export function AdminOrders() {
  const [search, setSearch] = useState(''); const [status, setStatus] = useState('');
  const { data, error, load } = useFetch(`/admin/orders${qs({ search, status })}`, [search, status]);
  const [detail, setDetail] = useState(null); const { toast } = useToast();
  const act = async (fn, msg) => { try { await fn(); toast(msg); load(); if (detail) setDetail(await api(`/admin/orders/${detail.id}`)); } catch (e) { toast(e.message, 'error'); } };
  const printInvoice = o => { setDetail(o); setTimeout(() => window.print(), 150); };
  return <><Head title="Orders" sub="Search, update status, cancel and print invoices." />
    <div className="d-flex flex-wrap gap-2 mb-4">
      <input className="form-control" style={{ maxWidth: 320 }} placeholder="Search order no, name, phone…" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search orders" />
      <select className="form-select w-auto" value={status} onChange={e => setStatus(e.target.value)} aria-label="Filter by status">
        <option value="">All statuses</option>{['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
      </select>
    </div>
    {detail && <div className="stat-card mb-4">
      <div className="d-flex justify-content-between flex-wrap gap-2"><h3 className="h5">Order {detail.order_number}</h3><StatusBadge status={detail.status} /></div>
      <p className="small text-muted">{detail.customer_name} · {detail.phone} · {detail.email}<br />{detail.address}, {detail.city} {detail.postal_code || ''}
        {detail.notes && <><br />Note: {detail.notes}</>}<br />Payment: {detail.payment_method} · {detail.created_at ? new Date(detail.created_at).toLocaleString('en-PK') : ''}</p>
      {detail.items?.map((i, x) => <div key={x} className="d-flex gap-3 py-2 border-top">
        <img src={imgUrl(i.image)} alt={i.name} style={{ width: 46, height: 58, objectFit: 'cover' }} />
        <div className="flex-grow-1"><b>{i.name}</b><br /><small className="text-muted">{[i.size && `Size ${i.size}`, i.color, `× ${i.quantity}`, fmt(i.unit_price)].filter(Boolean).join(' · ')}</small></div>
        <b>{fmt(i.line_total ?? i.unit_price * i.quantity)}</b></div>)}
      <div className="summary-row"><span>Subtotal</span><span>{fmt(detail.subtotal)}</span></div>
      {detail.discount > 0 && <div className="summary-row text-danger"><span>Discount</span><span>− {fmt(detail.discount)}</span></div>}
      <div className="summary-row"><span>Delivery</span><span>{detail.delivery_fee ? fmt(detail.delivery_fee) : 'FREE'}</span></div>
      <div className="summary-row fw-bold fs-5"><span>Total</span><span>{fmt(detail.total)}</span></div>
      <div className="d-flex flex-wrap gap-2 mt-3 align-items-center">
        <label className="form-label mb-0">Update Status</label>
        <select className="form-select w-auto" value={detail.status} onChange={e => act(() => api(`/admin/orders/${detail.id}/status`, { method: 'PUT', body: { status: e.target.value } }), 'Order status updated.')}>
          {['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        {detail.status !== 'cancelled' && <button className="btn btn-outline-danger" onClick={() => confirm('Cancel this order and restore stock?') && act(() => api(`/admin/orders/${detail.id}/cancel`, { method: 'POST' }), 'Order cancelled, stock restored.')}>Cancel Order</button>}
        <button className="btn btn-dark" onClick={() => printInvoice(detail)}>🖨 Print Invoice</button>
        <button className="btn btn-outline-secondary" onClick={() => setDetail(null)}>Close</button>
      </div>
      <div className="invoice">
        <h1 style={{ fontFamily: 'Georgia' }}>AZ Fashion Store</h1><p>Invoice · Order {detail.order_number}</p><hr />
        <p><b>{detail.customer_name}</b><br />{detail.phone} · {detail.email}<br />{detail.address}, {detail.city} {detail.postal_code || ''}</p>
        <table className="table"><thead><tr><th>Item</th><th>Size/Color</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
        <tbody>{detail.items?.map((i, x) => <tr key={x}><td>{i.name}</td><td>{[i.size, i.color].filter(Boolean).join(' / ')}</td><td>{i.quantity}</td><td>{fmt(i.unit_price)}</td><td>{fmt(i.line_total ?? i.unit_price * i.quantity)}</td></tr>)}</tbody></table>
        <p>Subtotal: {fmt(detail.subtotal)}<br />Discount: − {fmt(detail.discount || 0)}<br />Delivery: {fmt(detail.delivery_fee || 0)}<br /><b>Total: {fmt(detail.total)}</b></p>
        <p>Payment: {detail.payment_method === 'cod' ? 'Cash on Delivery' : detail.payment_method}. Thank you for shopping with AZ Fashion Store!</p>
      </div>
    </div>}
    {error ? <ErrorState message={error} onRetry={load} /> : !data ? <Spinner /> : !data.length ? <EmptyState title="No orders found" />
    : <div className="table-responsive stat-card p-0"><table className="table table-az align-middle mb-0">
      <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Payment</th><th>Total</th><th>Status</th><th></th></tr></thead>
      <tbody>{data.map(o => <tr key={o.id}><td><b>{o.order_number}</b></td><td>{o.customer_name}<br /><small className="text-muted">{o.phone}</small></td>
        <td>{o.created_at ? new Date(o.created_at).toLocaleDateString('en-PK') : ''}</td><td>{o.payment_method}</td><td>{fmt(o.total)}</td>
        <td><StatusBadge status={o.status} /></td>
        <td><button className="btn btn-sm btn-outline-dark" onClick={async () => { try { setDetail(await api(`/admin/orders/${o.id}`)); window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { toast(e.message, 'error'); } }}>View</button></td></tr>)}</tbody></table></div>}
  </>;
}

export function AdminCustomers() {
  const { data, error, load } = useFetch('/admin/customers');
  const [detail, setDetail] = useState(null); const { toast } = useToast();
  return <><Head title="Customers" sub="Registered customers and their order history." />
    {detail && <div className="stat-card mb-4">
      <div className="d-flex justify-content-between"><h3 className="h5">{detail.full_name || detail.customer?.full_name}</h3>
        <button className="btn btn-sm btn-outline-secondary" onClick={() => setDetail(null)}>Close</button></div>
      <p className="small text-muted">{(detail.email || detail.customer?.email)} · {(detail.phone || detail.customer?.phone) || '—'}<br />
        {[(detail.address || detail.customer?.address), (detail.city || detail.customer?.city)].filter(Boolean).join(', ')}</p>
      <h4 className="h6 mt-3">Order History</h4>
      {(detail.orders || []).length ? detail.orders.map(o => <div key={o.id} className="d-flex justify-content-between border-top py-2">
        <span><b>{o.order_number}</b> <small className="text-muted">{o.created_at ? new Date(o.created_at).toLocaleDateString('en-PK') : ''}</small></span>
        <span>{fmt(o.total)} <StatusBadge status={o.status} /></span></div>)
      : <p className="text-muted mb-0">No orders yet.</p>}
    </div>}
    {error ? <ErrorState message={error} onRetry={load} /> : !data ? <Spinner /> : !data.length ? <EmptyState title="No customers yet" />
    : <div className="table-responsive stat-card p-0"><table className="table table-az align-middle mb-0">
      <thead><tr><th>Customer</th><th>Phone</th><th>City</th><th>Role</th><th></th></tr></thead>
      <tbody>{data.map(c => <tr key={c.id}><td><b>{c.full_name}</b><br /><small className="text-muted">{c.email}</small></td>
        <td>{c.phone || '—'}</td><td>{c.city || '—'}</td><td><StatusBadge status={c.role} /></td>
        <td><button className="btn btn-sm btn-outline-dark" onClick={async () => { try { setDetail(await api(`/admin/customers/${c.id}`)); window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { toast(e.message, 'error'); } }}>View</button></td></tr>)}</tbody></table></div>}
  </>;
}

export function AdminInventory() {
  const { data, error, load } = useFetch('/admin/inventory');
  const [draft, setDraft] = useState({}); const { toast } = useToast();
  const save = async p => { try { await api(`/admin/inventory/${p.id}`, { method: 'PUT', body: { stock: Number(draft[p.id] ?? p.stock) } }); toast(`Stock updated for ${p.name}.`); load(); } catch (e) { toast(e.message, 'error'); } };
  const rows = Array.isArray(data) ? data : data?.products || [];
  return <><Head title="Inventory" sub="Update stock levels. Low stock (5 or fewer) is highlighted." />
    {error ? <ErrorState message={error} onRetry={load} /> : !data ? <Spinner /> : !rows.length ? <EmptyState title="No products in inventory" />
    : <div className="table-responsive stat-card p-0"><table className="table table-az align-middle mb-0">
      <thead><tr><th>Product</th><th>SKU</th><th>Sold</th><th>Current Stock</th><th>New Stock</th><th></th></tr></thead>
      <tbody>{rows.map(p => <tr key={p.id} style={p.stock <= 5 ? { background: '#fff7e8' } : {}}>
        <td><b>{p.name}</b>{p.stock <= 5 && <span className="badge bg-warning text-dark ms-2">{p.stock === 0 ? 'Out of stock' : 'Low stock'}</span>}</td>
        <td>{p.sku || '—'}</td><td>{p.sold_count ?? 0}</td>
        <td><b className={p.stock === 0 ? 'text-danger' : p.stock <= 5 ? 'text-warning' : ''}>{p.stock}</b></td>
        <td style={{ width: 140 }}><input className="form-control" type="number" min="0" value={draft[p.id] ?? p.stock} onChange={e => setDraft({ ...draft, [p.id]: e.target.value })} aria-label={`New stock for ${p.name}`} /></td>
        <td><button className="btn btn-sm btn-dark" onClick={() => save(p)}>Update</button></td></tr>)}</tbody></table></div>}
  </>;
}

function Bars({ title, rows }) {
  const max = Math.max(1, ...(rows || []).map(r => Number(r.revenue || 0)));
  return <div className="stat-card h-100"><h3 className="h5">{title}</h3>
    {!rows?.length ? <p className="text-muted">No sales data yet.</p> : <>
      <div className="bar-chart">{rows.map((r, i) => <div key={i} className="bar-col" title={`${r.date || r.month}: ${fmt(r.revenue)} (${r.orders} orders)`}>
        <small className="text-muted" style={{ fontSize: '.62rem' }}>{Number(r.revenue) >= 1000 ? `${Math.round(r.revenue / 1000)}k` : r.revenue}</small>
        <div className="bar" style={{ height: `${Math.max(3, (r.revenue / max) * 78)}%` }} />
        <div className="bar-label">{String(r.date || r.month || '').slice(5) || r.date || r.month}</div></div>)}</div>
      <div className="table-responsive mt-3"><table className="table table-sm mb-0"><thead><tr><th>Period</th><th>Orders</th><th>Revenue</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}><td>{r.date || r.month}</td><td>{r.orders}</td><td>{fmt(r.revenue)}</td></tr>)}</tbody></table></div></>}
  </div>;
}
export function AdminReports() {
  const { data, error, load } = useFetch('/admin/reports');
  if (error) return <><Head title="Reports" /><ErrorState message={error} onRetry={load} /></>;
  if (!data) return <><Head title="Reports" /><Spinner /></>;
  const counts = data.order_status_counts || {};
  return <><Head title="Reports" sub="Sales, revenue and best sellers." />
    <div className="row g-3 mb-4">{Object.entries(counts).map(([s, n]) => <div key={s} className="col-6 col-md-3 col-xl-2">
      <div className="stat-card"><StatusBadge status={s} /><div className="num mt-2">{n}</div></div></div>)}
      {!Object.keys(counts).length && <div className="col-12"><p className="text-muted">No order statistics yet.</p></div>}</div>
    <div className="row g-4">
      <div className="col-lg-6"><Bars title="Daily Sales" rows={data.daily} /></div>
      <div className="col-lg-6"><Bars title="Monthly Sales" rows={data.monthly} /></div>
      <div className="col-12"><div className="stat-card"><h3 className="h5 mb-3">Best-Selling Products</h3>
        {(data.best_sellers || []).length ? data.best_sellers.map((p, i) => <div key={p.id} className="d-flex align-items-center gap-3 border-top py-2">
          <b className="serif fs-4" style={{ color: 'var(--gold-d)', width: 32 }}>{i + 1}</b>
          <img src={imgUrl(p.images?.[0])} alt={p.name} style={{ width: 44, height: 56, objectFit: 'cover' }} loading="lazy" />
          <div className="flex-grow-1"><b>{p.name}</b><br /><small className="text-muted">{p.category}</small></div>
          <span>{p.sold_count ?? 0} sold</span><b>{fmt(p.sale_price ?? p.price)}</b></div>)
        : <p className="text-muted mb-0">No sales yet.</p>}</div></div>
    </div></>;
}

export function AdminInquiries() {
  const { data, error, load } = useFetch('/admin/inquiries');
  const { toast } = useToast();
  const setStatus = async (inq, status) => { try { await api(`/admin/inquiries/${inq.id}`, { method: 'PUT', body: { status } }); toast('Inquiry updated.'); load(); } catch (e) { toast(e.message, 'error'); } };
  return <><Head title="Customer Inquiries" sub="Messages from the contact page." />
    {error ? <ErrorState message={error} onRetry={load} /> : !data ? <Spinner /> : !data.length ? <EmptyState icon="✉" title="No inquiries yet" />
    : data.map(i => <div key={i.id} className="stat-card mb-3">
        <div className="d-flex justify-content-between flex-wrap gap-2"><b>{i.subject || 'Inquiry'}</b><StatusBadge status={i.status || 'new'} /></div>
        <p className="small text-muted mb-1">{i.name} · {i.email}{i.phone ? ` · ${i.phone}` : ''}{i.created_at ? ` · ${new Date(i.created_at).toLocaleString('en-PK')}` : ''}</p>
        <p>{i.message}</p>
        <div className="d-flex gap-2 flex-wrap">
          {['new', 'read', 'replied', 'closed'].map(s => <button key={s} className={`btn btn-sm ${i.status === s ? 'btn-dark' : 'btn-outline-dark'}`} onClick={() => setStatus(i, s)}>{s}</button>)}
          <a className="btn btn-sm btn-outline-secondary" href={`mailto:${i.email}?subject=${encodeURIComponent('Re: ' + (i.subject || 'AZ Fashion Store'))}`}>Reply by Email</a>
        </div></div>)}
  </>;
}

export function AdminReviews() {
  const { data, error, load } = useFetch('/admin/reviews');
  const { toast } = useToast();
  const act = async (fn, msg) => { try { await fn(); toast(msg); load(); } catch (e) { toast(e.message, 'error'); } };
  return <><Head title="Reviews" sub="Moderate customer product reviews." />
    {error ? <ErrorState message={error} onRetry={load} /> : !data ? <Spinner /> : !data.length ? <EmptyState icon="★" title="No reviews yet" />
    : data.map(r => <div key={r.id} className="stat-card mb-3">
        <div className="d-flex justify-content-between flex-wrap gap-2">
          <b>{r.user_name || 'Customer'} {r.verified_purchase && <span className="badge bg-success">✓ Verified Purchase</span>}</b>
          <StatusBadge status={r.status || 'approved'} /></div>
        <RatingStars rating={r.rating} />
        <p className="mb-1 mt-1">{r.comment}</p>
        <small className="text-muted">{r.product_name || `Product #${r.product_id}`}{r.created_at ? ` · ${new Date(r.created_at).toLocaleDateString('en-PK')}` : ''}</small>
        <div className="d-flex gap-2 mt-3 flex-wrap">
          <button className="btn btn-sm btn-outline-success" onClick={() => act(() => api(`/admin/reviews/${r.id}`, { method: 'PUT', body: { status: 'approved' } }), 'Review approved.')}>Approve</button>
          <button className="btn btn-sm btn-outline-warning" onClick={() => act(() => api(`/admin/reviews/${r.id}`, { method: 'PUT', body: { status: 'rejected' } }), 'Review rejected.')}>Reject</button>
          <button className="btn btn-sm btn-outline-danger" onClick={() => confirm('Delete this review?') && act(() => api(`/admin/reviews/${r.id}`, { method: 'DELETE' }), 'Review deleted.')}>Delete</button>
        </div></div>)}
  </>;
}

export function AdminSettings() {
  const { data, error, load } = useFetch('/admin/settings');
  const [form, setForm] = useState(null); const [busy, setBusy] = useState(false); const { toast } = useToast();
  useEffect(() => { if (data) setForm(data); }, [data]);
  if (error) return <><Head title="Store Settings" /><ErrorState message={error} onRetry={load} /></>;
  if (!form) return <><Head title="Store Settings" /><Spinner /></>;
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const save = async e => { e.preventDefault(); setBusy(true);
    try { setForm(await api('/admin/settings', { method: 'PUT', body: { ...form, delivery_fee: Number(form.delivery_fee), free_delivery_threshold: Number(form.free_delivery_threshold) } })); toast('Settings saved.'); }
    catch (err) { toast(err.message, 'error'); } finally { setBusy(false); } };
  const f = (k, label, props = {}) => <div className="col-md-6"><label className="form-label">{label}</label>
    <input className="form-control" value={form[k] ?? ''} onChange={e => set(k, e.target.value)} {...props} /></div>;
  return <><Head title="Store Settings" sub="Store identity, WhatsApp number, delivery charges and contact details." />
    <form onSubmit={save} className="stat-card"><div className="row g-3">
      {f('store_name', 'Store Name')}
      {f('whatsapp_number', 'WhatsApp Number', { placeholder: '+923436373966' })}
      {f('contact_email', 'Contact Email', { type: 'email' })}
      {f('contact_phone', 'Contact Phone')}
      {f('delivery_fee', 'Delivery Fee (Rs.)', { type: 'number', min: 0 })}
      {f('free_delivery_threshold', 'Free Delivery Above (Rs.)', { type: 'number', min: 0 })}
      <div className="col-12"><label className="form-label">Store Address</label>
        <input className="form-control" value={form.address ?? ''} onChange={e => set('address', e.target.value)} /></div>
    </div>
    <button className="btn-az mt-4" disabled={busy}>{busy ? 'Saving…' : 'Save Settings'}</button>
    <p className="small text-muted mt-3 mb-0">Policies are edited in the storefront pages (Privacy, Terms, Returns). Replace the placeholder WhatsApp number with your real store number before launch.</p>
    </form></>;
}
