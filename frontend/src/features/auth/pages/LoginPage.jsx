import React, { useState, useMemo } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { setCredentials } from '../../../store/slices/authSlice.js';
import { api } from '../../../lib/api.js';
import { consumeReturnPath, consumeSessionExpiredFlag } from '../../../lib/navigation.js';
import { z } from 'zod';
import { ShieldCheck, Users, DollarSign, FileText, User } from 'lucide-react';
import logo from '../../../assets/paypeople-logo.png';
import './LoginPage.scss';

// ─── Zod Schema ───────────────────────────────────────────────────────────────
const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email is required')
    .email('Enter a valid email address'),
  password: z
    .string()
    .min(1, 'Password is required')
    .min(8, 'Password must be at least 8 characters'),
});

// ─── Eye Icon ─────────────────────────────────────────────────────────────────
function EyeIcon({ open }) {
  return open ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function LoginPage({ defaultSessionExpired = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();

  const isSessionExpired = useMemo(
    () =>
      defaultSessionExpired ||
      Boolean(location.state?.sessionExpired) ||
      consumeSessionExpiredFlag() ||
      searchParams.get('session_expired') === '1',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defaultSessionExpired, location.pathname]
  );

  const fallbackDest =
    location.state?.fromPath ||
    (location.state?.from?.pathname
      ? location.state.from.pathname + (location.state.from.search || '')
      : null) ||
    searchParams.get('return_to') ||
    '/dashboard';

  const [fields, setFields] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');

  function handleChange(e) {
    const { name, value } = e.target;
    setFields((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (serverError) setServerError('');
  }

  function validate() {
    const result = loginSchema.safeParse(fields);
    if (result.success) return true;
    const fieldErrors = {};
    result.error.errors.forEach((e) => {
      if (e.path[0]) fieldErrors[e.path[0]] = e.message;
    });
    setErrors(fieldErrors);
    return false;
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setServerError('');

    try {
      const { data } = await api.post('/auth/login', {
        email: fields.email,
        password: fields.password,
      });
      dispatch(setCredentials(data.data));
      const destination = consumeReturnPath(fallbackDest);
      navigate(destination, { replace: true });
    } catch (err) {
      if (!navigator.onLine || err.isOffline) {
        setServerError('You are currently offline. Please check your internet connection.');
      } else {
        const code = err.response?.data?.error?.code;
        const msg = err.response?.data?.error?.message;
        if (code === 'RATE_LIMITED') {
          setServerError('Too many attempts. Please wait 15 minutes and try again.');
        } else if (code === 'INVALID_CREDENTIALS') {
          setServerError('Invalid email or password.');
        } else {
          setServerError(msg || err.userFriendlyMessage || 'Login failed. Please try again.');
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-root">
      {/* ── Left panel ── */}
      <aside className="login-panel login-panel--left" aria-hidden="true">
        <div className="login-panel__brand">
          <img src={logo} alt="Paypeople logo" className="login-panel__brand-logo" />
          <span className="login-panel__brand-name">Paypeople</span>
        </div>
        <div className="login-panel__tagline">
          <p className="login-panel__pre">Streamline HR operations.</p>
          <h2 className="login-panel__headline">
            One platform for payroll, attendance&nbsp;&amp;&nbsp;people.
          </h2>
        </div>
        <div className="login-panel__orbs">
          <span className="orb orb--1" />
          <span className="orb orb--2" />
          <span className="orb orb--3" />
        </div>
      </aside>

      {/* ── Right panel ── */}
      <main className="login-panel login-panel--right">
        <div className="login-form-wrap">
          <img src={logo} alt="" aria-hidden="true" className="login-form__accent-logo" />
          <h1 className="login-form__title">Welcome back</h1>
          <p className="login-form__subtitle">
            Sign in to your Paypeople workspace to continue.
          </p>

          {isSessionExpired && (
            <div
              style={{
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '10px',
                padding: '0.75rem 1rem',
                marginBottom: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                color: '#92400e',
                fontSize: '0.86rem',
                lineHeight: 1.4,
              }}
              role="alert"
            >
              <span style={{ fontSize: '1.1rem' }}>⏱️</span>
              <div>
                <strong>Session Expired:</strong> Your session timed out. Please sign in again to continue to your workspace.
              </div>
            </div>
          )}

          <form id="login-form" className="login-form" onSubmit={onSubmit} noValidate>
            {/* Email */}
            <div className={`login-field${errors.email ? ' login-field--error' : ''}`}>
              <label className="login-field__label" htmlFor="login-email">
                Your email
              </label>
              <input
                id="login-email"
                className="login-field__input"
                type="email"
                name="email"
                placeholder="you@company.com"
                value={fields.email}
                onChange={handleChange}
                autoComplete="email"
                autoFocus
              />
              {errors.email && (
                <span className="login-field__error" role="alert">{errors.email}</span>
              )}
            </div>

            {/* Password */}
            <div className={`login-field${errors.password ? ' login-field--error' : ''}`}>
              <label className="login-field__label" htmlFor="login-password">
                Password
              </label>
              <div className="login-field__input-wrap">
                <input
                  id="login-password"
                  className="login-field__input"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  placeholder="Min. 8 characters"
                  value={fields.password}
                  onChange={handleChange}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  id="toggle-password"
                  className="login-field__eye"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
              {errors.password && (
                <span className="login-field__error" role="alert">{errors.password}</span>
              )}
            </div>

            {serverError && (
              <div className="login-form__server-error" role="alert">{serverError}</div>
            )}

            <button id="login-submit" type="submit" className="login-btn" disabled={loading}>
              {loading ? <span className="login-btn__spinner" aria-label="Signing in…" /> : 'Sign in'}
            </button>
          </form>

          <div className="login-form__footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <Link to="/forgot-password" id="forgot-password-link" className="login-form__link">
              Forgot your password?
            </Link>
            <Link to="/register" id="register-org-link" className="login-form__link">
              Register your organisation
            </Link>
          </div>

          {/* Quick Demo Sign In - All 5 Roles */}
          <div className="login-demo-roles">
            <div className="login-demo-roles__header">
              <span className="login-demo-roles__title">Quick Demo Sign-In</span>
              <span className="login-demo-roles__badge">5 System Roles</span>
            </div>

            <div className="login-demo-roles__grid">
              {[
                {
                  role: 'ADMIN',
                  label: 'Admin',
                  email: 'admin@paypeople.dev',
                  name: 'System Administrator',
                  icon: <ShieldCheck size={14} />,
                  tag: 'Full Access',
                },
                {
                  role: 'HR_MANAGER',
                  label: 'HR Manager',
                  email: 'hr.manager@paypeople.dev',
                  name: 'Hema Rao',
                  icon: <Users size={14} />,
                  tag: 'HR & Directory',
                },
                {
                  role: 'HR_PAYROLL_MANAGER',
                  label: 'Payroll Manager',
                  email: 'payroll.manager@paypeople.dev',
                  name: 'Asha Kulkarni',
                  icon: <DollarSign size={14} />,
                  tag: 'Payruns & Approvals',
                },
                {
                  role: 'HR_PAYROLL_USER',
                  label: 'Payroll Officer',
                  email: 'payroll.user@paypeople.dev',
                  name: 'Praveen Nair',
                  icon: <FileText size={14} />,
                  tag: 'Payroll & Attendance',
                },
                {
                  role: 'EMPLOYEE',
                  label: 'Employee',
                  email: 'employee@paypeople.dev',
                  name: 'Rahul Verma',
                  icon: <User size={14} />,
                  tag: 'Self-Service Portal',
                },
              ].map((item) => {
                const isSelected = fields.email.toLowerCase() === item.email.toLowerCase();
                return (
                  <button
                    key={item.role}
                    type="button"
                    className={`login-demo-roles__btn ${isSelected ? 'login-demo-roles__btn--selected' : ''}`}
                    onClick={() => {
                      setFields({ email: item.email, password: 'Password@123' });
                      setErrors({});
                      setServerError('');
                    }}
                    title={`${item.name} (${item.email}) — ${item.tag}`}
                  >
                    <span className="login-demo-roles__btn-icon">{item.icon}</span>
                    <span className="login-demo-roles__btn-label">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="login-demo-roles__hint">
              <span>Password for all demo accounts: <code>Password@123</code></span>
            </div>

            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid rgba(0,0,0,0.06)', fontSize: '12px', color: '#64748b', textAlign: 'center', lineHeight: '1.5' }}>
              <span>Need help or custom setup? Contact <strong>Hiren Soni</strong>: </span>
              <a href="mailto:cahirensoni2001@gmail.com" style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 600 }}>cahirensoni2001@gmail.com</a>
              <span> &bull; </span>
              <a href="https://wa.me/919898243002" target="_blank" rel="noopener noreferrer" style={{ color: '#16a34a', textDecoration: 'none', fontWeight: 600 }}>WhatsApp: +91 9898243002</a>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

