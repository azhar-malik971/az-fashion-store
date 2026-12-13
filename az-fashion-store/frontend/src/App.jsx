import { useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import { ProtectedRoute, AdminRoute } from './components/Common.jsx';
import Home from './pages/Home.jsx';
import { Shop, Men, Women, Kids, NewArrivals, Sale } from './pages/Shop.jsx';
import Product from './pages/Product.jsx';
import { Cart, Checkout, OrderConfirmation } from './pages/CartCheckout.jsx';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/Auth.jsx';
import { About, Contact, Privacy, Terms, Returns, NotFound } from './pages/Static.jsx';
import { Profile, MyOrders, WishlistPage } from './customer/Account.jsx';
import { AdminLayout, AdminDashboard, AdminProducts, AdminOrders, AdminCustomers, AdminInventory, AdminReports, AdminInquiries, AdminReviews, AdminSettings } from './admin/Admin.jsx';

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}
export default function App() {
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith('/admin');
  return <>
    <ScrollTop />
    {!isAdmin && <Navbar />}
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/shop" element={<Shop />} />
      <Route path="/men" element={<Men />} />
      <Route path="/women" element={<Women />} />
      <Route path="/kids" element={<Kids />} />
      <Route path="/new-arrivals" element={<NewArrivals />} />
      <Route path="/sale" element={<Sale />} />
      <Route path="/product/:slug" element={<Product />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/order-confirmation/:orderNumber" element={<OrderConfirmation />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/account" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
      <Route path="/account/orders" element={<ProtectedRoute><MyOrders /></ProtectedRoute>} />
      <Route path="/account/wishlist" element={<WishlistPage />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/returns" element={<Returns />} />
      <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
        <Route index element={<AdminDashboard />} />
        <Route path="products" element={<AdminProducts />} />
        <Route path="orders" element={<AdminOrders />} />
        <Route path="customers" element={<AdminCustomers />} />
        <Route path="inventory" element={<AdminInventory />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="inquiries" element={<AdminInquiries />} />
        <Route path="reviews" element={<AdminReviews />} />
        <Route path="settings" element={<AdminSettings />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
    {!isAdmin && <Footer />}
  </>;
}
