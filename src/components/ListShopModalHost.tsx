import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { RequestListingModal, type RequestEntityType } from '@/components/RequestListingModal';
import { useAuth } from '@/hooks/useAuth';
import { useT } from '@/i18n';
import { toast } from 'sonner';

export const LIST_SHOP_AUTH_TOAST_ID = 'list-shop-auth-required';

function normalizeEntityType(value: unknown): RequestEntityType | null {
  if (value === 'mess' || value === 'pg' || value === 'school' || value === 'shop') {
    return value;
  }
  if (value === '1') return 'shop';
  return null;
}

function isAuthFlowPath(pathname: string): boolean {
  return (
    pathname === '/auth' ||
    pathname.startsWith('/auth/') ||
    pathname === '/admin/login' ||
    pathname === '/reset-password'
  );
}

/**
 * App-wide host for the "List New Business" modal so it can open from any route.
 * Requires authentication: unauthenticated guests are notified once, redirected to
 * /auth with `next` + `list-shop` preserved, and returned directly to the
 * requested entity listing form once signed in.
 */
export function ListShopModalHost() {
  const [open, setOpen] = useState(false);
  const [initialEntityType, setInitialEntityType] = useState<RequestEntityType>('shop');
  const [pendingTriggerEntity, setPendingTriggerEntity] = useState<RequestEntityType | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { locale } = useT();
  const lastRedirectRef = useRef<{ url: string; ts: number }>({ url: '', ts: 0 });
  const isAuthRoute = isAuthFlowPath(location.pathname);

  const redirectToAuthWithIntent = useCallback(
    (entityType: RequestEntityType) => {
      if (isAuthRoute) return;

      try {
        sessionStorage.setItem('pendingOpenListShopEntity', entityType);
      } catch { /* ignore */ }

      const cleanedParams = new URLSearchParams(location.search);
      cleanedParams.delete('list-shop');
      const cleanSearch = cleanedParams.toString() ? `?${cleanedParams.toString()}` : '';
      const returnPath = `${location.pathname}${cleanSearch}${location.hash}`;
      const targetAuthUrl = `/auth?next=${encodeURIComponent(returnPath)}&list-shop=${encodeURIComponent(entityType)}`;

      const now = Date.now();
      if (lastRedirectRef.current.url === targetAuthUrl && now - lastRedirectRef.current.ts < 1500) {
        return;
      }
      lastRedirectRef.current = { url: targetAuthUrl, ts: now };

      toast.info(
        locale === 'mr'
          ? 'तुमचा व्यवसाय येथे नोंदवण्यासाठी साइन इन किंवा साइन अप करा.'
          : 'You need to sign in / sign up to list your business here.',
        {
          id: LIST_SHOP_AUTH_TOAST_ID,
          description:
            locale === 'mr'
              ? 'लॉगिन पूर्ण झाल्यावर नोंदणी फॉर्म आपोआप उघडेल.'
              : 'Once signed in, your listing form will open automatically.',
          duration: 5000,
        },
      );

      navigate(targetAuthUrl);
    },
    [isAuthRoute, location.hash, location.pathname, location.search, locale, navigate],
  );

  // Open on custom event (fired from the profile drawer or module CTAs).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ entityType?: RequestEntityType }>)?.detail;
      const requestedEntity = normalizeEntityType(detail?.entityType) || 'shop';

      if (isAuthRoute) return;

      if (authLoading) {
        setPendingTriggerEntity(requestedEntity);
        return;
      }

      if (!user) {
        redirectToAuthWithIntent(requestedEntity);
        return;
      }

      setInitialEntityType(requestedEntity);
      setOpen(true);
    };

    window.addEventListener('open-list-shop-modal', handler);
    return () => window.removeEventListener('open-list-shop-modal', handler);
  }, [authLoading, isAuthRoute, redirectToAuthWithIntent, user]);

  // Resolve queued click once auth state finishes loading.
  useEffect(() => {
    if (authLoading || !pendingTriggerEntity || isAuthRoute) return;
    const requestedEntity = pendingTriggerEntity;
    setPendingTriggerEntity(null);

    if (!user) {
      redirectToAuthWithIntent(requestedEntity);
      return;
    }

    setInitialEntityType(requestedEntity);
    setOpen(true);
  }, [authLoading, isAuthRoute, pendingTriggerEntity, redirectToAuthWithIntent, user]);

  // Open from preserved auth return (?list-shop=mess|pg|school|shop|1) or sessionStorage handoff.
  // Skip on /auth routes so ?list-shop=... preserved for login never triggers a second redirect/toast.
  useEffect(() => {
    if (authLoading || isAuthRoute) return;

    const queryEntity = normalizeEntityType(searchParams.get('list-shop'));
    const pendingFlag = sessionStorage.getItem('pendingOpenListShop') === '1';
    const pendingEntity = pendingFlag
      ? (normalizeEntityType(sessionStorage.getItem('pendingOpenListShopEntity')) || 'shop')
      : null;

    const targetEntity = queryEntity || pendingEntity;
    if (!targetEntity) return;

    if (!user) {
      try {
        sessionStorage.removeItem('pendingOpenListShop');
      } catch { /* ignore */ }
      redirectToAuthWithIntent(targetEntity);
      return;
    }

    try {
      sessionStorage.removeItem('pendingOpenListShop');
      sessionStorage.removeItem('pendingOpenListShopEntity');
    } catch { /* ignore */ }
    setInitialEntityType(targetEntity);
    setOpen(true);

    if (searchParams.has('list-shop')) {
      const next = new URLSearchParams(searchParams);
      next.delete('list-shop');
      setSearchParams(next, { replace: true });
    }
  }, [authLoading, isAuthRoute, redirectToAuthWithIntent, searchParams, setSearchParams, user]);

  // Close if user becomes unauthenticated while open.
  useEffect(() => {
    if (!authLoading && !user && open) {
      setOpen(false);
    }
  }, [authLoading, open, user]);

  if (!open) return null;
  return <RequestListingModal initialEntityType={initialEntityType} onClose={() => setOpen(false)} />;
}
