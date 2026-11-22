import React from 'react';
import './NeuBadge.scss';

export default function NeuBadge({
  children,
  variant = 'neutral', // 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary'
  size = 'md', // 'sm' | 'md'
  icon,
  className = '',
}) {
  return (
    <span className={`neu-badge neu-badge--${variant} neu-badge--${size} ${className}`}>
      {icon && <span className="neu-badge__icon">{icon}</span>}
      {children}
    </span>
  );
}
