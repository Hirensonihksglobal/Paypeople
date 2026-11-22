import React from 'react';
import './NeuToggle.scss';

export default function NeuToggle({
  checked = false,
  onChange,
  disabled = false,
  label,
  description,
  className = '',
  id,
}) {
  const toggleId = id || `neu-toggle-${Math.random().toString(36).slice(2, 7)}`;

  return (
    <label
      htmlFor={toggleId}
      className={`neu-toggle-wrap ${disabled ? 'neu-toggle-wrap--disabled' : ''} ${className}`}
    >
      <div className="neu-toggle">
        <input
          id={toggleId}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange && onChange(e.target.checked)}
          className="neu-toggle__input"
        />
        <div className={`neu-toggle__track ${checked ? 'neu-toggle__track--checked' : ''}`}>
          <div className="neu-toggle__thumb" />
        </div>
      </div>
      {(label || description) && (
        <div className="neu-toggle__content">
          {label && <span className="neu-toggle__label">{label}</span>}
          {description && <span className="neu-toggle__description">{description}</span>}
        </div>
      )}
    </label>
  );
}
