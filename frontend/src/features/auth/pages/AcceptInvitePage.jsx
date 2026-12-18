import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Building2, AlertTriangle, ArrowRight, ShieldCheck } from 'lucide-react';
import { api } from '../../../lib/api.js';
import { setCredentials } from '../../../store/slices/authSlice.js';
import logo from '../../../assets/paypeople-logo.png';
import './LoginPage.scss';

export default function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [inviteInfo, setInviteInfo] = useState(null);
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [inviteError, setInviteError] = useState('');

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadInvite() {
      if (!token) {
        setInviteError('Invitation link is missing a valid token.');
        setLoadingInvite(false);
        return;
      }
      try {
        const res = await api.get(`/auth/invitations/${encodeURIComponent(token)}`);
        if (!active) return;
        const info = res.data?.data;
        setInviteInfo(info);
        if (info?.full_name) setFullName(info.full_name);
      } catch (err) {
        if (!active) return;
        setInviteError(
          err.response?.data?.error?.message ||
            'This invitation link is invalid, expired, or has already been used.'
        );
      } finally {
        if (active) setLoadingInvite(false);
      }
    }
    loadInvite();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleAccept(e) {
    e.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const payload = {
        token,
        password,
        ...(!inviteInfo?.user_exists && fullName.trim() ? { fullName: fullName.trim() } : {}),
      };
      const res = await api.post('/auth/accept-invite', payload);
      dispatch(setCredentials(res.data.data));
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setSubmitError(
        err.response?.data?.error?.message || 'Unable to accept invitation. Please verify your password and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-root">
      <aside className="login-panel login-panel--left" aria-hidden="true">
        <div className="login-panel__brand">
          <img src={logo} alt="Paypeople logo" className="login-panel__brand-logo" />
          <span className="login-panel__brand-name">Paypeople</span>
        </div>
        <div className="login-panel__tagline">
          <p className="login-panel__pre">Multi-Tenant Payroll SaaS.</p>
          <h2 className="login-panel__headline">
            Join your organisation workspace seamlessly.
          </h2>
        </div>
        <div className="login-panel__orbs">
          <span className="orb orb--1" />
          <span className="orb orb--2" />
          <span className="orb orb--3" />
        </div>
      </aside>

      <main className="login-panel login-panel--right">
        <div className="login-form-wrap">
          <img src={logo} alt="" aria-hidden="true" className="login-form__accent-logo" />

          {loadingInvite ? (
            <div style={{ textAlign: 'center', padding: '2rem 0' }}>
              <div className="neu-spinner" style={{ margin: '0 auto 1rem' }} />
              <p className="login-form__subtitle">Validating invitation link...</p>
            </div>
          ) : inviteError ? (
            <div style={{ padding: '1rem 0' }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: '#fef2f2',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem',
                }}
              >
                <AlertTriangle size={24} />
              </div>
              <h1 className="login-form__title">Invitation Unavailable</h1>
              <p className="login-form__subtitle" style={{ marginBottom: '1.5rem' }}>{inviteError}</p>
              <Link to="/login" className="login-btn" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>
                Go to Sign In
              </Link>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.35rem 0.75rem',
                  borderRadius: '999px',
                  background: '#eff6ff',
                  color: '#2563eb',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  marginBottom: '0.85rem',
                }}
              >
                <Building2 size={14} />
                <span>{inviteInfo?.organization?.name}</span>
              </div>

              <h1 className="login-form__title">Accept Team Invitation</h1>
              <p className="login-form__subtitle">
                You are invited as{' '}
                <strong style={{ color: '#0f172a' }}>{inviteInfo?.role?.replace(/_/g, ' ')}</strong> for{' '}
                <strong style={{ color: '#0f172a' }}>{inviteInfo?.email}</strong>.
              </p>

              <form onSubmit={handleAccept} className="login-form">
                {!inviteInfo?.user_exists && (
                  <div className="login-field">
                    <label className="login-field__label" htmlFor="invite-fullname">Your Full Name</label>
                    <input
                      id="invite-fullname"
                      className="login-field__input"
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                    />
                  </div>
                )}

                <div className="login-field">
                  <label className="login-field__label" htmlFor="invite-password">
                    {inviteInfo?.user_exists ? 'Confirm Your Existing Password' : 'Create Account Password (min. 8 chars)'}
                  </label>
                  <input
                    id="invite-password"
                    className="login-field__input"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 8 characters"
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.8rem',
                    color: '#059669',
                    background: '#ecfdf5',
                    padding: '0.6rem 0.85rem',
                    borderRadius: '10px',
                    marginBottom: '0.5rem',
                  }}
                >
                  <ShieldCheck size={16} />
                  <span>
                    {inviteInfo?.user_exists
                      ? 'Your existing Paypeople account will gain access to this organisation switcher.'
                      : 'Your secure workspace account will be provisioned immediately.'}
                  </span>
                </div>

                {submitError && (
                  <div className="login-form__server-error" role="alert">
                    {submitError}
                  </div>
                )}

                <button type="submit" className="login-btn" disabled={submitting} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                  <span>{submitting ? 'Joining Workspace...' : 'Join Organisation'}</span>
                  <ArrowRight size={17} />
                </button>
              </form>

              <div className="login-form__footer">
                <Link to="/login" className="login-form__link">
                  Already joined? Sign in instead
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
