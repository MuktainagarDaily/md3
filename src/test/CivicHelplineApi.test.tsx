import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { I18nProvider } from '@/i18n';
import { fetchCivicHelplinesFromJavaApi } from '@/lib/services/civicHelplineApi';
import EssentialServices from '@/pages/EssentialServices';

vi.mock('@/hooks/useCity', () => {
  const ctx = {
    currentCity: {
      id: '644b68eb-472c-40d3-9f83-c7d26e121498',
      slug: 'muktainagar',
      name: 'Muktainagar',
      name_mr: 'मुक्ताईनगर',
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
  return { useCity: () => ctx, useOptionalCity: () => ctx };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: null, isAdmin: false, isShopkeeper: false, loading: false }),
}));

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, any> = {
    select: () => chain,
    eq: () => chain,
    lte: () => chain,
    in: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (v: unknown) => void) => Promise.resolve({ data: [], error: null }).then(resolve),
  };
  return {
    supabase: {
      auth: {
        getSession: () => Promise.resolve({ data: { session: null } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      },
      from: () => chain,
    },
  };
});

function renderEssentialServices() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <I18nProvider>
          <MemoryRouter initialEntries={['/muktainagar/services']}>
            <EssentialServices />
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe('Civic Helpline Spring Boot REST API Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('returns unavailable cleanly when VITE_CIVIC_HELPLINE_API_URL is unset', async () => {
    vi.stubEnv('VITE_CIVIC_HELPLINE_API_URL', '');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const res = await fetchCivicHelplinesFromJavaApi('muktainagar');
    expect(res).toEqual({ source: 'unavailable', helplines: [] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fetches structured civic helplines when configured and degrades gracefully on network error', async () => {
    vi.stubEnv('VITE_CIVIC_HELPLINE_API_URL', 'http://localhost:8080');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          service: 'apnatown-civic-helpline-api',
          city: 'muktainagar',
          count: 1,
          helplines: [
            {
              id: 'muktainagar-municipal',
              citySlug: 'muktainagar',
              cityName: 'Muktainagar',
              category: 'municipal',
              departmentName: 'Muktainagar Nagar Panchayat (Spring API)',
              departmentNameMr: 'मुक्ताईनगर नगरपंचायत',
              helplineNumber: '02583-222103',
              emergencyNumber: '112',
              officeAddress: 'Shivaji Chowk, Muktainagar',
              visitingHours: '10:30 AM - 05:30 PM',
              is24x7: false,
              verified: true,
              scope: 'town',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const okRes = await fetchCivicHelplinesFromJavaApi('muktainagar');
    expect(okRes.source).toBe('spring-boot');
    expect(okRes.helplines).toHaveLength(1);
    expect(okRes.helplines[0].helplineNumber).toBe('02583-222103');

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const errRes = await fetchCivicHelplinesFromJavaApi('muktainagar');
    expect(errRes).toEqual({ source: 'unavailable', helplines: [] });
  });

  it('renders Spring Boot civic helplines inside EssentialServices when available without breaking Supabase view', async () => {
    vi.stubEnv('VITE_CIVIC_HELPLINE_API_URL', 'http://localhost:8080');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          service: 'apnatown-civic-helpline-api',
          city: 'muktainagar',
          count: 1,
          helplines: [
            {
              id: 'muktainagar-police',
              citySlug: 'muktainagar',
              cityName: 'Muktainagar',
              category: 'police',
              departmentName: 'Muktainagar Police Station (REST)',
              departmentNameMr: 'मुक्ताईनगर पोलीस स्टेशन',
              helplineNumber: '02583-234333',
              emergencyNumber: '112',
              officeAddress: 'Station Road, Muktainagar',
              visitingHours: '24 Hours Open',
              is24x7: true,
              verified: true,
              scope: 'town',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    renderEssentialServices();

    expect(await screen.findByText('Muktainagar Police Station (REST)')).toBeInTheDocument();
    expect(screen.getByText('Java Spring Boot API')).toBeInTheDocument();
    expect(screen.getByText('02583-234333')).toBeInTheDocument();
    expect(screen.getByText(/Department Helplines, Offices & On-Duty Officers/i)).toBeInTheDocument();
  });

  it('renders EssentialServices cleanly when Spring Boot API is unreachable', async () => {
    vi.stubEnv('VITE_CIVIC_HELPLINE_API_URL', 'http://localhost:8080');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Connection refused'));

    renderEssentialServices();

    await waitFor(() => {
      expect(screen.getByText(/Department Helplines, Offices & On-Duty Officers/i)).toBeInTheDocument();
    });
    expect(screen.queryByText('Java Spring Boot API')).not.toBeInTheDocument();
  });
});
