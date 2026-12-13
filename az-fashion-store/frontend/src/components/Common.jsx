import { useEffect } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { fmt, effectivePrice, imgUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useToast } from '../context/ToastContext';

export function useTitle(title) {
  useEffect(() => { document.title = title ? `${title} | AZ Fashion Store` : 'AZ Fashion Store — Discover Your Style'; }, [title]);
}
export const Spinner = ({ label = 'Loading…' }) => <div className="text-center py-5"><div className="spinner-az" role="status" aria-label={label} /><p className="text-muted">{label}</p></div>;
export const EmptyState = ({ icon = '◇', title, text, action }) => (
  <div className="empty"><div className="big">{icon}</div><h3 className="mt-3">{title}</h3>{text && <p>{text}</p>}{action}</div>
);
export const ErrorState = ({ message, onRetry }) => (
  <div className="empty"><div className="big">!</div><h3 className="mt-3">Something went wrong</h3><p>{message}</p>
  {onRetry && <button className="btn-az" onClick={onRetry}>Try Again</button>}</div>
);
export const RatingStars = ({ rating = 0, count }) => (
  <span className="stars" aria-label={`Rated ${rating} out of 5`}>
    {'★★★★★'.slice(0, Math.round(rating))}<span style={{ color: '#ddd' }}>{'★★★★★'.slice(Math.round(rating))}</span>
    {count != null && <span className="text-muted ms-1" style={{ letterSpacing: 0 }}>({count})</span>}
  </span>
);
export function ProductCard({ product }) {
  const { add } = useCart(); const { has, toggle } = useWishlist(); const { toast } = useToast();
  const sale = product.sale_price != null && Number(product.sale_price) < Number(product.price);
  const off = sale ? Math.round((1 - product.sale_price / product.price) * 100) : 0;
  const quickAdd = e => {
    e.preventDefault();
    if (!product.stock) return toast('This product is out of stock.', 'error');
    if ((product.sizes?.length || product.colors?.length)) { window.location.href = `/product/${product.slug}`; return; }
    add(product); toast(`${product.name} added to cart.`);
  };
  return (
    <article className="product-card">
      <div className="product-img">
        <Link to={`/product/${product.slug}`} aria-label={product.name}>
          <img src={imgUrl(product.images?.[0])} alt={product.name} loading="lazy" />
        </Link>
        {sale ? <span className="badge-az badge-sale">-{off}% Sale</span> : product.is_new ? <span className="badge-az badge-new">New</span> : product.is_best_seller ? <span className="badge-az">Best Seller</span> : null}
        <button className={`wish-btn ${has(product.id) ? 'active' : ''}`} aria-label="Toggle wishlist"
          onClick={async () => toast(await toggle(product) ? 'Added to wishlist.' : 'Removed from wishlist.')}>{has(product.id) ? '♥' : '♡'}</button>
        <button className="btn-az quick-add w-100" onClick={quickAdd} disabled={!product.stock}>{product.stock ? ((product.sizes?.length || product.colors?.length) ? 'Select Options' : 'Add to Cart') : 'Out of Stock'}</button>
      </div>
      <div className="p-3 text-center">
        <div className="eyebrow" style={{ fontSize: '.62rem' }}>{product.category || product.gender}</div>
        <h3 className="h6 mt-1 mb-1" style={{ fontFamily: 'Inter' }}><Link to={`/product/${product.slug}`}>{product.name}</Link></h3>
        <RatingStars rating={product.rating || 0} count={product.reviews_count || 0} />
        <div className="price mt-1">{sale && <span className="price-old">{fmt(product.price)}</span>}<span className={sale ? 'price-sale' : ''}>{fmt(effectivePrice(product))}</span></div>
        <small className={product.stock ? 'text-success' : 'text-danger'}>{product.stock ? (product.stock <= 5 ? `Only ${product.stock} left` : 'In stock') : 'Out of stock'}</small>
      </div>
    </article>
  );
}
export const ProductGrid = ({ products }) => (
  <div className="row g-4">{products.map(p => <div key={p.id} className="col-6 col-md-4 col-xl-3"><ProductCard product={p} /></div>)}</div>
);
export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth(); const loc = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return children;
}
export function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" state={{ from: '/admin' }} replace />;
  if (user.role !== 'admin') return <div className="container section"><EmptyState icon="🔒" title="Admin access only" text="Your account does not have administrator permission." action={<Link className="btn-az" to="/">Back to Home</Link>} /></div>;
  return children;
}
export const StatusBadge = ({ status }) => <span className={`status status-${status}`}>{String(status || '').replace('_', ' ')}</span>;
