import React from 'react';
import './NeuInput.scss';

export default function NeuSelect({
  label,
  error,
  helper,
  options = [], // [{ value, label }] or string array
  className = '',
  required = false,
  children,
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
        <select className="neu-field__input" {...props}>
          {children ? (
            children
          ) : (
            options.map((opt) => {
              const val = typeof opt === 'object' ? opt.value : opt;
              const text = typeof opt === 'object' ? opt.label : opt;
              return (
                <option key={val} value={val}>
                  {text}
                </option>
              );
            })
          )}
        </select>
      </div>
      {error && <p className="neu-field__error">{error}</p>}
      {helper && !error && <p className="neu-field__helper">{helper}</p>}
    </div>
  );
}
