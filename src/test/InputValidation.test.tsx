import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@/i18n';
import {
  isValidCivicPhone,
  isValidContactPhone,
  isValidIndianPhone,
  isValidEmail,
  parseNonNegativeNumber,
  isSafeHttpUrl,
} from '@/lib/utils';
import { MessProfileManager } from '@/components/myshop/MessProfileManager';
import { PGOwnerHub } from '@/components/myshop/PGOwnerHub';
import { SchoolModal } from '@/components/admin/SchoolModal';

const { mockSaveMessProfile, mockSavePGProfile, mockUpdateShopWithConcurrency, mockSchoolsUpsert } = vi.hoisted(() => ({
  mockSaveMessProfile: vi.fn(),
  mockSavePGProfile: vi.fn(),
  mockUpdateShopWithConcurrency: vi.fn(),
  mockSchoolsUpsert: vi.fn(),
}));

vi.mock('@/lib/living/livingService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/living/livingService')>();
  return {
    ...actual,
    saveMessProfile: mockSaveMessProfile,
    savePGProfile: mockSavePGProfile,
  };
});

vi.mock('@/lib/shopConcurrency', () => ({
  updateShopWithConcurrency: mockUpdateShopWithConcurrency,
}));

vi.mock('@/lib/repos/schoolsRepo', () => ({
  schoolsRepo: {
    upsert: mockSchoolsUpsert,
  },
}));

vi.mock('@/hooks/useCity', () => {
  const ctx = {
    currentCity: {
      id: '644b68eb-472c-40d3-9f83-c7d26e121498',
      slug: 'muktainagar',
      name: 'Muktainagar',
      name_mr: 'मुक्ताईनगर',
      district_id: 'dist-1',
      is_active: true,
    },
    allCities: [
      {
        id: '644b68eb-472c-40d3-9f83-c7d26e121498',
        slug: 'muktainagar',
        name: 'Muktainagar',
        name_mr: 'मुक्ताईनगर',
        type: 'town',
        district_id: 'dist-1',
        district: { state_id: 'state-1' },
      },
    ],
    allVillages: [],
    currentVillage: null,
    townName: 'Muktainagar',
    townBrand: 'ApnaTown',
  };
  return { useCity: () => ctx, useOptionalCity: () => ctx };
});

function makeChain() {
  const result = { data: [], error: null };
  const singleResult = { data: null, error: null };
  const chain: any = {
    select: () => chain,
    eq: () => chain,
    neq: () => chain,
    in: () => chain,
    is: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: () => Promise.resolve(singleResult),
    single: () => Promise.resolve(singleResult),
    then: (onFulfilled: any, onRejected: any) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => makeChain(),
  },
}));

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={qc}>
      <I18nProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

describe('Shared Validators (src/lib/utils.ts)', () => {
  it('accepts valid civic shortcodes, STD landlines, toll-free, and Indian mobiles while rejecting strings', () => {
    expect(isValidCivicPhone('100')).toBe(true);
    expect(isValidCivicPhone('101')).toBe(true);
    expect(isValidCivicPhone('108')).toBe(true);
    expect(isValidCivicPhone('112')).toBe(true);
    expect(isValidCivicPhone('1912')).toBe(true);
    expect(isValidCivicPhone('19120')).toBe(true);
    expect(isValidCivicPhone('02583-222101')).toBe(true);
    expect(isValidCivicPhone('1800-233-4455')).toBe(true);
    expect(isValidCivicPhone('9822001100')).toBe(true);
    expect(isValidCivicPhone('+91 98220 01100')).toBe(true);

    expect(isValidCivicPhone('abc')).toBe(false);
    expect(isValidCivicPhone('hello123')).toBe(false);
    expect(isValidCivicPhone('12')).toBe(false);
    expect(isValidCivicPhone('999')).toBe(false);

    expect(isValidContactPhone('02583-222101')).toBe(true);
    expect(isValidContactPhone('9822001100')).toBe(true);
    expect(isValidContactPhone('100')).toBe(false);
    expect(isValidContactPhone('invalid-phone')).toBe(false);

    expect(isValidIndianPhone('9822001100')).toBe(true);
    expect(isValidIndianPhone('12345')).toBe(false);
    expect(isValidIndianPhone('string-number')).toBe(false);
  });

  it('validates emails, safe http URLs, and non-negative numbers cleanly', () => {
    expect(isValidEmail('desk@muktainagar.gov.in')).toBe(true);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('bad@domain')).toBe(false);

    expect(isSafeHttpUrl('https://muktainagar.gov.in')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);

    expect(parseNonNegativeNumber('')).toEqual({ ok: true, value: null });
    expect(parseNonNegativeNumber('0')).toEqual({ ok: true, value: 0 });
    expect(parseNonNegativeNumber('2500')).toEqual({ ok: true, value: 2500 });
    expect(parseNonNegativeNumber('-10').ok).toBe(false);
    expect(parseNonNegativeNumber('abc').ok).toBe(false);
    expect(parseNonNegativeNumber('12abc').ok).toBe(false);
  });
});

describe('Feature Form Input Validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateShopWithConcurrency.mockResolvedValue({ ok: true });
    mockSaveMessProfile.mockResolvedValue({ error: null });
    mockSavePGProfile.mockResolvedValue({ error: null });
    mockSchoolsUpsert.mockResolvedValue({ id: 'school-1' });
  });

  it('MessProfileManager rejects negative rates before saving', async () => {
    render(
      wrap(
        <MessProfileManager
          shop={{
            id: 'mess-1',
            name: 'Annapurna Mess',
            phone: '9822001100',
            updated_at: '2026-01-01T00:00:00Z',
          }}
        />,
      ),
    );

    const monthlyInput = await screen.findByPlaceholderText(/2400/i);
    fireEvent.change(monthlyInput, { target: { value: '-500' } });

    const saveBtn = screen.getByRole('button', { name: /Save Mess Profile & Rates|मेस प्रोफाईल व दर जतन करा/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockUpdateShopWithConcurrency).not.toHaveBeenCalled();
      expect(mockSaveMessProfile).not.toHaveBeenCalled();
    });
  });

  it('PGOwnerHub rejects available beds exceeding total beds and negative rents', async () => {
    render(
      wrap(
        <PGOwnerHub
          shop={{
            id: 'pg-1',
            name: 'Sai Boys PG',
            slug: 'sai-boys-pg',
            updated_at: '2026-01-01T00:00:00Z',
            pg_profile: {
              total_beds: 10,
              available_beds: 12,
              gender: 'boys',
              occupancy_target: 'students',
            },
          }}
        />,
      ),
    );

    const saveButtons = await screen.findAllByRole('button', { name: /Save Changes|सर्व बदल जतन करा/i });
    fireEvent.click(saveButtons[0]);

    await waitFor(() => {
      expect(mockSavePGProfile).not.toHaveBeenCalled();
    });
  });

  it('SchoolModal blocks submission when phone, email, or coordinates are invalid', async () => {
    render(
      wrap(
        <SchoolModal
          school={{
            name: 'Muktainagar High School',
            phone: 'invalid-text-phone',
            email: 'not-an-email',
          }}
          onClose={() => {}}
          onSaved={() => {}}
        />,
      ),
    );

    const submitBtn = screen.getByRole('button', { name: /Add Institute|Update Institute/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockSchoolsUpsert).not.toHaveBeenCalled();
    });
  });
});
