import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, fmt, effectivePrice, imgUrl } from '../services/api';
import { ProductGrid, Spinner, ErrorState, RatingStars, useTitle } from '../components/Common';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Product() {
  const { slug } = useParams(); const nav = useNavigate();
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const [img, setImg] = useState(0); const [size, setSize] = useState(''); const [color, setColor] = useState('');
  const [qty, setQty] = useState(1); const [formError, setFormError] = useState('');
  const [rating, setRating] = useState(5); const [comment, setComment] = useState(''); const [reviewBusy, setReviewBusy] = useState(false);
  const { add } = useCart(); const { has, toggle } = useWishlist(); const { user } = useAuth(); const { toast } = useToast();
  const load = () => { setData(null); setError(''); api(`/products/${encodeURIComponent(slug)}`).then(d => { setData(d); setImg(0); setSize(''); setColor(''); setQty(1); }).catch(e => setError(e.message)); };
  useEffect(load, [slug]);
  const p = data?.product;
  useTitle(p?.name || 'Product');
  useEffect(() => {
    if (!p) return;
    const el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'az-product-jsonld';
    el.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description, image: p.images, sku: p.sku,
      aggregateRating: p.reviews_count ? { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviews_count } : undefined,
      offers: { '@type': 'Offer', priceCurrency: 'PKR', price: effectivePrice(p), availability: p.stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' } });
    document.head.appendChild(el);
    const meta = document.querySelector('meta[name="description"]'); const old = meta?.content;
    if (meta && p.description) meta.content = p.description.slice(0, 160);
    return () => { el.remove(); if (meta && old) meta.content = old; };
  }, [p?.id]);
  if (error) return <div className="container section"><ErrorState message={error} onRetry={load} /></div>;
  if (!p) return <Spinner label="Loading product…" />;
  const sale = p.sale_price != null && Number(p.sale_price) < Number(p.price);
  const validate = () => {
    if (!p.stock) return 'This product is out of stock.';
    if (p.sizes?.length && !size) return 'Please select a size.';
    if (p.colors?.length && !color) return 'Please select a color.';
    if (qty < 1 || qty > p.stock) return `Quantity must be between 1 and ${p.stock}.`;
    return '';
  };
  const addToCart = (goCheckout = false) => {
    const err = validate(); setFormError(err);
    if (err) return toast(err, 'error');
    add(p, { size, color, quantity: qty });
    toast(`${p.name} added to cart.`);
    nav(goCheckout ? '/checkout' : '/cart');
  };
  const submitReview = async e => {
    e.preventDefault(); setReviewBusy(true);
    try {
      const review = await api(`/products/${p.id}/reviews`, { method: 'POST', body: { rating, comment } });
      setData(d => ({ ...d, reviews: [review, ...(d.reviews || [])] })); setComment('');
      toast(review.verified_purchase ? 'Thank you! Your verified review was posted.' : 'Thank you! Your review was posted.');
    } catch (err) { toast(err.message, 'error'); } finally { setReviewBusy(false); }
  };
  return <div className="container section-sm">
    <p className="text-muted small"><Link to="/">Home</Link> / <Link to={`/${p.gender}`}>{p.gender}</Link> / {p.category} / <b className="text-dark">{p.name}</b></p>
    <div className="row g-5 mt-1">
      <div className="col-lg-6">
        <img className="gallery-main" src={imgUrl(p.images?.[img])} alt={p.name} />
        {p.images?.length > 1 && <div className="d-flex gap-2 mt-3 flex-wrap">
          {p.images.map((src, i) => <img key={i} className={`thumb ${i === img ? 'active' : ''}`} src={imgUrl(src)} alt={`${p.name} view ${i + 1}`} loading="lazy" onClick={() => setImg(i)} />)}
        </div>}
      </div>
      <div className="col-lg-6">
        <div className="eyebrow">{p.category} · {p.gender}</div>
        <h1 className="display-6 mt-2">{p.name}</h1>
        <RatingStars rating={p.rating || 0} count={p.reviews_count || 0} />
        <div className="price fs-3 mt-3">{sale && <span className="price-old">{fmt(p.price)}</span>}<span className={sale ? 'price-sale' : ''}>{fmt(effectivePrice(p))}</span>
          {sale && <span className="badge bg-danger ms-2 align-middle">Save {fmt(p.price - p.sale_price)}</span>}</div>
        <p className="text-muted mt-3" style={{ lineHeight: 1.8 }}>{p.description}</p>
        <p className="small">SKU: <b>{p.sku || '—'}</b> · Availability: {p.stock ? <b className="text-success">In stock ({p.stock} available)</b> : <b className="text-danger">Out of stock</b>}</p>
        {p.sizes?.length > 0 && <div className="mt-4"><label className="form-label">Size {size && `— ${size}`}</label><div>
          {p.sizes.map(s => <button key={s} className={`chip ${size === s ? 'active' : ''}`} onClick={() => setSize(s)}>{s}</button>)}</div></div>}
        {p.colors?.length > 0 && <div className="mt-3"><label className="form-label">Color {color && `— ${color}`}</label><div>
          {p.colors.map(c => <button key={c} className={`chip ${color === c ? 'active' : ''}`} onClick={() => setColor(c)}>{c}</button>)}</div></div>}
        <div className="mt-4 d-flex align-items-center gap-3 flex-wrap">
          <label className="form-label mb-0">Quantity</label>
          <span className="qty-box"><button aria-label="Decrease quantity" onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
            <input type="number" min="1" max={p.stock || 1} value={qty} onChange={e => setQty(Number(e.target.value) || 1)} aria-label="Quantity" />
            <button aria-label="Increase quantity" onClick={() => setQty(Math.min(p.stock || 1, qty + 1))}>+</button></span>
        </div>
        {formError && <div className="alert alert-danger mt-3">{formError}</div>}
        <div className="d-flex flex-wrap gap-2 mt-4">
          <button className="btn-az flex-grow-1" disabled={!p.stock} onClick={() => addToCart(false)}>Add to Cart</button>
          <button className="btn-az btn-gold flex-grow-1" disabled={!p.stock} onClick={() => addToCart(true)}>Buy Now</button>
          <button className="btn-az btn-outline-az" onClick={async () => toast(await toggle(p) ? 'Added to wishlist.' : 'Removed from wishlist.')}>{has(p.id) ? '♥ Wishlisted' : '♡ Wishlist'}</button>
        </div>
        <div className="row text-center small mt-5 g-3">
          <div className="col-4">🚚<br />Nationwide<br />Delivery</div>
          <div className="col-4">💵<br />Cash on<br />Delivery</div>
          <div className="col-4">↩<br />Easy<br />Returns</div>
        </div>
      </div>
    </div>

    <section className="section-sm">
      <div className="eyebrow">Customer Reviews</div><h2 className="mt-2 mb-4">Reviews & Ratings</h2>
      <div className="row g-5">
        <div className="col-lg-7">
          {data.reviews?.length ? data.reviews.map(r => <div key={r.id} className="border-bottom py-3">
            <div className="d-flex justify-content-between flex-wrap"><b>{r.user_name || 'Customer'} {r.verified_purchase && <span className="badge bg-success ms-1">✓ Verified Purchase</span>}</b>
              <small className="text-muted">{r.created_at ? new Date(r.created_at).toLocaleDateString('en-PK') : ''}</small></div>
            <RatingStars rating={r.rating} /><p className="mb-0 mt-1">{r.comment}</p></div>)
          : <p className="text-muted">No reviews yet — be the first to review this product.</p>}
        </div>
        <div className="col-lg-5">
          {user ? <form onSubmit={submitReview} className="summary-box" style={{ position: 'static' }}>
            <h3 className="h5">Write a Review</h3>
            <label className="form-label mt-2">Your Rating</label>
            <div className="fs-3" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map(n => <button type="button" key={n} className="btn btn-link p-0 fs-3" style={{ color: n <= rating ? 'var(--gold)' : '#ccc' }} onClick={() => setRating(n)} aria-label={`${n} stars`}>★</button>)}
            </div>
            <label className="form-label mt-2">Comment</label>
            <textarea className="form-control" rows="4" required value={comment} onChange={e => setComment(e.target.value)} placeholder="How was the quality, fit and delivery?" />
            <button className="btn-az w-100 mt-3" disabled={reviewBusy}>{reviewBusy ? 'Posting…' : 'Submit Review'}</button>
          </form> : <div className="summary-box" style={{ position: 'static' }}><h3 className="h5">Write a Review</h3>
            <p className="text-muted">Please log in to review this product. Verified Purchase badges are given to customers who bought it.</p>
            <Link className="btn-az" to="/login" state={{ from: `/product/${slug}` }}>Login to Review</Link></div>}
        </div>
      </div>
    </section>

    {data.related?.length > 0 && <section className="section-sm pt-0">
      <div className="eyebrow">You May Also Like</div><h2 className="mt-2 mb-4">Related Products</h2>
      <ProductGrid products={data.related} /></section>}
  </div>;
}
