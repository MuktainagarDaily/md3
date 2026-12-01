import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { I18nProvider } from '@/i18n';
import Mess from '@/pages/Mess';
import MessDetail from '@/pages/MessDetail';
import { getTodayDateString, getYesterdayDateString, type MessWithDetails } from '@/lib/living/livingTypes';

const { mockFetchMessesForCity, mockFetchMessBySlugOrId } = vi.hoisted(() => ({
  mockFetchMessesForCity: vi.fn(),
  mockFetchMessBySlugOrId: vi.fn(),
}));

vi.mock('@/lib/living/livingService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/living/livingService')>();
  return {
    ...actual,
    fetchMessesForCity: mockFetchMessesForCity,
    fetchMessBySlugOrId: mockFetchMessBySlugOrId,
  };
});

vi.mock('@/hooks/useCity', () => {
  const ctx = {
    currentCity: {
      id: '644b68eb-472c-40d3-9f83-c7d26e121498',
      slug: 'muktainagar',
      name: 'Muktainagar',
      name_mr: 'मुक्ताईनगर',
      is_active: true,
    },
    currentCitySlug: 'muktainagar',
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
  return { useCity: () => ctx, useOptionalCity: () => ctx };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: null, isAdmin: false, isShopkeeper: false, loading: false }),
}));

vi.mock('@/hooks/useBanners', () => ({
  useBannersForPlacement: () => [],
  useAllBanners: () => [],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }) }),
    }),
  },
}));

function makeOlderDateStr(daysAgo: number): string {
  const today = getTodayDateString();
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - daysAgo)).toISOString().slice(0, 10);
}

function renderWithQuery(ui: React.ReactElement, route = '/muktainagar/mess') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe('Mess & MessDetail Older Menu Date Flags', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('distinguishes Yesterday from older menus and flags >1-day-old menus on Mess page', async () => {
    const yesterdayDate = getYesterdayDateString();
    const fiveDaysAgoDate = makeOlderDateStr(5);

    const messes: MessWithDetails[] = [
      {
        id: 'm-yest',
        name: 'Yesterday Fresh Mess',
        slug: 'yesterday-fresh-mess',
        area: 'College Road',
        mess_profile: {
          shop_id: 'm-yest',
          mess_type: 'pure_veg',
          monthly_rate: 2400,
          single_thali_rate: 70,
          tiffin_delivery: true,
          lunch_timing: '11:30 AM - 02:30 PM',
          dinner_timing: '07:30 PM - 10:00 PM',
          sunday_feast: false,
        },
        menu_items: [],
        today_menu: null,
        latest_menu: {
          id: 'menu-yest',
          shop_id: 'm-yest',
          menu_date: yesterdayDate,
          lunch_text: 'Pithla Bhakri, Rice',
          dinner_text: null,
          photo_url: null,
          special_tag: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      },
      {
        id: 'm-old',
        name: 'Stale Five Day Mess',
        slug: 'stale-five-day-mess',
        area: 'Station Road',
        mess_profile: {
          shop_id: 'm-old',
          mess_type: 'pure_veg',
          monthly_rate: 2200,
          single_thali_rate: 65,
          tiffin_delivery: false,
          lunch_timing: '11:30 AM - 02:30 PM',
          dinner_timing: '07:30 PM - 10:00 PM',
          sunday_feast: false,
        },
        menu_items: [],
        today_menu: null,
        latest_menu: {
          id: 'menu-old',
          shop_id: 'm-old',
          menu_date: fiveDaysAgoDate,
          lunch_text: 'Aloo Matar, Chapati',
          dinner_text: null,
          photo_url: null,
          special_tag: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      },
    ];

    mockFetchMessesForCity.mockResolvedValue(messes);
    renderWithQuery(<Mess />);

    expect(await screen.findByText('Yesterday Fresh Mess')).toBeInTheDocument();
    expect(screen.getByText('Stale Five Day Mess')).toBeInTheDocument();

    // Only one "Yesterday's Menu" badge (for the truly yesterday mess)
    expect(screen.getAllByText("Yesterday's Menu")).toHaveLength(1);
    // Older menu must be flagged Outdated (5d old) with warning copy
    expect(screen.getByText('Outdated (5d old)')).toBeInTheDocument();
    expect(screen.getByText(/Outdated menu from/i)).toBeInTheDocument();
  });

  it('flags menus older than yesterday on MessDetail instead of showing Today/LIVE', async () => {
    const fourDaysAgo = makeOlderDateStr(4);
    mockFetchMessBySlugOrId.mockResolvedValue({
      id: 'm-detail-old',
      name: 'Old Detail Mess',
      slug: 'old-detail-mess',
      area: 'Main Road',
      phone: '9876543210',
      mess_profile: {
        shop_id: 'm-detail-old',
        mess_type: 'pure_veg',
        monthly_rate: 2500,
        single_thali_rate: 75,
        tiffin_delivery: true,
        lunch_timing: '12:00 PM - 02:30 PM',
        dinner_timing: '07:30 PM - 10:00 PM',
        sunday_feast: false,
      },
      menu_items: [],
      today_menu: null,
      latest_menu: {
        id: 'menu-4d',
        shop_id: 'm-detail-old',
        menu_date: fourDaysAgo,
        lunch_text: 'Paneer Bhurji, Dal Fry',
        dinner_text: null,
        photo_url: null,
        special_tag: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    });

    renderWithQuery(
      <Routes>
        <Route path="/:citySlug/mess/:id" element={<MessDetail />} />
      </Routes>,
      '/muktainagar/mess/old-detail-mess',
    );

    expect((await screen.findAllByText('Old Detail Mess')).length).toBeGreaterThan(0);
    expect(screen.getByText('Outdated (4d old)')).toBeInTheDocument();
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument();
    expect(screen.queryByText("Today's Fresh Menu")).not.toBeInTheDocument();
  });
});
