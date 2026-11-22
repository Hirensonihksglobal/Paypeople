import React, { useEffect } from 'react';
import NeuButton from './NeuButton.jsx';
import './NeuModal.scss';

export default function NeuModal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = '550px',
}) {
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen && onClose) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="neu-modal-backdrop" onClick={onClose}>
      <div
        className="neu-modal"
        style={{ maxWidth }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="neu-modal__header">
          <div>
            {title && <h3 className="neu-modal__title">{title}</h3>}
            {subtitle && <p className="neu-modal__subtitle">{subtitle}</p>}
          </div>
          {onClose && (
            <button className="neu-modal__close-btn" onClick={onClose}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>

        <div className="neu-modal__body">{children}</div>

        {footer && <div className="neu-modal__footer">{footer}</div>}
      </div>
    </div>
  );
}
