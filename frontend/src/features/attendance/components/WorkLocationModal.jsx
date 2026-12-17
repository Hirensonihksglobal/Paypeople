import React from 'react';
import { Building2, Home, MapPin, Globe, X, Check } from 'lucide-react';
import { useModules } from '../../../hooks/useModules.js';

export const WORK_LOCATION_OPTIONS = [
  {
    value: 'OFFICE',
    label: 'Work From Office (WFO)',
    shortLabel: 'WFO',
    description: 'Working on-site from office premises',
    settingKey: 'workFromOfficeEnabled',
    icon: Building2,
    bg: '#eff6ff',
    color: '#1d4ed8',
    border: '#bfdbfe',
  },
  {
    value: 'HOME',
    label: 'Work From Home (WFH)',
    shortLabel: 'WFH',
    description: 'Working remotely from home',
    settingKey: 'workFromHomeEnabled',
    icon: Home,
    bg: '#ecfdf5',
    color: '#047857',
    border: '#a7f3d0',
  },
  {
    value: 'CLIENT',
    label: 'Client Location / On-site',
    shortLabel: 'Client Site',
    description: 'Working at a client office or field site',
    settingKey: 'clientLocationEnabled',
    icon: MapPin,
    bg: '#fff7ed',
    color: '#c2410c',
    border: '#fed7aa',
  },
  {
    value: 'OTHER',
    label: 'Other / Remote',
    shortLabel: 'Other',
    description: 'Coworking space, travel, or other location',
    settingKey: 'otherLocationEnabled',
    icon: Globe,
    bg: '#f5f3ff',
    color: '#6d28d9',
    border: '#ddd6fe',
  },
];

export function getWorkLocationMeta(location) {
  const normalized = (location || 'OFFICE').toUpperCase();
  if (normalized === 'REMOTE') {
    return WORK_LOCATION_OPTIONS.find((opt) => opt.value === 'OTHER');
  }
  return WORK_LOCATION_OPTIONS.find((opt) => opt.value === normalized) || WORK_LOCATION_OPTIONS[0];
}

export function WorkLocationBadge({ location, compact = false }) {
  if (!location) return <span style={{ color: '#94a3b8' }}>—</span>;
  const meta = getWorkLocationMeta(location);
  const Icon = meta.icon;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: compact ? '0.18rem 0.5rem' : '0.25rem 0.65rem',
        borderRadius: '9999px',
        fontSize: compact ? '0.72rem' : '0.75rem',
        fontWeight: 600,
        lineHeight: 1.2,
        background: meta.bg,
        color: meta.color,
        border: `1px solid ${meta.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      <Icon size={compact ? 11 : 12} />
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export default function WorkLocationModal({
  isOpen,
  action = 'checkin',
  selectedLocation = 'OFFICE',
  locationNote = '',
  onLocationNoteChange,
  onSelectLocation,
  onConfirm,
  onClose,
  loading = false,
}) {
  const { hrmsSettings } = useModules();
  if (!isOpen) return null;

  const isCheckIn = action === 'checkin';
  const availableOptions = WORK_LOCATION_OPTIONS.filter(
    (opt) => hrmsSettings[opt.settingKey] !== false
  );
  const displayOptions = availableOptions.length > 0 ? availableOptions : WORK_LOCATION_OPTIONS;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
        padding: '1.25rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="work-location-modal-title"
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '460px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '1.15rem 1.4rem',
            borderBottom: '1px solid #f1f5f9',
            background: '#fafbfc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h2
              id="work-location-modal-title"
              style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}
            >
              {isCheckIn ? 'Select Work Location' : 'Confirm Check-Out Location'}
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              {isCheckIn
                ? 'Choose where you are working from today.'
                : 'Confirm or update your work location before checking out.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'transparent',
              border: 'none',
              color: '#64748b',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          {displayOptions.map((option) => {
            const Icon = option.icon;
            const isSelected = selectedLocation === option.value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onSelectLocation(option.value)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.85rem',
                  width: '100%',
                  padding: '0.82rem 1rem',
                  borderRadius: '12px',
                  border: isSelected ? `2px solid ${option.color}` : '1px solid #e2e8f0',
                  background: isSelected ? option.bg : '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: isSelected ? '#ffffff' : option.bg,
                      color: option.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      border: `1px solid ${option.border}`,
                    }}
                  >
                    <Icon size={19} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>
                      {option.label}
                    </div>
                    <div style={{ fontSize: '0.77rem', color: '#64748b', marginTop: '0.1rem' }}>
                      {option.description}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '9999px',
                    border: isSelected ? `2px solid ${option.color}` : '2px solid #cbd5e1',
                    background: isSelected ? option.color : 'transparent',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {isSelected && <Check size={13} strokeWidth={3} />}
                </div>
              </button>
            );
          })}

          {onLocationNoteChange && (selectedLocation === 'CLIENT' || selectedLocation === 'OTHER') && (
            <div style={{ marginTop: '0.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Location Details (Optional)
              </label>
              <input
                type="text"
                value={locationNote}
                onChange={(e) => onLocationNoteChange(e.target.value)}
                placeholder={selectedLocation === 'CLIENT' ? 'e.g. Client HQ - Pune' : 'e.g. Coworking hub / field visit'}
                maxLength={160}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  fontSize: '0.84rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          )}
        </div>

        <div
          style={{
            padding: '0.95rem 1.4rem',
            background: '#fafbfc',
            borderTop: '1px solid #f1f5f9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '0.75rem',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              padding: '0.55rem 1.1rem',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 600,
              color: '#475569',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            style={{
              background: isCheckIn ? '#10b981' : '#ef4444',
              border: 'none',
              padding: '0.55rem 1.25rem',
              borderRadius: '8px',
              fontSize: '0.85rem',
              fontWeight: 600,
              color: '#ffffff',
              cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading
              ? isCheckIn
                ? 'Checking In...'
                : 'Checking Out...'
              : isCheckIn
              ? 'Confirm Check In'
              : 'Confirm Check Out'}
          </button>
        </div>
      </div>
    </div>
  );
}
