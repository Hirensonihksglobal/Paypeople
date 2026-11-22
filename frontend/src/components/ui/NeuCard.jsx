import React from 'react';
import './NeuCard.scss';

export default function NeuCard({
  children,
  className = '',
  variant = 'raised', // 'raised' | 'inset' | 'flat'
  hover = false,
  padding = 'normal', // 'none' | 'sm' | 'normal' | 'lg'
  style = {},
  onClick,
  ...props
}) {
  return (
    <div
      className={`neu-card neu-card--${variant} neu-card--pad-${padding} ${hover ? 'neu-card--hover' : ''} ${className}`}
      style={style}
      onClick={onClick}
      {...props}
    >
      {children}
    </div>
  );
}
