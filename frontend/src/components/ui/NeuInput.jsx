import React from 'react';
import './NeuInput.scss';

export default function NeuInput({
  label,
  error,
  helper,
  icon,
  type = 'text',
  className = '',
  required = false,
  ...props
}) {
  return (
    <div className={`neu-field ${error ? 'neu-field--error' : ''} ${className}`}>
      {label && (
        <label className="neu-field__label">
          {label}
          {required && <span className="neu-field__required">*</span>}
        </label>
      )}
      <div className="neu-field__input-wrap">
        {icon && <span className="neu-field__icon">{icon}</span>}
        <input
          type={type}
          className={`neu-field__input ${icon ? 'neu-field__input--has-icon' : ''}`}
          {...props}
        />
      </div>
      {error && <p className="neu-field__error">{error}</p>}
      {helper && !error && <p className="neu-field__helper">{helper}</p>}
    </div>
  );
}
