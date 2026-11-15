import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { InboxTab } from '@/components/admin/InboxTab';
import { supabase } from '@/integrations/supabase/client';

const CITY_MUKTAI = '644b68eb-472c-40d3-9f83-c7d26e121498';
const CITY_MAVAL = '98aba7d0-ba7f-443f-a9bc-2f3079b06fe6';
const VILLAGE_KOTHALI = 'v-kothali-1';
const VILLAGE_TALEGAON = 'v-talegaon-2';

const mockCities = [
  {
    id: CITY_MUKTAI,
    slug: 'muktainagar',
    name: 'Muktainagar',
    name_mr: 'मुक्ताईनगर',
    is_active: true,
  },
  {
    id: CITY_MAVAL,
    slug: 'maval',
    name: 'Maval',
    name_mr: 'मावळ',
    is_active: true,
  },
];

const mockVillages = [
  {
    id: VILLAGE_KOTHALI,
    city_id: CITY_MUKTAI,
    slug: 'kothali',
    name: 'Kothali',
    name_mr: 'कोथळी',
    is_active: true,
  },
  {
    id: VILLAGE_TALEGAON,
    city_id: CITY_MAVAL,
    slug: 'talegaon',
    name: 'Talegaon Dabhade',
    name_mr: 'तळेगाव दाभाडे',
    is_active: true,
  },
];

vi.mock('@/hooks/useCity', () => ({
  useCity: () => ({
    currentCity: mockCities[0],
    currentCitySlug: 'muktainagar',
    currentVillage: null,
    allCities: mockCities,
    allVillages: mockVillages,
    isLoading: false,
    setCity: vi.fn(),
    setVillage: vi.fn(),
    branding: { brandName: 'ApnaTown' },
    townName: 'Muktainagar',
    townBrand: 'ApnaTown',
    districtName: 'Jalgaon',
    stateName: 'Maharashtra',
    getPageTitle: (p: string) => `${p} · ApnaTown`,
  }),
  useOptionalCity: () => ({
    currentCity: mockCities[0],
    allCities: mockCities,
  }),
}));

vi.mock('@/lib/geo/geoService', () => ({
  fetchVillagesForCity: vi.fn((cityId: string) => {
    return Promise.resolve(mockVillages.filter((v) => v.city_id === cityId));
  }),
  fetchAllActiveVillages: vi.fn(() => Promise.resolve(mockVillages)),
  fetchActiveCities: vi.fn(() => Promise.resolve(mockCities)),
}));

function makeChain(data: any, error: any = null) {
  const chain: any = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    ilike: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    then: (resolve: (v: any) => any) => Promise.resolve(resolve({ data, error, count: data ? data.length : 0 })),
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => {
  return {
    supabase: {
      from: vi.fn(),
      rpc: vi.fn().mockResolvedValue({ error: null }),
    },
  };
});

