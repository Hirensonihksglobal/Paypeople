import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { api } from '../../../lib/api.js';
import { setCredentials } from '../../../store/slices/authSlice.js';
import logo from '../../../assets/paypeople-logo.png';
import './LoginPage.scss';

export default function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s) => s.auth.user);

  const [fields, setFields] = useState({
    organizationName: '',
    organizationCode: '',
    fullName: '',
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  function handleChange(field, value) {
    setFields((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setServerError('');
  }

  function validate() {
    const next = {};
    if (!fields.organizationName.trim() || fields.organizationName.trim().length < 2) {
      next.organizationName = 'Organisation name must be at least 2 characters.';
    }
    if (!fields.fullName.trim() || fields.fullName.trim().length < 2) {
      next.fullName = 'Full name must be at least 2 characters.';
    }
    if (!fields.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) {
      next.email = 'Please enter a valid work email.';
    }
    if (!fields.password || fields.password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    }
    return next;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSubmitting(true);
    setServerError('');
    try {
      const payload = {
        organizationName: fields.organizationName.trim(),
        ...(fields.organizationCode.trim() ? { organizationCode: fields.organizationCode.trim() } : {}),
        fullName: fields.fullName.trim(),
        email: fields.email.trim(),
        password: fields.password,
      };
      const res = await api.post('/auth/register-organization', payload);
      dispatch(setCredentials(res.data.data));
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          'Registration failed. Please check your details and try again.'
      );
    } finally {
      setSubmitting(false);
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
          <p className="login-panel__pre">Self-Service Onboarding</p>
          <h2 className="login-panel__headline">
            Launch your organisation workspace in under a minute.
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
        <div className="login-form-wrap" style={{ maxWidth: '430px' }}>
          <img src={logo} alt="" aria-hidden="true" className="login-form__accent-logo" />
          <h1 className="login-form__title">Register organisation</h1>
          <p className="login-form__subtitle" style={{ marginBottom: '22px' }}>
            Set up your company account and default Organisation Admin access.
          </p>

          <form className="login-form" style={{ gap: '15px' }} onSubmit={handleSubmit} noValidate>
            <div className="auth-field-row">
              <div className={`login-field${errors.organizationName ? ' login-field--error' : ''}`}>
                <label className="login-field__label" htmlFor="reg-org-name">
                  Organisation name
                </label>
                <input
                  id="reg-org-name"
                  type="text"
                  className="login-field__input"
                  placeholder="Acme Technologies"
                  value={fields.organizationName}
                  onChange={(e) => handleChange('organizationName', e.target.value)}
                  disabled={submitting}
                  autoFocus
                />
                {errors.organizationName && (
                  <span className="login-field__error" role="alert">{errors.organizationName}</span>
                )}
              </div>

              <div className="login-field">
                <label className="login-field__label" htmlFor="reg-org-code">
                  Code <span style={{ color: '#94a3b8', fontWeight: 400 }}>(opt.)</span>
                </label>
                <input
                  id="reg-org-code"
                  type="text"
                  className="login-field__input"
                  placeholder="ACME"
                  maxLength={16}
                  value={fields.organizationCode}
                  onChange={(e) => handleChange('organizationCode', e.target.value.toUpperCase())}
                  disabled={submitting}
                />
              </div>
            </div>

            <div className={`login-field${errors.fullName ? ' login-field--error' : ''}`}>
              <label className="login-field__label" htmlFor="reg-full-name">
                Your full name
              </label>
              <input
                id="reg-full-name"
                type="text"
                className="login-field__input"
                placeholder="e.g. Hiren Soni"
                value={fields.fullName}
                onChange={(e) => handleChange('fullName', e.target.value)}
                disabled={submitting}
                autoComplete="name"
              />
              {errors.fullName && (
                <span className="login-field__error" role="alert">{errors.fullName}</span>
              )}
            </div>

            <div className={`login-field${errors.email ? ' login-field--error' : ''}`}>
              <label className="login-field__label" htmlFor="reg-email">
                Work email
              </label>
              <input
                id="reg-email"
                type="email"
                className="login-field__input"
                placeholder="you@company.com"
                value={fields.email}
                onChange={(e) => handleChange('email', e.target.value)}
                disabled={submitting}
                autoComplete="email"
              />
              {errors.email && (
                <span className="login-field__error" role="alert">{errors.email}</span>
              )}
            </div>

            <div className={`login-field${errors.password ? ' login-field--error' : ''}`}>
              <label className="login-field__label" htmlFor="reg-password">
                Password
              </label>
              <div className="login-field__input-wrap">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  className="login-field__input"
                  placeholder="Min. 8 characters"
                  value={fields.password}
                  onChange={(e) => handleChange('password', e.target.value)}
                  disabled={submitting}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="login-field__eye"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && (
                <span className="login-field__error" role="alert">{errors.password}</span>
              )}
            </div>

            <div className="auth-role-note">
              <ShieldCheck size={16} color="var(--primary, #7c3aed)" style={{ flexShrink: 0 }} />
              <span>
                You’ll be signed in as <strong>Organisation Admin</strong>. Another admin in your organisation can update roles anytime.
              </span>
            </div>

            {serverError && (
              <div className="login-form__server-error" role="alert">{serverError}</div>
            )}

            <button type="submit" className="login-btn" disabled={submitting}>
              {submitting ? <span className="login-btn__spinner" aria-label="Creating organisation…" /> : 'Create Organisation'}
            </button>
          </form>

          <div className="login-form__footer">
            <span style={{ fontSize: '13px', color: '#64748b' }}>Already have a workspace? </span>
            <Link to="/login" className="login-form__link">
              Sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
