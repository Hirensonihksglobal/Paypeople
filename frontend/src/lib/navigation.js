const REDIRECT_KEY = 'paypeople_redirect_path';
const EXPIRED_KEY = 'paypeople_session_expired';

let navigatorFn = null;

export function registerNavigator(fn) {
  navigatorFn = typeof fn === 'function' ? fn : null;
}

export function isSafeInternalPath(path) {
  if (!path || typeof path !== 'string') return false;
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  const cleanPath = path.split('?')[0].split('#')[0];
  if (cleanPath === '/login' || cleanPath === '/session-expired' || cleanPath === '/') {
    return false;
  }
  return true;
}

export function saveReturnPath(path) {
  try {
    if (isSafeInternalPath(path)) {
      sessionStorage.setItem(REDIRECT_KEY, path);
    }
  } catch {
    // Ignore storage restriction errors
  }
}

export function consumeReturnPath(fallback = '/dashboard') {
  try {
    const saved = sessionStorage.getItem(REDIRECT_KEY);
    sessionStorage.removeItem(REDIRECT_KEY);
    if (isSafeInternalPath(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage restriction errors
  }
  return isSafeInternalPath(fallback) ? fallback : '/dashboard';
}

export function setSessionExpiredFlag() {
  try {
    sessionStorage.setItem(EXPIRED_KEY, '1');
  } catch {
    // Ignore
  }
}

export function consumeSessionExpiredFlag() {
  try {
    const val = sessionStorage.getItem(EXPIRED_KEY);
    sessionStorage.removeItem(EXPIRED_KEY);
    return val === '1';
  } catch {
    return false;
  }
}

export function navigateClient(to, options = { replace: true }) {
  if (navigatorFn) {
    navigatorFn(to, options);
    return;
  }
  if (typeof window !== 'undefined') {
    if (options?.replace) {
      window.location.replace(to);
    } else {
      window.location.assign(to);
    }
  }
}
