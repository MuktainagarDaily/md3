import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RequestListingModal, type RequestEntityType } from '@/components/RequestListingModal';

function normalizeEntityType(value: unknown): RequestEntityType | null {
  if (value === 'mess' || value === 'pg' || value === 'school' || value === 'shop') {
    return value;
  }
  if (value === '1') return 'shop';
  return null;
}

/** App-wide host for the public "List New Business" form. */
export function ListShopModalHost() {
  const [open, setOpen] = useState(false);
  const [initialEntityType, setInitialEntityType] = useState<RequestEntityType>('shop');
  const [searchParams, setSearchParams] = useSearchParams();

  // Open on custom event (fired from the profile drawer or module CTAs).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ entityType?: RequestEntityType }>)?.detail;
      const requestedEntity = normalizeEntityType(detail?.entityType) || 'shop';
      setInitialEntityType(requestedEntity);
      setOpen(true);
    };

    window.addEventListener('open-list-shop-modal', handler);
    return () => window.removeEventListener('open-list-shop-modal', handler);
  }, []);

  // Preserve direct links while allowing the public form to open without sign-in.
  useEffect(() => {
    const queryEntity = normalizeEntityType(searchParams.get('list-shop'));
    if (!queryEntity) return;

    setInitialEntityType(queryEntity);
    setOpen(true);

    const next = new URLSearchParams(searchParams);
    next.delete('list-shop');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  if (!open) return null;
  return <RequestListingModal initialEntityType={initialEntityType} onClose={() => setOpen(false)} />;
}
