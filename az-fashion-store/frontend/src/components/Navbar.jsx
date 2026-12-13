import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';

const links = [['/', 'Home'], ['/shop', 'Shop'], ['/men', 'Men'], ['/women', 'Women'], ['/kids', 'Kids'], ['/new-arrivals', 'New Arrivals'], ['/sale', 'Sale'], ['/about', 'About'], ['/contact', 'Contact']];
export default function Navbar() {
  const { user, logout } = useAuth(); const { count } = useCart(); const { count: wishCount } = useWishlist();
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const nav = useNavigate();
  const search = e => { e.preventDefault(); setOpen(false); nav(`/shop?search=${encodeURIComponent(q.trim())}`); };
  return <>
    <div className="announce">Free delivery on orders over <b>Rs. 5,000</b> &nbsp;·&nbsp; Cash on Delivery across Pakistan</div>
    <header className="navbar-az">
      <nav className="navbar navbar-expand-lg container py-2" aria-label="Main navigation">
        <Link className="logo me-lg-4" to="/">AZ <span>FASHION</span><small>Store · Pakistan</small></Link>
        <button className="navbar-toggler border-0" type="button" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}><span className="navbar-toggler-icon" /></button>
        <div className={`collapse navbar-collapse ${open ? 'show' : ''}`}>
          <ul className="navbar-nav mx-auto">
            {links.map(([to, label]) => <li key={to} className="nav-item"><NavLink end={to === '/'} className={({ isActive }) => `nav-link nav-link-az ${isActive ? 'active' : ''}`} to={to} onClick={() => setOpen(false)}>{label}</NavLink></li>)}
          </ul>
          <form className="search-bar my-3 my-lg-0 me-lg-2" onSubmit={search} role="search">
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search products…" aria-label="Search products" />
            <button aria-label="Search">⌕</button>
          </form>
          <div className="d-flex align-items-center">
            <Link className="icon-btn" to={user ? '/account' : '/login'} aria-label="Account" title={user ? user.full_name : 'Login'}>👤</Link>
            <Link className="icon-btn" to="/account/wishlist" aria-label="Wishlist">♡{wishCount > 0 && <span className="count-badge">{wishCount}</span>}</Link>
            <Link className="icon-btn" to="/cart" aria-label="Cart">🛍{count > 0 && <span className="count-badge">{count}</span>}</Link>
            {user?.role === 'admin' && <Link className="btn btn-dark btn-sm ms-2" to="/admin">Admin</Link>}
            {user && <button className="btn btn-link btn-sm text-dark" onClick={() => { logout(); nav('/'); }}>Logout</button>}
          </div>
        </div>
      </nav>
    </header>
  </>;
}
