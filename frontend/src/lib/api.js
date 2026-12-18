import axios from 'axios';
import { store } from '../store/store.js';
import { logoutSuccess } from '../store/slices/authSlice.js';
import { navigateClient, saveReturnPath, setSessionExpiredFlag } from './navigation.js';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  withCredentials: true, // sends httpOnly session cookie ('sid')
  timeout: 15000, // 15s timeout to prevent requests from hanging indefinitely
});

let isRedirecting = false;

// ─── Response interceptor: on session expiry / 401 & offline network errors ───
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // 1. Session Expiry & Unauthorized Handling
    if (error.response?.status === 401) {
      store.dispatch(logoutSuccess());

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('paypeople:clear-offline-cache'));
        const path = window.location.pathname;
        // Don't loop redirect if already on login, session-expired, or landing page
        if (path !== '/login' && path !== '/session-expired' && path !== '/' && !isRedirecting) {
          isRedirecting = true;
          saveReturnPath(path + window.location.search);
          setSessionExpiredFlag();
          setTimeout(() => {
            navigateClient('/session-expired', {
              replace: true,
              state: { sessionExpired: true, fromPath: path + window.location.search },
            });
            isRedirecting = false;
          }, 80);
        }
      }
      return Promise.reject(error);
    }

    // 2. Offline & Network Connection Failure Handling
    if (!error.response || error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
      const isClientOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('paypeople:network-error', {
            detail: {
              isOffline: isClientOffline,
              message: isClientOffline
                ? 'You are currently offline. Check your connection.'
                : 'Unable to reach Paypeople server. Retrying...',
            },
          })
        );
      }

      // Format a clean, helpful error message
      error.isOffline = isClientOffline;
      error.userFriendlyMessage = isClientOffline
        ? 'You are offline. Please check your internet connection.'
        : 'Cannot connect to server. Please try again shortly.';
    }

    return Promise.reject(error);
  }
);
