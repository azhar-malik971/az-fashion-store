import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, fmt, effectivePrice, imgUrl } from '../services/api';
import { EmptyState, Spinner, StatusBadge, useTitle } from '../components/Common';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function Summary({ showItems = false }) {
  const { items, subtotal, discount, delivery, total, settings } = useCart();
  return <div className="summary-box">
    <h3 className="h5 mb-3">Order Summary</h3>
    {showItems && items.map((i, x) => <div key={x} className="d-flex gap-3 py-2 border-bottom">
      <img src={imgUrl(i.image)} alt={i.name} style={{ width: 52, height: 66, objectFit: 'cover' }} loading="lazy" />
      <div className="flex-grow-1 small"><b>{i.name}</b><br /><span className="text-muted">{[i.size && `Size ${i.size}`, i.color, `× ${i.quantity}`].filter(Boolean).join(' · ')}</span></div>
      <b className="small">{fmt(effectivePrice(i) * i.quantity)}</b></div>)}
    <div className="summary-row mt-2"><span>Subtotal</span><span>{fmt(subtotal)}</span></div>
    {discount > 0 && <div className="summary-row text-danger"><span>Discount</span><span>− {fmt(discount)}</span></div>}
    <div className="summary-row"><span>Delivery</span><span>{delivery === 0 ? <b className="text-success">FREE</b> : fmt(delivery)}</span></div>
    {delivery > 0 && <small className="text-muted">Free delivery on orders over {fmt(settings.free_delivery_threshold || 5000)}.</small>}
    <hr /><div className="summary-row fs-5"><b>Total</b><b>{fmt(total)}</b></div>
    <small className="text-muted">Final prices and stock are verified on the server when you place the order.</small>
  </div>;
}
export function Cart() {
  useTitle('Shopping Cart');
  const { items, updateQty, remove } = useCart(); const { toast } = useToast();
  return <>
    <div className="page-hero"><div className="container"><div className="eyebrow">Your Bag</div><h1 className="mt-2">Shopping Cart</h1></div></div>
    <div className="container section-sm">
      {!items.length ? <EmptyState icon="🛍" title="Your cart is empty" text="Beautiful things are waiting for you in the shop." action={<Link className="btn-az" to="/shop">Start Shopping</Link>} />
      : <div className="row g-5"><div className="col-lg-8">
        {items.map((i, x) => <div key={x} className="d-flex gap-3 py-4 border-bottom flex-wrap">
          <Link to={`/product/${i.slug}`}><img className="cart-img" src={imgUrl(i.image)} alt={i.name} loading="lazy" /></Link>
          <div className="flex-grow-1" style={{ minWidth: 180 }}>
            <Link to={`/product/${i.slug}`}><b>{i.name}</b></Link>
            <div className="text-muted small mt-1">{[i.size && `Size: ${i.size}`, i.color && `Color: ${i.color}`].filter(Boolean).join(' · ') || 'Standard'}</div>
            <div className="price mt-2">{i.sale_price != null && Number(i.sale_price) < i.price && <span className="price-old">{fmt(i.price)}</span>}{fmt(effectivePrice(i))}</div>
            <button className="btn btn-link text-danger p-0 mt-2" onClick={() => { remove(i); toast('Removed from cart.'); }}>Remove</button>
          </div>
          <div className="text-end">
            <span className="qty-box"><button aria-label="Decrease" onClick={() => updateQty(i, i.quantity - 1)}>−</button>
              <input type="number" min="1" value={i.quantity} onChange={e => updateQty(i, Number(e.target.value) || 1)} aria-label="Quantity" />
              <button aria-label="Increase" onClick={() => updateQty(i, i.quantity + 1)}>+</button></span>
            <div className="fw-bold mt-3">{fmt(effectivePrice(i) * i.quantity)}</div>
          </div>
        </div>)}
        <Link className="btn-az btn-outline-az mt-4" to="/shop">← Continue Shopping</Link>
      </div>
      <div className="col-lg-4"><Summary />
        <Link className="btn-az btn-gold w-100 mt-3" to="/checkout">Proceed to Checkout</Link>
      </div></div>}
    </div></>;
}

