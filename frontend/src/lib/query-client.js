import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000, // 1 minute fresh cache (instant navigation between tabs)
      gcTime: 10 * 60 * 1000, // 10 minutes cache retention
      networkMode: 'offlineFirst', // keeps cached data visible offline
      refetchOnWindowFocus: false, // eliminates layout flickering when switching browser tabs
      refetchOnReconnect: true, // auto refresh when network comes back online
      retry: (failureCount, error) => {
        // Do not retry authorization errors or not found
        const status = error?.response?.status;
        if (status === 401 || status === 403 || status === 404) return false;
        return failureCount < 2;
      },
    },
    mutations: {
      networkMode: 'offlineFirst',
    },
  },
});
