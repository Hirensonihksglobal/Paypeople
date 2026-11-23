import React from 'react';
import { WifiOff, Wifi, RefreshCw } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js';
import './OfflineBanner.scss';

export default function OfflineBanner() {
  const { isOnline, wasOffline, isReconnecting, checkConnectivity } = useOnlineStatus();

  // If online and was not previously offline, don't render anything
  if (isOnline && !wasOffline) return null;

  return (
    <div
      className={`offline-banner ${isOnline ? 'offline-banner--restored' : 'offline-banner--offline'}`}
      role="status"
      aria-live="polite"
    >
      <div className="offline-banner__inner">
        {isOnline ? (
          <>
            <span className="offline-banner__icon offline-banner__icon--success">
              <Wifi size={16} />
            </span>
            <span className="offline-banner__message">
              <strong>Back online:</strong> Connection restored. Syncing data with Paypeople server...
            </span>
          </>
        ) : (
          <>
            <span className="offline-banner__icon offline-banner__icon--warning">
              <WifiOff size={16} />
            </span>
            <span className="offline-banner__message">
              <strong>Offline mode:</strong> You are currently disconnected. Changes will not be saved until connection is restored.
            </span>
            <button
              type="button"
              className="offline-banner__btn"
              onClick={checkConnectivity}
              disabled={isReconnecting}
            >
              <RefreshCw size={13} className={isReconnecting ? 'spin' : ''} />
              <span>{isReconnecting ? 'Checking…' : 'Retry'}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
