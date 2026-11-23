import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  User,
  Palette,
  ShieldCheck,
  Mail,
  Building2,
  Briefcase,
  Calendar,
  Phone,
  Camera,
  Check,
  Eye,
  EyeOff,
  AlertCircle,
  Save,
  RotateCcw,
  Sparkles,
  Lock,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext.jsx';
import { useToast } from '../../../components/ui/ToastContext.jsx';
import { api } from '../../../lib/api.js';
import { setUser } from '../../../store/slices/authSlice.js';
import CustomColorPicker from '../../../components/ui/CustomColorPicker.jsx';
import './MyProfilePage.scss';

export default function MyProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const dispatch = useDispatch();
  const toast = useToast();
  const user = useSelector((state) => state.auth.user);
  const organization = useSelector((state) => state.auth.organization);

  // Tab State: 'profile' | 'appearance' | 'security'
  const initialTab = searchParams.get('tab') === 'security'
    ? 'security'
    : searchParams.get('tab') === 'appearance'
    ? 'appearance'
    : 'profile';

  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'security' || tabParam === 'appearance' || tabParam === 'profile') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // ─── Theme Context ──────────────────────────────────────────────────────────
  const {
    currentColor,
    savedColor,
    isDirty,
    isSaving,
    previewColor,
    saveTheme,
    discardChanges,
    resetToDefault,
    defaultColor,
  } = useTheme();

  // ─── Profile Edit State ───────────────────────────────────────────────────
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [fullNameInput, setFullNameInput] = useState(user?.full_name || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (user?.full_name) {
      setFullNameInput(user.full_name);
    }
  }, [user]);

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.show('Image must be under 2MB', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setAvatarPreview(reader.result);
        toast.show('Profile picture updated for this session!', 'success');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!fullNameInput.trim() || fullNameInput.trim().length < 2) {
      toast.show('Full name must be at least 2 characters', 'error');
      return;
    }

    setProfileSaving(true);
    try {
      const res = await api.patch('/auth/profile', { fullName: fullNameInput.trim() });
      if (res.data?.success) {
        dispatch(setUser(res.data.data.user));
        toast.show('Profile details updated successfully!', 'success');
        setEditModalOpen(false);
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update profile details';
      toast.show(msg, 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  // ─── Change Password State ────────────────────────────────────────────────
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  // Password strength calculation
  const passwordStrength = useMemo(() => {
    if (!newPassword) return { score: 0, label: 'None', color: '#cbd5e1' };
    let score = 0;
    if (newPassword.length >= 8) score += 1;
    if (newPassword.length >= 12) score += 1;
    if (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)) score += 1;
    if (/[0-9]/.test(newPassword)) score += 1;
    if (/[^A-Za-z0-9]/.test(newPassword)) score += 1;

    if (score <= 2) return { score: 1, label: 'Weak', color: '#ef4444' };
    if (score === 3) return { score: 2, label: 'Fair', color: '#f59e0b' };
    if (score === 4) return { score: 3, label: 'Good', color: '#3b82f6' };
    return { score: 4, label: 'Strong', color: '#10b981' };
  }, [newPassword]);

  const passwordsMatch = newPassword && confirmPassword && newPassword === confirmPassword;
  const passwordsMismatch = newPassword && confirmPassword && newPassword !== confirmPassword;

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      if (res.data?.success) {
        setPasswordSuccess('Your password has been changed successfully!');
        toast.show('Password updated successfully!', 'success');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.error?.message || 'Failed to update password. Please check your current password.';
      setPasswordError(msg);
      toast.show(msg, 'error');
    } finally {
      setPasswordSaving(false);
    }
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  return (
    <div className="my-profile-page">
      {/* ── Page Header & Breadcrumbs ── */}
      <div className="profile-header-bar">
        <div className="profile-breadcrumbs">
          <span>Account Settings</span>
          <span>/</span>
          <span className="profile-breadcrumb-active">My Profile</span>
        </div>
      </div>

      {/* ── Hero Banner Card ── */}
      <div className="profile-hero-card">
        <div className="profile-hero-content">
          <div className="profile-avatar-wrapper">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Avatar" className="profile-avatar-img" />
            ) : (
              <div className="profile-avatar-initials">
                {getInitials(user?.full_name)}
              </div>
            )}
            <button
              type="button"
              className="profile-avatar-upload-btn"
              onClick={() => fileInputRef.current?.click()}
              title="Upload new avatar photo"
              aria-label="Upload new avatar photo"
            >
              <Camera size={15} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleAvatarChange}
            />
          </div>

          <div className="profile-hero-info">
            <div className="profile-name-row">
              <h1 className="profile-hero-name">{user?.full_name || 'User Profile'}</h1>
              <span className="profile-role-badge">{user?.role || 'EMPLOYEE'}</span>
              <span className="profile-status-pill">● Active</span>
            </div>
            <p className="profile-hero-email">
              <Mail size={14} />
              <span>{user?.email}</span>
            </p>
            <div className="profile-hero-badges">
              <div className="profile-hero-badge">
                <Building2 size={14} />
                <span>{organization?.name || 'Paypeople Global Corp'}</span>
              </div>
              <div className="profile-hero-badge">
                <ShieldCheck size={14} />
                <span>Session Verified</span>
              </div>
            </div>
          </div>
        </div>

        <div className="profile-hero-actions">
          <button
            type="button"
            className="profile-btn profile-btn--secondary"
            onClick={() => setEditModalOpen(true)}
          >
            Edit Profile
          </button>
        </div>
      </div>

      {/* ── Segmented Navigation Tabs ── */}
      <div className="profile-tabs-nav">
        <button
          type="button"
          className={`profile-tab-btn ${activeTab === 'profile' ? 'is-active' : ''}`}
          onClick={() => handleTabChange('profile')}
        >
          <User size={16} />
          <span>Profile Information</span>
        </button>

        <button
          type="button"
          className={`profile-tab-btn ${activeTab === 'appearance' ? 'is-active' : ''}`}
          onClick={() => handleTabChange('appearance')}
        >
          <Palette size={16} />
          <span>Appearance &amp; Personalization</span>
          {isDirty && <span className="profile-tab-unsaved-dot" title="Unsaved theme preview" />}
        </button>

        <button
          type="button"
          className={`profile-tab-btn ${activeTab === 'security' ? 'is-active' : ''}`}
          onClick={() => handleTabChange('security')}
        >
          <Lock size={16} />
          <span>Change Password</span>
        </button>
      </div>

      {/* ── Tab 1: Profile Information ── */}
      {activeTab === 'profile' && (
        <div className="profile-content-grid">
          <div className="profile-card">
            <div className="profile-card__header">
              <div className="profile-card__title-wrap">
                <User size={18} className="profile-card__icon" />
                <h3 className="profile-card__title">Personal Details</h3>
              </div>
              <button
                type="button"
                className="profile-card__edit-btn"
                onClick={() => setEditModalOpen(true)}
              >
                Edit Details
              </button>
            </div>
            <div className="profile-card__body">
              <div className="profile-info-list">
                <div className="profile-info-item">
                  <span className="profile-info-label">Full Name</span>
                  <span className="profile-info-value">{user?.full_name || '—'}</span>
                </div>
                <div className="profile-info-item">
                  <span className="profile-info-label">Email Address</span>
                  <span className="profile-info-value">{user?.email || '—'}</span>
                </div>
                <div className="profile-info-item">
                  <span className="profile-info-label">Account Role</span>
                  <span className="profile-role-badge">{user?.role || 'EMPLOYEE'}</span>
                </div>
                <div className="profile-info-item">
                  <span className="profile-info-label">Organization</span>
                  <span className="profile-info-value">{organization?.name || 'Paypeople Global Corp'}</span>
                </div>
                <div className="profile-info-item">
                  <span className="profile-info-label">Account Status</span>
                  <span className="profile-status-pill">● Active &amp; Verified</span>
                </div>
              </div>
            </div>
          </div>

          <div className="profile-card">
            <div className="profile-card__header">
              <div className="profile-card__title-wrap">
                <Briefcase size={18} className="profile-card__icon" />
                <h3 className="profile-card__title">Workplace &amp; Role</h3>
              </div>
            </div>
            <div className="profile-card__body">
              <div className="profile-info-list">
                <div className="profile-info-item">
                  <span className="profile-info-label">Department</span>
                  <span className="profile-info-value">Core Operations</span>
                </div>
                <div className="profile-info-item">
                  <span className="profile-info-label">Organization Code</span>
                  <span className="profile-code-tag">{organization?.code || 'ORG'}</span>
                </div>
                <div className="profile-info-item">
                  <span className="profile-info-label">Currency</span>
                  <span className="profile-info-value">{organization?.currency || 'INR'} (₹)</span>
                </div>
                <div className="profile-info-item">
                  <span className="profile-info-label">Timezone</span>
                  <span className="profile-info-value">{organization?.timezone || 'Asia/Kolkata'}</span>
                </div>
                <div className="profile-info-item">
                  <span className="profile-info-label">Theme Preference</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: '14px',
                        height: '14px',
                        borderRadius: '4px',
                        backgroundColor: savedColor,
                      }}
                    />
                    <span className="profile-info-value" style={{ fontFamily: 'monospace' }}>
                      {savedColor.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Tab 2: Appearance & Personalization ── */}
      {activeTab === 'appearance' && (
        <div className="profile-appearance-section">
          {/* Section Introduction */}
          <div className="profile-appearance-intro">
            <div className="profile-appearance-intro__text">
              <h2>Appearance &amp; Theme Customization</h2>
              <p>
                Choose any custom color for your personal workspace theme. Your selected color
                instantly previews across all primary buttons, active navigation pills, tabs, focus rings,
                and accent elements, and is securely saved to your user account.
              </p>
            </div>

            {isDirty && (
              <div className="profile-unsaved-banner">
                <Sparkles size={16} />
                <span>You have unsaved theme changes previewing.</span>
              </div>
            )}
          </div>

          <div className="profile-appearance-grid">
            {/* Left Column: Full Custom Color Picker */}
            <div className="profile-card">
              <div className="profile-card__header">
                <div className="profile-card__title-wrap">
                  <Palette size={18} className="profile-card__icon" />
                  <h3 className="profile-card__title">Interactive Color Picker</h3>
                </div>
                <span className="profile-picker-mode-tag">Full Spectrum</span>
              </div>
              <div className="profile-card__body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <CustomColorPicker
                  value={currentColor}
                  onChange={previewColor}
                  onReset={resetToDefault}
                  defaultColor={defaultColor}
                />
              </div>
            </div>

            {/* Right Column: Live Component Theme Preview & Actions */}
            <div className="profile-card">
              <div className="profile-card__header">
                <div className="profile-card__title-wrap">
                  <Layers size={18} className="profile-card__icon" />
                  <h3 className="profile-card__title">Live Component Preview</h3>
                </div>
                <span className="profile-live-badge">Live Preview</span>
              </div>
              <div className="profile-card__body">
                <p className="profile-preview-hint">
                  See how your selected theme dynamically adapts across core UI elements in real time:
                </p>

                {/* Component Previews */}
                <div className="profile-component-previews">
                  {/* 1. Primary & Secondary Buttons */}
                  <div className="profile-preview-group">
                    <span className="profile-preview-label">Primary &amp; Subtle Buttons</span>
                    <div className="profile-preview-row">
                      <button type="button" className="demo-btn demo-btn--primary">
                        <Check size={15} />
                        <span>Primary Action</span>
                      </button>
                      <button type="button" className="demo-btn demo-btn--subtle">
                        <span>Subtle Action</span>
                      </button>
                    </div>
                  </div>

                  {/* 2. Active Navigation Pill */}
                  <div className="profile-preview-group">
                    <span className="profile-preview-label">Active Sidebar Navigation Item</span>
                    <div className="demo-sidebar-item demo-sidebar-item--active">
                      <Briefcase size={16} />
                      <span>Payroll Runs</span>
                      <span className="demo-sidebar-badge">Active</span>
                    </div>
                  </div>

                  {/* 3. Segmented Tabs & Status Pill */}
                  <div className="profile-preview-group">
                    <span className="profile-preview-label">Tabs, Badges &amp; Tags</span>
                    <div className="profile-preview-row">
                      <div className="demo-tab demo-tab--active">
                        <span>Selected Tab</span>
                      </div>
                      <span className="demo-badge demo-badge--primary">
                        ● Processing
                      </span>
                      <a href="#preview" onClick={(e) => e.preventDefault()} className="demo-link">
                        Text Link Accent →
                      </a>
                    </div>
                  </div>

                  {/* 4. Focus Ring on Form Field */}
                  <div className="profile-preview-group">
                    <span className="profile-preview-label">Input Focus Ring</span>
                    <input
                      type="text"
                      className="demo-input"
                      placeholder="Input with focused ring..."
                      defaultValue="Active Theme Focus"
                    />
                  </div>
                </div>

                {/* Action Buttons Bar */}
                <div className="profile-theme-actions">
                  <button
                    type="button"
                    className="profile-btn profile-btn--primary"
                    disabled={!isDirty || isSaving}
                    onClick={() => saveTheme(currentColor)}
                  >
                    <Save size={16} />
                    <span>{isSaving ? 'Saving Theme...' : 'Save Theme Preference'}</span>
                  </button>

                  <button
                    type="button"
                    className="profile-btn profile-btn--secondary"
                    disabled={!isDirty || isSaving}
                    onClick={discardChanges}
                  >
                    <RotateCcw size={16} />
                    <span>Discard Changes</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Tab 3: Change Password ── */}
      {activeTab === 'security' && (
        <div className="profile-security-section">
          <div className="profile-card profile-security-card">
            <div className="profile-card__header">
              <div className="profile-card__title-wrap">
                <Lock size={18} className="profile-card__icon" />
                <h3 className="profile-card__title">Change Password</h3>
              </div>
            </div>
            <div className="profile-card__body">
              <p className="profile-card__subtitle">
                Ensure your account is using a long, random password to stay secure. Password must be at least 8 characters.
              </p>

              {passwordError && (
                <div className="profile-alert profile-alert--error">
                  <AlertCircle size={16} />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div className="profile-alert profile-alert--success">
                  <CheckCircle2 size={16} />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <form onSubmit={handlePasswordSubmit} className="profile-password-form">
                {/* Current Password */}
                <div className="profile-form-group">
                  <label htmlFor="current-pw">Current Password</label>
                  <div className="profile-input-wrap">
                    <input
                      id="current-pw"
                      type={showCurrent ? 'text' : 'password'}
                      required
                      placeholder="Enter current password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="profile-pw-toggle"
                      onClick={() => setShowCurrent((v) => !v)}
                      aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                    >
                      {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {/* New Password */}
                <div className="profile-form-group">
                  <label htmlFor="new-pw">New Password (Min. 8 characters)</label>
                  <div className="profile-input-wrap">
                    <input
                      id="new-pw"
                      type={showNew ? 'text' : 'password'}
                      required
                      placeholder="Enter new strong password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="profile-pw-toggle"
                      onClick={() => setShowNew((v) => !v)}
                      aria-label={showNew ? 'Hide new password' : 'Show new password'}
                    >
                      {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {/* Password Strength Meter */}
                  {newPassword && (
                    <div className="profile-pw-strength">
                      <div className="profile-pw-strength__bars">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`profile-pw-strength__bar ${step <= passwordStrength.score ? 'is-filled' : ''}`}
                            style={{
                              backgroundColor: step <= passwordStrength.score ? passwordStrength.color : '#e2e8f0',
                            }}
                          />
                        ))}
                      </div>
                      <span className="profile-pw-strength__label" style={{ color: passwordStrength.color }}>
                        Strength: {passwordStrength.label}
                      </span>
                    </div>
                  )}
                </div>

                {/* Confirm Password */}
                <div className="profile-form-group">
                  <label htmlFor="confirm-pw">Confirm New Password</label>
                  <div className="profile-input-wrap">
                    <input
                      id="confirm-pw"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="profile-pw-toggle"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {/* Password Mismatch Feedback */}
                  {passwordsMatch && (
                    <span className="profile-pw-match-badge profile-pw-match-badge--ok">
                      <Check size={13} />
                      Passwords match
                    </span>
                  )}
                  {passwordsMismatch && (
                    <span className="profile-pw-match-badge profile-pw-match-badge--mismatch">
                      <AlertCircle size={13} />
                      Passwords do not match
                    </span>
                  )}
                </div>

                {/* Submit Action */}
                <div className="profile-form-actions">
                  <button
                    type="submit"
                    className="profile-btn profile-btn--primary"
                    disabled={passwordSaving || !currentPassword || !newPassword || !confirmPassword || passwordsMismatch}
                  >
                    <Lock size={16} />
                    <span>{passwordSaving ? 'Updating Password...' : 'Update Password'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Profile Modal ── */}
      {editModalOpen && (
        <div className="profile-modal-backdrop" onClick={() => setEditModalOpen(false)}>
          <div className="profile-modal" onClick={(e) => e.stopPropagation()}>
            <div className="profile-modal__header">
              <h3>Edit Profile Details</h3>
              <button
                type="button"
                className="profile-modal__close"
                onClick={() => setEditModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleProfileSave}>
              <div className="profile-modal__body">
                <div className="profile-form-group">
                  <label htmlFor="edit-name">Full Name</label>
                  <input
                    id="edit-name"
                    type="text"
                    required
                    value={fullNameInput}
                    onChange={(e) => setFullNameInput(e.target.value)}
                    placeholder="e.g. Hiren Soni"
                  />
                </div>
                <div className="profile-form-group">
                  <label>Email Address</label>
                  <input type="email" disabled value={user?.email || ''} style={{ opacity: 0.7 }} />
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Email address is managed by your organization.</span>
                </div>
              </div>
              <div className="profile-modal__footer">
                <button
                  type="button"
                  className="profile-btn profile-btn--secondary"
                  onClick={() => setEditModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="profile-btn profile-btn--primary"
                  disabled={profileSaving}
                >
                  {profileSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
