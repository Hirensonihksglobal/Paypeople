import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, CheckCircle2, ArrowLeft } from 'lucide-react';
import { api } from '../../../lib/api.js';
import logo from '../../../assets/paypeople-logo.png';
import './LoginPage.scss';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState(1); // 1 = request code, 2 = verify & reset, 3 = done
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleRequestCode(e) {
    e.preventDefault();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid work email.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      if (res.data?.data?.dev_code) {
        setDevCode(res.data.data.dev_code);
      }
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Unable to process request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (!code.trim() || code.trim().length < 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.post('/auth/reset-password', {
        email: email.trim(),
        code: code.trim(),
        newPassword,
      });
      setStep(3);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to reset password.');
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
          <p className="login-panel__pre">Account Recovery</p>
          <h2 className="login-panel__headline">
            Verify your identity and reset your password securely.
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
          <h1 className="login-form__title">Forgot password</h1>
          <p className="login-form__subtitle" style={{ marginBottom: '24px' }}>
            {step === 1 && 'Enter your registered email address to receive a 6-digit verification code.'}
            {step === 2 && `Enter the 6-digit code issued for ${email} and choose a new password.`}
            {step === 3 && 'Your password has been updated. Sign in with your new credentials.'}
          </p>

          {step === 1 && (
            <form className="login-form" onSubmit={handleRequestCode} noValidate>
              <div className="login-field">
                <label className="login-field__label" htmlFor="fp-email">
                  Work email
                </label>
                <input
                  id="fp-email"
                  type="email"
                  className="login-field__input"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  disabled={submitting}
                  autoFocus
                />
              </div>

              {error && (
                <div className="login-form__server-error" role="alert">{error}</div>
              )}

              <button type="submit" className="login-btn" disabled={submitting}>
                {submitting ? <span className="login-btn__spinner" aria-label="Sending code…" /> : 'Send Verification Code'}
              </button>
            </form>
          )}

          {step === 2 && (
            <form className="login-form" style={{ gap: '16px' }} onSubmit={handleResetPassword} noValidate>
              {devCode && (
                <div
                  style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    color: '#1e40af',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    fontSize: '13px',
                  }}
                >
                  Verification code (dev mode): <strong style={{ letterSpacing: '1px' }}>{devCode}</strong>
                </div>
              )}

              <div className="login-field">
                <label className="login-field__label" htmlFor="fp-code">
                  Verification code
                </label>
                <input
                  id="fp-code"
                  type="text"
                  className="login-field__input"
                  placeholder="6-digit code"
                  maxLength={12}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setError('');
                  }}
                  disabled={submitting}
                  autoFocus
                />
              </div>

              <div className="login-field">
                <label className="login-field__label" htmlFor="fp-new-pwd">
                  New password
                </label>
                <div className="login-field__input-wrap">
                  <input
                    id="fp-new-pwd"
                    type={showPassword ? 'text' : 'password'}
                    className="login-field__input"
                    placeholder="Min. 8 characters"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setError('');
                    }}
                    disabled={submitting}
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
              </div>

              <div className="login-field">
                <label className="login-field__label" htmlFor="fp-confirm-pwd">
                  Confirm new password
                </label>
                <input
                  id="fp-confirm-pwd"
                  type="password"
                  className="login-field__input"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError('');
                  }}
                  disabled={submitting}
                />
              </div>

              {error && (
                <div className="login-form__server-error" role="alert">{error}</div>
              )}

              <button type="submit" className="login-btn" disabled={submitting}>
                {submitting ? <span className="login-btn__spinner" aria-label="Resetting password…" /> : 'Reset Password'}
              </button>
            </form>
          )}

          {step === 3 && (
            <div style={{ padding: '8px 0' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '14px 16px',
                  borderRadius: '12px',
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  color: '#065f46',
                  marginBottom: '20px',
                  fontSize: '14px',
                  fontWeight: 500,
                }}
              >
                <CheckCircle2 size={22} color="#10b981" style={{ flexShrink: 0 }} />
                <span>Your password has been updated successfully.</span>
              </div>
              <Link to="/login" className="login-btn" style={{ textDecoration: 'none' }}>
                Back to Sign in
              </Link>
            </div>
          )}

          {step !== 3 && (
            <div className="login-form__footer">
              <Link
                to="/login"
                className="login-form__link"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <ArrowLeft size={14} />
                Back to Sign in
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
