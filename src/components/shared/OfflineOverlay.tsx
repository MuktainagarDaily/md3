import ErrorPage from '@/components/shared/ErrorPage';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

/**
 * Full-screen offline notice. Mounts above the app and only renders when
 * the browser reports it has lost network connectivity. Reuses the shared
 * ErrorPage UI so the look stays consistent with HTTP error pages.
 */
export function OfflineOverlay() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div className="fixed inset-0 z-[100] bg-background">
      <ErrorPage code="offline" />
    </div>
  );
}