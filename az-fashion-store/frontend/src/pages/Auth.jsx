import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTitle } from '../components/Common';

function Shell({ title, sub, children }) {
  useTitle(title);
  return <div className="container section"><div className="auth-card">
    <div className="text-center mb-4"><div className="logo">AZ <span>FASHION</span><small>Store · Pakistan</small></div>
      <h1 className="h3 mt-4">{title}</h1><p className="text-muted">{sub}</p></div>{children}</div></div>;
}
const Field = ({ label, ...props }) => <div className="mb-3"><label className="form-label">{label}</label><input className="form-control" {...props} /></div>;

export function Login() {
  const { login } = useAuth(); const nav = useNavigate(); const loc = useLocation(); const { toast } = useToast();
  const [form, setForm] = useState({ email: '', password: '' }); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async e => { e.preventDefault(); setBusy(true); setError('');
    try { const u = await login(form.email, form.password); toast(`Welcome back, ${u.full_name || ''}!`); nav(loc.state?.from || (u.role === 'admin' ? '/admin' : '/account')); }
    catch (err) { setError(err.message); } finally { setBusy(false); } };
  return <Shell title="Welcome Back" sub="Log in to your AZ Fashion Store account">
    <form onSubmit={submit}>
      <Field label="Email" type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
      <Field label="Password" type="password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Your password" />
      {error && <div className="alert alert-danger">{error}</div>}
      <button className="btn-az w-100" disabled={busy}>{busy ? 'Logging in…' : 'Login'}</button>
      <div className="d-flex justify-content-between mt-3 small"><Link to="/forgot-password">Forgot password?</Link><Link to="/register">Create account</Link></div>
    </form></Shell>;
}
export function Register() {
  const { register } = useAuth(); const nav = useNavigate(); const { toast } = useToast();
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const submit = async e => { e.preventDefault();
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    if (form.password !== form.confirm) return setError('Passwords do not match.');
    setBusy(true); setError('');
    try { await register({ full_name: form.full_name, email: form.email, phone: form.phone, password: form.password }); toast('Account created — welcome to AZ Fashion Store!'); nav('/account'); }
    catch (err) { setError(err.message); } finally { setBusy(false); } };
  return <Shell title="Create Account" sub="Join AZ Fashion Store for faster checkout and order tracking">
    <form onSubmit={submit}>
      <Field label="Full Name" required value={form.full_name} onChange={e => set('full_name', e.target.value)} placeholder="Your full name" />
      <Field label="Email" type="email" required value={form.email} onChange={e => set('email', e.target.value)} placeholder="you@example.com" />
      <Field label="Phone Number" type="tel" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="03XX-XXXXXXX" />
      <Field label="Password" type="password" required minLength={8} value={form.password} onChange={e => set('password', e.target.value)} placeholder="At least 8 characters" />
      <Field label="Confirm Password" type="password" required value={form.confirm} onChange={e => set('confirm', e.target.value)} placeholder="Repeat your password" />
      {error && <div className="alert alert-danger">{error}</div>}
      <button className="btn-az w-100" disabled={busy}>{busy ? 'Creating account…' : 'Create Account'}</button>
      <p className="text-center small mt-3">Already have an account? <Link to="/login">Login</Link></p>
      <p className="text-muted small text-center">If email verification is enabled, please check your inbox to verify your account.</p>
    </form></Shell>;
}
export function ForgotPassword() {
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(''); const [error, setError] = useState(''); const [devToken, setDevToken] = useState('');
  const submit = async e => { e.preventDefault(); setBusy(true); setError(''); setMsg('');
    try { const d = await api('/auth/forgot', { method: 'POST', body: { email } });
      setMsg(d.message || 'If an account exists for this email, password reset instructions have been sent.');
      if (d.reset_token) setDevToken(d.reset_token);
    } catch (err) { setError(err.message); } finally { setBusy(false); } };
  return <Shell title="Forgot Password" sub="Enter your email and we will send reset instructions">
    <form onSubmit={submit}>
      <Field label="Email" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
      {msg && <div className="alert alert-success">{msg}</div>}
      {devToken && <div className="alert alert-warning small">Development mode reset token: <code>{devToken}</code><br />
        <Link to={`/reset-password?email=${encodeURIComponent(email)}&token=${encodeURIComponent(devToken)}`}>Reset password now →</Link></div>}
      {error && <div className="alert alert-danger">{error}</div>}
      <button className="btn-az w-100" disabled={busy}>{busy ? 'Sending…' : 'Send Reset Instructions'}</button>
      <p className="text-center small mt-3"><Link to="/login">Back to login</Link></p>
    </form></Shell>;
}
export function ResetPassword() {
  const [params] = useSearchParams(); const nav = useNavigate(); const { toast } = useToast();
  const [form, setForm] = useState({ email: params.get('email') || '', token: params.get('token') || '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const submit = async e => { e.preventDefault();
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    if (form.password !== form.confirm) return setError('Passwords do not match.');
    setBusy(true); setError('');
    try { await api('/auth/reset', { method: 'POST', body: { email: form.email, token: form.token, password: form.password } });
      toast('Password reset successful. Please log in.'); nav('/login'); }
    catch (err) { setError(err.message); } finally { setBusy(false); } };
  return <Shell title="Reset Password" sub="Choose a new password for your account">
    <form onSubmit={submit}>
      <Field label="Email" type="email" required value={form.email} onChange={e => set('email', e.target.value)} />
      <Field label="Reset Token" required value={form.token} onChange={e => set('token', e.target.value)} placeholder="Token from your email" />
      <Field label="New Password" type="password" required minLength={8} value={form.password} onChange={e => set('password', e.target.value)} placeholder="At least 8 characters" />
      <Field label="Confirm New Password" type="password" required value={form.confirm} onChange={e => set('confirm', e.target.value)} />
      {error && <div className="alert alert-danger">{error}</div>}
      <button className="btn-az w-100" disabled={busy}>{busy ? 'Resetting…' : 'Reset Password'}</button>
    </form></Shell>;
}
