import React, { useEffect } from 'react';
import { Provider, useDispatch } from 'react-redux';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { store } from '../store/store.js';
import { queryClient } from '../lib/query-client.js';
import { setCredentials, bootstrapDone, logoutSuccess, readAuthSnapshot } from '../store/slices/authSlice.js';
import { registerNavigator } from '../lib/navigation.js';
import { ToastProvider } from '../components/ui/ToastContext.jsx';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import OfflineBanner from '../components/ui/OfflineBanner.jsx';
import ErrorBoundary from '../components/ui/ErrorBoundary.jsx';

function NavigationRegistrar() {
  const navigate = useNavigate();
  useEffect(() => {
    registerNavigator(navigate);
    return () => registerNavigator(null);
  }, [navigate]);
  return null;
}

// ─── Inner component so it can use hooks inside <Provider> ───────────────────
function AuthBootstrap({ children }) {
  const dispatch = useDispatch();

  useEffect(() => {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
    const search = typeof window !== 'undefined' ? window.location.search : '';

    // Skip network bootstrap check on explicit session-expired landing states
    if (pathname === '/session-expired' || (pathname === '/login' && search.includes('session_expired'))) {
      dispatch(bootstrapDone());
      return;
    }

    const restoreOfflineSnapshot = () => {
      const snapshot = readAuthSnapshot();
      if (snapshot?.user) {
        dispatch(setCredentials(snapshot));
      } else {
        dispatch(bootstrapDone());
      }
    };

    const verifySession = () => {
      api
        .get('/auth/me')
        .then(({ data }) => {
          if (data?.data?.user) {
            dispatch(
              setCredentials({
                user: data.data.user,
                employee: data.data.employee,
                organization: data.data.organization || null,
                organizations: data.data.organizations || [],
              })
            );
          } else {
            dispatch(logoutSuccess());
          }
        })
        .catch((err) => {
          // Preserve cached session snapshot if network is unreachable / offline
          if (!err?.response || err.isOffline || !navigator.onLine) {
            restoreOfflineSnapshot();
          } else {
            dispatch(logoutSuccess());
          }
        });
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      restoreOfflineSnapshot();
    } else {
      verifySession();
    }

    // Re-verify session and refresh stale data automatically when connectivity returns
    const handleBackOnline = () => {
      verifySession();
      queryClient.invalidateQueries();
    };
    window.addEventListener('online', handleBackOnline);
    return () => window.removeEventListener('online', handleBackOnline);
  }, [dispatch]);

  return children;
}

export default function Providers({ children }) {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <NavigationRegistrar />
          <ErrorBoundary>
            <ToastProvider>
              <ThemeProvider>
                <OfflineBanner />
                <AuthBootstrap>{children}</AuthBootstrap>
              </ThemeProvider>
            </ToastProvider>
          </ErrorBoundary>
        </BrowserRouter>
      </QueryClientProvider>
    </Provider>
  );
}
