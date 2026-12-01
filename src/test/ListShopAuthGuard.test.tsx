import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { I18nProvider } from '@/i18n';
import { ListShopModalHost, LIST_SHOP_AUTH_TOAST_ID } from '@/components/ListShopModalHost';
import { RequestListingModal } from '@/components/RequestListingModal';

const {
  mockAuthState,
  mockToastInfo,
  mockInsertFn,
} = vi.hoisted(() => ({
  mockAuthState: {
    user: null as { id: string; email?: string } | null,
    isAdmin: false,
    isShopkeeper: false,
    loading: false,
  },
  mockToastInfo: vi.fn(),
  mockInsertFn: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    info: mockToastInfo,
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    message: vi.fn(),
  },
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    ...mockAuthState,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    resetPassword: vi.fn(),
  }),
}));

vi.mock('@/hooks/useCity', () => {
  const ctx = {
    currentCity: {
      id: '644b68eb-472c-40d3-9f83-c7d26e121498',
      slug: 'muktainagar',
      name: 'Muktainagar',
      name_mr: 'मुक्ताईनगर',
      district_id: 'dist-1',
      district: { state_id: 'state-1', name: 'Jalgaon' },
      is_active: true,
    },
    currentVillage: null,
    allCities: [],
    townName: 'Muktainagar',
    districtName: 'Jalgaon',
    stateName: 'Maharashtra',
    townBrand: 'ApnaTown',
    getPageTitle: (p: string) => `${p} · ApnaTown`,
    setCityBySlug: vi.fn(),
    setVillageBySlug: vi.fn(),
  };
  return {
    useCity: () => ctx,
    useOptionalCity: () => ctx,
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: (table: string) => {
      if (table === 'shop_requests') {
        return {
          insert: (payload: unknown) => {
            mockInsertFn(payload);
            return {
              select: () => ({
                single: () => Promise.resolve({ data: { id: 'req-1' }, error: null }),
              }),
            };
          },
        };
      }
      const chain: Record<string, any> = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: () => chain,
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        then: (resolve: (v: unknown) => void) => Promise.resolve({ data: [], error: null }).then(resolve),
      };
      return chain;
    },
  },
}));

function LocationSpy() {
  const loc = useLocation();
  return <div data-testid="loc-echo">{loc.pathname}{loc.search}</div>;
}

function renderHost(initialEntries: string[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <ListShopModalHost />
            <Routes>
              <Route path="/auth" element={<LocationSpy />} />
              <Route path="*" element={<LocationSpy />} />
            </Routes>
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe('ListShopModalHost & Guest Listing Auth Gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = null;
    mockAuthState.loading = false;
    sessionStorage.clear();
  });

  it('redirects unauthenticated guests to /auth on open-list-shop-modal with exactly one deduplicated toast', async () => {
    renderHost(['/muktainagar/pg']);

    await act(async () => {
      window.dispatchEvent(new CustomEvent('open-list-shop-modal', { detail: { entityType: 'pg' } }));
    });

    await waitFor(() => {
      expect(screen.getByTestId('loc-echo')).toHaveTextContent(
        '/auth?next=%2Fmuktainagar%2Fpg&list-shop=pg',
      );
    });

    // Must notify once (never twice after landing on /auth?list-shop=pg) and never open modal
    expect(mockToastInfo).toHaveBeenCalledTimes(1);
    expect(mockToastInfo.mock.calls[0][1]).toMatchObject({ id: LIST_SHOP_AUTH_TOAST_ID });
    expect(screen.queryByRole('button', { name: /Continue/i })).not.toBeInTheDocument();

    // Even if event fires again while already on /auth, no repeated toast occurs
    await act(async () => {
      window.dispatchEvent(new CustomEvent('open-list-shop-modal', { detail: { entityType: 'pg' } }));
    });
    expect(mockToastInfo).toHaveBeenCalledTimes(1);
  });

  it('does not trigger repeated redirect toasts when visiting /auth?list-shop=... directly as guest', async () => {
    renderHost(['/auth?next=%2Fmuktainagar&list-shop=shop']);

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockToastInfo).not.toHaveBeenCalled();
    expect(screen.queryByText(/Select Listing Type/i)).not.toBeInTheDocument();
  });

  it('automatically opens the requested entity listing form once signed in', async () => {
    mockAuthState.user = { id: 'user-123', email: 'owner@apnatown.in' };
    renderHost(['/muktainagar/pg?list-shop=pg']);

    expect(await screen.findByText(/List a PG \/ Hostel/i)).toBeInTheDocument();
    expect(mockToastInfo).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByTestId('loc-echo')).toHaveTextContent('/muktainagar/pg');
    });
  });

  it('blocks direct RequestListingModal submission for unauthenticated guests without writing to DB', async () => {
    const onClose = vi.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <HelmetProvider>
        <QueryClientProvider client={qc}>
          <I18nProvider>
            <MemoryRouter initialEntries={['/muktainagar']}>
              <RequestListingModal initialEntityType="shop" onClose={onClose} />
            </MemoryRouter>
          </I18nProvider>
        </QueryClientProvider>
      </HelmetProvider>,
    );

    // Click Autofill to populate valid steps 1..4, advance through Review & submit to Step 5
    const autofillBtn = await screen.findByRole('button', { name: /Auto-fill Genuine Test Data/i });
    fireEvent.click(autofillBtn);
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Review & submit/i }));

    const submitBtn = await screen.findByRole('button', { name: /Submit Request/i });
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(mockInsertFn).not.toHaveBeenCalled();
    expect(mockToastInfo).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('queues open-list-shop-modal while auth is loading and redirects once auth resolves as guest', async () => {
    mockAuthState.loading = true;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = (
      <HelmetProvider>
        <QueryClientProvider client={qc}>
          <I18nProvider>
            <MemoryRouter initialEntries={['/muktainagar/mess']}>
              <ListShopModalHost />
              <Routes>
                <Route path="/auth" element={<LocationSpy />} />
                <Route path="*" element={<LocationSpy />} />
              </Routes>
            </MemoryRouter>
          </I18nProvider>
        </QueryClientProvider>
      </HelmetProvider>
    );
    const { rerender } = render(ui);

    await act(async () => {
      window.dispatchEvent(new CustomEvent('open-list-shop-modal', { detail: { entityType: 'mess' } }));
    });

    // Must not open modal prematurely while loading
    expect(screen.queryByText(/Select Listing Type/i)).not.toBeInTheDocument();
    expect(mockToastInfo).not.toHaveBeenCalled();

    // Finish loading with user = null
    mockAuthState.loading = false;
    rerender(
      <HelmetProvider>
        <QueryClientProvider client={qc}>
          <I18nProvider>
            <MemoryRouter initialEntries={['/muktainagar/mess']}>
              <ListShopModalHost />
              <Routes>
                <Route path="/auth" element={<LocationSpy />} />
                <Route path="*" element={<LocationSpy />} />
              </Routes>
            </MemoryRouter>
          </I18nProvider>
        </QueryClientProvider>
      </HelmetProvider>,
    );

    await waitFor(() => {
      expect(mockToastInfo).toHaveBeenCalledTimes(1);
    });
  });
});
