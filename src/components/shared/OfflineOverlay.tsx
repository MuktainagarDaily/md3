import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import ErrorPage from '@/components/shared/ErrorPage';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useT } from '@/i18n';

/** Routes that intentionally stay usable while offline (read-only,
 *  cached data is enough). On these, the overlay is suppressed so the
 *  page can render its own "cached data" banner instead. */
const OFFLINE_FRIENDLY_PATHS = ['/bus-timetable'];

/**
 * Full-screen offline notice. Mounts above the app and only renders when
 * the browser reports it has lost network connectivity. Reuses the shared
 * ErrorPage UI so the look stays consistent with HTTP error pages.
 */
export function OfflineOverlay() {
  const online = useOnlineStatus();
  const qc = useQueryClient();
  const { t } = useT();
  const { pathname } = useLocation();
  const wasOfflineRef = useRef(false);
  const isOfflineFriendly = OFFLINE_FRIENDLY_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // Track offline → online transitions so we can auto-refresh cached
  // queries the moment connectivity returns, instead of forcing the
  // user to navigate or hit Retry manually.
  useEffect(() => {
    if (!online) {
      wasOfflineRef.current = true;
      return;
    }
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      qc.invalidateQueries();
      toast.success(t('offline.backOnline'));
    }
  }, [online, qc, t]);

  if (online || isOfflineFriendly) return null;
  return (
    <div className="fixed inset-0 z-[100] bg-background">
      <ErrorPage code="offline" />
      <p
        role="status"
        aria-live="polite"
        className="absolute bottom-6 left-0 right-0 text-center text-xs text-muted-foreground px-6"
      >
        {t('offline.autoRetry')}
      </p>
    </div>
  );
}