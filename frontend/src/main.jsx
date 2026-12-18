import React from 'react';
import ReactDOM from 'react-dom/client';
import Providers from './app/providers.jsx';
import Router from './app/router.jsx';
import './styles/main.scss';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('paypeople:clear-offline-cache', () => {
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_API_CACHE' });
    }
  });

  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Providers>
      <Router />
    </Providers>
  </React.StrictMode>
);
