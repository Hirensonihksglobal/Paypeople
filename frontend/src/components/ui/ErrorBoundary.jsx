import React from 'react';
import { AlertTriangle, RefreshCw, Home, LogIn } from 'lucide-react';
import { navigateClient, setSessionExpiredFlag } from '../../lib/navigation.js';
import './ErrorBoundary.scss';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error('Paypeople App Caught an Error in ErrorBoundary:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoLogin = () => {
    setSessionExpiredFlag();
    this.setState({ hasError: false, error: null, errorInfo: null });
    navigateClient('/session-expired', { replace: true, state: { sessionExpired: true } });
  };

  handleGoDashboard = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    navigateClient('/dashboard', { replace: true });
  };

  render() {
    if (this.state.hasError) {
      const isNetworkIssue =
        !navigator.onLine ||
        this.state.error?.message?.includes('Network') ||
        this.state.error?.message?.includes('fetch') ||
        this.state.error?.message?.includes('Load failed');

      return (
        <div className="error-boundary-root">
          <div className="error-boundary-card">
            <div className="error-boundary-card__icon-wrap">
              <AlertTriangle className="error-boundary-card__icon" size={36} />
            </div>

            <h1 className="error-boundary-card__title">
              {isNetworkIssue ? 'Connection Interrupted' : 'Something went wrong'}
            </h1>

            <p className="error-boundary-card__subtitle">
              {isNetworkIssue
                ? 'We could not reach the Paypeople server. You may be offline, or your connection momentarily dropped.'
                : 'The application encountered an unexpected issue while rendering this section.'}
            </p>

            <div className="error-boundary-card__actions">
              <button
                type="button"
                className="error-boundary-btn error-boundary-btn--primary"
                onClick={this.handleReload}
              >
                <RefreshCw size={15} />
                <span>Reload Page</span>
              </button>

              <button
                type="button"
                className="error-boundary-btn error-boundary-btn--secondary"
                onClick={this.handleGoDashboard}
              >
                <Home size={15} />
                <span>Go to Dashboard</span>
              </button>

              <button
                type="button"
                className="error-boundary-btn error-boundary-btn--outline"
                onClick={this.handleGoLogin}
              >
                <LogIn size={15} />
                <span>Re-authenticate</span>
              </button>
            </div>

            {process.env.NODE_ENV !== 'production' && this.state.error && (
              <details className="error-boundary-card__details">
                <summary>Technical Details (Developer View)</summary>
                <pre>{this.state.error.toString()}</pre>
                {this.state.errorInfo?.componentStack && (
                  <pre>{this.state.errorInfo.componentStack}</pre>
                )}
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
