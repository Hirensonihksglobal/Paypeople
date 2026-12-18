import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api.js';

function getHealthUrl() {
  const base = api.defaults.baseURL || '/api/v1';
  if (base.startsWith('http')) {
    try {
      return `${new URL(base).origin}/api/health`;
    } catch {
      return '/api/health';
    }
  }
  return '/api/health';
}

/**
 * useOnlineStatus hook
 * Tracks browser online/offline status with reactive state,
 * connection restoration detection, and server ping verification.
 */
export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [wasOffline, setWasOffline] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);

  const checkConnectivity = useCallback(async () => {
    if (!navigator.onLine) {
      setIsOnline(false);
      return false;
    }
    setIsReconnecting(true);
    try {
      // Ping the lightweight health endpoint with cache buster and short timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${getHealthUrl()}?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const online = res.ok;
      setIsOnline(online);
      return online;
    } catch {
      setIsOnline(false);
      return false;
    } finally {
      setIsReconnecting(false);
    }
  }, []);

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
      setWasOffline(true);
      // Auto-clear wasOffline badge after 4 seconds
      const timer = setTimeout(() => setWasOffline(false), 4000);
      return () => clearTimeout(timer);
    }

    function handleOffline() {
      setIsOnline(false);
      setWasOffline(false);
    }

    // Listen to custom network errors from Axios interceptor
    function handleNetworkError(e) {
      if (e.detail?.isOffline) {
        setIsOnline(false);
      }
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('paypeople:network-error', handleNetworkError);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('paypeople:network-error', handleNetworkError);
    };
  }, []);

  return { isOnline, wasOffline, isReconnecting, checkConnectivity };
}
