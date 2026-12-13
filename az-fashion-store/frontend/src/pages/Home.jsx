import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { ProductGrid, Spinner, ErrorState, RatingStars, useTitle } from '../components/Common';
import { useToast } from '../context/ToastContext';

const cats = [
  { title: 'Men', text: 'Shirts, tees, jeans & jackets', to: '/men', img: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?w=900&q=80' },
  { title: 'Women', text: 'Dresses, abayas, tops & handbags', to: '/women', img: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=900&q=80' },
  { title: 'Kids', text: 'Comfortable styles for little stars', to: '/kids', img: 'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?w=900&q=80' }
];
const testimonials = [
  { name: 'Ayesha Khan', city: 'Lahore', text: 'The abaya quality is beautiful — fabric, stitching, everything feels premium. Delivered in two days.' },
  { name: 'Bilal Ahmed', city: 'Karachi', text: 'Ordered shirts on Cash on Delivery. Perfect fit, honest price, and the packaging felt like an international brand.' },
  { name: 'Fatima Noor', city: 'Islamabad', text: 'My go-to store for kids clothing now. Soft fabrics, true sizes, and easy exchange when I picked the wrong size.' }
];
function Section({ eyebrow, title, link, linkLabel, children }) {
  return <section className="section"><div className="container">
    <div className="d-flex flex-wrap justify-content-between align-items-end mb-5 gap-3">
      <div><div className="eyebrow">{eyebrow}</div><h2 className="display-6 mt-2 mb-0">{title}</h2></div>
      {link && <Link className="btn-az btn-outline-az" to={link}>{linkLabel || 'View All'} →</Link>}
    </div>{children}</div></section>;
}
export default function Home() {
  useTitle('');
  const [best, setBest] = useState(null); const [fresh, setFresh] = useState(null); const [sale, setSale] = useState(null);
  const [error, setError] = useState(''); const [email, setEmail] = useState(''); const { toast } = useToast();
  const load = () => {
    setError('');
    Promise.all([
      api('/products?best=true&limit=8'), api('/products?new=true&limit=8'), api('/products?sale=true&limit=4')
    ]).then(([b, n, s]) => { setBest(b); setFresh(n); setSale(s); })
      .catch(e => setError(e.message));
  };
  useEffect(load, []);
  const subscribe = async e => { e.preventDefault(); try { await api('/newsletter', { method: 'POST', body: { email } }); setEmail(''); toast('Subscribed! Welcome to AZ Fashion Store.'); } catch (err) { toast(err.message, 'error'); } };
  const grid = (list, empty) => error ? <ErrorState message={error} onRetry={load} /> : !list ? <Spinner /> : list.length ? <ProductGrid products={list} /> : <p className="text-muted">{empty}</p>;
  return <>
    <section className="hero">
      <div className="container py-5">
        <div className="col-lg-7">
          <div className="eyebrow fade-up" style={{ color: '#e6cf9f' }}>New Season Collection</div>
          <h1 className="fade-up-2 mt-3">Discover<br />Your <em>Style</em></h1>
          <p className="fade-up-3 mt-3">Redefine Your Fashion with AZ Fashion Store — premium clothing for men, women and kids, crafted for Pakistan.</p>
          <div className="fade-up-3 mt-4 d-flex flex-wrap gap-3">
            <Link className="btn-az btn-gold" to="/shop">Shop Now</Link>
            <Link className="btn-az btn-white" to="/sale">Shop the Sale</Link>
          </div>
          <div className="fade-up-3 mt-5 d-flex gap-5 small text-uppercase" style={{ letterSpacing: '.15em' }}>
            <span>🚚 Nationwide Delivery</span><span>💵 Cash on Delivery</span><span>↩ Easy Returns</span>
          </div>
        </div>
      </div>
    </section>

    <Section eyebrow="Shop by Collection" title="Featured Categories">
      <div className="row g-4">{cats.map(c => <div key={c.title} className="col-md-4">
        <Link className="cat-card" to={c.to}><img src={c.img} alt={`${c.title} collection at AZ Fashion Store`} loading="lazy" />
          <div><div className="eyebrow" style={{ color: '#e6cf9f' }}>Collection</div><h3>{c.title}</h3><p>{c.text}</p><span className="btn-az btn-white btn-sm">Explore →</span></div></Link>
      </div>)}</div>
    </Section>

    <div className="bg-beige"><Section eyebrow="Customer Favourites" title="Best Sellers" link="/shop?best=true">{grid(best, 'Best sellers will appear here soon.')}</Section></div>

    <section className="offer-banner">
      <div className="container section-sm d-flex flex-wrap align-items-center justify-content-between gap-4">
        <div><div className="eyebrow" style={{ color: '#e6cf9f' }}>Special Offer</div>
          <h2 className="display-6 mt-2">Season Sale — Up to 40% Off</h2>
          <p className="mb-0" style={{ color: '#d8d0bf' }}>Selected styles for the whole family. Free delivery on orders over Rs. 5,000.</p></div>
        <Link className="btn-az btn-gold" to="/sale">Shop Sale Items</Link>
      </div>
    </section>

    <Section eyebrow="Just Landed" title="New Arrivals" link="/new-arrivals">{grid(fresh, 'New arrivals will appear here soon.')}</Section>

    {sale?.length > 0 && <div className="bg-grey"><Section eyebrow="Limited Time" title="On Sale Now" link="/sale">{grid(sale, '')}</Section></div>}

    <section className="section bg-beige"><div className="container">
      <div className="text-center mb-5"><div className="eyebrow">Loved Across Pakistan</div><h2 className="display-6 mt-2">What Our Customers Say</h2></div>
      <div className="row g-4">{testimonials.map(t => <div key={t.name} className="col-md-4"><div className="testi">
        <RatingStars rating={5} /><p className="quote mt-3">“{t.text}”</p>
        <div className="d-flex align-items-center gap-3 mt-4"><div className="avatar">{t.name[0]}</div>
          <div><b>{t.name}</b><br /><small className="text-muted">{t.city} · Verified Buyer</small></div></div>
      </div></div>)}</div>
    </div></section>

    <section className="section text-center"><div className="container col-lg-6 mx-auto">
      <div className="eyebrow">Stay in Style</div><h2 className="display-6 mt-2">Join the AZ Newsletter</h2>
      <p className="text-muted">Be first to know about new collections and private sales.</p>
      <form className="d-flex mt-4" onSubmit={subscribe}>
        <input className="form-control" type="email" required placeholder="Your email address" value={email} onChange={e => setEmail(e.target.value)} aria-label="Email address" />
        <button className="btn-az ms-2" type="submit">Subscribe</button>
      </form>
    </div></section>
  </>;
}
