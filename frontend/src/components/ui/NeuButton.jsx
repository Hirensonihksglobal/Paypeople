import React from 'react';
import './NeuButton.scss';

export default function NeuButton({
  children,
  variant = 'primary', // 'primary' | 'secondary' | 'danger' | 'ghost' | 'icon'
  size = 'md', // 'sm' | 'md' | 'lg'
  icon,
  iconRight,
  disabled = false,
  loading = false,
  className = '',
  type = 'button',
  onClick,
  ...props
}) {
  return (
    <button
      type={type}
      className={`neu-btn neu-btn--${variant} neu-btn--${size} ${loading ? 'neu-btn--loading' : ''} ${className}`}
      disabled={disabled || loading}
      onClick={onClick}
      {...props}
    >
      {loading ? (
        <span className="neu-btn__spinner" />
      ) : (
        <>
          {icon && <span className="neu-btn__icon neu-btn__icon--left">{icon}</span>}
          {children && <span className="neu-btn__text">{children}</span>}
          {iconRight && <span className="neu-btn__icon neu-btn__icon--right">{iconRight}</span>}
        </>
      )}
    </button>
  );
}