describe('Admin Directory Inbox Geography-Wise Hierarchy Filter', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  const renderInbox = (branch: 'requests' | 'claims' | 'owners' | 'assign' = 'requests') => {
    sessionStorage.setItem('admin-inbox-branch', branch);
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <InboxTab pendingRequests={1} pendingClaims={1} onShopCreated={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  it('renders the Unified Geography Filter bar with town selector, village selector, area input, and scope pill', async () => {
    (supabase.from as any).mockImplementation(() => makeChain([]));

    renderInbox('requests');

    expect(screen.getByText('Scope:')).toBeInTheDocument();
    expect(screen.getByTitle('Muktainagar')).toBeInTheDocument();

    const townSelect = screen.getByDisplayValue(/Muktainagar/i);
    expect(townSelect).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByDisplayValue(/All Villages \/ Wards/i)).toBeInTheDocument();
    });

    const areaInput = screen.getByPlaceholderText(/Filter area \/ locality/i);
    expect(areaInput).toBeInTheDocument();
  });

  it('updates scope badge when switching town and village, and allows 1-click reset', async () => {
    (supabase.from as any).mockImplementation(() => makeChain([]));

    renderInbox('requests');

    const townSelect = screen.getByDisplayValue(/Muktainagar/i);
    fireEvent.change(townSelect, { target: { value: 'maval' } });

    await waitFor(() => {
      expect(screen.getByTitle('Maval')).toBeInTheDocument();
    });

    // Reset button appears when filter is changed
    const resetBtn = screen.getByRole('button', { name: /Reset/i });
    expect(resetBtn).toBeInTheDocument();
    fireEvent.click(resetBtn);

    await waitFor(() => {
      expect(screen.getByTitle('All Towns')).toBeInTheDocument();
    });
  });

  it('PendingClaims filters claims by target listing geography and displays Town · Village badge', async () => {
    const mockShopClaims = [
      {
        id: 'claim-1',
        shop_id: 'shop-muktai',
        user_id: 'user-1',
        contact_phone: '9890001111',
        note: 'I own this shop',
        status: 'pending',
        created_at: new Date().toISOString(),
        proof_image_path: null,
        proof_type: 'bill',
        admin_notes: null,
      },
    ];

    const mockShops = [
      {
        id: 'shop-muktai',
        name: 'Kothali General Store',
        phone: '9890001111',
        area: 'Near Temple',
        sub_area: 'Main Rd',
        city_id: CITY_MUKTAI,
        village_id: VILLAGE_KOTHALI,
        is_verified: true,
      },
    ];

    const mockProfiles = [
      {
        id: 'user-1',
        full_name: 'Ramesh Patil',
        phone: '9890001111',
      },
    ];

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'shop_claims') return makeChain(mockShopClaims);
      if (table === 'school_claims') return makeChain([]);
      if (table === 'shops') return makeChain(mockShops);
      if (table === 'schools') return makeChain([]);
      if (table === 'profiles') return makeChain(mockProfiles);
      return makeChain([]);
    });

    renderInbox('claims');

    // Claim listing name appears
    await waitFor(() => {
      expect(screen.getByText('Kothali General Store')).toBeInTheDocument();
    });

    // Geographic badge rendered by ClaimEntity column definition
    await waitFor(() => {
      expect(screen.getByText(/📍 Muktainagar · Kothali/i)).toBeInTheDocument();
    });
  });

  it('OwnersGrouped filters listings and displays Town · Village badge on assigned listings', async () => {
    const mockShopOwners = [
      {
        id: 'so-1',
        shop_id: 'shop-muktai',
        user_id: 'user-1',
        assigned_at: new Date().toISOString(),
      },
    ];

    const mockShops = [
      {
        id: 'shop-muktai',
        name: 'Kothali General Store',
        area: 'Near Temple',
        sub_area: 'Main Rd',
        city_id: CITY_MUKTAI,
        village_id: VILLAGE_KOTHALI,
      },
    ];

    const mockProfiles = [
      {
        id: 'user-1',
        full_name: 'Ramesh Patil',
        phone: '9890001111',
      },
    ];

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'shop_owners') return makeChain(mockShopOwners);
      if (table === 'school_owners') return makeChain([]);
      if (table === 'shops') return makeChain(mockShops);
      if (table === 'schools') return makeChain([]);
      if (table === 'profiles') return makeChain(mockProfiles);
      return makeChain([]);
    });

    renderInbox('owners');

    await waitFor(() => {
      expect(screen.getByText('Ramesh Patil')).toBeInTheDocument();
      expect(screen.getByText('Kothali General Store')).toBeInTheDocument();
    });

    // Geographic badge appears next to the listing once village names hydrate
    await waitFor(() => {
      expect(screen.getByText(/📍 Muktainagar · Kothali/i)).toBeInTheDocument();
    });
  });

  it('DirectAssign search provides candidate location badges with Town · Village · Area', async () => {
    const mockShops = [
      {
        id: 'shop-muktai',
        name: 'Muktai Medical',
        area: 'Station Road',
        sub_area: null,
        city_id: CITY_MUKTAI,
        village_id: VILLAGE_KOTHALI,
      },
    ];

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'shops') return makeChain(mockShops);
      if (table === 'schools') return makeChain([]);
      if (table === 'profiles') return makeChain([]);
      return makeChain([]);
    });

    renderInbox('assign');

    const searchInput = screen.getByPlaceholderText(/Search shop \/ mess \/ PG name…/i);
    fireEvent.change(searchInput, { target: { value: 'Muktai' } });

    await waitFor(() => {
      expect(screen.getByText('Muktai Medical')).toBeInTheDocument();
    });

    // Candidate item renders location badge
    await waitFor(() => {
      expect(screen.getByText(/Station Road/i)).toBeInTheDocument();
    });

    // Clicking candidate picks it and displays picked location
    fireEvent.click(screen.getByText('Muktai Medical'));

    await waitFor(() => {
      expect(screen.getByText('Change')).toBeInTheDocument();
      expect(screen.getByText(/Station Road/i)).toBeInTheDocument();
    });
  });
});
