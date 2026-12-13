import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { EmptyState, useTitle } from '../components/Common';
import { useToast } from '../context/ToastContext';

const Hero = ({ eyebrow, title }) => <div className="page-hero"><div className="container"><div className="eyebrow">{eyebrow}</div><h1 className="mt-2">{title}</h1></div></div>;
export function About() {
  useTitle('About Us');
  return <><Hero eyebrow="Our Story" title="About AZ Fashion Store" />
  <div className="container section-sm"><div className="row g-5 align-items-center">
    <div className="col-lg-6"><img className="w-100" style={{ aspectRatio: '4/5', objectFit: 'cover' }} loading="lazy"
      src="https://images.unsplash.com/photo-1445205170230-053b83016050?w=1000&q=80" alt="Elegant clothing rail at AZ Fashion Store" /></div>
    <div className="col-lg-6">
      <div className="eyebrow">Discover Your Style</div>
      <h2 className="display-6 mt-2">Premium fashion, made for Pakistan.</h2>
      <p className="text-muted" style={{ lineHeight: 1.9 }}>AZ Fashion Store began with a simple belief: looking elegant should not require an international price tag. We curate clothing for men, women and kids that blends timeless design, comfortable fabrics and honest craftsmanship — from everyday essentials to pieces for your most special days.</p>
      <p className="text-muted" style={{ lineHeight: 1.9 }}>Every product is checked for fabric, stitching and finish before it reaches you. With Cash on Delivery, WhatsApp ordering and easy returns, shopping with AZ is simple wherever you are in Pakistan.</p>
      <div className="row text-center mt-4 g-3">
        {[['3', 'Collections'], ['100%', 'Quality Checked'], ['COD', 'Nationwide']].map(([n, l]) =>
          <div key={l} className="col-4"><div className="serif fs-2" style={{ color: 'var(--gold-d)' }}>{n}</div><small className="text-uppercase text-muted">{l}</small></div>)}
      </div>
      <Link className="btn-az mt-4" to="/shop">Shop the Collection</Link>
    </div></div></div></>;
}
export function Contact() {
  useTitle('Contact Us');
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [settings, setSettings] = useState({}); const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false); const [error, setError] = useState(''); const { toast } = useToast();
  useEffect(() => { api('/settings').then(setSettings).catch(() => {}); }, []);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const submit = async e => { e.preventDefault(); setBusy(true); setError(''); setDone(false);
    try { await api('/contact', { method: 'POST', body: form }); setDone(true); setForm({ name: '', email: '', phone: '', subject: '', message: '' }); toast('Message sent. We will reply soon.'); }
    catch (err) { setError(err.message); } finally { setBusy(false); } };
  const wa = String(settings.whatsapp_number || '+923436373966').replace(/[^0-9]/g, '');
  return <><Hero eyebrow="We Are Here to Help" title="Contact Us" />
  <div className="container section-sm"><div className="row g-5">
    <div className="col-lg-5">
      <h2 className="h3">Get in Touch</h2>
      <p className="text-muted">Questions about sizing, delivery or an order? Message us — we usually reply within one business day.</p>
      <div className="summary-box mt-4" style={{ position: 'static' }}>
        <p>📞 <b>Phone / WhatsApp:</b><br />{settings.whatsapp_number || settings.contact_phone || '+923436373966'}</p>
        <p>✉ <b>Email:</b><br />{settings.contact_email || 'support@azfashion.pk'}</p>
        <p className="mb-0">📍 <b>Address:</b><br />{settings.address || 'Pakistan'}</p>
      </div>
      {wa.length > 5 && !wa.includes('X') && <a className="btn-az btn-gold mt-3" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">Chat on WhatsApp</a>}
    </div>
    <div className="col-lg-7">
      {done && <div className="alert alert-success">✓ Thank you! Your message has been received. Our team will contact you soon.</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      <form onSubmit={submit}><div className="row g-3">
        <div className="col-md-6"><label className="form-label">Your Name *</label><input className="form-control" required value={form.name} onChange={e => set('name', e.target.value)} /></div>
        <div className="col-md-6"><label className="form-label">Email *</label><input className="form-control" type="email" required value={form.email} onChange={e => set('email', e.target.value)} /></div>
        <div className="col-md-6"><label className="form-label">Phone</label><input className="form-control" type="tel" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="03XX-XXXXXXX" /></div>
        <div className="col-md-6"><label className="form-label">Subject *</label><input className="form-control" required value={form.subject} onChange={e => set('subject', e.target.value)} placeholder="Order, sizing, returns…" /></div>
        <div className="col-12"><label className="form-label">Message *</label><textarea className="form-control" rows="6" required value={form.message} onChange={e => set('message', e.target.value)} /></div>
        <div className="col-12"><button className="btn-az" disabled={busy}>{busy ? 'Sending…' : 'Send Message'}</button></div>
      </div></form>
    </div></div></div></>;
}
function Policy({ title, eyebrow, children }) {
  useTitle(title);
  return <><Hero eyebrow={eyebrow} title={title} /><div className="container section-sm"><div className="col-lg-8 mx-auto policy">{children}
    <p className="mt-5 text-muted small">Last updated: {new Date().getFullYear()}. Questions? <Link to="/contact">Contact us</Link>.</p></div></div></>;
}
export const Privacy = () => <Policy title="Privacy Policy" eyebrow="Your Trust Matters">
  <p>AZ Fashion Store respects your privacy. This policy explains what information we collect and how we use it.</p>
  <h2>Information We Collect</h2><ul><li>Account details: name, email, phone and delivery address.</li><li>Order details: products, sizes, colors and delivery information.</li><li>Messages you send through our contact form or WhatsApp.</li></ul>
  <h2>How We Use It</h2><ul><li>To process, deliver and support your orders.</li><li>To send order updates and, only with your consent, newsletter offers.</li><li>To improve our products and shopping experience.</li></ul>
  <h2>What We Never Do</h2><p>We never sell your personal information. We never store card or sensitive payment details on our servers. Passwords are stored only in securely hashed form by our authentication provider.</p>
  <h2>Your Rights</h2><p>You may request access to, correction of, or deletion of your personal data by contacting us. Customers can only access their own account and order information.</p>
</Policy>;
export const Terms = () => <Policy title="Terms and Conditions" eyebrow="Shopping With AZ">
  <h2>Orders</h2><p>An order is confirmed once it is saved in our system and you receive an order number. Prices are shown in Pakistani Rupees (PKR) and are verified on the server at checkout. If an item is out of stock, we will contact you before dispatch.</p>
  <h2>Payment</h2><p>We accept Cash on Delivery and WhatsApp-confirmed orders. Online payment is offered only when a legitimate payment provider is configured; we never collect card details directly.</p>
  <h2>Delivery</h2><p>Delivery charges are shown at checkout and are free above the threshold displayed on the store. Delivery times vary by city; our team will confirm your order by phone or WhatsApp.</p>
  <h2>Product Information</h2><p>We work hard to show accurate colors, sizes and descriptions. Slight color variation may occur due to screen settings and lighting.</p>
  <h2>Accounts</h2><p>You are responsible for keeping your account password secure. Administrator access is restricted to authorized AZ Fashion Store staff only.</p>
</Policy>;
export const Returns = () => <Policy title="Return and Refund Policy" eyebrow="Easy Returns">
  <h2>7-Day Easy Exchange</h2><p>If the size or color is not right, you may request an exchange within 7 days of delivery, provided the item is unused, unwashed and in its original packaging with tags attached.</p>
  <h2>Damaged or Wrong Items</h2><p>If you receive a damaged, defective or wrong item, contact us within 48 hours with a photo and your order number — we will replace it or refund you, including delivery charges.</p>
  <h2>Refunds</h2><p>Approved refunds for Cash on Delivery orders are sent via bank transfer or mobile wallet within 5–7 business days after we receive and inspect the returned item.</p>
  <h2>How to Start a Return</h2><ol><li>Message us on WhatsApp or through the <Link to="/contact">contact page</Link> with your order number.</li><li>Our team will confirm eligibility and pickup/courier instructions.</li><li>Keep your courier receipt until the exchange or refund is complete.</li></ol>
  <h2>Non-Returnable Items</h2><p>For hygiene reasons, worn, washed or altered items cannot be returned unless they arrived damaged or defective.</p>
</Policy>;
export function NotFound() {
  useTitle('Page Not Found');
  return <div className="container section"><EmptyState icon="404" title="This page is out of style"
    text="The page you are looking for does not exist or has moved."
    action={<div className="d-flex justify-content-center gap-3 flex-wrap"><Link className="btn-az" to="/">Go Home</Link><Link className="btn-az btn-outline-az" to="/shop">Shop Now</Link></div>} /></div>;
}
