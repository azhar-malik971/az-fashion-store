import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, qs } from '../services/api';
import { ProductGrid, Spinner, EmptyState, ErrorState, useTitle } from '../components/Common';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const COLORS = ['Black', 'White', 'Beige', 'Blue', 'Green', 'Red', 'Pink', 'Grey', 'Brown', 'Navy'];
export function ShopPage({ title = 'Shop All', eyebrow = 'AZ Fashion Store', fixed = {} }) {
  useTitle(title);
  const [params, setParams] = useSearchParams();
  const [products, setProducts] = useState(null); const [categories, setCategories] = useState([]);
  const [error, setError] = useState(''); const [showFilters, setShowFilters] = useState(false);
  const f = {
    search: params.get('search') || '', category: params.get('category') || '',
    minPrice: params.get('minPrice') || '', maxPrice: params.get('maxPrice') || '',
    size: params.get('size') || '', color: params.get('color') || '',
    sort: params.get('sort') || 'newest',
    sale: fixed.sale || params.get('sale') === 'true', new: fixed.new || params.get('new') === 'true',
    best: params.get('best') === 'true', gender: fixed.gender || params.get('gender') || ''
  };
  const set = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); setParams(p, { replace: true }); };
  const query = useMemo(() => qs({ search: f.search, category: f.category, minPrice: f.minPrice, maxPrice: f.maxPrice, size: f.size, color: f.color, sort: f.sort, sale: f.sale || '', new: f.new || '', best: f.best || '', gender: f.gender }), [params, fixed.gender, fixed.sale, fixed.new]);
  const load = () => { setProducts(null); setError(''); api(`/products${query}`).then(setProducts).catch(e => setError(e.message)); };
  useEffect(load, [query]);
  useEffect(() => { api('/categories').then(c => setCategories(Array.isArray(c) ? c : [])).catch(() => {}); }, []);
  const visibleCats = categories.filter(c => !f.gender || c.gender === f.gender);
  const clear = () => setParams({}, { replace: true });
  const filters = (
    <div className="filter-box">
      <div className="d-flex justify-content-between align-items-center"><b className="text-uppercase" style={{ letterSpacing: '.15em', fontSize: '.8rem' }}>Filters</b>
        <button className="btn btn-link btn-sm text-dark p-0" onClick={clear}>Clear all</button></div>
      <h6>Search</h6>
      <input className="form-control" placeholder="Search products…" value={f.search} onChange={e => set('search', e.target.value)} aria-label="Search products" />
      <h6>Category</h6>
      <button className={`chip ${!f.category ? 'active' : ''}`} onClick={() => set('category', '')}>All</button>
      {visibleCats.map(c => <button key={c.id} className={`chip ${f.category === c.slug ? 'active' : ''}`} onClick={() => set('category', c.slug)}>{c.name}</button>)}
      {!fixed.gender && <><h6>Collection</h6>
        {[['', 'Everyone'], ['men', 'Men'], ['women', 'Women'], ['kids', 'Kids']].map(([v, l]) =>
          <button key={v} className={`chip ${f.gender === v ? 'active' : ''}`} onClick={() => set('gender', v)}>{l}</button>)}</>}
      <h6>Price Range (Rs.)</h6>
      <div className="d-flex gap-2">
        <input className="form-control" type="number" min="0" placeholder="Min" value={f.minPrice} onChange={e => set('minPrice', e.target.value)} aria-label="Minimum price" />
        <input className="form-control" type="number" min="0" placeholder="Max" value={f.maxPrice} onChange={e => set('maxPrice', e.target.value)} aria-label="Maximum price" />
      </div>
      <input className="form-range mt-3" type="range" min="500" max="20000" step="500" value={f.maxPrice || 20000}
        onChange={e => set('maxPrice', e.target.value)} aria-label="Maximum price slider" />
      <h6>Size</h6>
      {SIZES.map(s => <button key={s} className={`chip ${f.size === s ? 'active' : ''}`} onClick={() => set('size', f.size === s ? '' : s)}>{s}</button>)}
      <h6>Color</h6>
      {COLORS.map(c => <button key={c} className={`chip ${f.color === c ? 'active' : ''}`} onClick={() => set('color', f.color === c ? '' : c)}>{c}</button>)}
      <h6>Offers</h6>
      <label className="form-check"><input className="form-check-input" type="checkbox" checked={!!f.sale} disabled={fixed.sale} onChange={e => set('sale', e.target.checked ? 'true' : '')} /> On sale</label>
      <label className="form-check"><input className="form-check-input" type="checkbox" checked={!!f.new} disabled={fixed.new} onChange={e => set('new', e.target.checked ? 'true' : '')} /> New arrivals</label>
    </div>
  );
  return <>
    <div className="page-hero"><div className="container"><div className="eyebrow">{eyebrow}</div><h1 className="mt-2">{title}</h1>
      <p className="text-muted mb-0">Home / {title}</p></div></div>
    <div className="container section-sm">
      <div className="row g-4">
        <div className="col-lg-3">
          <button className="btn-az btn-outline-az w-100 d-lg-none mb-3" onClick={() => setShowFilters(!showFilters)}>{showFilters ? 'Hide Filters' : 'Show Filters'}</button>
          <div className={showFilters ? '' : 'd-none d-lg-block'}>{filters}</div>
        </div>
        <div className="col-lg-9">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
            <span className="text-muted">{products ? `${products.length} product${products.length === 1 ? '' : 's'} found` : 'Loading products…'}{f.search && <> for “<b>{f.search}</b>”</>}</span>
            <select className="form-select w-auto" value={f.sort} onChange={e => set('sort', e.target.value)} aria-label="Sort products">
              <option value="newest">Sort: Newest</option><option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option><option value="popular">Most Popular</option>
            </select>
          </div>
          {error ? <ErrorState message={error} onRetry={load} />
            : !products ? <Spinner />
            : products.length ? <ProductGrid products={products} />
            : <EmptyState icon="⌕" title="No products found" text="Try a different search or clear the filters." action={<button className="btn-az" onClick={clear}>Clear Filters</button>} />}
        </div>
      </div>
    </div>
  </>;
}
export const Shop = () => <ShopPage title="Shop All" />;
export const Men = () => <ShopPage title="Men Collection" eyebrow="For Him" fixed={{ gender: 'men' }} />;
export const Women = () => <ShopPage title="Women Collection" eyebrow="For Her" fixed={{ gender: 'women' }} />;
export const Kids = () => <ShopPage title="Kids Collection" eyebrow="For Little Stars" fixed={{ gender: 'kids' }} />;
export const NewArrivals = () => <ShopPage title="New Arrivals" eyebrow="Just Landed" fixed={{ new: true }} />;
export const Sale = () => <ShopPage title="Sale" eyebrow="Limited Time Offers" fixed={{ sale: true }} />;