export function Checkout() {
  useTitle('Checkout');
  const { items, clear } = useCart(); const { user } = useAuth(); const nav = useNavigate(); const { toast } = useToast();
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', address: '', city: '', postal_code: '', notes: '' });
  const [payment, setPayment] = useState('cod'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const idemRef = useRef(crypto.randomUUID ? crypto.randomUUID() : `order-${Date.now()}-${Math.random()}`);
  useEffect(() => {
    if (user) setForm(f => ({ ...f, full_name: user.full_name || '', phone: user.phone || '', email: user.email || '', address: user.address || '', city: user.city || '', postal_code: user.postal_code || '' }));
  }, [user?.id]);
  if (!items.length && !busy) return <div className="container section"><EmptyState icon="🛍" title="Your cart is empty" text="Add something you love before checkout." action={<Link className="btn-az" to="/shop">Shop Now</Link>} /></div>;
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const submit = async e => {
    e.preventDefault();
    if (payment === 'online') { setError('Online payment is not configured yet. Please choose Cash on Delivery or WhatsApp Order.'); return; }
    setBusy(true); setError('');
    try {
      const data = await api('/orders', { method: 'POST', body: {
        customer: form, payment_method: payment, idempotency_key: idemRef.current,
        items: items.map(i => ({ product_id: i.product_id, size: i.size, color: i.color, quantity: i.quantity }))
      }});
      clear();
      if (payment === 'whatsapp' && data.whatsapp_url) window.open(data.whatsapp_url, '_blank', 'noopener');
      nav(`/order-confirmation/${data.order.order_number}`, { state: { order: data.order, whatsapp_url: data.whatsapp_url } });
    } catch (err) { setError(err.message); toast(err.message, 'error'); }
    finally { setBusy(false); }
  };
  const field = (k, label, props = {}) => <div className={props.half ? 'col-md-6' : 'col-12'}>
    <label className="form-label" htmlFor={k}>{label}</label>
    <input id={k} className="form-control" value={form[k]} onChange={e => set(k, e.target.value)} {...props} half={undefined} /></div>;
  return <>
    <div className="page-hero"><div className="container"><div className="eyebrow">Almost Yours</div><h1 className="mt-2">Checkout</h1></div></div>
    <div className="container section-sm"><form onSubmit={submit}><div className="row g-5">
      <div className="col-lg-7">
        <h2 className="h4 mb-4">Delivery Information</h2>
        <div className="row g-3">
          {field('full_name', 'Full Name *', { required: true, half: true, placeholder: 'e.g. Muhammad Azhar' })}
          {field('phone', 'Phone Number *', { required: true, half: true, type: 'tel', pattern: '[0-9+\\- ]{10,15}', title: 'Enter a valid phone number', placeholder: '03XX-XXXXXXX' })}
          {field('email', 'Email *', { required: true, type: 'email', placeholder: 'you@example.com' })}
          {field('address', 'Delivery Address *', { required: true, placeholder: 'House, street, area' })}
          {field('city', 'City *', { required: true, half: true, placeholder: 'e.g. Lahore' })}
          {field('postal_code', 'Postal Code', { half: true, placeholder: '54000' })}
          <div className="col-12"><label className="form-label" htmlFor="notes">Additional Instructions</label>
            <textarea id="notes" className="form-control" rows="3" value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Anything our rider should know…" /></div>
        </div>
        <h2 className="h4 mt-5 mb-3">Payment Method</h2>
        {[
          ['cod', '💵 Cash on Delivery', 'Pay in cash when your order arrives.'],
          ['whatsapp', '💬 WhatsApp Order', 'Order is saved first, then WhatsApp opens with your order details to confirm with us.'],
          ['online', '💳 Online Payment', 'Card / online payment — available once a payment provider is configured.']
        ].map(([v, label, desc]) => <label key={v} className="d-flex gap-3 border p-3 mb-2" style={{ cursor: 'pointer', borderColor: payment === v ? 'var(--gold)' : undefined }}>
          <input type="radio" name="payment" className="form-check-input mt-1" checked={payment === v} onChange={() => setPayment(v)} />
          <span><b>{label}</b><br /><small className="text-muted">{desc}</small></span></label>)}
        {payment === 'online' && <div className="alert alert-warning">Online payment is not configured yet, so it cannot be used. Please choose Cash on Delivery or WhatsApp Order — no payment details are collected here.</div>}
        {error && <div className="alert alert-danger mt-3">{error}</div>}
      </div>
      <div className="col-lg-5"><Summary showItems />
        <button className="btn-az btn-gold w-100 mt-3" disabled={busy || payment === 'online'} type="submit">
          {busy ? 'Placing your order…' : payment === 'whatsapp' ? 'Place Order & Open WhatsApp' : 'Place Order'}</button>
        <p className="small text-muted mt-3 text-center">By placing an order you agree to our <Link to="/terms">Terms</Link> and <Link to="/returns">Return Policy</Link>.</p>
      </div>
    </div></form></div></>;
}

export function OrderConfirmation() {
  useTitle('Order Confirmation');
  const { orderNumber } = useParams(); const loc = useLocation(); const [params] = useSearchParams();
  const [order, setOrder] = useState(loc.state?.order || null);
  const [phone, setPhone] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const whatsappUrl = loc.state?.whatsapp_url;
  const track = async e => {
    e?.preventDefault(); setBusy(true); setError('');
    try { setOrder(await api(`/orders/track/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(phone)}`)); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  useEffect(() => { const ph = params.get('phone'); if (!order && ph) { setPhone(ph); api(`/orders/track/${encodeURIComponent(orderNumber)}?phone=${encodeURIComponent(ph)}`).then(setOrder).catch(e => setError(e.message)); } }, []);
  return <div className="container section"><div className="col-lg-8 mx-auto">
    <div className="text-center">
      <div style={{ fontSize: '3.5rem', color: 'var(--gold)' }}>✓</div>
      <div className="eyebrow">Thank You</div>
      <h1 className="mt-2">Order Confirmed</h1>
      <p className="text-muted">Your order number is <b className="text-dark">{orderNumber}</b>. Keep it safe for tracking.</p>
      {whatsappUrl && <a className="btn-az btn-gold" href={whatsappUrl} target="_blank" rel="noreferrer">Confirm on WhatsApp</a>}
    </div>
    {!order ? <form className="summary-box mt-5" style={{ position: 'static' }} onSubmit={track}>
        <h3 className="h5">View Order Details</h3>
        <p className="text-muted small">Enter the phone number used for this order to view and track it.</p>
        <label className="form-label">Phone Number</label>
        <div className="d-flex gap-2"><input className="form-control" required value={phone} onChange={e => setPhone(e.target.value)} placeholder="03XX-XXXXXXX" />
        <button className="btn-az" disabled={busy}>{busy ? 'Checking…' : 'Track'}</button></div>
        {error && <div className="alert alert-danger mt-3">{error}</div>}
      </form>
    : <div className="summary-box mt-5" style={{ position: 'static' }}>
        <div className="d-flex justify-content-between flex-wrap gap-2"><h3 className="h5 mb-0">Order {order.order_number}</h3><StatusBadge status={order.status} /></div>
        <p className="text-muted small mt-2">{order.customer_name} · {order.phone}<br />{order.address}, {order.city} {order.postal_code || ''}<br />
        Payment: {order.payment_method === 'cod' ? 'Cash on Delivery' : order.payment_method} · {order.created_at ? new Date(order.created_at).toLocaleString('en-PK') : ''}</p>
        {order.items?.map((i, x) => <div key={x} className="d-flex gap-3 py-2 border-top">
          <img src={imgUrl(i.image)} alt={i.name} style={{ width: 52, height: 66, objectFit: 'cover' }} loading="lazy" />
          <div className="flex-grow-1"><b>{i.name}</b><br /><small className="text-muted">{[i.size && `Size ${i.size}`, i.color, `× ${i.quantity}`].filter(Boolean).join(' · ')}</small></div>
          <b>{fmt(i.line_total ?? i.unit_price * i.quantity)}</b></div>)}
        <div className="summary-row mt-3"><span>Subtotal</span><span>{fmt(order.subtotal)}</span></div>
        {order.discount > 0 && <div className="summary-row text-danger"><span>Discount</span><span>− {fmt(order.discount)}</span></div>}
        <div className="summary-row"><span>Delivery</span><span>{order.delivery_fee ? fmt(order.delivery_fee) : 'FREE'}</span></div>
        <hr /><div className="summary-row fs-5"><b>Total to Pay</b><b>{fmt(order.total)}</b></div>
      </div>}
    <div className="text-center mt-5 d-flex justify-content-center gap-3 flex-wrap">
      <Link className="btn-az" to="/shop">Continue Shopping</Link>
      <Link className="btn-az btn-outline-az" to="/account/orders">My Orders</Link>
    </div>
  </div></div>;
}
