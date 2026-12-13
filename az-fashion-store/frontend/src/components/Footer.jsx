import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function Footer() {
  const [email, setEmail] = useState(''); const [settings, setSettings] = useState({});
  const { toast } = useToast();
  useEffect(() => { api('/settings').then(setSettings).catch(() => {}); }, []);
  const subscribe = async e => {
    e.preventDefault();
    try { await api('/newsletter', { method: 'POST', body: { email } }); setEmail(''); toast('Subscribed! Welcome to AZ Fashion Store.'); }
    catch (err) { toast(err.message, 'error'); }
  };
  return <footer className="site pt-5 mt-0">
    <div className="container pb-4">
      <div className="row g-5">
        <div className="col-md-4">
          <div className="logo text-white">AZ <span>FASHION</span><small>Store · Pakistan</small></div>
          <p className="mt-3">Premium clothing for men, women and kids — elegant design, honest prices, delivered to your door across Pakistan.</p>
          <p>📞 {settings.contact_phone || '+923436373966'}<br />✉ {settings.contact_email || 'support@azfashion.pk'}<br />📍 {settings.address || 'Pakistan'}</p>
        </div>
        <div className="col-6 col-md-2"><h5>Shop</h5>
          <Link to="/men">Men Collection</Link><Link to="/women">Women Collection</Link><Link to="/kids">Kids Collection</Link>
          <Link to="/new-arrivals">New Arrivals</Link><Link to="/sale">Sale</Link></div>
        <div className="col-6 col-md-2"><h5>Help</h5>
          <Link to="/account/orders">Track My Order</Link><Link to="/returns">Returns & Refunds</Link>
          <Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms & Conditions</Link><Link to="/contact">Contact Us</Link></div>
        <div className="col-md-4"><h5>Join the AZ List</h5>
          <p>New collections, private sales and style notes — once in a while, never spam.</p>
          <form className="news-input" onSubmit={subscribe}>
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Your email address" aria-label="Email for newsletter" />
            <button type="submit">Join</button>
          </form>
          <p className="mt-3 small">Cash on Delivery · WhatsApp Orders · Easy Returns</p>
        </div>
      </div>
      <hr style={{ borderColor: '#2a2a2a' }} />
      <div className="d-flex flex-wrap justify-content-between small">
        <span>© {new Date().getFullYear()} AZ Fashion Store. All rights reserved.</span>
        <span>Discover Your Style</span>
      </div>
    </div>
  </footer>;
}
