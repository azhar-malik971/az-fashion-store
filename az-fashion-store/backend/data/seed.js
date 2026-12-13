'use strict';
const { hashPassword } = require('../services/password');

const img = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=80`;
const now = new Date().toISOString();

const CATEGORIES = [
  // Men
  ['cat-men-tshirts', 'T-Shirts', 'men-t-shirts', 'men'],
  ['cat-men-shirts', 'Shirts', 'men-shirts', 'men'],
  ['cat-men-jeans', 'Jeans', 'men-jeans', 'men'],
  ['cat-men-trousers', 'Trousers', 'men-trousers', 'men'],
  ['cat-men-hoodies', 'Hoodies', 'men-hoodies', 'men'],
  ['cat-men-jackets', 'Jackets', 'men-jackets', 'men'],
  // Women
  ['cat-women-dresses', 'Dresses', 'women-dresses', 'women'],
  ['cat-women-tops', 'Tops', 'women-tops', 'women'],
  ['cat-women-abayas', 'Abayas', 'women-abayas', 'women'],
  ['cat-women-jeans', 'Jeans', 'women-jeans', 'women'],
  ['cat-women-handbags', 'Handbags', 'women-handbags', 'women'],
  // Kids
  ['cat-kids-boys', 'Boys Clothing', 'kids-boys-clothing', 'kids'],
  ['cat-kids-girls', 'Girls Clothing', 'kids-girls-clothing', 'kids'],
  ['cat-kids-accessories', 'Kids Accessories', 'kids-accessories', 'kids'],
].map(([id, name, slug, gender]) => ({ id, name, slug, gender }));

const catBySlug = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));
const ADULT = ['S', 'M', 'L', 'XL'];
const WAIST = ['30', '32', '34', '36'];
const KIDS = ['4-5Y', '6-7Y', '8-9Y', '10-12Y'];

// [slug, name, category_slug, price, sale_price, sizes, colors, stock, sku, is_new, is_best, sold, rating, imageIds, description]
const RAW = [
  ['classic-white-t-shirt', 'Classic White T-Shirt', 'men-t-shirts', 2499, 1999, ADULT, ['White', 'Black', 'Beige'], 60, 'AZ-M-TS-001', false, true, 320, 4.8, ['1521572163474-6864f9cf17ab', '1576566588028-4147f3842f27'], 'Premium combed-cotton crew-neck tee with a clean, tailored fit. Breathable, pre-shrunk and built for everyday comfort.'],
  ['premium-oxford-shirt', 'Premium Oxford Shirt', 'men-shirts', 4499, null, ADULT, ['White', 'Light Blue', 'Beige'], 35, 'AZ-M-SH-002', true, true, 210, 4.9, ['1596755094514-f87e34085b2c', '1603252109303-2751441dd157'], 'A refined oxford shirt with button-down collar and wrinkle-resistant finish — smart for office, easy for evenings.'],
  ['slim-fit-stretch-jeans', 'Slim Fit Stretch Jeans', 'men-jeans', 5499, 4399, WAIST, ['Indigo', 'Black', 'Grey'], 45, 'AZ-M-JN-003', false, true, 280, 4.7, ['1542272604-787c3835535d', '1473966968600-fa801b869a1a'], 'Mid-rise slim jeans in stretch denim that moves with you, with reinforced stitching and a modern tapered leg.'],
  ['tailored-chino-trousers', 'Tailored Chino Trousers', 'men-trousers', 3999, null, WAIST, ['Beige', 'Black', 'Olive'], 40, 'AZ-M-TR-004', true, false, 95, 4.6, ['1584865288642-42078afe6942', '1624378439575-d8705ad7ae80'], 'Smart-casual chinos in soft cotton twill with a tailored taper and comfortable stretch waistband.'],
  ['essential-pullover-hoodie', 'Essential Pullover Hoodie', 'men-hoodies', 4999, 3999, ADULT, ['Black', 'Grey', 'Beige'], 30, 'AZ-M-HD-005', false, true, 190, 4.8, ['1556821840-3a63f95609a7', '1578681994506-b8f463449011'], 'Heavyweight fleece hoodie with brushed inner lining, kangaroo pocket and ribbed cuffs. Your cold-weather essential.'],
  ['classic-leather-jacket', 'Classic Leather Jacket', 'men-jackets', 14999, 11999, ADULT, ['Black', 'Brown'], 12, 'AZ-M-JK-006', true, false, 60, 4.9, ['1551028719-00167b16eac5', '1591047139829-d91aecb6caea'], 'Timeless biker jacket in supple faux-leather with quilted shoulders, matte zips and a satin lining.'],
  ['elegant-midi-dress', 'Elegant Midi Dress', 'women-dresses', 7999, 6399, ADULT, ['Beige', 'Black', 'Soft Gold'], 25, 'AZ-W-DR-007', true, true, 175, 4.9, ['1595777457583-95e059d581b8', '1509631179647-0177331693ae'], 'Flowing midi dress with a defined waist and graceful drape — elegant for dinners, events and festive days.'],
  ['floral-summer-dress', 'Floral Summer Dress', 'women-dresses', 6499, null, ADULT, ['White', 'Pink', 'Beige'], 28, 'AZ-W-DR-008', true, false, 88, 4.7, ['1572804013309-59a88b7e92f1', '1496747611176-843222e1e57c'], 'Light, airy summer dress in breathable fabric with a soft floral print and comfortable smocked bodice.'],
  ['ribbed-knit-top', 'Ribbed Knit Top', 'women-tops', 2999, 2399, ADULT, ['White', 'Black', 'Beige'], 55, 'AZ-W-TP-009', false, true, 240, 4.6, ['1503342217505-b0a15ec3261c', '1529139574466-a303027c1d8b'], 'Soft ribbed-knit top with a flattering fitted silhouette — pairs perfectly with jeans, skirts and trousers.'],
  ['premium-nida-abaya', 'Premium Nida Abaya', 'women-abayas', 8999, 7199, ['52', '54', '56', '58'], ['Black', 'Beige', 'Grey'], 20, 'AZ-W-AB-010', true, true, 140, 5.0, ['1583391733956-3750e0ff4e8b', '1445205170230-053b83016050'], 'Graceful open-front abaya in premium Korean nida with delicate sleeve detailing and a matching hijab.'],
  ['high-waist-mom-jeans', 'High-Waist Mom Jeans', 'women-jeans', 5299, null, WAIST, ['Light Blue', 'Indigo', 'White'], 38, 'AZ-W-JN-011', false, true, 205, 4.7, ['1541099649105-f69ad21f3246', '1582418702059-97ebafb35d09'], 'High-waist relaxed mom jeans in rigid-look stretch denim with a vintage wash and ankle length.'],
  ['structured-tote-handbag', 'Structured Tote Handbag', 'women-handbags', 6999, 5599, ['One Size'], ['Beige', 'Black', 'Soft Gold'], 18, 'AZ-W-HB-012', true, false, 72, 4.8, ['1584917865442-de89df76afd3', '1548036328-c9fa89d128fa'], 'Structured tote in premium vegan leather with gold-tone hardware, zip closure and roomy lined interior.'],
  ['boys-graphic-tee-set', 'Boys Graphic Tee Set', 'kids-boys-clothing', 2299, 1839, KIDS, ['White', 'Blue', 'Grey'], 50, 'AZ-K-BC-013', true, true, 160, 4.7, ['1519238263530-99bdd11df2ea', '1622290291468-a28f7a7dc6a8'], 'Fun graphic tee set in soft, skin-friendly cotton — durable stitching made for active boys.'],
  ['boys-denim-shorts', 'Boys Denim Shorts', 'kids-boys-clothing', 1999, null, KIDS, ['Indigo', 'Black'], 42, 'AZ-K-BC-014', false, false, 64, 4.5, ['1503919545889-aef636e10ad4', '1471286174890-9c112ffca5b4'], 'Comfortable denim shorts with adjustable waist and roomy pockets for all-day play.'],
  ['girls-party-frock', 'Girls Party Frock', 'kids-girls-clothing', 3999, 3199, KIDS, ['Pink', 'White', 'Soft Gold'], 26, 'AZ-K-GC-015', true, true, 118, 4.9, ['1476234251651-f353703a034d', '1518831959646-742c3a14ebf7'], 'Twirl-ready party frock with layered tulle skirt, satin sash and soft cotton lining.'],
  ['girls-cotton-dress', 'Girls Cotton Dress', 'kids-girls-clothing', 2799, null, KIDS, ['Beige', 'Pink', 'White'], 34, 'AZ-K-GC-016', false, false, 57, 4.6, ['1445796886651-d31a2c15f3c9', '1560506840-14816349736d'], 'Everyday cotton dress with gentle gathers and breathable fabric for school and outings.'],
  ['kids-canvas-sneakers', 'Kids Canvas Sneakers', 'kids-accessories', 3499, 2799, ['28', '30', '32', '34'], ['White', 'Black', 'Pink'], 30, 'AZ-K-AC-017', true, false, 83, 4.6, ['1514989940723-e8e51635b782', '1521341957697-b93449760f30'], 'Lightweight canvas sneakers with cushioned sole and easy hook-and-loop straps.'],
  ['kids-backpack', 'Kids School Backpack', 'kids-accessories', 2999, null, ['One Size'], ['Blue', 'Pink', 'Black'], 22, 'AZ-K-AC-018', false, true, 101, 4.8, ['1553062407-98eeb64c6a62', '1547949003-9792a18a2601'], 'Durable school backpack with padded straps, two compartments and a front pocket for essentials.'],
];

const PRODUCTS = RAW.map((r, i) => {
  const cat = catBySlug[r[2]];
  return {
    id: `prod-${i + 1}`,
    slug: r[0],
    name: r[1],
    description: r[14],
    category: cat.name,
    category_slug: cat.slug,
    gender: cat.gender,
    price: r[3],
    sale_price: r[4],
    sizes: r[5],
    colors: r[6],
    stock: r[7],
    sku: r[8],
    status: 'active',
    is_new: r[9],
    is_best_seller: r[10],
    rating: r[12],
    reviews_count: 0,
    sold_count: r[11],
    images: r[13].map(img),
    created_at: new Date(Date.now() - (RAW.length - i) * 86400000).toISOString(),
  };
});

function buildSeed() {
  const products = JSON.parse(JSON.stringify(PRODUCTS));
  const reviews = [
    { id: 'rev-1', product_id: 'prod-1', user_id: 'user-customer', user_name: 'Demo Customer', rating: 5, comment: 'Excellent fabric quality, true to size. Highly recommended!', verified_purchase: true, status: 'approved', created_at: now },
    { id: 'rev-2', product_id: 'prod-7', user_id: 'user-customer', user_name: 'Demo Customer', rating: 5, comment: 'Beautiful dress, stitching is premium and delivery was fast.', verified_purchase: true, status: 'approved', created_at: now },
    { id: 'rev-3', product_id: 'prod-10', user_id: 'user-customer', user_name: 'Demo Customer', rating: 5, comment: 'The nida fabric is so soft and elegant. Will order again.', verified_purchase: false, status: 'approved', created_at: now },
  ];
  for (const p of products) {
    const rs = reviews.filter((r) => r.product_id === p.id);
    if (rs.length) p.reviews_count = rs.length;
  }
  return {
    users: [
      {
        id: 'user-admin', full_name: 'AZ Admin', email: 'admin@azfashion.pk',
        password_hash: hashPassword('Admin@123'), phone: '+923000000000',
        address: '', city: '', postal_code: '', role: 'admin', created_at: now,
      },
      {
        id: 'user-customer', full_name: 'Demo Customer', email: 'customer@azfashion.pk',
        password_hash: hashPassword('Customer@123'), phone: '+923001234567',
        address: 'House 1, Main Boulevard', city: 'Lahore', postal_code: '54000',
        role: 'customer', created_at: now,
      },
    ],
    categories: JSON.parse(JSON.stringify(CATEGORIES)),
    products,
    orders: [],
    reviews,
    addresses: [],
    wishlist: [],
    inquiries: [],
    newsletter: [],
    inventory_logs: [],
    payments: [],
    settings: {
      store_name: 'AZ Fashion Store',
      whatsapp_number: process.env.STORE_WHATSAPP || '+923436373966',
      delivery_fee: 250,
      free_delivery_threshold: 5000,
      contact_email: 'support@azfashion.pk',
      contact_phone: '+923436373966',
      address: 'Pakistan',
    },
  };
}

module.exports = { buildSeed };
