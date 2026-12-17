import React, { useEffect } from 'react';
import { Provider, useDispatch } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { store } from '../store/store.js';
import { queryClient } from '../lib/query-client.js';
import { setCredentials, bootstrapDone } from '../store/slices/authSlice.js';
import { ToastProvider } from '../components/ui/ToastContext.jsx';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import OfflineBanner from '../components/ui/OfflineBanner.jsx';
import ErrorBoundary from '../components/ui/ErrorBoundary.jsx';

// ─── Inner component so it can use hooks inside <Provider> ───────────────────
function AuthBootstrap({ children }) {
  const dispatch = useDispatch();

  useEffect(() => {
    // If user is already on /login and explicitly redirected due to session expiry, skip network call
    if (typeof window !== 'undefined' && window.location.pathname === '/login' && window.location.search.includes('session_expired')) {
      dispatch(bootstrapDone());
      return;
    }

    // Silently restore session using the httpOnly session cookie
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (data?.data?.user) {
          dispatch(
            setCredentials({
              user: data.data.user,
              employee: data.data.employee,
              organization: data.data.organization || null,
            })
          );
        } else {
          dispatch(bootstrapDone());
        }
      })
      .catch(() => {
        // No active session — user is guest / unauthenticated
        dispatch(bootstrapDone());
      });
  }, [dispatch]);

  return children;
}

export default function Providers({ children }) {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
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
